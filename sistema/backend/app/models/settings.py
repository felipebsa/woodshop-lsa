from decimal import Decimal

from sqlalchemy import Numeric, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Stage(Base):
    """Uma etapa da oficina: corte, fita, montagem. A gestão cria, renomeia e muda a ordem."""
    __tablename__ = "stages"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(40))
    position: Mapped[int] = mapped_column()
    hours_per_day: Mapped[Decimal] = mapped_column(Numeric(5, 1))  # quanto a equipe toda dá conta por dia nesta etapa
    is_delivery: Mapped[bool] = mapped_column(server_default="false")  # terminar esta etapa entrega o pedido
    active: Mapped[bool] = mapped_column(server_default="true")


class Settings(Base):
    __tablename__ = "settings"

    id: Mapped[int] = mapped_column(primary_key=True)
    data: Mapped[dict] = mapped_column(JSONB)
