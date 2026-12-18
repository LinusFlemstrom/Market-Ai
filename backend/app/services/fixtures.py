"""SYNTHETIC data for interface work and end-to-end tests. Only used when APP_ENV=fixtures.

Nothing here is market data. The source is named "synthetic", every link goes to example.com, and
/health reports synthetic_data=true so the interface shows a warning on every page.
"""

from collections.abc import Sequence
from datetime import UTC, datetime, timedelta

from app.core.errors import AppError
from modules.market_intelligence.adapters.base import ListingPage, RawListing
from modules.market_intelligence.normalize import tokens
from modules.recognition.provider import VisionCandidate, VisionResult

SAMPLE_TITLE = "Testmarke Sample Runner 90 white"


class FixtureVisionProvider:
    """Chooses the outcome from the photo's shape, so each state of the interface can be reached:
    wide = identified, tall = uncertain, square = nothing found, very wide = service failure.
    A second photo settles an uncertain one, as a photo of the label would."""

    name = "synthetic"

    def identify(self, photos: Sequence[bytes]) -> VisionResult:
        import io

        from PIL import Image

        with Image.open(io.BytesIO(photos[0])) as image:
            ratio = image.width / image.height
        if ratio > 3:
            raise AppError(502, "recognition_failed", "Image recognition failed. Try again in a moment.")
        if 0.95 < ratio < 1.05:
            return VisionResult(
                contains_fashion_item=False, name=None, brand=None, category=None, model=None, color=None,
                gender=None, material=None, size=None, condition="unknown", confidence=0, candidates=[],
                search_terms=[], evidence=[],
            )  # fmt: skip
        certain = ratio > 1 or len(photos) > 1
        return VisionResult(
            contains_fashion_item=True,
            name="Testmarke Sample Runner 90",
            brand="Testmarke",
            category="sneakers",
            model="Sample Runner 90",
            color="white",
            gender="unisex",
            material="leather",
            size=None,
            condition="good",
            confidence=0.93 if certain else 0.55,
            candidates=[]
            if certain
            else [
                VisionCandidate(name="Testmarke Sample Runner 95", brand="Testmarke", confidence=0.3),
                VisionCandidate(name="Otherbrand Court", brand="Otherbrand", confidence=0.1),
            ],
            search_terms=["Testmarke Sample Runner 90 white"],
            evidence=["Synthetic clue: the label reads Sample Runner 90"]
            if certain
            else ["Synthetic clue: the sole looks like a Sample Runner"],
        )


class FixtureMarketplace:
    name = "synthetic"
    has_sold_data = True

    def search_active(self, query: str) -> ListingPage:
        if "nothing" in tokens(query):
            return ListingPage()
        now = datetime.now(UTC)
        asking = [890, 950, 1050, 1100, 1190, 1250, 1290, 1400, 1490, 1650, 1890, 2400, 19900]
        return ListingPage(
            [
                RawListing(
                    listing_id=f"synthetic-active-{index}",
                    source=self.name,
                    title=f"{SAMPLE_TITLE} size {40 + index % 5}"
                    if index % 4 != 1
                    else "Testmarke Runner 90 grey",
                    price=float(price),
                    currency="SEK",
                    url=f"https://example.com/listing/{index}",
                    observed_at=now,
                    condition="new" if index % 5 == 0 else "used",
                    size=str(40 + index % 5),
                    shipping_cost=69.0 if index % 2 else None,
                )
                for index, price in enumerate(asking)
            ]
        )

    def search_sold(self, query: str, days: int) -> ListingPage:
        if "nothing" in tokens(query):
            return ListingPage()
        now = datetime.now(UTC)
        prices = [
            980,
            1010,
            940,
            1080,
            1120,
            1060,
            1150,
            1090,
            1180,
            1210,
            1140,
            1260,
            1230,
            1190,
            1280,
            1310,
        ]
        return ListingPage(
            [
                RawListing(
                    listing_id=f"synthetic-sold-{index}",
                    source=self.name,
                    title=f"{SAMPLE_TITLE} size {40 + index % 5}",
                    price=float(price),
                    currency="SEK",
                    url=f"https://example.com/sold/{index}",
                    observed_at=now,
                    condition="used",
                    size=str(40 + index % 5),
                    sold_at=now - timedelta(days=112 - index * 7),
                )
                for index, price in enumerate(prices)
            ]
        )
