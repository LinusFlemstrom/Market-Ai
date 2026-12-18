"""Connects recognition, market intelligence and storage. The modules never call each other."""

import logging
import uuid
from datetime import UTC
from pathlib import Path

from app.core.config import Settings
from app.core.errors import AppError
from app.models.tables import Product
from app.schemas.contracts import (
    AnalyzeMarketRequest,
    AnalyzeMarketResponse,
    ProductIdentification,
    ProductResponse,
    ProviderStatus,
    SearchResponse,
)
from app.services.database import Database
from modules.market_intelligence.service import MarketService, split_price_from_query
from modules.recognition.images import PreparedImage, prepare_image
from modules.recognition.service import RecognitionService

logger = logging.getLogger("tagr")

MAX_PHOTOS = 3


class Orchestrator:
    def __init__(
        self,
        settings: Settings,
        database: Database,
        recognition: RecognitionService | None,
        market: MarketService,
    ):
        self.settings = settings
        self.database = database
        self.recognition = recognition
        self.market = market
        self.upload_dir = settings.data_dir / "uploads"
        self.upload_dir.mkdir(parents=True, exist_ok=True)

    # --- identification -----------------------------------------------------------------------------

    def _prepare(self, photos: list[bytes]) -> list[PreparedImage]:
        if self.recognition is None:
            raise AppError(
                503, "recognition_not_configured", "Image recognition is not set up on this server."
            )
        return [prepare_image(photo, self.settings.max_upload_bytes) for photo in photos]

    def identify(self, photos: list[bytes], product_id: str | None = None) -> ProductIdentification:
        """Identifies a new product, or an earlier one again with more photos."""
        earlier = self._photos(self._product(product_id)) if product_id else []
        if len(earlier) + len(photos) > MAX_PHOTOS:
            raise AppError(422, "too_many_photos", f"One item can have up to {MAX_PHOTOS} photos.")
        images = self._prepare(photos)
        jpegs = [path.read_bytes() for path in earlier] + [image.jpeg for image in images]
        identification = self.recognition.identify(jpegs, product_id)

        # The first photo is <stem>.jpg, and the ones added to it are <stem>.2.jpg and <stem>.3.jpg.
        stem = earlier[0].stem if earlier else uuid.uuid4().hex
        for number, image in enumerate(images, start=len(earlier) + 1):
            name = stem if number == 1 else f"{stem}.{number}"
            (self.upload_dir / f"{name}.original.{image.original_extension}").write_bytes(image.original)
            (self.upload_dir / f"{name}.jpg").write_bytes(image.jpeg)
        if product_id:
            self.database.replace_identification(identification, f"{stem}.jpg")
        else:
            self.database.add_product(identification, f"{stem}.jpg")
        return identification

    def _photos(self, product: Product) -> list[Path]:
        if not product.image_name:
            return []
        first = self.upload_dir / product.image_name
        paths = [first, *(first.with_suffix(f".{number}.jpg") for number in range(2, MAX_PHOTOS + 1))]
        return [path for path in paths if path.is_file()]

    def get_product(self, product_id: str) -> ProductResponse:
        product = self._product(product_id)
        return ProductResponse(
            identification=ProductIdentification.model_validate(product.identification),
            image_url=f"/api/v1/products/{product_id}/image" if product.image_name else None,
            photo_count=len(self._photos(product)),
            created_at=product.created_at.replace(tzinfo=product.created_at.tzinfo or UTC),
        )

    def product_image(self, product_id: str) -> Path:
        product = self._product(product_id)
        path = self.upload_dir / (product.image_name or "")
        if not product.image_name or not path.is_file():
            raise AppError(404, "image_not_found", "There is no photo for this product.")
        return path

    def _product(self, product_id: str) -> Product:
        product = self.database.get_product(product_id)
        if product is None:
            raise AppError(404, "product_not_found", "This product does not exist. Scan it again.")
        return product

    # --- market -------------------------------------------------------------------------------------

    def analyze(self, request: AnalyzeMarketRequest) -> AnalyzeMarketResponse:
        identification = ProductIdentification.model_validate(
            self._product(request.product_id).identification
        )
        if request.product != identification.product:
            # The user corrected the identification. The model's search terms described the old product.
            named = bool(request.product.brand or request.product.model or request.product.name)
            terms = [request.product.name] if request.product.name and not request.product.model else []
            identification = identification.model_copy(
                update={
                    "product": request.product,
                    "identification_status": "identified" if named else "unidentified",
                    "confidence": None,
                    "identification_candidates": [],
                    "search_terms": terms,
                    "evidence": [],
                }
            )
            self.database.update_identification(identification)
        response = self.market.analyze(
            request.product_id,
            request.product,
            identification.search_terms,
            request.currency,
            request.size,
            request.condition,
        )
        self.database.save_analysis(response)
        return response

    def latest_analysis(self, product_id: str) -> AnalyzeMarketResponse:
        self._product(product_id)
        response = self.database.latest_analysis(product_id)
        if response is None:
            raise AppError(404, "analysis_not_found", "This product has no market analysis yet.")
        return response

    def search(
        self,
        query: str,
        image: bytes | None,
        currency: str,
        brand: str | None,
        category: str | None,
        size: str | None,
        min_price: float | None,
        max_price: float | None,
    ) -> SearchResponse:
        text, price_limit = split_price_from_query(query)
        max_price = max_price if max_price is not None else price_limit
        identification, jpeg, notices = None, None, []
        if image is not None:
            [prepared] = self._prepare([image])
            jpeg = prepared.jpeg
            identification = self.recognition.identify([jpeg])
            self.database.add_product(identification, None)
            if not text and identification.search_terms:
                text = identification.search_terms[0]
            if not text:
                notices.append("No fashion item was recognised in the photo. Try another photo or add words.")
        words = " ".join(part.strip() for part in (brand, text, category) if part and part.strip())
        words = " ".join(dict.fromkeys(words.split()))
        if not words and jpeg is None:
            raise AppError(422, "empty_search", "Write what you are looking for, or add a photo.")
        listings, providers, market_notices = self.market.search(
            words, currency, jpeg, size, min_price, max_price
        )
        return SearchResponse(
            query=words,
            currency=currency,
            identification=identification,
            listings=listings,
            providers=providers,
            notices=notices + market_notices,
        )

    # --- health -------------------------------------------------------------------------------------

    def recognition_status(self) -> ProviderStatus:
        if self.recognition is None:
            return ProviderStatus(name="vision", state="not_configured", detail="VISION_PROVIDER is not set.")
        return ProviderStatus(name=self.recognition.provider.name, state="ok")
