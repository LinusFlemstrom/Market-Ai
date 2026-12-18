"""Collects listings from every marketplace and turns them into one analysis."""

import logging
import re
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta

from app.schemas.contracts import (
    AnalyzeMarketResponse,
    ComparableListing,
    DataQuality,
    MarketAnalysis,
    MatchQuality,
    ProductDetails,
    ProviderStatus,
    SalesResponse,
)
from modules.market_intelligence import statistics
from modules.market_intelligence.adapters.base import (
    ListingPage,
    MarketplaceAdapter,
    ProviderError,
    RawListing,
)
from modules.market_intelligence.cache import ListingCache, PageStore
from modules.market_intelligence.currency import CurrencyConverter
from modules.market_intelligence.item_type import is_child_size, item_types
from modules.market_intelligence.matching import match_listing
from modules.market_intelligence.normalize import condition_group, normalize_size, tokens

logger = logging.getLogger("tagr.market")

SOLD_DAYS = 120
ENOUGH_RESULTS = 8
MAX_QUERIES = 3
MAX_SEARCH_RESULTS = 120
MATCH_ORDER = {"exact": 0, "approximate": 1, "unknown": 2}

Matched = list[tuple[RawListing, MatchQuality]]


def build_queries(product: ProductDetails, search_terms: list[str]) -> list[str]:
    """From specific to broad. A broader query only runs when the previous ones found too little."""
    brand, model = tokens(product.brand), tokens(product.model)
    core = brand + [word for word in model if word not in brand]
    queries = []
    if model:
        queries.append(core)
        if len(core) > 4:
            # Sellers rarely write the full name, e.g. "Retro High OG".
            queries.append(core[:4])
    queries += [tokens(term) for term in search_terms]
    if not queries:
        queries.append(brand + tokens(product.color) + tokens(product.category))
    unique = dict.fromkeys(" ".join(dict.fromkeys(words))[:100] for words in queries)
    return [query for query in unique if len(query) >= 3][:MAX_QUERIES]


def _without_duplicates(listings: list[RawListing]) -> list[RawListing]:
    """The same seller text at the same price on one marketplace is one offer listed twice."""
    unique: dict[tuple, RawListing] = {}
    for item in listings:
        day = item.sold_at.date() if item.sold_at else None
        unique.setdefault((item.source, " ".join(tokens(item.title)), item.price, day), item)
    return list(unique.values())


