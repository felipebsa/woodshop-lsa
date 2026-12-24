from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.user import User


class Memo(Base):
    """Recado da gestão para a oficina. Vale para um pedido, para todos os pedidos de um cliente ou, sem os dois, para a oficina toda."""
    __tablename__ = "memos"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int | None] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    customer_id: Mapped[int | None] = mapped_column(ForeignKey("customers.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    text: Mapped[str] = mapped_column(String(1000))
    seen: Mapped[list] = mapped_column(JSONB, server_default="[]")  # quem já leu: [{"id", "name", "at"}]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    removed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)  # tirado do quadro de recados; dá para desfazer

    user: Mapped[User | None] = relationship()
