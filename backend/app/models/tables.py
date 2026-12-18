from datetime import datetime

from sqlalchemy import JSON, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class MarketplaceCache(Base):
    """One replaceable page per provider, market, request type and normalized search."""

    __tablename__ = "marketplace_cache"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    provider: Mapped[str] = mapped_column(String(40))
    kind: Mapped[str] = mapped_column(String(10))
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    payload: Mapped[dict] = mapped_column(JSON)


class Product(Base):
    __tablename__ = "products"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    identification: Mapped[dict] = mapped_column(JSON)
    # Kept when the user corrects the details, so recognition quality can be measured later.
    original_identification: Mapped[dict] = mapped_column(JSON)
    image_name: Mapped[str | None] = mapped_column(String(80))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class MarketAnalysisRow(Base):
    """One row per analysis. `payload` never contains listings, only the calculated figures."""

    __tablename__ = "market_analyses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    payload: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class MarketplaceListing(Base):
    """Listings behind a product's latest analysis. Replaced as a whole on every new analysis, which
    is how a sale that a marketplace has withdrawn disappears here too."""

    __tablename__ = "marketplace_listings"
    __table_args__ = (UniqueConstraint("product_id", "source", "listing_id", "listing_type"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    source: Mapped[str] = mapped_column(String(40))
    listing_id: Mapped[str] = mapped_column(String(80))
    listing_type: Mapped[str] = mapped_column(String(10))
    title: Mapped[str] = mapped_column(Text)
    price: Mapped[float] = mapped_column(Float)
    currency: Mapped[str] = mapped_column(String(3))
    payload: Mapped[dict] = mapped_column(JSON)
