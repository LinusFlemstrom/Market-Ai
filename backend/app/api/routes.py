"""Every public route. Modules expose services, never routes. The handlers are plain functions, so
FastAPI runs them in worker threads and slow marketplaces do not block other requests."""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile
from fastapi.responses import FileResponse

from app.schemas.contracts import (
    AnalyzeMarketRequest,
    AnalyzeMarketResponse,
    HealthResponse,
    IdentifyResponse,
    ProductResponse,
    SalesRequest,
    SalesResponse,
    SearchResponse,
)
from app.services.orchestrator import MAX_PHOTOS, Orchestrator

router = APIRouter(prefix="/api/v1")


def get_orchestrator(request: Request) -> Orchestrator:
    return request.app.state.orchestrator


Service = Annotated[Orchestrator, Depends(get_orchestrator)]
OptionalText = Annotated[str | None, Form(max_length=100)]
OptionalPrice = Annotated[float | None, Form(ge=0, le=100_000_000)]


def _read(upload: UploadFile, limit: int) -> bytes:
    # One byte over the limit is enough for prepare_image to reject the file.
    return upload.file.read(limit + 1)


@router.get("/health")
def health(service: Service, request: Request) -> HealthResponse:
    database_ok = service.database.is_healthy()
    return HealthResponse(
        status="ok" if database_ok else "degraded",
        service="tagr-api",
        version=request.app.version,
        database="ok" if database_ok else "unavailable",
        recognition=service.recognition_status(),
        marketplaces=service.market.statuses(),
        synthetic_data=service.settings.use_fixtures,
    )


@router.post("/identify")
def identify(
    service: Service,
    image: Annotated[list[UploadFile], File(min_length=1, max_length=MAX_PHOTOS)],
    product_id: Annotated[str | None, Form(max_length=36)] = None,
) -> IdentifyResponse:
    photos = [_read(upload, service.settings.max_upload_bytes) for upload in image]
    return IdentifyResponse(identification=service.identify(photos, product_id))


@router.post("/market/analyze")
def analyze_market(service: Service, body: AnalyzeMarketRequest) -> AnalyzeMarketResponse:
    return service.analyze(body)


@router.post("/market/sales")
def recent_sales(service: Service, body: SalesRequest) -> SalesResponse:
    """Fetch completed sales for Discover without saving a scan or changing a product report."""
    return service.market.recent_sales(body.query, body.currency)


@router.get("/market/{product_id}")
def get_market(service: Service, product_id: str) -> AnalyzeMarketResponse:
    return service.latest_analysis(product_id)


@router.post("/search")
def search(
    service: Service,
    query: Annotated[str, Form(max_length=200)] = "",
    image: Annotated[UploadFile | None, File()] = None,
    currency: Annotated[str, Form(pattern=r"^[A-Z]{3}$")] = "SEK",
    brand: OptionalText = None,
    category: OptionalText = None,
    size: OptionalText = None,
    min_price: OptionalPrice = None,
    max_price: OptionalPrice = None,
) -> SearchResponse:
    data = _read(image, service.settings.max_upload_bytes) if image else None
    return service.search(query, data, currency, brand, category, size, min_price, max_price)


@router.get("/products/{product_id}")
def get_product(service: Service, product_id: str) -> ProductResponse:
    return service.get_product(product_id)


@router.get("/products/{product_id}/image")
def get_product_image(service: Service, product_id: str) -> FileResponse:
    return FileResponse(
        service.product_image(product_id),
        media_type="image/jpeg",
        headers={"Cache-Control": "private, max-age=86400"},
    )
