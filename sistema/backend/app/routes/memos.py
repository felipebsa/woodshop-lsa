"""Recados da gestão para a oficina."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.clock import now
from app.core.present import memo_view
from app.core.security import current_user, manager
from app.database import get_db, one_at_a_time
from app.models import Customer, Memo, Order, Role, User
from app.routes.orders import editable, get_order
from app.schemas.base import Id, Input, required

router = APIRouter(prefix="/memos", tags=["memos"])


class MemoText(Input):
    text: required(1000)


class MemoInput(MemoText):
    order_id: Id | None = None
    customer_id: Id | None = None


@router.get("")
def list_memos(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """A gestão vê todos, com quem já leu. A oficina recebe aqui só os gerais: os outros vêm dentro de cada pedido."""
    query = select(Memo, Order, Customer).outerjoin(Order, Memo.order_id == Order.id).outerjoin(Customer, Memo.customer_id == Customer.id).where(Memo.removed_at.is_(None)).options(joinedload(Memo.user)).order_by(Memo.id.desc())
    if user.role != Role.MANAGER:
        query = query.where(Memo.order_id.is_(None), Memo.customer_id.is_(None))
    return [
        memo_view(memo) | {
            "order": {"id": order.id, "title": order.title, "customer": order.customer.name} if order else None,
            "customer": {"id": customer.id, "name": customer.name} if customer else None,
        }
        for memo, order, customer in db.execute(query) if not (order and order.shelf or customer and customer.shelf)
    ]


@router.post("", status_code=201)
def write_memo(data: MemoInput, user: User = Depends(manager), db: Session = Depends(get_db)):
    if data.order_id and data.customer_id:
        raise HTTPException(422, "Escolha um pedido ou um cliente, não os dois.")
    if data.order_id:
        editable(get_order(db, data.order_id, user))
    if data.customer_id:
        customer = db.get(Customer, data.customer_id)
        if customer is None or customer.shelf:
            raise HTTPException(404, "Este cliente não existe mais ou está guardado.")
    memo = Memo(user_id=user.id, seen=[], **data.model_dump())
    db.add(memo)
    db.commit()
    return memo_view(memo)


def _memo(db: Session, memo_id: int) -> Memo:
    one_at_a_time(db)
    memo = db.get(Memo, memo_id)
    if memo is None:
        raise HTTPException(404, "Este recado não existe mais.")
    return memo


@router.put("/{memo_id}")
def edit_memo(memo_id: Id, data: MemoText, _: User = Depends(manager), db: Session = Depends(get_db)):
    memo = _memo(db, memo_id)
    if memo.text != data.text:
        memo.text, memo.seen = data.text, []  # mudou o que estava escrito: precisa ser lido de novo
    db.commit()
    return memo_view(memo)


@router.post("/{memo_id}/remove")
def remove_memo(memo_id: Id, removed: bool = True, _: User = Depends(manager), db: Session = Depends(get_db)):
    _memo(db, memo_id).removed_at = now() if removed else None
    db.commit()
    return {}


@router.post("/{memo_id}/seen")
def see_memo(memo_id: Id, user: User = Depends(current_user), db: Session = Depends(get_db)):
    memo = _memo(db, memo_id)
    if memo.order_id:
        get_order(db, memo.order_id, user)
    if memo.removed_at is None and all(s["id"] != user.id for s in memo.seen):
        memo.seen = [*memo.seen, {"id": user.id, "name": user.name, "at": now().isoformat()}]
    db.commit()
    return memo_view(memo)
