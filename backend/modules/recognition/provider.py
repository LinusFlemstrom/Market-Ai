"""The interface a vision provider implements. Nothing outside a provider knows which one is used."""

from collections.abc import Sequence
from typing import Literal, Protocol

from pydantic import BaseModel, Field


class VisionCandidate(BaseModel):
    name: str
    brand: str | None
    confidence: float


class VisionResult(BaseModel):
    """What a vision model reports about the photos of one item, before TAGR's own rules are applied."""

    contains_fashion_item: bool
    name: str | None = Field(description="Full product name, or null if the exact product is not known")
    brand: str | None
    category: str | None = Field(description="Short lowercase category, e.g. sneakers, hoodie, jacket, bag")
    model: str | None = Field(description="Model name without the brand, or null if not known")
    color: str | None = Field(description="Official colourway if known, otherwise the plain colours")
    gender: Literal["men", "women", "unisex", "kids"] | None
    material: str | None
    size: str | None = Field(description="Only when a size is readable in the photo")
    condition: Literal["new", "like_new", "good", "fair", "poor", "unknown"]
    confidence: float = Field(description="0 to 1: how likely brand and model are both correct")
    candidates: list[VisionCandidate] = Field(description="Other plausible products, most likely first")
    search_terms: list[str] = Field(description="Up to 4 marketplace searches, most specific first")
    evidence: list[str] = Field(
        description="Up to 4 short observations of what is visible that supports the brand and model"
    )


class VisionProvider(Protocol):
    name: str

    def identify(self, photos: Sequence[bytes]) -> VisionResult:
        """`photos` are JPEGs of one item, the whole item first and close-ups after it."""
        ...
