"""O que a gestão monta do jeito dela: as colunas da planilha de pedidos e os blocos da tela inicial.

Fica separado das outras configurações para que salvar um preço não desfaça uma coluna criada em outra aba.
"""
from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Annotated, Literal

from pydantic import Field, field_validator, model_validator
from sqlalchemy.orm import Session

from app.models import Settings
from app.schemas.base import Input, _clean, required

COLUMNS = ("title", "customer", "status", "due_date", "price", "paid", "progress")  # as que já vêm prontas
Key = Annotated[str, Field(pattern=r"^[a-z0-9_]{1,24}$")]
NumberId = Literal["late", "active", "waiting", "ready", "week", "quotes", "to_receive", "issues"]
BlockId = Literal["urgent", "doing", "next", "week", "buy", "quotes", "owing", "done", "memos"]


class Column(Input):
    key: Annotated[str, Field(pattern=r"^c_[a-z0-9]{1,20}$")]
    name: required(40)
    type: Literal["text", "number", "money", "date", "choice", "check"]
    options: Annotated[list[required(40)], Field(max_length=30)] = []
    workshop: bool = False  # a oficina também vê, na ficha do pedido

    @model_validator(mode="after")
    def no_money_for_the_workshop(self):
        if self.type == "money" and self.workshop:
            raise ValueError("Valor em dinheiro não aparece para a oficina")
        return self


class Home(Input):
    numbers: Annotated[list[NumberId], Field(max_length=8)] = ["late", "active", "waiting", "to_receive"]
    blocks: Annotated[list[BlockId], Field(max_length=9)] = ["urgent", "week", "doing", "buy"]

    @field_validator("numbers", "blocks")
    @classmethod
    def once(cls, value):
        return list(dict.fromkeys(value))


class Workspace(Input):
    columns: Annotated[list[Column], Field(max_length=30)] = []
    order: Annotated[list[Key], Field(max_length=60)] = []  # a ordem das colunas; o que não estiver aqui vai para o fim
    hidden: Annotated[list[Key], Field(max_length=60)] = []
    home: Home = Home()

    @model_validator(mode="after")
    def no_repeated_columns(self):
        if len({c.key for c in self.columns}) != len(self.columns) or len({c.name.lower() for c in self.columns}) != len(self.columns):
            raise ValueError("Duas colunas estão com o mesmo nome")
        return self


def read_workspace(db: Session) -> Workspace:
    row = db.get(Settings, 2)
    return Workspace(**row.data) if row else Workspace()


def save_workspace(db: Session, workspace: Workspace) -> None:
    db.merge(Settings(id=2, data=workspace.model_dump(mode="json")))


def clean_value(column: Column, value):
    """O valor de uma célula própria, no tipo da coluna. None apaga."""
    if value is None or value == "" or value is False:
        return None
    match column.type:
        case "check":
            if value is True:
                return True
        case "number" | "money":
            try:
                number = Decimal(str(value)) if not isinstance(value, bool) else None
            except InvalidOperation:
                number = None
            if number is not None and number.is_finite() and abs(number) <= 999_999_999:
                return round(float(number), 2)
        case "date":
            try:
                if isinstance(value, str) and 2000 <= date.fromisoformat(value).year <= 2100:
                    return date.fromisoformat(value).isoformat()
            except ValueError:
                pass
        case "choice":
            if value in column.options:
                return value
        case "text":
            if isinstance(value, str) and len(value) <= 300:
                return _clean(value) or None
    raise ValueError(f"“{str(value)[:40]}” não serve para a coluna {column.name}.")
