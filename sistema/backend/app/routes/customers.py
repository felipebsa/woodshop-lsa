from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import manager
from app.database import get_db
from app.models import Customer, Order, OrderStatus, Payment, User
from app.schemas.base import Id, Input, required, text

router = APIRouter(prefix="/customers", tags=["customers"])


class CustomerInput(Input):
    name: required(120)
    kind: Literal["person", "company"] = "person"
    phone: text(30) = ""
    address: text(250) = ""
    notes: text(2000) = ""


def _with_numbers(db: Session, customers: list[Customer]) -> list[dict]:
    ids = [c.id for c in customers]
    in_use = (Order.customer_id.in_(ids), Order.shelf.is_(None), Order.status.in_([OrderStatus.ACTIVE, OrderStatus.DELIVERED]))
    orders = {id: (total, active, value) for id, total, active, value in db.execute(select(Order.customer_id, func.count(), func.count().filter(Order.status == OrderStatus.ACTIVE), func.sum(Order.price)).where(*in_use).group_by(Order.customer_id))}
    paid = dict(db.execute(select(Order.customer_id, func.sum(Payment.amount)).join(Payment).where(*in_use, Payment.shelf.is_(None)).group_by(Order.customer_id)).all())
    rows = []
    for c in customers:
        total, active, value = orders.get(c.id, (0, 0, 0))
        rows.append({"id": c.id, "name": c.name, "kind": c.kind, "phone": c.phone, "address": c.address, "notes": c.notes, "shelf": c.shelf, "orders": total, "active": active, "total": float(value), "owes": max(0.0, float(value - paid.get(c.id, 0)))})
    return rows


@router.get("")
def list_customers(archived: bool = False, _: User = Depends(manager), db: Session = Depends(get_db)):
    return _with_numbers(db, list(db.execute(select(Customer).where(Customer.shelf == "archive" if archived else Customer.shelf.is_(None)).order_by(func.lower(Customer.name))).scalars()))


def get_customer(db: Session, customer_id: int) -> Customer:
    customer = db.get(Customer, customer_id)
    if customer is None or customer.shelf == "trash":
        raise HTTPException(404, "Este cliente não existe mais ou está na lixeira.")
    return customer


@router.get("/{customer_id}")
def read_customer(customer_id: Id, _: User = Depends(manager), db: Session = Depends(get_db)):
    return _with_numbers(db, [get_customer(db, customer_id)])[0]


@router.post("", status_code=201)
def create_customer(data: CustomerInput, _: User = Depends(manager), db: Session = Depends(get_db)):
    customer = Customer(**data.model_dump())
    db.add(customer)
    db.commit()
    return _with_numbers(db, [customer])[0]


@router.put("/{customer_id}")
def edit_customer(customer_id: Id, data: CustomerInput, _: User = Depends(manager), db: Session = Depends(get_db)):
    customer = get_customer(db, customer_id)
    for key, value in data.model_dump().items():
        setattr(customer, key, value)
    db.commit()
    return _with_numbers(db, [customer])[0]
