import enum
from datetime import datetime

from sqlalchemy import DateTime, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Role(enum.StrEnum):
    MANAGER = "manager"  # vê tudo
    WORKER = "worker"  # vê a produção, sem valores


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    login: Mapped[str] = mapped_column(String(40), unique=True)
    password_hash: Mapped[str] = mapped_column(String(100))
    role: Mapped[str] = mapped_column(String(10))
    active: Mapped[bool] = mapped_column(server_default="true")  # quem saiu da empresa continua no histórico
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
