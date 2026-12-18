"""Turns a vision result into the product identification the rest of TAGR uses."""

import uuid
from collections.abc import Sequence

from app.schemas.contracts import (
    IdentificationCandidate,
    ProductAttributes,
    ProductDetails,
    ProductIdentification,
)
from modules.recognition.provider import VisionProvider, VisionResult

IDENTIFIED_FROM = 0.8
AMBIGUOUS_FROM = 0.35
MAX_CANDIDATES = 5
MAX_SEARCH_TERMS = 4
MAX_EVIDENCE = 4


def _clean(value: str | None, limit: int = 200) -> str | None:
    text = " ".join((value or "").split())[:limit]
    return None if text.lower() in {"", "unknown", "null", "none", "n/a"} else text


def build_identification(result: VisionResult, product_id: str | None = None) -> ProductIdentification:
    product_id = product_id or str(uuid.uuid4())
    if not result.contains_fashion_item:
        return ProductIdentification(
            product_id=product_id,
            identification_status="unidentified",
            product=ProductDetails(),
            confidence=None,
            attributes=ProductAttributes(),
            identification_candidates=[],
            search_terms=[],
        )

    confidence = min(max(result.confidence, 0.0), 1.0)
    brand, model, name = _clean(result.brand, 100), _clean(result.model), _clean(result.name)
    terms = [term for term in (_clean(term, 100) for term in result.search_terms) if term]

    evidence = [note for note in (_clean(note) for note in result.evidence) if note]

    if confidence >= IDENTIFIED_FROM and brand and model:
        status = "identified"
    elif confidence >= AMBIGUOUS_FROM and (brand or model or result.candidates):
        status = "ambiguous"
    else:
        status = "unidentified"
        if confidence < AMBIGUOUS_FROM and (brand or model or name):
            # Too weak to name a product. Keep what can be seen, and drop the guess everywhere.
            brand = model = name = None
            description = " ".join(filter(None, (_clean(result.color), _clean(result.category))))
            terms = [description[:100]] if description else []

    if brand and model and not name:
        name = f"{brand} {model}"

    candidates = [
        IdentificationCandidate(
            name=candidate.name,
            brand=_clean(candidate.brand),
            confidence=min(max(candidate.confidence, 0), 1),
        )
        for candidate in sorted(result.candidates, key=lambda c: c.confidence, reverse=True)
        if _clean(candidate.name)
    ]
    return ProductIdentification(
        product_id=product_id,
        identification_status=status,
        product=ProductDetails(
            name=name,
            brand=brand,
            category=_clean(result.category, 100),
            model=model,
            color=_clean(result.color, 100),
            gender=result.gender,
        ),
        confidence=round(confidence, 2),
        attributes=ProductAttributes(
            size=_clean(result.size, 20), material=_clean(result.material), condition=result.condition
        ),
        identification_candidates=candidates[:MAX_CANDIDATES],
        search_terms=list(dict.fromkeys(terms))[:MAX_SEARCH_TERMS],
        evidence=[] if status == "unidentified" else evidence[:MAX_EVIDENCE],
    )


class RecognitionService:
    def __init__(self, provider: VisionProvider):
        self.provider = provider

    def identify(self, photos: Sequence[bytes], product_id: str | None = None) -> ProductIdentification:
        return build_identification(self.provider.identify(photos), product_id)
