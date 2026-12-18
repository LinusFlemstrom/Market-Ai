"""Adapters against simulated HTTP answers in the shape of the marketplaces' published API specs."""

import json
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from app.core.config import Settings
from modules.market_intelligence.adapters import http as adapter_http
from modules.market_intelligence.adapters.base import ProviderError
from modules.market_intelligence.adapters.ebay import EbayAdapter
from modules.market_intelligence.adapters.soldgraph import SoldgraphAdapter
from modules.market_intelligence.adapters.tradera import TraderaAdapter
from modules.market_intelligence.currency import CurrencyConverter


@pytest.fixture(autouse=True)
def no_waiting(monkeypatch):
    monkeypatch.setattr(adapter_http.time, "sleep", lambda _: None)


def tradera(handler):
    return TraderaAdapter("1234", "secret-key", 5, httpx.MockTransport(handler))


def ebay(handler):
    return EbayAdapter("client", "secret-key", "EBAY_DE", 5, httpx.MockTransport(handler))


def soldgraph(handler, patience=45):
    return SoldgraphAdapter("secret-key", "DE", "se", 5, patience, httpx.MockTransport(handler))


JOB_ID = "6f1c2a8e-3b7d-4e5f-9a10-2b3c4d5e6f70"


def soldgraph_job(status, rows=(), next_page=None):
    job = {"request_id": JOB_ID, "status": status, "credits": 0, "cached": False}
    if status == "pending":
        job["poll_url"] = f"/v1/jobs/{JOB_ID}"
    if status == "complete":
        job["result"] = {"data": list(rows), "next_page": next_page}
    if status == "failed":
        job["error"] = {"code": "upstream_failed"}
    return job


def tradera_item(item_id, item_type, **fields):
    return {
        "id": item_id,
        "shortDescription": "Testmarke Runner 90 stl 42",
        "itemType": item_type,
        "itemUrl": f"https://example.com/{item_id}",
        "isEnded": False,
        **fields,
    }


def test_tradera_active_listings():
    def handler(request):
        assert request.headers["X-App-Id"] == "1234"
        body = json.loads(request.content)
        assert body["searchWords"] == "runner 90" and body["itemStatus"] == "Active"
        items = [
            tradera_item(1, "PureBuyItNow", buyItNowPrice=900),
            tradera_item(2, "Auction", maxBid=50, nextBid=60),
            tradera_item(3, "ShopItem", buyItNowPrice=None),
            tradera_item(4, "PureBuyItNow", buyItNowPrice=700, isEnded=True),
        ]
        return httpx.Response(200, json={"totalNumberOfItems": 4, "items": items})

    page = tradera(handler).search_active("runner 90")
    assert [(i.listing_id, i.price, i.is_asking_price) for i in page.listings] == [
        ("1", 900, True),
        ("2", 50, False),
    ]
    assert page.listings[0].size == "42"
    assert page.complete


def test_tradera_reports_when_there_are_more_results():
    answer = {"totalNumberOfItems": 900, "items": [tradera_item(1, "PureBuyItNow", buyItNowPrice=900)]}
    assert not tradera(lambda _: httpx.Response(200, json=answer)).search_active("runner").complete


def test_tradera_sold_items_follow_the_cursor():
    def sold(item_id):
        return {
            "itemId": item_id, "url": f"https://example.com/{item_id}", "title": "Testmarke Runner 90",
            "soldPrice": 800, "currency": "SEK", "condition": "Used", "endDate": "2026-12-03T18:00:00+01:00",
        }  # fmt: skip

    def handler(request):
        assert request.url.params["query"] == "runner 90"
        assert request.url.params["soldFrom"]
        if "cursor" in request.url.params:
            return httpx.Response(200, json={"items": [sold(2)]})
        return httpx.Response(200, json={"items": [sold(1)], "nextCursor": "next"})

    page = tradera(handler).search_sold("runner 90", 120)
    assert [item.listing_id for item in page.listings] == ["1", "2"]
    assert page.complete
    assert page.listings[0].sold_at.isoformat() == "2026-12-03T18:00:00+01:00"
    assert page.listings[0].condition == "used"


