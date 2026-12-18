from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR.parent / ".env", extra="ignore")

    # "fixtures" serves labelled synthetic data for UI work and end-to-end tests.
    app_env: str = "development"
    cors_origins: str = "http://localhost:3000"
    database_url: str = ""
    data_dir: Path = BACKEND_DIR / "data"
    max_upload_bytes: int = 10 * 1024 * 1024

    vision_provider: str = ""
    vision_api_key: str = ""
    vision_model: str = "claude-opus-5-5"
    vision_timeout_seconds: float = 90

    tradera_app_id: str = ""
    tradera_app_key: str = ""
    ebay_client_id: str = ""
    ebay_client_secret: str = ""
    ebay_marketplace_id: str = "EBAY_DE"
    soldgraph_key: str = ""
    # Empty leaves out eBay sales, because eBay has no Swedish site: us, uk, ca, au, de, fr, it or es.
    soldgraph_ebay_country: str = ""
    # Vinted sites include se, de, fr and uk.
    soldgraph_vinted_country: str = "se"
    marketplace_timeout_seconds: float = 12
    marketplace_cache_seconds: int = 3600
    marketplace_sales_cache_seconds: int = 14400

    @property
    def use_fixtures(self) -> bool:
        return self.app_env == "fixtures"

    @property
    def resolved_database_url(self) -> str:
        return self.database_url or f"sqlite:///{(self.data_dir / 'tagr.db').as_posix()}"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
