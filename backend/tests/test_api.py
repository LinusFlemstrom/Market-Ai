"""The public API end to end: real routes, database and orchestration with synthetic providers.

Set TEST_DATABASE_URL to run the same tests against PostgreSQL. All TAGR tables in it are dropped."""

import os

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.models.tables import Base
from tests.helpers import image_bytes

WIDE, TALL, SQUARE, VERY_WIDE = (400, 300), (300, 400), (300, 300), (900, 200)


def make_client(tmp_path, **settings):
    url = os.environ.get("TEST_DATABASE_URL", "")
    app = create_app(Settings(_env_file=None, data_dir=tmp_path, database_url=url, **settings))
    return TestClient(app)


@pytest.fixture
def client(tmp_path):
    with make_client(tmp_path, app_env="fixtures") as client:
        yield client
        Base.metadata.drop_all(client.app.state.orchestrator.database.engine)


def identify(client, size=WIDE):
    return client.post("/api/v1/identify", files={"image": ("photo.png", image_bytes(size), "image/png")})


def analyze(client, identification, **changes):
    body = {
        "product_id": identification["product_id"],
        "product": identification["product"],
        "currency": "SEK",
        **changes,
    }
    return client.post("/api/v1/market/analyze", json=body)


def test_photo_to_market_analysis(client):
    identification = identify(client).json()["identification"]
    assert identification["identification_status"] == "identified"

    response = analyze(client, identification)
    assert response.status_code == 200
    analysis = response.json()["analysis"]
    summary = analysis["market_summary"]
    assert summary["lowest_listing"] < summary["median_listing"] < summary["highest_listing"] < 19900
    assert analysis["data_quality"]["outliers_excluded"] == 1
    assert analysis["sources"] == ["synthetic"]
    assert all(item["url"].startswith("https://example.com/") for item in analysis["comparables"])

    stored = client.get(f"/api/v1/market/{identification['product_id']}")
    assert stored.json() == response.json()


def test_sales_lookup_needs_no_scan_or_photo(client):
    response = client.post("/api/v1/market/sales", json={"query": "Runner 90", "currency": "SEK"})
    assert response.status_code == 200
    data = response.json()
    assert len(data["sales"]) == 16
    assert all(item["listing_type"] == "sold" and item["sold_at"] for item in data["sales"])
    assert data["providers"][0]["state"] == "ok"
    assert client.post("/api/v1/market/sales", json={"query": ""}).status_code == 422
    assert client.post("/api/v1/market/sales", json={"query": "nothing"}).json()["sales"] == []


def test_new_analysis_replaces_the_old_listings(client):
    identification = identify(client).json()["identification"]
    first = analyze(client, identification).json()["analysis"]
    second = analyze(client, identification, size="42").json()["analysis"]
    stored = client.get(f"/api/v1/market/{identification['product_id']}").json()["analysis"]
    assert len(second["comparables"]) < len(first["comparables"])
    assert stored == second
    assert (first["size"], stored["size"], stored["condition"]) == (None, "42", None)


def test_product_and_photo_are_kept(client, tmp_path):
    product_id = identify(client).json()["identification"]["product_id"]
    product = client.get(f"/api/v1/products/{product_id}").json()
    assert product["identification"]["product_id"] == product_id
    photo = client.get(product["image_url"])
    assert photo.headers["content-type"] == "image/jpeg"
    assert [p.read_bytes() for p in (tmp_path / "uploads").glob("*.original.png")] == [image_bytes(WIDE)]


def test_uncertain_and_unknown_photos(client):
    uncertain = identify(client, TALL).json()["identification"]
    assert uncertain["identification_status"] == "ambiguous"
    assert len(uncertain["identification_candidates"]) == 2
    unknown = identify(client, SQUARE).json()["identification"]
    assert unknown["identification_status"] == "unidentified"
    response = analyze(client, unknown)
    assert response.status_code == 200
    assert response.json()["analysis"]["market_summary"]["median_listing"] is None
    assert "too little product information" in response.json()["notices"][0]


def test_correction_is_saved_and_the_original_kept(client):
    identification = identify(client, TALL).json()["identification"]
    product = {**identification["product"], "model": "Sample Runner 95", "name": None}
    assert analyze(client, identification, product=product).status_code == 200
    product_id = identification["product_id"]
    saved = client.get(f"/api/v1/products/{product_id}").json()["identification"]
    assert saved["product"]["model"] == "Sample Runner 95"
    assert (saved["identification_status"], saved["confidence"]) == ("identified", None)
    row = client.app.state.orchestrator.database.get_product(product_id)
    assert row.original_identification["product"]["model"] == "Sample Runner 90"


def add_photos(client, product_id, count=1, size=WIDE):
    files = [("image", ("label.png", image_bytes(size), "image/png"))] * count
    return client.post("/api/v1/identify", files=files, data={"product_id": product_id})


