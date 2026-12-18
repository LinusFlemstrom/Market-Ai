"""The interface every marketplace implements, and the neutral listing format they all return."""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Protocol


class ProviderError(Exception):
    """A marketplace could not answer. `detail` is shown to the user."""

    def __init__(self, detail: str):
        super().__init__(detail)
        self.detail = detail


@dataclass(frozen=True)
class RawListing:
    listing_id: str
    source: str
    title: str
    price: float
    currency: str
    url: str
    observed_at: datetime
    condition: str | None = None  # "new", "used" or None when the seller did not say
    size: str | None = None
    shipping_cost: float | None = None
    image_url: str | None = None
    sold_at: datetime | None = None  # set only for completed sales
    # False for a running auction: its current bid says nothing about the final price.
    is_asking_price: bool = True


@dataclass(frozen=True)
class ListingPage:
    listings: list[RawListing] = field(default_factory=list)
    # False when the marketplace has more results than were fetched.
    complete: bool = True


class MarketplaceAdapter(Protocol):
    name: str
    has_sold_data: bool

    def search_active(self, query: str) -> ListingPage: ...

    def search_sold(self, query: str, days: int) -> ListingPage: ...