class MarketService:
    def __init__(
        self,
        adapters: list[MarketplaceAdapter],
        not_configured: list[ProviderStatus],
        converter: CurrencyConverter,
        cache_seconds: int,
        *,
        sales_cache_seconds: int | None = None,
        cache_store: PageStore | None = None,
    ):
        self.adapters = adapters
        self.not_configured = not_configured
        self._converter = converter
        self._cache_seconds = cache_seconds
        self._sales_cache_seconds = cache_seconds
        if cache_seconds > 0 and sales_cache_seconds is not None:
            self._sales_cache_seconds = sales_cache_seconds
        self._cache = ListingCache(cache_store)

    def statuses(self) -> list[ProviderStatus]:
        return [ProviderStatus(name=a.name, state="ok") for a in self.adapters] + self.not_configured

    # --- fetching -----------------------------------------------------------------------------------

    def _fetch(self, adapter: MarketplaceAdapter, kind: str, query: str) -> ListingPage:
        scope = getattr(adapter, "cache_scope", "")
        sold = kind == "sold"
        page = self._cache.get_or_fetch(
            adapter.name,
            f"{scope}:{SOLD_DAYS}" if sold else scope,
            kind,
            query,
            self._sales_cache_seconds if sold else self._cache_seconds,
            lambda: adapter.search_sold(query, SOLD_DAYS) if sold else adapter.search_active(query),
        )
        if not sold:
            return page
        # A sale can age out of the reporting window while its page is still fresh.
        now = datetime.now(UTC)
        oldest = now - timedelta(days=SOLD_DAYS)
        return ListingPage(
            [item for item in page.listings if item.sold_at and oldest <= item.sold_at <= now],
            complete=page.complete,
        )

    def _fetch_broadening(self, adapter: MarketplaceAdapter, kind: str, queries: list[str]) -> ListingPage:
        found: dict[str, RawListing] = {}
        complete = True
        for query in queries:
            page = self._fetch(adapter, kind, query)
            found.update({item.listing_id: item for item in page.listings})
            complete = complete and page.complete
            if len(found) >= ENOUGH_RESULTS:
                break
        return ListingPage(list(found.values()), complete)

    @staticmethod
    def _ask_all(
        adapters: list[MarketplaceAdapter], ask: Callable[[MarketplaceAdapter], ListingPage]
    ) -> tuple[dict[str, ListingPage], list[ProviderStatus]]:
        """Asks all marketplaces at once. One that fails is reported, and the others still count."""

        def run(adapter: MarketplaceAdapter) -> tuple[ListingPage | None, ProviderStatus]:
            try:
                return ask(adapter), ProviderStatus(name=adapter.name, state="ok")
            except ProviderError as exc:
                detail = exc.detail
            except Exception:
                logger.exception("Unexpected failure in the %s adapter", adapter.name)
                detail = "Its answer could not be processed."
            return None, ProviderStatus(name=adapter.name, state="unavailable", detail=detail)

        if not adapters:
            return {}, []
        with ThreadPoolExecutor(max_workers=len(adapters)) as pool:
            results = list(pool.map(run, adapters))
        pages = {status.name: page for page, status in results if page is not None}
        return pages, [status for _, status in results]

    # --- normalizing --------------------------------------------------------------------------------

    def _convert(self, matched: Matched, currency: str) -> tuple[list[ComparableListing], int]:
        """Returns the listings in one currency, and how many had no exchange rate."""
        converted, skipped = [], 0
        for item, match in matched:
            rate = self._converter.rate(item.currency, currency)
            if rate is None:
                skipped += 1
                continue
            shipping = item.shipping_cost
            converted.append(
                ComparableListing(
                    listing_id=item.listing_id,
                    source=item.source,
                    title=item.title,
                    price=round(item.price * rate, 2),
                    currency=currency,
                    condition=item.condition,
                    size=item.size,
                    listing_type="sold" if item.sold_at else "active",
                    product_match=match,
                    url=item.url,
                    observed_at=item.observed_at,
                    sold_at=item.sold_at,
                    shipping_cost=None if shipping is None else round(shipping * rate, 2),
                    image_url=item.image_url,
                    original_price=item.price,
                    original_currency=item.currency,
                )
            )
        return converted, skipped

    @staticmethod
    def _rate_notice(skipped: int) -> list[str]:
        if not skipped:
            return []
        return [f"{skipped} listings were left out because no exchange rate was available."]

    # --- analysis -----------------------------------------------------------------------------------

    def analyze(
        self,
        product_id: str,
        product: ProductDetails,
        search_terms: list[str],
        currency: str,
        size: str | None = None,
        condition: str | None = None,
    ) -> AnalyzeMarketResponse:
        notices: list[str] = []
        queries = build_queries(product, search_terms)
        if not queries:
            notices.append("There is too little product information to search for. Add a brand or model.")

        active_pages, active_status = self._ask_all(
            self.adapters, lambda adapter: self._fetch_broadening(adapter, "active", queries)
        )
        sold_pages, sold_status = self._ask_all(
            [adapter for adapter in self.adapters if adapter.has_sold_data],
            lambda adapter: self._fetch_broadening(adapter, "sold", queries),
        )
        providers = {status.name: status for status in active_status}
        providers.update({status.name: status for status in sold_status if status.state != "ok"})

        wanted_size, wanted_condition = normalize_size(size), condition_group(condition)
        for_child = is_child_size(size, item_types(product.category))

        def match_pages(pages: dict[str, ListingPage]) -> Matched:
            matched: Matched = []
            for item in _without_duplicates([i for page in pages.values() for i in page.listings]):
                quality = match_listing(product, item.title, search_terms, item.size, for_child)
                if quality == "unknown" or item.price <= 0:
                    continue
                if wanted_size and item.size and normalize_size(item.size) != wanted_size:
                    continue
                if wanted_condition and item.condition and item.condition != wanted_condition:
                    continue
                # The seller did not state the requested size or condition, so it may be another one.
                if (wanted_size and not item.size) or (wanted_condition and not item.condition):
                    quality = "approximate"
                matched.append((item, quality))
            return matched

        matched_active, matched_sold = match_pages(active_pages), match_pages(sold_pages)
        active, skipped_active = self._convert(
            [pair for pair in matched_active if pair[0].is_asking_price], currency
        )
        sold, skipped_sold = self._convert(matched_sold, currency)
        notices += self._rate_notice(skipped_active + skipped_sold)

        # One basis for both markets, so the asking and sale figures describe the same thing.
        basis = statistics.choose_basis(active + sold)
        only_exact = basis == "exact"
        if basis in ("approximate", "exact_and_approximate"):
            notices.append("Too few exact matches were found, so the figures include similar items.")
        active_used = [i for i in active if not only_exact or i.product_match == "exact"]
        sold_used = [i for i in sold if not only_exact or i.product_match == "exact"]
        active_prices = statistics.without_outliers([i.price for i in active_used])
        sold_prices = statistics.without_outliers([i.price for i in sold_used])

        # Sell-through compares sales with supply, so it needs marketplaces that report both. Running
        # auctions are supply too, although they have no asking price.
        both = {name for name in sold_pages if name in active_pages}
        complete = all(active_pages[name].complete and sold_pages[name].complete for name in both)
        supply = sum(
            1
            for item, quality in matched_active
            if item.source in both and (not only_exact or quality == "exact")
        )
        now = datetime.now(UTC)
        demand = statistics.calculate_demand(
            [i.sold_at for i in sold_used if i.source in both and i.sold_at],
            supply if complete else None,
            only_exact,
            now,
        )

        comparables = [
            *sorted(active, key=lambda i: (MATCH_ORDER[i.product_match], i.price)),
            *sorted(sold, key=lambda i: (MATCH_ORDER[i.product_match], -i.sold_at.timestamp())),
        ]
        used = len(active_prices) + len(sold_prices)
        analysis = MarketAnalysis(
            product_id=product_id,
            currency=currency,
            market_summary=statistics.summarize(active_prices, sold_prices),
            demand=demand,
            comparables=comparables,
            price_history=statistics.price_history(sold_used),
            sources=sorted({item.source for item in comparables}),
            analysis_timestamp=now,
            size=wanted_size,
            condition=wanted_condition,
            data_quality=DataQuality(
                sample_size=used,
                exact_matches=sum(1 for i in comparables if i.product_match == "exact"),
                approximate_matches=sum(1 for i in comparables if i.product_match == "approximate"),
                active_sample_size=len(active_prices),
                sold_sample_size=len(sold_prices),
                outliers_excluded=len(active_used) + len(sold_used) - used,
                statistics_basis=basis,
            ),
        )
        return AnalyzeMarketResponse(
            analysis=analysis, providers=[*providers.values(), *self.not_configured], notices=notices
        )

    # --- discovery ----------------------------------------------------------------------------------

    def recent_sales(self, query: str, currency: str) -> SalesResponse:
        """One cached search per sales provider. The viewer matches these to each selected item."""
        query = " ".join(query.split())
        if len(query) < 3:
            return SalesResponse(sales=[], providers=[], notices=["Too little text to look up sales."])
        pages, statuses = self._ask_all(
            [adapter for adapter in self.adapters if adapter.has_sold_data],
            lambda adapter: self._fetch(adapter, "sold", query),
        )
        unique = {
            (item.source, item.listing_id): item
            for page in pages.values()
            for item in page.listings
            if item.price > 0
        }
        sales, skipped = self._convert(
            [(item, "unknown") for item in _without_duplicates(list(unique.values()))], currency
        )
        return SalesResponse(sales=sales, providers=statuses, notices=self._rate_notice(skipped))

    def search(
        self,
        query: str,
        currency: str,
        jpeg: bytes | None = None,
        size: str | None = None,
        min_price: float | None = None,
        max_price: float | None = None,
    ) -> tuple[list[ComparableListing], list[ProviderStatus], list[str]]:
        def ask(adapter: MarketplaceAdapter) -> ListingPage:
            image_search = getattr(adapter, "search_by_image", None)
            by_image = []
            if jpeg and image_search:
                page = self._cache.get_or_fetch(
                    adapter.name,
                    getattr(adapter, "cache_scope", ""),
                    "image",
                    jpeg,
                    self._cache_seconds,
                    lambda: image_search(jpeg),
                )
                by_image = page.listings
            by_text = self._fetch(adapter, "active", query).listings if len(query) >= 3 else []
            return ListingPage(list({i.listing_id: i for i in [*by_image, *by_text]}.values()))

        pages, statuses = self._ask_all(self.adapters, ask)
        # Alternate between marketplaces, so the first one does not fill the whole first screen.
        columns = [_without_duplicates(page.listings) for page in pages.values()]
        longest = max(map(len, columns), default=0)
        mixed = [column[row] for row in range(longest) for column in columns if row < len(column)]

        wanted_size = normalize_size(size)
        candidates: Matched = [
            (item, "unknown")
            for item in mixed
            if item.is_asking_price and (not wanted_size or normalize_size(item.size) == wanted_size)
        ]
        converted, skipped = self._convert(candidates, currency)
        listings = [
            item
            for item in converted
            if (min_price is None or item.price >= min_price)
            and (max_price is None or item.price <= max_price)
        ]
        return (
            listings[:MAX_SEARCH_RESULTS],
            [*statuses, *self.not_configured],
            self._rate_notice(skipped),
        )


# "max" needs a currency after the number, because "Air Max 90" is a shoe and not a price limit.
_MAX_PRICE = re.compile(
    r"\b(?:(?:under|below|less than|billigare än|upp till)\s+(\d[\d\s.,]*)(?:kr|sek|:-)?"
    r"|max\s+(\d[\d\s.,]*)(?:kr|sek|:-))(?=\s|$)",
    re.IGNORECASE,
)


def split_price_from_query(query: str) -> tuple[str, float | None]:
    """Reads "leather jacket under 1,000 kr" as "leather jacket" with a price limit of 1000."""
    match = _MAX_PRICE.search(query)
    if not match:
        return " ".join(query.split()), None
    limit = float(re.sub(r"\D", "", match.group(1) or match.group(2)))
    return " ".join((query[: match.start()] + " " + query[match.end() :]).split()), limit
