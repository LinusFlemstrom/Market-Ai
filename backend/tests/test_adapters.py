"""Adapters against simulated HTTP answers in the shape of the marketplaces' published API specs."""

import json

import httpx
import pytest

from modules.market_intelligence.adapters import http as adapter_http
from modules.market_intelligence.adapters.base import ProviderError
from modules.market_intelligence.adapters.ebay import EbayAdapter
from modules.market_intelligence.adapters.tradera import TraderaAdapter
from modules.market_intelligence.currency import CurrencyConverter


@pytest.fixture(autouse=True)
def no_waiting(monkeypatch):
    monkeypatch.setattr(adapter_http.time, "sleep", lambda _: None)


def tradera(handler):
    return TraderaAdapter("1234", "secret-key", 5, httpx.MockTransport(handler))


def ebay(handler):
    return EbayAdapter("client", "secret-key", "EBAY_DE", 5, httpx.MockTransport(handler))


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
