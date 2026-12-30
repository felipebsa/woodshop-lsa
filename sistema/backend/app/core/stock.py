from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Material, MoveReason, Order, OrderMaterial, OrderStage, OrderStatus, StockMove, User

LIMIT = Decimal("9999999999")


def move_stock(db: Session, material: Material, quantity: Decimal, reason: MoveReason, user: User | None, order_id: int | None = None) -> None:
    if not quantity:
        return
    if abs(material.stock + quantity) > LIMIT:
        raise HTTPException(422, "Quantidade grande demais.")
    material.stock += quantity
    db.add(StockMove(material_id=material.id, order_id=order_id, user_id=user.id if user else None, quantity=quantity, reason=reason))


def use_materials(db: Session, order: Order, user: User | None) -> None:
    """O pedido começou: o material sai do estoque. O que não houver continua faltando e segue na lista de compras."""
    for line in order.materials:
        take = min(line.quantity - line.used, max(line.material.stock, Decimal(0)))
        if take > 0:
            move_stock(db, line.material, -take, MoveReason.USE, user, order.id)
            line.used += take


def return_materials(db: Session, order: Order, user: User | None) -> None:
    for line in order.materials:
        if line.used:
            move_stock(db, line.material, line.used, MoveReason.RETURN, user, order.id)
            line.used = Decimal(0)


def serve_started_orders(db: Session, user: User | None) -> None:
    """Chegou material: quem já tinha começado com falta recebe primeiro."""
    db.flush()
    orders = db.execute(
        select(Order)
        .where(
            Order.status == OrderStatus.ACTIVE, Order.shelf.is_(None),
            Order.stages.any(OrderStage.started_at.is_not(None)),
            Order.materials.any(OrderMaterial.used < OrderMaterial.quantity),
        )
        .order_by(Order.pinned.desc(), Order.due_date, Order.id)
    ).scalars()
    for order in orders:
        use_materials(db, order, user)
