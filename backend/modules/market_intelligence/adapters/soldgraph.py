"""Soldgraph API: Vinted listings for sale and, if a country is chosen, eBay completed sales.

Soldgraph (https://soldgraph.com) collects result pages from the marketplaces. It is a third party, not
affiliated with eBay or Vinted. Every finished search costs one request from the account's allowance
(100 a month on the free plan), so each question is one search and the adapter never fetches a second page.

- Completed sales come from one eBay country site. eBay has no Swedish site, so without a country there are
  no sales: prices from abroad say little about what an item sells for in Sweden. A sale that closed on an
  accepted Best Offer is left out: eBay hides the amount, and the row shows the asking price instead.
- Listings for sale come from one Vinted site. The price is the seller's asking price, before Vinted's
  buyer protection fee and shipping. Vinted keeps the brand out of many titles, so it is put in front.
"""

import time
import uuid
from datetime import UTC, datetime, timedelta

import httpx

from modules.market_intelligence.adapters.base import ListingPage, ProviderError, RawListing
from modules.market_intelligence.adapters.http import request_json
from modules.market_intelligence.normalize import condition_group, normalize_size, size_from_title

API_URL = "https://api.soldgraph.com"
LABEL = "Soldgraph"
# Seconds Soldgraph may hold a status request open while a search runs.
POLL_WAIT_SECONDS = 10
VINTED_CONDITIONS = {
    "new_with_tags": "new",
    "new_without_tags": "new",
    "very_good": "used",
    "good": "used",
    "satisfactory": "used",
}


def _money(value: object, *, allow_zero: bool = False) -> tuple[float, str] | None:
    if not isinstance(value, dict):
        return None
    amount, currency = value.get("amount"), value.get("currency")
    if isinstance(amount, bool) or not isinstance(amount, int | float):
        return None
    if amount < 0 or (amount == 0 and not allow_zero):
        return None
    if not isinstance(currency, str) or len(currency) != 3:
        return None
    return float(amount), currency.upper()


def _sold_date(value: object) -> datetime | None:
    try:
        return datetime.strptime(str(value), "%Y-%m-%d").replace(tzinfo=UTC)
    except ValueError:
        return None


def _vinted_size(size: object) -> str | None:
    """Vinted writes sizes like "M / US 8-10". The first part is the one the seller picked."""
    if not isinstance(size, str):
        return None
    return normalize_size(size.split("/")[0])


class SoldgraphAdapter:
    name = "soldgraph"

    def __init__(
        self,
        api_key: str,
        ebay_country: str,
        vinted_country: str,
        timeout: float,
        patience: float = 45,
        transport: httpx.BaseTransport | None = None,
    ):
        self._client = httpx.Client(
            timeout=timeout + POLL_WAIT_SECONDS,
            transport=transport,
            headers={"Authorization": f"Bearer {api_key}", "Accept": "application/json"},
        )
        self._ebay_country = ebay_country.lower()
        self.has_sold_data = bool(self._ebay_country)
        self._vinted_country = vinted_country.lower()
        self.cache_scope = f"{self._ebay_country}:{self._vinted_country}"
        self._patience = patience

    def _search(self, endpoint: str, params: dict) -> dict:
        """Starts one search and waits for its result. A retry sends the same key, so it is charged once."""
        job = request_json(
            self._client,
            LABEL,
            "GET",
            f"{API_URL}/v1/{endpoint}",
            params=params,
            headers={"Idempotency-Key": uuid.uuid4().hex},
        )
        deadline = time.monotonic() + self._patience
        while job.get("status") == "pending":
            if time.monotonic() >= deadline:
                raise ProviderError(f"{LABEL} took too long to answer.")
            try:
                job_id = uuid.UUID(str(job.get("request_id")))
            except ValueError as exc:
                raise ProviderError(f"{LABEL} sent an answer TAGR could not read.") from exc
            job = request_json(
                self._client,
                LABEL,
                "GET",
                f"{API_URL}/v1/jobs/{job_id}",
                params={"wait": POLL_WAIT_SECONDS},
            )
        result = job.get("result")
        if job.get("status") != "complete" or not isinstance(result, dict):
            raise ProviderError(f"{LABEL} could not search the marketplace this time.")
        return result

    def search_active(self, query: str) -> ListingPage:
        result = self._search("vinted/listings", {"q": query, "country": self._vinted_country})
        now = datetime.now(UTC)
        listings = []
        for row in result.get("data") or []:
            price = _money(row.get("displayed_price"))
            title = (row.get("title") or "").strip()
            if not price or not title or not row.get("link") or not row.get("id"):
                continue
            brand = (row.get("brand") or "").strip()
            if brand and brand.lower() not in title.lower():
                title = f"{brand} {title}"
            listings.append(
                RawListing(
                    listing_id=str(row["id"]),
                    source="vinted",
                    title=title,
                    price=price[0],
                    currency=price[1],
                    url=row["link"],
                    observed_at=now,
                    condition=VINTED_CONDITIONS.get(row.get("condition") or ""),
                    size=_vinted_size(row.get("size")) or size_from_title(title),
                    image_url=row.get("image"),
                )
            )
        return ListingPage(listings, complete=result.get("next_page") is None)

    def search_sold(self, query: str, days: int) -> ListingPage:
        if not self.has_sold_data:
            return ListingPage(complete=False)
        result = self._search("ebay/sold", {"q": query, "country": self._ebay_country, "count": 200})
        now = datetime.now(UTC)
        oldest = now - timedelta(days=days)
        listings = []
        for row in result.get("data") or []:
            price = _money(row.get("displayed_price"))
            sold_at = _sold_date(row.get("sold_date"))
            title = (row.get("title") or "").strip()
            if row.get("best_offer_accepted") or not price or not sold_at or sold_at < oldest:
                continue
            if not title or not row.get("link") or not row.get("id"):
                continue
            shipping = _money(row.get("displayed_shipping"), allow_zero=True)
            listings.append(
                RawListing(
                    listing_id=str(row["id"]),
                    source="ebay",
                    title=title,
                    price=price[0],
                    currency=price[1],
                    url=row["link"],
                    observed_at=now,
                    condition=condition_group(row.get("condition")),
                    size=size_from_title(title),
                    shipping_cost=shipping[0] if shipping and shipping[1] == price[1] else None,
                    image_url=row.get("image"),
                    sold_at=sold_at,
                )
            )
        return ListingPage(listings, complete=result.get("next_page") is None)
