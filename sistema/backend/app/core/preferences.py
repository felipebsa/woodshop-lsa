"""O que a gestão ajusta sem mexer no código. Os números de fábrica são EXEMPLOS: a LSA ainda vai dizer os dela."""
from decimal import Decimal
from typing import Annotated

from pydantic import Field
from sqlalchemy.orm import Session

from app.models import Settings
from app.schemas.base import Input, Money, required, text


class ServicePrice(Input):
    name: required(60)
    unit: required(20)
    price: Money


class Preferences(Input):
    work_days: Annotated[set[Annotated[int, Field(ge=0, le=6)]], Field(min_length=1)] = {0, 1, 2, 3, 4}  # 0 é segunda
    hour_price: Money = Decimal("65")
    margin: Annotated[int, Field(ge=0, le=80)] = 35
    waste: Annotated[int, Field(ge=0, le=60)] = 10  # quanto a mais de material entra no preço, em %
    services: Annotated[list[ServicePrice], Field(max_length=30)] = [
        ServicePrice(name="Corte", unit="chapa", price=45),
        ServicePrice(name="Colagem de fita", unit="metro", price=4),
        ServicePrice(name="Montagem", unit="hora", price=70),
    ]
    prices_are_examples: bool = True  # some quando a gestão salva os valores dela
    message_quote: text(600) = "Oi, {cliente}! O orçamento de {pedido} ficou em {valor}, com entrega prevista para {entrega}. Posso confirmar?"
    message_ready: text(600) = "Oi, {cliente}! {pedido} ficou pronto. Qual o melhor dia para você?"
    message_track: text(600) = "Oi, {cliente}! Por este link você acompanha {pedido}: {link}"


def read_settings(db: Session) -> Preferences:
    row = db.get(Settings, 1)
    return Preferences(**row.data) if row else Preferences()


def save_settings(db: Session, preferences: Preferences) -> None:
    db.merge(Settings(id=1, data=preferences.model_dump(mode="json")))
