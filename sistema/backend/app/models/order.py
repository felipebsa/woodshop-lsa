import enum
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import DateTime, ForeignKey, LargeBinary, Numeric, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, deferred, mapped_column, relationship

from app.database import Base
from app.models.customer import Customer
from app.models.material import Material
from app.models.memo import Memo
from app.models.settings import Stage
from app.models.shelf import Shelvable
from app.models.user import User


class OrderStatus(enum.StrEnum):
    QUOTE = "quote"
    ACTIVE = "active"
    DELIVERED = "delivered"
    LOST = "lost"  # orçamento que o cliente não quis


class Order(Shelvable, Base):
    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(primary_key=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("customers.id"), index=True)
    title: Mapped[str] = mapped_column(String(160))
    status: Mapped[str] = mapped_column(String(10), index=True)
    due_date: Mapped[date | None] = mapped_column()
    price: Mapped[Decimal] = mapped_column(Numeric(12, 2), server_default="0")
    source: Mapped[str] = mapped_column(String(20), server_default="whatsapp")
    external_ref: Mapped[str] = mapped_column(String(40), server_default="")  # número do serviço no CorteCloud
    address: Mapped[str] = mapped_column(String(250), server_default="")
    notes: Mapped[str] = mapped_column(String(4000), server_default="")
    pinned: Mapped[bool] = mapped_column(server_default="false")  # a gestão mandou passar na frente
    customer_material: Mapped[bool] = mapped_column(server_default="false")  # o cliente traz a chapa
    customer_material_arrived: Mapped[bool] = mapped_column(server_default="false")
    checklist: Mapped[list] = mapped_column(JSONB, server_default="[]")  # [{"text": "...", "done": false}]
    pricing: Mapped[dict] = mapped_column(JSONB, server_default="{}")  # como o preço foi montado
    custom: Mapped[dict] = mapped_column(JSONB, server_default="{}")  # as colunas que a gestão criou: {"c_abc": "valor"}
    share_token: Mapped[str | None] = mapped_column(String(32), unique=True)
    snapshot: Mapped[dict | None] = mapped_column(JSONB)  # como estava antes do último passo, para o Desfazer
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)

    customer: Mapped[Customer] = relationship()
    stages: Mapped[list["OrderStage"]] = relationship(order_by="OrderStage.position", cascade="all, delete-orphan")
    materials: Mapped[list["OrderMaterial"]] = relationship(order_by="OrderMaterial.id", cascade="all, delete-orphan")
    payments: Mapped[list["Payment"]] = relationship(order_by="Payment.paid_on, Payment.id", cascade="all, delete-orphan")
    files: Mapped[list["OrderFile"]] = relationship(order_by="OrderFile.id", cascade="all, delete-orphan")
    events: Mapped[list["Event"]] = relationship(order_by="Event.id.desc()", cascade="all, delete-orphan")
    issues: Mapped[list["Issue"]] = relationship(order_by="Issue.id.desc()", cascade="all, delete-orphan")
    memos: Mapped[list[Memo]] = relationship(order_by=Memo.id, cascade="all, delete-orphan")

    @property
    def paid(self) -> Decimal:
        return sum((p.amount for p in self.payments if p.shelf is None), Decimal(0))

    @property
    def started(self) -> bool:
        return any(s.started_at for s in self.stages)

    @property
    def paused(self) -> bool:
        return any(i.blocks and i.resolved_at is None for i in self.issues)


class OrderStage(Base):
    __tablename__ = "order_stages"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    stage_id: Mapped[int] = mapped_column(ForeignKey("stages.id"), index=True)
    position: Mapped[int] = mapped_column()
    hours: Mapped[Decimal] = mapped_column(Numeric(6, 1), server_default="0")
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))

    stage: Mapped[Stage] = relationship()
    user: Mapped[User | None] = relationship()


class OrderMaterial(Base):
    __tablename__ = "order_materials"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    material_id: Mapped[int] = mapped_column(ForeignKey("materials.id"), index=True)
    quantity: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    used: Mapped[Decimal] = mapped_column(Numeric(12, 2), server_default="0")  # o que já saiu do estoque
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), server_default="0")  # preço do dia, para o lucro não mudar depois

    material: Mapped[Material] = relationship()


class Payment(Shelvable, Base):
    __tablename__ = "payments"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    method: Mapped[str] = mapped_column(String(20), server_default="pix")
    paid_on: Mapped[date] = mapped_column(index=True)


class OrderFile(Shelvable, Base):
    __tablename__ = "order_files"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    name: Mapped[str] = mapped_column(String(160))
    mime: Mapped[str] = mapped_column(String(40))
    data: Mapped[bytes] = deferred(mapped_column(LargeBinary))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    user: Mapped[User | None] = relationship()


class Event(Base):
    """O histórico do pedido: quem fez o quê e quando."""
    __tablename__ = "events"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    text: Mapped[str] = mapped_column(String(300))
    money: Mapped[bool] = mapped_column(server_default="false")  # fala de valores: só a gestão vê
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    user: Mapped[User | None] = relationship()


class Issue(Base):
    """Aviso da oficina para a gestão: peça com defeito, máquina parada, material acabando."""
    __tablename__ = "issues"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int | None] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    material_id: Mapped[int | None] = mapped_column(ForeignKey("materials.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    text: Mapped[str] = mapped_column(String(500))
    blocks: Mapped[bool] = mapped_column(server_default="false")  # o pedido para até a gestão resolver
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)

    user: Mapped[User | None] = relationship()
    order: Mapped[Order | None] = relationship(overlaps="issues")
    material: Mapped[Material | None] = relationship()
