from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.login_limit import check_limit, visitor_ip
from app.database import get_db
from app.models import CustomerKind, Order, OrderStatus

router = APIRouter(tags=["public"])


@router.get("/track/{token}")
def track(token: Annotated[str, Path(max_length=40)], request: Request, db: Session = Depends(get_db)):
    """O que o cliente vê pelo link: só o andamento. Nada de valores, atraso previsto, telefone ou material."""
    check_limit({f"link|{visitor_ip(request)}": 200})
    order = db.execute(select(Order).where(Order.share_token == token, Order.shelf.is_(None))).scalar_one_or_none()
    if order is None or order.status not in (OrderStatus.ACTIVE, OrderStatus.DELIVERED):
        raise HTTPException(404, "Este link não vale mais. Fale com a LSA para receber outro.")
    return {
        "title": order.title, "customer": order.customer.name if order.customer.kind == CustomerKind.COMPANY else order.customer.name.split()[0], "due_date": order.due_date, "delivered_at": order.delivered_at,
        "stages": [{"name": s.stage.name, "state": "done" if s.finished_at else "doing" if s.started_at else "next"} for s in order.stages],
    }
