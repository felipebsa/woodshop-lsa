import enum
from datetime import datetime

from sqlalchemy import DateTime, String
from sqlalchemy.orm import Mapped, mapped_column


class Shelf(enum.StrEnum):
    ARCHIVE = "archive"
    TRASH = "trash"


class Shelvable:
    """O que pode ser arquivado ou ir para a lixeira. Nada é apagado do banco antes de sair da lixeira."""
    shelf: Mapped[str | None] = mapped_column(String(10), index=True)  # vazio: em uso
    shelved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    shelf_group: Mapped[str | None] = mapped_column(String(32), index=True)  # o que saiu junto volta junto
    shelf_root: Mapped[bool] = mapped_column(server_default="false")  # o que a pessoa escolheu; o resto foi por consequência
