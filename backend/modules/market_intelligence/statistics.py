"""Price and demand calculations. Pure functions: the same listings always give the same figures."""

import math
from collections import defaultdict
from datetime import datetime, timedelta
from statistics import mean, median, quantiles

from app.schemas.contracts import ComparableListing, Demand, MarketSummary, PricePoint, StatisticsBasis

MIN_FOR_OUTLIERS = 8
MIN_EXACT = 3

DEMAND_DAYS = 90
MIN_SALES_FOR_DEMAND = 5
MIN_SALES_FOR_TREND = 10
TREND_CHANGE = 0.2


def choose_basis(listings: list[ComparableListing]) -> StatisticsBasis:
    """Only exact matches when there are enough of them. Otherwise the name says what was mixed in."""
    if not listings:
        return "none"
    exact = sum(1 for item in listings if item.product_match == "exact")
    if exact >= MIN_EXACT or exact == len(listings):
        return "exact"
    return "exact_and_approximate" if exact else "approximate"


def without_outliers(prices: list[float]) -> list[float]:
    """Tukey's rule on log prices, so one 1 kr or 99 999 kr listing does not decide the range."""
    if len(prices) < MIN_FOR_OUTLIERS:
        return prices
    logs = [math.log(price) for price in prices]
    q1, _, q3 = quantiles(logs, n=4, method="inclusive")
    # A minimum width: when most prices are identical, the quartiles alone would drop normal ones.
    margin = 1.5 * max(q3 - q1, 0.2)
    return [price for price, log in zip(prices, logs, strict=True) if q1 - margin <= log <= q3 + margin]


def summarize(active: list[float], sold: list[float]) -> MarketSummary:
    """Asking prices and sale prices come in separately and are never combined."""
    return MarketSummary(
        lowest_listing=min(active, default=None),
        highest_listing=max(active, default=None),
        average_listing=round(mean(active), 2) if active else None,
        median_listing=round(median(active), 2) if active else None,
        median_sold_price=round(median(sold), 2) if sold else None,
    )


def price_history(sold: list[ComparableListing]) -> list[PricePoint]:
    """Median sale price per calendar month."""
    months: dict[str, list[float]] = defaultdict(list)
    for item in sold:
        if item.sold_at:
            months[item.sold_at.strftime("%Y-%m")].append(item.price)
    return [
        PricePoint(date=month, median_sold_price=round(median(prices), 2), sample_size=len(prices))
        for month, prices in sorted(months.items())
    ]


def calculate_demand(
    sold_dates: list[datetime], active_count: int | None, only_exact: bool, now: datetime
) -> Demand:
    """Demand from completed sales in the last 90 days.

    `active_count` covers the same marketplaces as the sales, auctions included. It is None when a
    marketplace had more results than were fetched, because the ratio would then be wrong.
    """
    recent = [date for date in sold_dates if date >= now - timedelta(days=DEMAND_DAYS)]
    if len(recent) < MIN_SALES_FOR_DEMAND:
        return Demand()

    middle = now - timedelta(days=DEMAND_DAYS / 2)
    later = sum(1 for date in recent if date >= middle)
    earlier = len(recent) - later
    trend = "unknown"
    if len(recent) >= MIN_SALES_FOR_TREND:
        change = (later - earlier) / max(earlier, 1)
        if change >= TREND_CHANGE:
            trend = "increasing"
        else:
            trend = "decreasing" if change <= -TREND_CHANGE else "stable"

    rate, level = None, "unknown"
    if active_count is not None:
        rate = len(recent) / (len(recent) + active_count)
        level = "high" if rate >= 0.6 else "moderate" if rate >= 0.3 else "low"
    confidence = "high" if len(recent) >= 30 else "medium" if len(recent) >= 15 else "low"
    return Demand(
        score=None if rate is None else round(rate * 100),
        level=level,
        sell_through_rate=None if rate is None else round(rate, 3),
        sales_velocity=round(len(recent) / (DEMAND_DAYS / 7), 2),
        trend=trend,
        confidence=confidence if only_exact else "low",
    )