def test_ebay_signs_in_once_and_reads_listings():
    token_calls = []

    def handler(request):
        if request.url.path.endswith("/oauth2/token"):
            token_calls.append(request)
            return httpx.Response(200, json={"access_token": "abc", "expires_in": 7200})
        assert request.headers["Authorization"] == "Bearer abc"
        assert request.headers["X-EBAY-C-MARKETPLACE-ID"] == "EBAY_DE"
        assert request.url.params["filter"] == "buyingOptions:{FIXED_PRICE}"
        item = {
            "itemId": "v1|1|0",
            "title": "Testmarke Runner 90 EU 43",
            "price": {"value": "89.90", "currency": "EUR"},
            "condition": "Neu",
            "itemWebUrl": "https://example.com/1",
            "shippingOptions": [{"shippingCost": {"value": "5.00", "currency": "EUR"}}],
        }
        no_price = {"itemId": "v1|2|0", "title": "x", "itemWebUrl": "https://example.com/2"}
        return httpx.Response(200, json={"total": 2, "itemSummaries": [item, no_price]})

    adapter = ebay(handler)
    listing = adapter.search_active("runner").listings[0]
    assert adapter.search_by_image(b"jpeg").listings[0].listing_id == "v1|1|0"
    assert (listing.price, listing.currency, listing.shipping_cost) == (89.9, "EUR", 5)
    assert (listing.condition, listing.size) == ("new", "43")
    assert len(token_calls) == 1


def test_soldgraph_waits_for_the_search_and_reads_vinted_listings():
    seen = []

    def handler(request):
        seen.append(request)
        assert request.headers["Authorization"] == "Bearer secret-key"
        if request.url.path == "/v1/vinted/listings":
            assert dict(request.url.params) == {"q": "runner 90", "country": "se"}
            assert request.headers["Idempotency-Key"]
            return httpx.Response(202, json=soldgraph_job("pending"))
        assert request.url.path == f"/v1/jobs/{JOB_ID}"
        assert request.url.params["wait"] == "10"
        price = {"amount": 450, "currency": "SEK"}
        rows = [
            {
                "id": "1",
                "title": "Runner 90 sneakers",
                "brand": "Testmarke",
                "size": "42 / US 9",
                "condition": "very_good",
                "displayed_price": price,
                "link": "https://example.com/1",
            },
            {
                "id": "2",
                "title": "Testmarke Runner 90",
                "brand": "Testmarke",
                "size": None,
                "condition": "new_with_tags",
                "displayed_price": price,
                "link": "https://example.com/2",
            },
            {"id": "3", "title": "No price", "displayed_price": None, "link": "https://example.com/3"},
        ]
        return httpx.Response(200, json=soldgraph_job("complete", rows))

    page = soldgraph(handler).search_active("runner 90")
    assert [(i.source, i.title, i.condition, i.size) for i in page.listings] == [
        ("vinted", "Testmarke Runner 90 sneakers", "used", "42"),
        ("vinted", "Testmarke Runner 90", "new", None),
    ]
    assert (page.listings[0].price, page.listings[0].currency, page.listings[0].sold_at) == (450, "SEK", None)
    assert page.complete and len(seen) == 2


