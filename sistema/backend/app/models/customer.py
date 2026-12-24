import enum
from datetime import datetime

from sqlalchemy import DateTime, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.memo import Memo
from app.models.shelf import Shelvable


class CustomerKind(enum.StrEnum):
    PERSON = "person"
    COMPANY = "company"  # outra marcenaria ou empresa, que costuma terceirizar corte e fita


class Customer(Shelvable, Base):
    __tablename__ = "customers"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    kind: Mapped[str] = mapped_column(String(10), server_default="person")
    phone: Mapped[str] = mapped_column(String(30), server_default="")
    address: Mapped[str] = mapped_column(String(250), server_default="")
    notes: Mapped[str] = mapped_column(String(2000), server_default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    memos: Mapped[list[Memo]] = relationship(order_by=Memo.id, cascade="all, delete-orphan")
