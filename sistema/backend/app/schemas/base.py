"""Tipos do que a API recebe: textos com tamanho máximo e sem caracteres que o banco recusa, números que cabem na coluna."""
import re
from datetime import date
from decimal import Decimal
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

CONTROL_CHARACTERS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]")


def _clean(value: str) -> str:
    return CONTROL_CHARACTERS.sub("", value).strip()


def _filled(value: str) -> str:
    if not value:
        raise ValueError("Preencha este campo")
    return value


def text(max_length: int):
    return Annotated[str, Field(max_length=max_length), AfterValidator(_clean)]


def required(max_length: int):
    return Annotated[str, Field(max_length=max_length), AfterValidator(_clean), AfterValidator(_filled)]


def _sensible_year(value: date) -> date:
    if not 2000 <= value.year <= 2100:
        raise ValueError("Confira o ano da data")
    return value


Money = Annotated[Decimal, Field(ge=0, le=99_999_999, decimal_places=2)]
Amount = Annotated[Decimal, Field(gt=0, le=999_999, decimal_places=2)]
Quantity = Annotated[Decimal, Field(ge=0, le=999_999, decimal_places=2)]
Hours = Annotated[Decimal, Field(ge=0, le=9_999, decimal_places=1)]
Day = Annotated[date, AfterValidator(_sensible_year)]
Id = Annotated[int, Field(ge=1, le=2_147_483_647)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", validate_default=True)
