from datetime import datetime

from app.models import Order, User


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


def take_snapshot(order: Order, user: User) -> None:
    order.snapshot = {
        "user_id": user.id, "status": order.status, "approved_at": _iso(order.approved_at), "delivered_at": _iso(order.delivered_at),
        "stages": [{"id": s.id, "started_at": _iso(s.started_at), "finished_at": _iso(s.finished_at), "user_id": s.user_id} for s in order.stages],
    }
