"""eBay Browse API: active fixed-price listings, by text or by image.

Completed sales need eBay's Marketplace Insights API, which is only open to approved developers, so this
adapter reports that it has no sold data.
"""

import base64
import threading
import time
from datetime import UTC, datetime

import httpx

from modules.market_intelligence.adapters.base import ListingPage, RawListing
from modules.market_intelligence.adapters.http import request_json
from modules.market_intelligence.normalize import condition_group, size_from_title

TOKEN_URL = "https://api.ebay.com/identity/v1/oauth2/token"
BROWSE_URL = "https://api.ebay.com/buy/browse/v1/item_summary"
SCOPE = "https://api.ebay.com/oauth/api_scope"
FILTER = "buyingOptions:{FIXED_PRICE}"


class EbayAdapter:
    name = "ebay"
    has_sold_data = False

    def __init__(
        self,
        client_id: str,
        client_secret: str,
        marketplace_id: str,
        timeout: float,
        transport: httpx.BaseTransport | None = None,
    ):
        self._credentials = (client_id, client_secret)
        self.cache_scope = marketplace_id
        self._client = httpx.Client(
            timeout=timeout, transport=transport, headers={"X-EBAY-C-MARKETPLACE-ID": marketplace_id}
        )
        self._token = ""
        self._token_expires: float | None = None
        self._lock = threading.Lock()

    def _authorization(self) -> dict[str, str]:
        with self._lock:
            if self._token_expires is None or time.monotonic() >= self._token_expires:
                data = request_json(
                    self._client,
                    "eBay",
                    "POST",
                    TOKEN_URL,
                    auth=self._credentials,
                    data={"grant_type": "client_credentials", "scope": SCOPE},
                )
                self._token = data["access_token"]
                self._token_expires = time.monotonic() + int(data.get("expires_in", 7200)) - 120
            return {"Authorization": f"Bearer {self._token}"}

    def search_active(self, query: str) -> ListingPage:
        data = request_json(
            self._client,
            "eBay",
            "GET",
            f"{BROWSE_URL}/search",
            headers=self._authorization(),
            params={"q": query, "limit": 200, "filter": FILTER},
        )
        return self._page(data)

    def search_by_image(self, jpeg: bytes) -> ListingPage:
        data = request_json(
            self._client,
            "eBay",
            "POST",
            f"{BROWSE_URL}/search_by_image",
            headers=self._authorization(),
            params={"limit": 50, "filter": FILTER},
            json={"image": base64.b64encode(jpeg).decode()},
        )
        return self._page(data)

    def search_sold(self, query: str, days: int) -> ListingPage:
        return ListingPage(complete=False)

    def _page(self, data: dict) -> ListingPage:
        now = datetime.now(UTC)
        items = data.get("itemSummaries") or []
        listings = []
        for item in items:
            price = item.get("price") or {}
            if not price.get("value") or not item.get("itemWebUrl"):
                continue
            options = item.get("shippingOptions") or [{}]
            shipping = options[0].get("shippingCost") or {}
            known_shipping = shipping.get("value") and shipping.get("currency") == price["currency"]
            listings.append(
                RawListing(
                    listing_id=item["itemId"],
                    source=self.name,
                    title=item.get("title") or "",
                    price=float(price["value"]),
                    currency=price["currency"],
                    url=item["itemWebUrl"],
                    observed_at=now,
                    condition=condition_group(item.get("condition")),
                    size=size_from_title(item.get("title") or ""),
                    shipping_cost=float(shipping["value"]) if known_shipping else None,
                    image_url=(item.get("image") or {}).get("imageUrl"),
                )
            )
        return ListingPage(listings, complete=(data.get("total") or 0) <= len(items))