def test_soldgraph_sales_leave_out_best_offers_and_old_or_undated_sales():
    today = datetime.now(UTC).date()

    def sale(sale_id, days_ago, **fields):
        row = {
            "id": sale_id,
            "title": "Testmarke Runner 90 Gr. 43",
            "link": f"https://example.com/{sale_id}",
            "displayed_price": {"amount": 80.5, "currency": "EUR"},
            "displayed_shipping": {"amount": 0, "currency": "EUR"},
            "sold_date": None if days_ago is None else (today - timedelta(days=days_ago)).isoformat(),
            "best_offer_accepted": False,
            "condition": "Gebraucht",
        }
        return {**row, **fields}

    def handler(request):
        assert request.url.path == "/v1/ebay/sold"
        assert dict(request.url.params) == {"q": "runner", "country": "de", "count": "200"}
        rows = [
            sale("1", 3),
            sale("2", 3, best_offer_accepted=True),
            sale("3", None),
            sale("4", 200),
            sale("5", 3, displayed_price=None, displayed_price_range={"low": 50, "high": 90}),
        ]
        return httpx.Response(200, json=soldgraph_job("complete", rows, next_page=2))

    page = soldgraph(handler).search_sold("runner", 120)
    assert [i.listing_id for i in page.listings] == ["1"]
    sold = page.listings[0]
    assert (sold.source, sold.price, sold.currency, sold.shipping_cost) == ("ebay", 80.5, "EUR", 0)
    assert (sold.condition, sold.size, sold.sold_at.date()) == ("used", "43", today - timedelta(days=3))
    assert not page.complete


def test_soldgraph_asks_for_no_sales_from_abroad_unless_a_country_is_chosen():
    def handler(request):
        raise AssertionError("This search would cost a request.")

    assert Settings(_env_file=None).soldgraph_ebay_country == ""
    swedish = SoldgraphAdapter("secret-key", "", "se", 5, transport=httpx.MockTransport(handler))
    assert not swedish.has_sold_data
    assert swedish.search_sold("runner", 120).listings == []
    assert soldgraph(handler).has_sold_data


def test_soldgraph_failed_or_slow_searches_become_provider_errors():
    with pytest.raises(ProviderError, match="could not search"):
        soldgraph(lambda _: httpx.Response(200, json=soldgraph_job("failed"))).search_active("runner")
    with pytest.raises(ProviderError, match="too long"):
        soldgraph(lambda _: httpx.Response(202, json=soldgraph_job("pending")), patience=0).search_sold(
            "runner", 120
        )


def test_soldgraph_retries_a_search_with_the_same_idempotency_key():
    keys = []
    answers = iter([httpx.Response(503), httpx.Response(200, json=soldgraph_job("complete"))])

    def handler(request):
        keys.append(request.headers["Idempotency-Key"])
        return next(answers)

    assert soldgraph(handler).search_active("runner").listings == []
    assert len(keys) == 2 and keys[0] == keys[1]


@pytest.mark.parametrize(
    ("status", "message", "calls"),
    [(401, "credentials", 1), (429, "limit", 1), (503, "error", 2), (400, "error", 1)],
)
def test_failures_become_safe_messages(status, message, calls):
    seen = []

    def handler(request):
        seen.append(request)
        return httpx.Response(status, text="secret-key")

    with pytest.raises(ProviderError) as failure:
        tradera(handler).search_active("runner")
    assert message in failure.value.detail
    assert "secret-key" not in failure.value.detail
    assert len(seen) == calls


def test_a_temporary_failure_is_retried():
    answers = iter([httpx.Response(503), httpx.Response(200, json={"totalNumberOfItems": 0, "items": []})])
    assert tradera(lambda _: next(answers)).search_active("runner").listings == []


def test_timeout_becomes_a_provider_error():
    def handler(request):
        raise httpx.ReadTimeout("slow", request=request)

    with pytest.raises(ProviderError, match="did not answer"):
        tradera(handler).search_active("runner")


def test_exchange_rates():
    answer = {"base": "EUR", "rates": {"SEK": 11.0, "USD": 1.1}}
    converter = CurrencyConverter(transport=httpx.MockTransport(lambda _: httpx.Response(200, json=answer)))
    assert converter.rate("SEK", "SEK") == 1
    assert converter.rate("USD", "SEK") == pytest.approx(10)
    assert converter.rate("XYZ", "SEK") is None


def test_no_exchange_rates_when_the_service_is_down():
    converter = CurrencyConverter(transport=httpx.MockTransport(lambda _: httpx.Response(500)))
    assert converter.rate("USD", "SEK") is None
