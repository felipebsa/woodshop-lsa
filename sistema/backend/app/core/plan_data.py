from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.clock import today
from app.core.planner import Plan, build_plan
from app.core.preferences import read_settings
from app.models import Customer, Material, Memo, Order, OrderMaterial, OrderStage, OrderStatus, Purchase, Stage

CARD = (
    joinedload(Order.customer).selectinload(Customer.memos).joinedload(Memo.user),
    selectinload(Order.memos).joinedload(Memo.user),
    selectinload(Order.stages).joinedload(OrderStage.stage),
    selectinload(Order.stages).joinedload(OrderStage.user),
    selectinload(Order.materials).joinedload(OrderMaterial.material),
    selectinload(Order.payments),
    selectinload(Order.issues),
)


def load_plan(db: Session, extra: Order | None = None) -> Plan:
    """extra: um pedido que ainda não existe, para saber quando ele ficaria pronto."""
    orders = list(db.execute(select(Order).where(Order.status == OrderStatus.ACTIVE, Order.shelf.is_(None)).options(*CARD)).scalars())
    if extra is not None:
        orders = [o for o in orders if o.id != extra.id] + [extra]
    return build_plan(
        orders,
        db.execute(select(Material).where(Material.shelf.is_(None))).scalars().all(),
        db.execute(select(Purchase).where(Purchase.arrived_at.is_(None))).scalars().all(),
        db.execute(select(Stage)).scalars().all(),
        set(read_settings(db).work_days),
        today(),
    )
