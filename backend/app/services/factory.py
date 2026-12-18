"""The only place that knows which providers exist. Add a marketplace or vision provider here."""

from app.core.config import Settings
from app.schemas.contracts import ProviderStatus
from app.services.database import Database
from modules.market_intelligence.adapters.ebay import EbayAdapter
from modules.market_intelligence.adapters.soldgraph import SoldgraphAdapter
from modules.market_intelligence.adapters.tradera import TraderaAdapter
from modules.market_intelligence.currency import CurrencyConverter
from modules.market_intelligence.service import MarketService
from modules.recognition.claude_provider import ClaudeVisionProvider
from modules.recognition.service import RecognitionService


def build_recognition(settings: Settings) -> RecognitionService | None:
    if settings.use_fixtures:
        from app.services.fixtures import FixtureVisionProvider

        return RecognitionService(FixtureVisionProvider())
    if settings.vision_provider == "anthropic":
        return RecognitionService(
            ClaudeVisionProvider(
                settings.vision_api_key, settings.vision_model, settings.vision_timeout_seconds
            )
        )
    if settings.vision_provider:
        raise ValueError(f"Unknown VISION_PROVIDER: {settings.vision_provider!r}")
    return None


def build_market(settings: Settings, database: Database) -> MarketService:
    if settings.use_fixtures:
        from app.services.fixtures import FixtureMarketplace

        return MarketService([FixtureMarketplace()], [], CurrencyConverter(), cache_seconds=0)

    adapters, missing = [], []
    timeout = settings.marketplace_timeout_seconds
    if settings.tradera_app_id and settings.tradera_app_key:
        adapters.append(TraderaAdapter(settings.tradera_app_id, settings.tradera_app_key, timeout))
    else:
        missing.append("tradera")
    if settings.ebay_client_id and settings.ebay_client_secret:
        adapters.append(
            EbayAdapter(
                settings.ebay_client_id, settings.ebay_client_secret, settings.ebay_marketplace_id, timeout
            )
        )
    else:
        missing.append("ebay")
    if settings.soldgraph_key:
        adapters.append(
            SoldgraphAdapter(
                settings.soldgraph_key,
                settings.soldgraph_ebay_country,
                settings.soldgraph_vinted_country,
                timeout,
            )
        )
    else:
        missing.append("soldgraph")
    return MarketService(
        adapters,
        [
            ProviderStatus(name=name, state="not_configured", detail="No API credentials on this server.")
            for name in missing
        ],
        CurrencyConverter(),
        settings.marketplace_cache_seconds,
        sales_cache_seconds=settings.marketplace_sales_cache_seconds,
        cache_store=database,
    )
