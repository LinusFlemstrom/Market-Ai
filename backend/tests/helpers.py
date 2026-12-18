"""Shared builders. All products, prices and links in the tests are made up."""

import io
from datetime import UTC, datetime, timedelta

from PIL import Image

from app.schemas.contracts import ComparableListing, ProductDetails
from modules.market_intelligence.adapters.base import ListingPage, RawListing
from modules.market_intelligence.currency import CurrencyConverter
from modules.recognition.provider import VisionResult

NOW = datetime.now(UTC)
RUNNER = ProductDetails(brand="Testmarke", model="Runner 90", color="white", category="sneakers")


def image_bytes(size=(400, 300), image_format="PNG", mode="RGB", **save_options) -> bytes:
    output = io.BytesIO()
    Image.new(mode, size, 0 if mode == "RGBA" else "white").save(output, image_format, **save_options)
    return output.getvalue()


def raw(title="Testmarke Runner 90 white", price=1000.0, *, sold_days_ago=None, listing_id=None, **fields):
    defaults = {"source": "shop", "currency": "SEK", "url": "https://example.com/1", "observed_at": NOW}
    sold_at = None if sold_days_ago is None else NOW - timedelta(days=sold_days_ago)
    return RawListing(
        listing_id=listing_id or f"{title}-{price}-{sold_days_ago}",
        title=title,
        price=price,
        sold_at=sold_at,
        **{**defaults, **fields},
    )


def comparable(price=1000.0, match="exact", sold_at=None) -> ComparableListing:
    return ComparableListing(
        listing_id=str(price), source="shop", title="t", price=price, currency="SEK", condition=None,
        size=None, listing_type="sold" if sold_at else "active", product_match=match,
        url="https://example.com/1", observed_at=NOW, sold_at=sold_at, shipping_cost=None, image_url=None,
        original_price=price, original_currency="SEK",
    )  # fmt: skip


def vision_result(**changes) -> VisionResult:
    fields = {
        "contains_fashion_item": True, "name": "Testmarke Runner 90", "brand": "Testmarke",
        "category": "sneakers", "model": "Runner 90", "color": "white", "gender": "unisex",
        "material": None, "size": None, "condition": "good", "confidence": 0.95, "candidates": [],
        "search_terms": ["Testmarke Runner 90"], "evidence": ["The tongue label reads Runner 90"],
    }  # fmt: skip
    return VisionResult(**{**fields, **changes})


class FakeMarketplace:
    def __init__(self, active=(), sold=(), name="shop", error=None, has_sold_data=True, complete=True):
        self.name, self.has_sold_data, self.error = name, has_sold_data, error
        self.active, self.sold, self.complete = list(active), list(sold), complete
        self.queries: list[tuple[str, str]] = []

    def search_active(self, query):
        return self._answer("active", query, self.active)

    def search_sold(self, query, days):
        return self._answer("sold", query, self.sold)

    def _answer(self, kind, query, listings):
        self.queries.append((kind, query))
        if self.error:
            raise self.error
        return ListingPage(listings, self.complete)


class FixedRates(CurrencyConverter):
    def _load(self):
        return {"EUR": 1.0, "SEK": 11.0}
