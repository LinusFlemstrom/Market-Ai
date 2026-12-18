"""Exercise persistence and provider call counts without real credentials or paid searches."""

from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from threading import Event

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import Settings
from app.main import create_app
from app.models.tables import MarketplaceCache
from app.services import factory
from app.services.database import Database
from modules.market_intelligence.adapters.base import ListingPage, ProviderError
from modules.market_intelligence.cache import ListingCache
from modules.market_intelligence.service import MarketService
from tests.helpers import RUNNER, FakeMarketplace, FixedRates, raw


@pytest.fixture
def database(tmp_path):
    db = Database(f"sqlite:///{(tmp_path / 'cache.db').as_posix()}")
    db.create_tables()
    yield db
    db.engine.dispose()


def market(db, shop, seconds=3600):
    return MarketService([shop], [], FixedRates(), seconds, sales_cache_seconds=14400, cache_store=db)


def rows(db):
    with db.session() as session:
        return list(session.scalars(select(MarketplaceCache)))


def test_api_reuses_search_and_sales_across_restarts(tmp_path, monkeypatch):
    shop = FakeMarketplace(
        active=[raw(size="42", image_url="https://example.com/photo.jpg"), raw(price=1200, size="43")],
        sold=[raw(price=850, sold_days_ago=7)],
        name="tradera",
    )
    monkeypatch.setattr(factory, "TraderaAdapter", lambda *_: shop)
    settings = Settings(_env_file=None, data_dir=tmp_path, tradera_app_id="test", tradera_app_key="test")
    with TestClient(create_app(settings)) as client:
        items = client.post("/api/v1/search", data={"query": "Runner 90"}).json()["listings"]
        sales = client.post("/api/v1/market/sales", json={"query": "Runner 90"}).json()["sales"]
        assert len(items) == 2 and len(sales) == 1

    with TestClient(create_app(settings)) as client:
        filtered = client.post(
            "/api/v1/search", data={"query": " runner    90 ", "size": "42", "max_price": 1050}
        ).json()
        assert filtered["listings"] == items[:1]
        assert client.post("/api/v1/market/sales", json={"query": "RUNNER 90"}).json()["sales"] == sales
        assert shop.queries == [("active", "Runner 90"), ("sold", "Runner 90")]


def test_raw_data_shared_with_report_and_converted_after_read(database):
    shop = FakeMarketplace(
        active=[raw(currency="EUR", price=100, shipping_cost=5), raw(price=50, is_asking_price=False)],
        sold=[raw(sold_days_ago=6)],
        complete=False,
    )
    first = market(database, shop)
    first.search("Testmarke Runner 90", "EUR")
    first.recent_sales("Testmarke Runner 90", "EUR")
    report = market(database, shop).analyze("id", RUNNER, [], "SEK").analysis
    assert len(shop.queries) == 2
    assert [(i.listing_type, i.price) for i in report.comparables] == [("active", 1100), ("sold", 1000)]
    assert report.comparables[0].shipping_cost == 55
    assert report.comparables[1].sold_at == shop.sold[0].sold_at
    assert all(not row.payload["complete"] for row in rows(database))


def test_expiry_replaces_with_empty_page_and_prunes_other_queries(database):
    shop = FakeMarketplace(active=[raw()], sold=[raw(sold_days_ago=2)])
    service = market(database, shop)
    service.search("runner", "SEK")
    service.search("other", "SEK")
    service.recent_sales("runner", "SEK")
    saved = {row.kind: row for row in rows(database)}
    assert saved["active"].expires_at - saved["active"].fetched_at == timedelta(hours=1)
    assert saved["sold"].expires_at - saved["sold"].fetched_at == timedelta(hours=4)
    with database.session.begin() as session:
        session.execute(
            update(MarketplaceCache)
            .where(MarketplaceCache.kind == "active")
            .values(expires_at=datetime.now(UTC) - timedelta(seconds=1))
        )
    shop.active.clear()
    assert service.search("runner", "SEK")[0] == []
    assert service.search("runner", "SEK")[0] == []
    assert len(service.recent_sales("runner", "SEK").sales) == 1
    assert len(shop.queries) == 4
    assert len(rows(database)) == 2


def test_new_shorter_lifetime_is_respected_and_zero_bypasses_cache(database):
    shop = FakeMarketplace(active=[raw()])
    market(database, shop).search("runner", "SEK")
    with database.session.begin() as session:
        session.execute(update(MarketplaceCache).values(fetched_at=datetime.now(UTC) - timedelta(minutes=5)))
    shop.active = [raw(price=777)]
    assert market(database, shop, seconds=60).search("runner", "SEK")[0][0].price == 777
    disabled = market(database, shop, seconds=0)
    for _ in range(2):
        disabled.search("runner", "SEK")
        disabled.recent_sales("runner", "SEK")
    assert len(shop.queries) == 6
    assert len(rows(database)) == 1


def test_marketplace_scope_and_exact_photo_are_isolated(database):
    class Images(FakeMarketplace):
        def search_by_image(self, jpeg):
            self.queries.append(("image", jpeg))
            return ListingPage([raw()])

    shop = Images(name="ebay")
    shop.cache_scope = "EBAY_DE"
    photo = b"private-image-data"
    market(database, shop).search("Runner", "SEK", jpeg=photo)
    market(database, shop).search("runner", "SEK", jpeg=photo)
    market(database, shop).search("runner", "SEK", jpeg=b"different-photo")
    assert len(shop.queries) == 3
    shop.cache_scope = "EBAY_GB"
    market(database, shop).search("runner", "SEK", jpeg=photo)
    assert len(shop.queries) == 5
    assert len(rows(database)) == 5
    assert all("private-image-data" not in repr(vars(row)) for row in rows(database))


def test_failed_calls_are_retried_and_corrupt_payload_is_replaced(database):
    shop = FakeMarketplace(active=[raw()], error=ProviderError("Offline"))
    service = market(database, shop)
    assert service.search("runner", "SEK")[1][0].state == "unavailable"
    assert not rows(database)
    shop.error = None
    assert service.search("runner", "SEK")[0]
    with database.session.begin() as session:
        session.execute(update(MarketplaceCache).values(payload={"listings": "invalid", "complete": True}))
    assert service.search("runner", "SEK")[0]
    assert service.search("runner", "SEK")[0]
    assert len(shop.queries) == 3


def test_database_failure_does_not_hide_results_or_repeat_calls(database, monkeypatch):
    def offline(*_):
        raise SQLAlchemyError("offline")

    monkeypatch.setattr(database, "cached_page", offline)
    monkeypatch.setattr(database, "save_page", offline)
    shop = FakeMarketplace(active=[raw()])
    service = market(database, shop)
    assert service.search("runner", "SEK")[0]
    assert service.search("runner", "SEK")[1][0].state == "ok"
    assert len(shop.queries) == 1


def test_concurrent_requests_share_one_fetch_but_other_queries_can_run(database):
    cache = ListingCache(database)
    started, release = Event(), Event()
    calls = []

    def fetch():
        calls.append("runner")
        started.set()
        assert release.wait(timeout=5)
        return ListingPage([raw()])

    def search():
        return cache.get_or_fetch("shop", "", "active", "runner", 60, fetch)

    with ThreadPoolExecutor(max_workers=5) as pool:
        requests = [pool.submit(search) for _ in range(4)]
        assert started.wait(timeout=5)
        other = pool.submit(cache.get_or_fetch, "shop", "", "active", "other", 60, ListingPage)
        try:
            assert other.result(timeout=3).listings == []
        finally:
            release.set()
        assert all(len(request.result().listings) == 1 for request in requests)
    assert calls == ["runner"]
