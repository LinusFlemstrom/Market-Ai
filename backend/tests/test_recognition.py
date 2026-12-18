import base64
import io
from types import SimpleNamespace

import anthropic
import httpx2
import pytest
from PIL import Image

from app.core.errors import AppError
from modules.recognition.claude_provider import ClaudeVisionProvider
from modules.recognition.images import MODEL_MAX_SIDE, prepare_image
from modules.recognition.provider import VisionCandidate
from modules.recognition.service import build_identification
from tests.helpers import image_bytes, vision_result

LIMIT = 10 * 1024 * 1024


# --- images -----------------------------------------------------------------------------------------


@pytest.mark.parametrize(("image_format", "extension"), [("JPEG", "jpg"), ("PNG", "png"), ("WEBP", "webp")])
def test_supported_formats_keep_the_original(image_format, extension):
    data = image_bytes(image_format=image_format)
    prepared = prepare_image(data, LIMIT)
    assert prepared.original == data
    assert prepared.original_extension == extension
    assert Image.open(io.BytesIO(prepared.jpeg)).format == "JPEG"


def test_large_photo_is_reduced():
    prepared = prepare_image(image_bytes((4000, 3000)), LIMIT)
    assert max(Image.open(io.BytesIO(prepared.jpeg)).size) == MODEL_MAX_SIDE


def test_phone_rotation_is_applied_and_metadata_removed():
    exif = Image.Exif()
    exif[0x0112] = 6  # rotated 90 degrees
    exif[0x010F] = "Camera maker"
    prepared = prepare_image(image_bytes((400, 200), "JPEG", exif=exif), LIMIT)
    result = Image.open(io.BytesIO(prepared.jpeg))
    assert result.size == (200, 400)
    assert not dict(result.getexif())


def test_transparent_background_becomes_white():
    prepared = prepare_image(image_bytes(mode="RGBA"), LIMIT)
    assert Image.open(io.BytesIO(prepared.jpeg)).getpixel((5, 5)) == (255, 255, 255)


@pytest.mark.parametrize(
    ("data", "code"),
    [
        (b"", "empty_image"),
        (b"not an image", "unsupported_image"),
        (image_bytes()[:60], "unsupported_image"),
        (image_bytes(image_format="GIF"), "unsupported_image"),
        (image_bytes((20, 20)), "image_too_small"),
    ],
)
def test_unusable_files(data, code):
    with pytest.raises(AppError) as error:
        prepare_image(data, LIMIT)
    assert error.value.code == code


def test_file_size_limit():
    with pytest.raises(AppError) as error:
        prepare_image(image_bytes(), 10)
    assert error.value.status == 413


# --- identification rules ---------------------------------------------------------------------------


def test_confident_result_is_identified():
    result = build_identification(vision_result())
    assert result.identification_status == "identified"
    assert result.product.model == "Runner 90"


@pytest.mark.parametrize(
    "changes", [{"confidence": 0.6}, {"model": None}, {"brand": "unknown"}, {"brand": " "}]
)
def test_missing_or_doubtful_parts_are_ambiguous(changes):
    assert build_identification(vision_result(**changes)).identification_status == "ambiguous"


def test_weak_guess_is_dropped_everywhere():
    result = build_identification(vision_result(confidence=0.1))
    assert result.identification_status == "unidentified"
    assert (result.product.name, result.product.brand, result.product.model) == (None, None, None)
    assert result.product.category == "sneakers"
    assert result.search_terms == ["white sneakers"]


def test_unbranded_item_keeps_its_description():
    result = build_identification(
        vision_result(name=None, brand=None, model=None, confidence=0.9, search_terms=["black biker jacket"])
    )
    assert result.identification_status == "unidentified"
    assert result.search_terms == ["black biker jacket"]


def test_photo_without_a_fashion_item():
    result = build_identification(vision_result(contains_fashion_item=False))
    assert result.identification_status == "unidentified"
    assert result.confidence is None
    assert result.product.brand is None


def test_evidence_is_only_kept_for_an_answer_it_supports():
    assert build_identification(vision_result()).evidence == ["The tongue label reads Runner 90"]
    assert build_identification(vision_result(confidence=0.1)).evidence == []


def test_candidates_are_ranked_and_confidence_is_kept_in_range():
    candidates = [VisionCandidate(name="B", brand=None, confidence=0.1)]
    candidates.append(VisionCandidate(name="A", brand=None, confidence=1.7))
    result = build_identification(vision_result(confidence=1.4, candidates=candidates))
    assert result.confidence == 1
    assert [(c.name, c.confidence) for c in result.identification_candidates] == [("A", 1), ("B", 0.1)]


# --- Claude provider --------------------------------------------------------------------------------


def provider_returning(monkeypatch, outcome):
    provider = ClaudeVisionProvider("test-key", "claude-opus-5-5", 5)
    calls = []

    def parse(**request):
        calls.append(request)
        if isinstance(outcome, Exception):
            raise outcome
        return outcome

    monkeypatch.setattr(provider._client.beta.messages, "parse", parse)
    return provider, calls


def test_claude_request_and_answer(monkeypatch):
    answer = SimpleNamespace(stop_reason="end_turn", parsed_output=vision_result())
    provider, calls = provider_returning(monkeypatch, answer)
    assert provider.identify([b"jpeg"]).brand == "Testmarke"
    assert calls[0]["model"] == "claude-opus-5-5"
    assert calls[0]["messages"][0]["content"][0]["source"]["media_type"] == "image/jpeg"


def test_all_photos_are_sent_in_order(monkeypatch):
    answer = SimpleNamespace(stop_reason="end_turn", parsed_output=vision_result())
    provider, calls = provider_returning(monkeypatch, answer)
    provider.identify([b"item", b"label"])
    sent = [part["source"]["data"] for part in calls[0]["messages"][0]["content"] if part["type"] == "image"]
    assert [base64.b64decode(data) for data in sent] == [b"item", b"label"]


@pytest.mark.parametrize(
    ("error", "code"),
    [
        (anthropic.AuthenticationError, "recognition_not_configured"),
        (anthropic.RateLimitError, "recognition_busy"),
        (anthropic.InternalServerError, "recognition_failed"),
    ],
)
def test_claude_errors(monkeypatch, error, code):
    request = httpx2.Request("POST", "https://example.com")
    failure = error("failed", response=httpx2.Response(400, request=request), body=None)
    provider, _ = provider_returning(monkeypatch, failure)
    with pytest.raises(AppError) as raised:
        provider.identify([b"jpeg"])
    assert raised.value.code == code


@pytest.mark.parametrize("stop_reason", ["refusal", "max_tokens"])
def test_claude_gives_no_result(monkeypatch, stop_reason):
    provider, _ = provider_returning(
        monkeypatch, SimpleNamespace(stop_reason=stop_reason, parsed_output=None)
    )
    with pytest.raises(AppError) as raised:
        provider.identify([b"jpeg"])
    assert raised.value.code == "recognition_declined"
