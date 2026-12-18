"""Pydantic mirror of shared/contracts/*.ts. Change both together, and update shared/examples/."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid")


Condition = Literal["new", "like_new", "good", "fair", "poor", "unknown"]
IdentificationStatus = Literal["identified", "ambiguous", "unidentified"]
ListingType = Literal["active", "sold"]
MatchQuality = Literal["exact", "approximate", "unknown"]
ConditionGroup = Literal["new", "used"]
StatisticsBasis = Literal["exact", "exact_and_approximate", "approximate", "none"]
ProviderState = Literal["ok", "not_configured", "unavailable"]


class ProductAttributes(Contract):
    size: str | None = None
    material: str | None = None
    condition: Condition = "unknown"


class ProductDetails(Contract):
    name: str | None = Field(default=None, max_length=200)
    brand: str | None = Field(default=None, max_length=100)
    category: str | None = Field(default=None, max_length=100)
    model: str | None = Field(default=None, max_length=200)
    color: str | None = Field(default=None, max_length=100)
    gender: str | None = Field(default=None, max_length=50)


class IdentificationCandidate(Contract):
    name: str
    brand: str | None
    confidence: float = Field(ge=0, le=1)


class ProductIdentification(Contract):
    product_id: str
    identification_status: IdentificationStatus
    product: ProductDetails
    confidence: float | None = Field(ge=0, le=1)
    attributes: ProductAttributes
    identification_candidates: list[IdentificationCandidate]
    search_terms: list[str]
    evidence: list[str] = []


class ComparableListing(Contract):
    listing_id: str
    source: str
    title: str
    price: float
    currency: str
    condition: str | None
    size: str | None
    listing_type: ListingType
    product_match: MatchQuality
    url: str
    observed_at: datetime
    sold_at: datetime | None
    shipping_cost: float | None
    image_url: str | None
    original_price: float
    original_currency: str


class MarketSummary(Contract):
    lowest_listing: float | None = None
    highest_listing: float | None = None
    average_listing: float | None = None
    median_listing: float | None = None
    median_sold_price: float | None = None


class Demand(Contract):
    score: int | None = None
    level: Literal["low", "moderate", "high", "unknown"] = "unknown"
    sell_through_rate: float | None = None
    sales_velocity: float | None = None
    trend: Literal["increasing", "stable", "decreasing", "unknown"] = "unknown"
    confidence: Literal["high", "medium", "low", "insufficient_data"] = "insufficient_data"


class PricePoint(Contract):
    date: str
    median_sold_price: float
    sample_size: int


class DataQuality(Contract):
    sample_size: int
    exact_matches: int
    approximate_matches: int
    active_sample_size: int
    sold_sample_size: int
    outliers_excluded: int
    statistics_basis: StatisticsBasis


class MarketAnalysis(Contract):
    product_id: str
    currency: str
    market_summary: MarketSummary
    demand: Demand
    comparables: list[ComparableListing]
    price_history: list[PricePoint]
    sources: list[str]
    analysis_timestamp: datetime
    size: str | None = None
    condition: ConditionGroup | None = None
    data_quality: DataQuality


class ProviderStatus(Contract):
    name: str
    state: ProviderState
    detail: str | None = None


class IdentifyResponse(Contract):
    identification: ProductIdentification


class AnalyzeMarketRequest(Contract):
    product_id: str
    product: ProductDetails
    currency: str = Field(default="SEK", pattern=r"^[A-Z]{3}$")
    size: str | None = Field(default=None, max_length=20)
    condition: ConditionGroup | None = None


class AnalyzeMarketResponse(Contract):
    analysis: MarketAnalysis
    providers: list[ProviderStatus]
    notices: list[str]


class SalesRequest(Contract):
    query: str = Field(min_length=3, max_length=100, pattern=r"\S")
    currency: str = Field(default="SEK", pattern=r"^[A-Z]{3}$")


class SalesResponse(Contract):
    sales: list[ComparableListing]
    providers: list[ProviderStatus]
    notices: list[str]


class SearchResponse(Contract):
    query: str
    currency: str
    identification: ProductIdentification | None
    listings: list[ComparableListing]
    providers: list[ProviderStatus]
    notices: list[str]


class ProductResponse(Contract):
    identification: ProductIdentification
    image_url: str | None
    photo_count: int
    created_at: datetime


class HealthResponse(Contract):
    status: Literal["ok", "degraded"]
    service: str
    version: str
    database: Literal["ok", "unavailable"]
    recognition: ProviderStatus
    marketplaces: list[ProviderStatus]
    synthetic_data: bool
