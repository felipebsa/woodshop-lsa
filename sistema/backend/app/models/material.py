import enum
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import DateTime, ForeignKey, Numeric, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.shelf import Shelvable


class MaterialCategory(enum.StrEnum):
    SHEET = "sheet"
    EDGE = "edge"
    HARDWARE = "hardware"
    OTHER = "other"


class MoveReason(enum.StrEnum):
    PURCHASE = "purchase"
    USE = "use"
    RETURN = "return"
    COUNT = "count"  # alguém contou e corrigiu


class Material(Shelvable, Base):
    __tablename__ = "materials"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    category: Mapped[str] = mapped_column(String(10))
    unit: Mapped[str] = mapped_column(String(20))
    stock: Mapped[Decimal] = mapped_column(Numeric(12, 2), server_default="0")
    min_stock: Mapped[Decimal] = mapped_column(Numeric(12, 2), server_default="0")
    price: Mapped[Decimal] = mapped_column(Numeric(12, 2), server_default="0")
    color: Mapped[str] = mapped_column(String(7), server_default="#d9d4c7")  # amostra que aparece ao lado do nome
    supplier: Mapped[str] = mapped_column(String(120), server_default="")
    place: Mapped[str] = mapped_column(String(80), server_default="")  # onde fica guardado
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class StockMove(Base):
    __tablename__ = "stock_moves"

    id: Mapped[int] = mapped_column(primary_key=True)
    material_id: Mapped[int] = mapped_column(ForeignKey("materials.id", ondelete="CASCADE"), index=True)
    order_id: Mapped[int | None] = mapped_column(ForeignKey("orders.id", ondelete="SET NULL"), index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    quantity: Mapped[Decimal] = mapped_column(Numeric(12, 2))  # positivo entra, negativo sai
    reason: Mapped[str] = mapped_column(String(10))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User")
    order = relationship("Order")


class Purchase(Base):
    __tablename__ = "purchases"

    id: Mapped[int] = mapped_column(primary_key=True)
    material_id: Mapped[int] = mapped_column(ForeignKey("materials.id", ondelete="CASCADE"), index=True)
    quantity: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    supplier: Mapped[str] = mapped_column(String(120), server_default="")
    expected_on: Mapped[date | None] = mapped_column()
    arrived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    material: Mapped[Material] = relationship()


class Offcut(Shelvable, Base):
    """Sobra de chapa que ainda serve para uma peça."""
    __tablename__ = "offcuts"

    id: Mapped[int] = mapped_column(primary_key=True)
    material_id: Mapped[int] = mapped_column(ForeignKey("materials.id", ondelete="CASCADE"), index=True)
    width: Mapped[int] = mapped_column()  # milímetros
    height: Mapped[int] = mapped_column()
    place: Mapped[str] = mapped_column(String(80), server_default="")
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    material: Mapped[Material] = relationship()
