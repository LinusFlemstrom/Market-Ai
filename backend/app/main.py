import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import router
from app.core.config import Settings, get_settings
from app.core.errors import register_error_handlers
from app.services.database import Database
from app.services.factory import build_market, build_recognition
from app.services.orchestrator import Orchestrator

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)
logger = logging.getLogger("tagr")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        settings.data_dir.mkdir(parents=True, exist_ok=True)
        database = Database(settings.resolved_database_url)
        database.create_tables()
        app.state.orchestrator = Orchestrator(
            settings, database, build_recognition(settings), build_market(settings, database)
        )
        if settings.use_fixtures:
            logger.warning("APP_ENV=fixtures: serving SYNTHETIC data, not market data")
        yield
        database.engine.dispose()

    app = FastAPI(title="TAGR API", version="0.1.0", lifespan=lifespan)

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request.state.request_id = uuid.uuid4().hex[:12]
        started = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            logger.exception("Unhandled error, request %s", request.state.request_id)
            response = JSONResponse(
                status_code=500,
                content={
                    "error": {
                        "code": "internal_error",
                        "message": "Something went wrong on the server. Try again.",
                        "request_id": request.state.request_id,
                    }
                },
            )
        response.headers["X-Request-Id"] = request.state.request_id
        milliseconds = (time.perf_counter() - started) * 1000
        logger.info("%s %s %s %.0fms", request.method, request.url.path, response.status_code, milliseconds)
        return response

    # Added last, so it also wraps error responses and the browser can read them.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )
    register_error_handlers(app)
    app.include_router(router)
    return app


app = create_app()
