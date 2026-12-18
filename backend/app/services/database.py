from datetime import UTC, datetime

from sqlalchemy import create_engine, delete, event, select, text
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from app.models.tables import Base, MarketAnalysisRow, MarketplaceCache, MarketplaceListing, Product
from app.schemas.contracts import AnalyzeMarketResponse, ProductIdentification


class Database:
    def __init__(self, url: str):
        is_sqlite = url.startswith("sqlite")
        self.engine = create_engine(
            url,
            pool_pre_ping=not is_sqlite,
            connect_args={"check_same_thread": False} if is_sqlite else {"connect_timeout": 5},
        )
        if is_sqlite:
            event.listen(self.engine, "connect", lambda conn, _: conn.execute("PRAGMA foreign_keys=ON"))
        self.session: sessionmaker[Session] = sessionmaker(self.engine, expire_on_commit=False)

    def create_tables(self) -> None:
        Base.metadata.create_all(self.engine)
        with self.session.begin() as session:
            session.execute(delete(MarketplaceCache).where(MarketplaceCache.expires_at <= datetime.now(UTC)))

    def cached_page(self, key: str, since: datetime, now: datetime) -> dict | None:
        # Also respect a shorter lifetime configured after a restart.
        with self.session() as session:
            return session.scalar(
                select(MarketplaceCache.payload).where(
                    MarketplaceCache.key == key,
                    MarketplaceCache.fetched_at > since,
                    MarketplaceCache.fetched_at <= now,
                    MarketplaceCache.expires_at > now,
                )
            )

    def save_page(
        self, key: str, provider: str, kind: str, fetched_at: datetime, expires_at: datetime, payload: dict
    ) -> None:
        insert = sqlite_insert if self.engine.dialect.name == "sqlite" else postgres_insert
        values = {
            "provider": provider,
            "kind": kind,
            "fetched_at": fetched_at,
            "expires_at": expires_at,
            "payload": payload,
        }
        # Replace the whole result, including empty results. A slower worker cannot overwrite newer data.
        statement = (
            insert(MarketplaceCache)
            .values(key=key, **values)
            .on_conflict_do_update(
                index_elements=[MarketplaceCache.key],
                set_=values,
                where=MarketplaceCache.fetched_at <= fetched_at,
            )
        )
        with self.session.begin() as session:
            session.execute(delete(MarketplaceCache).where(MarketplaceCache.expires_at <= fetched_at))
            session.execute(statement)

    def is_healthy(self) -> bool:
        try:
            with self.engine.connect() as connection:
                connection.execute(text("SELECT 1"))
            return True
        except SQLAlchemyError:
            return False

    def add_product(self, identification: ProductIdentification, image_name: str | None) -> None:
        data = identification.model_dump(mode="json")
        with self.session.begin() as session:
            session.add(
                Product(
                    id=identification.product_id,
                    identification=data,
                    original_identification=data,
                    image_name=image_name,
                    created_at=datetime.now(UTC),
                )
            )

    def get_product(self, product_id: str) -> Product | None:
        with self.session() as session:
            return session.get(Product, product_id)

    def update_identification(self, identification: ProductIdentification) -> None:
        with self.session.begin() as session:
            product = session.get_one(Product, identification.product_id)
            product.identification = identification.model_dump(mode="json")

    def replace_identification(self, identification: ProductIdentification, image_name: str) -> None:
        """A new answer from the vision model. Prices for the previous answer may be for another item."""
        product_id = identification.product_id
        with self.session.begin() as session:
            product = session.get_one(Product, product_id)
            product.identification = product.original_identification = identification.model_dump(mode="json")
            product.image_name = image_name
            session.execute(delete(MarketAnalysisRow).where(MarketAnalysisRow.product_id == product_id))
            session.execute(delete(MarketplaceListing).where(MarketplaceListing.product_id == product_id))

    def save_analysis(self, response: AnalyzeMarketResponse) -> None:
        payload = response.model_dump(mode="json")
        listings = payload["analysis"].pop("comparables")
        product_id = response.analysis.product_id
        with self.session.begin() as session:
            session.add(
                MarketAnalysisRow(
                    product_id=product_id,
                    payload=payload,
                    created_at=response.analysis.analysis_timestamp,
                )
            )
            session.execute(delete(MarketplaceListing).where(MarketplaceListing.product_id == product_id))
            session.add_all(
                MarketplaceListing(
                    product_id=product_id,
                    source=item["source"],
                    listing_id=item["listing_id"],
                    listing_type=item["listing_type"],
                    title=item["title"],
                    price=item["price"],
                    currency=item["currency"],
                    payload=item,
                )
                for item in listings
            )

    def latest_analysis(self, product_id: str) -> AnalyzeMarketResponse | None:
        with self.session() as session:
            row = session.scalars(
                select(MarketAnalysisRow)
                .where(MarketAnalysisRow.product_id == product_id)
                .order_by(MarketAnalysisRow.id.desc())
                .limit(1)
            ).first()
            if row is None:
                return None
            listings = session.scalars(
                select(MarketplaceListing.payload)
                .where(MarketplaceListing.product_id == product_id)
                .order_by(MarketplaceListing.id)
            ).all()
        payload = {**row.payload, "analysis": {**row.payload["analysis"], "comparables": list(listings)}}
        return AnalyzeMarketResponse.model_validate(payload)