def test_photo_of_the_label_settles_an_uncertain_scan(client):
    uncertain = identify(client, TALL).json()["identification"]
    product_id = uncertain["product_id"]
    analyze(client, uncertain)
    settled = add_photos(client, product_id).json()["identification"]
    assert (settled["product_id"], settled["identification_status"]) == (product_id, "identified")
    assert settled["evidence"]
    product = client.get(f"/api/v1/products/{product_id}").json()
    assert (product["identification"], product["photo_count"]) == (settled, 2)
    # The old prices may have been for another item.
    assert client.get(f"/api/v1/market/{product_id}").json()["error"]["code"] == "analysis_not_found"


def test_photo_limit_counts_earlier_photos(client):
    product_id = identify(client).json()["identification"]["product_id"]
    assert add_photos(client, product_id, 3).json()["error"]["code"] == "too_many_photos"
    assert add_photos(client, product_id, 2).status_code == 200
    assert add_photos(client, product_id).json()["error"]["code"] == "too_many_photos"
    assert add_photos(client, "nope").status_code == 404


def test_failed_second_scan_keeps_the_first(client):
    product_id = identify(client).json()["identification"]["product_id"]
    before = client.get(f"/api/v1/products/{product_id}").json()
    files = {"image": ("label.png", b"broken", "image/png")}
    assert client.post("/api/v1/identify", files=files, data={"product_id": product_id}).status_code == 415
    assert client.get(f"/api/v1/products/{product_id}").json() == before


def test_search_by_text_photo_and_filters(client):
    result = client.post("/api/v1/search", data={"query": "runner under 1 200 kr"}).json()
    assert result["query"] == "runner"
    assert result["listings"] and all(item["price"] <= 1200 for item in result["listings"])
    assert {item["listing_type"] for item in result["listings"]} == {"active"}

    files = {"image": ("photo.png", image_bytes(WIDE), "image/png")}
    by_photo = client.post("/api/v1/search", files=files).json()
    assert by_photo["identification"]["product"]["brand"] == "Testmarke"
    assert by_photo["query"] == "Testmarke Sample Runner 90 white"

    sized = client.post("/api/v1/search", data={"query": "runner", "size": "42"}).json()
    assert {item["size"] for item in sized["listings"]} == {"42"}


@pytest.mark.parametrize(
    ("request_args", "status", "code"),
    [
        ({"method": "POST", "url": "/api/v1/search", "data": {"query": " "}}, 422, "empty_search"),
        (
            {"method": "POST", "url": "/api/v1/search", "data": {"query": "a", "min_price": -1}},
            422,
            "invalid_request",
        ),
        ({"method": "POST", "url": "/api/v1/identify"}, 422, "invalid_request"),
        (
            {"method": "POST", "url": "/api/v1/identify", "files": {"image": b"text"}},
            415,
            "unsupported_image",
        ),
        ({"method": "GET", "url": "/api/v1/products/nope"}, 404, "product_not_found"),
        ({"method": "GET", "url": "/api/v1/market/nope"}, 404, "product_not_found"),
        ({"method": "GET", "url": "/api/v1/nope"}, 404, "not_found"),
    ],
)
def test_errors_share_one_format(client, request_args, status, code):
    response = client.request(**request_args)
    assert response.status_code == status
    error = response.json()["error"]
    assert error["code"] == code and error["message"]
    assert error["request_id"] == response.headers["X-Request-Id"]


def test_analysis_of_unknown_product_and_before_the_first_analysis(client):
    identification = identify(client).json()["identification"]
    product_id = identification["product_id"]
    assert client.get(f"/api/v1/market/{product_id}").json()["error"]["code"] == "analysis_not_found"
    missing = analyze(client, {**identification, "product_id": "nope"})
    assert missing.status_code == 404


def test_recognition_failure_is_reported(client):
    response = identify(client, VERY_WIDE)
    assert (response.status_code, response.json()["error"]["code"]) == (502, "recognition_failed")


def test_unexpected_error_hides_details(client, monkeypatch):
    def crash(*_):
        raise RuntimeError("database password")

    monkeypatch.setattr(client.app.state.orchestrator, "get_product", crash)
    response = client.get("/api/v1/products/x", headers={"Origin": "http://localhost:3000"})
    assert response.status_code == 500
    assert "password" not in response.text
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_health_says_when_data_is_synthetic(client):
    health = client.get("/api/v1/health").json()
    assert (health["status"], health["synthetic_data"]) == ("ok", True)


def test_without_credentials_nothing_is_invented(tmp_path):
    with make_client(tmp_path) as client:
        health = client.get("/api/v1/health").json()
        assert health["synthetic_data"] is False
        assert health["recognition"]["state"] == "not_configured"
        assert {m["state"] for m in health["marketplaces"]} == {"not_configured"}
        assert identify(client).json()["error"]["code"] == "recognition_not_configured"
        search = client.post("/api/v1/search", data={"query": "runner"}).json()
        assert search["listings"] == []
        Base.metadata.drop_all(client.app.state.orchestrator.database.engine)
