"""Tradera REST API v4: active listings and completed sales.

Licence terms for sold prices (https://api.tradera.com/licenses/api#price-data) that the app relies on:
link every sold item, credit Tradera, and drop sales the API no longer returns.
"""

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

import httpx

from modules.market_intelligence.adapters.base import ListingPage, RawListing
from modules.market_intelligence.adapters.http import request_json
from modules.market_intelligence.normalize import condition_group, size_from_title

BASE_URL = "https://api.tradera.com/v4"
SWEDEN = ZoneInfo("Europe/Stockholm")
MAX_SOLD_DAYS = 120
MAX_SOLD_PAGES = 3


def _swedish_time(value: str) -> datetime:
    parsed = datetime.fromisoformat(value)
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=SWEDEN)


def _attribute_size(item: dict) -> str | None:
    terms = (item.get("attributeValues") or {}).get("termAttributeValues") or []
    for term in terms:
        name = (term.get("name") or "").lower()
        if ("size" in name or "storlek" in name) and term.get("values"):
            return str(term["values"][0])
    return None


class TraderaAdapter:
    name = "tradera"
    has_sold_data = True

    def __init__(
        self, app_id: str, app_key: str, timeout: float, transport: httpx.BaseTransport | None = None
    ):
        self._client = httpx.Client(
            timeout=timeout,
            transport=transport,
            headers={"X-App-Id": app_id, "X-App-Key": app_key, "Accept": "application/json"},
        )

    def search_active(self, query: str) -> ListingPage:
        data = request_json(
            self._client,
            "Tradera",
            "POST",
            f"{BASE_URL}/search/advanced",
            json={
                "searchWords": query,
                "categoryId": 0,
                "mode": "And",
                "itemStatus": "Active",
                "itemType": "All",
                "itemsPerPage": 240,
                "pageNumber": 1,
            },
        )
        now = datetime.now(UTC)
        listings = []
        for item in data.get("items") or []:
            if item.get("isEnded") or not item.get("itemUrl"):
                continue
            fixed_price = item.get("itemType") in ("PureBuyItNow", "ShopItem")
            price = item.get("buyItNowPrice") if fixed_price else item.get("maxBid") or item.get("nextBid")
            if not price:
                continue
            title = item.get("shortDescription") or ""
            listings.append(
                RawListing(
                    listing_id=str(item["id"]),
                    source=self.name,
                    title=title,
                    price=float(price),
                    currency="SEK",
                    url=item["itemUrl"],
                    observed_at=now,
                    size=_attribute_size(item) or size_from_title(title),
                    image_url=item.get("thumbnailLink"),
                    is_asking_price=fixed_price,
                )
            )
        total = data.get("totalNumberOfItems") or 0
        return ListingPage(listings, complete=total <= len(data.get("items") or []))

    def search_sold(self, query: str, days: int) -> ListingPage:
        if not 3 <= len(query) <= 100:
            return ListingPage(complete=False)
        now = datetime.now(UTC)
        # An hour inside the API's limit, so a daylight saving change cannot push the period over it.
        start = now - timedelta(days=min(days, MAX_SOLD_DAYS)) + timedelta(hours=1)
        params = {"query": query, "soldFrom": start.isoformat(timespec="seconds")}
        listings: list[RawListing] = []
        for _ in range(MAX_SOLD_PAGES):
            data = request_json(
                self._client, "Tradera", "GET", f"{BASE_URL}/pricing/sold-items", params=params
            )
            for item in data.get("items") or []:
                listings.append(
                    RawListing(
                        listing_id=str(item["itemId"]),
                        source=self.name,
                        title=item["title"],
                        price=float(item["soldPrice"]),
                        currency=item.get("currency") or "SEK",
                        url=item["url"],
                        observed_at=now,
                        condition=condition_group(item.get("condition")),
                        size=size_from_title(item["title"]),
                        image_url=item.get("thumbnailUrl"),
                        sold_at=_swedish_time(item["endDate"]),
                    )
                )
            cursor = data.get("nextCursor")
            if not cursor:
                return ListingPage(listings)
            params = {**params, "cursor": cursor}
        return ListingPage(listings, complete=False)
