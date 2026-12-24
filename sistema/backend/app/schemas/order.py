from typing import Annotated, Literal

from pydantic import Field

from app.schemas.base import Amount, Day, Hours, Id, Input, Money, Quantity, required, text

Source = Literal["whatsapp", "cortecloud", "site", "referral", "other"]


class StageLine(Input):
    stage_id: Id
    hours: Hours = 0


class MaterialLine(Input):
    material_id: Id
    quantity: Amount


class ServiceLine(Input):
    name: required(60)
    unit: text(20) = ""
    quantity: Quantity
    price: Money


class Pricing(Input):
    mode: Literal["project", "table"] = "project"  # table: serviço avulso, cobrado por chapa, metro ou hora
    margin: Annotated[int, Field(ge=0, le=80)] = 35
    extra: Money = 0  # frete, terceiros
    services: Annotated[list[ServiceLine], Field(max_length=30)] = []


class Task(Input):
    text: required(160)
    done: bool = False


class Estimate(Input):
    id: Id | None = None
    stages: Annotated[list[StageLine], Field(max_length=20)]
    materials: Annotated[list[MaterialLine], Field(max_length=100)] = []
    pricing: Pricing = Pricing()
    customer_material: bool = False


class NewCustomer(Input):
    name: required(120)
    phone: text(30) = ""
    kind: Literal["person", "company"] = "person"


class OrderInput(Input):
    customer_id: Id | None = None
    new_customer: NewCustomer | None = None
    title: required(160)
    due_date: Day | None = None
    price: Money = 0
    source: Source = "whatsapp"
    external_ref: text(40) = ""
    address: text(250) = ""
    notes: text(4000) = ""
    pinned: bool = False
    customer_material: bool = False
    stages: Annotated[list[StageLine], Field(min_length=1, max_length=20)]
    materials: Annotated[list[MaterialLine], Field(max_length=100)] = []
    checklist: Annotated[list[Task], Field(max_length=60)] = []
    pricing: Pricing = Pricing()
    approve: bool = False


class BulkInput(Input):
    ids: Annotated[list[Id], Field(min_length=1, max_length=500)]
    pinned: bool | None = None
    due_date: Day | None = None


class CellChange(Input):
    """Uma linha da planilha: só o que mudou nela."""
    id: Id
    title: required(160) | None = None
    due_date: Day | None = None
    price: Money | None = None
    custom: dict[Annotated[str, Field(max_length=24)], str | bool | float | None] = {}


class CellsInput(Input):
    changes: Annotated[list[CellChange], Field(min_length=1, max_length=500)]


class StatusInput(Input):
    status: Literal["quote", "active", "delivered", "lost"]


class ForceInput(Input):
    force: bool = False


class MoveInput(Input):
    stage_id: Id | None = None  # vazio: todas as etapas terminadas
    force: bool = False


class PaymentInput(Input):
    amount: Amount
    method: Literal["pix", "cash", "card", "transfer", "other"] = "pix"
    paid_on: Day


class IssueInput(Input):
    order_id: Id | None = None
    material_id: Id | None = None
    text: required(500)
    blocks: bool = False


class TaskToggle(Input):
    index: Annotated[int, Field(ge=0, le=59)]
    done: bool
