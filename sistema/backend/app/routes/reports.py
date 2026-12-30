import io
from collections import defaultdict
from datetime import date, timedelta

from fastapi import APIRouter, Depends, Query, Response
from openpyxl import Workbook
from openpyxl.styles import Font
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.core.clock import local_day, now, today
from app.core.plan_data import CARD, load_plan
from app.core.preferences import read_settings
from app.core.present import STATUS_NAMES, costs, issue_view, order_card
from app.core.security import manager
from app.core.workspace import read_workspace
from app.database import get_db
from app.models import Customer, Issue, Material, Order, OrderStatus, Payment, User

router = APIRouter(tags=["reports"])


@router.get("/overview")
def overview(_: User = Depends(manager), db: Session = Depends(get_db)):
    """A tela Hoje: só o que pede uma decisão."""
    plan, day = load_plan(db), today()
    cards = [order_card(i.order, i, True) for i in plan.queue]
    issues = db.execute(select(Issue).where(Issue.resolved_at.is_(None)).options(joinedload(Issue.user), joinedload(Issue.order).joinedload(Order.customer), joinedload(Issue.material)).order_by(Issue.blocks.desc(), Issue.id.desc())).scalars()
    quotes = db.execute(select(Order).where(Order.status == OrderStatus.QUOTE, Order.shelf.is_(None), Order.created_at < now() - timedelta(3)).options(*CARD).order_by(Order.id.desc()).limit(20)).scalars()
    # quem já recebeu o móvel e ainda deve
    owing = [o for o in db.execute(select(Order).where(Order.status == OrderStatus.DELIVERED, Order.shelf.is_(None)).options(*CARD).order_by(Order.delivered_at)).scalars() if o.price > o.paid]
    return {
        "today": day,
        "orders": cards,
        "issues": [issue_view(i) for i in issues if not (i.order and i.order.shelf)],
        "to_buy": [{"id": l.material.id, "name": l.material.name, "unit": l.material.unit, "color": l.material.color, "quantity": float(l.for_orders), "buy_by": l.buy_by, "orders": len(l.orders)} for l in plan.to_buy if l.for_orders],
        "quiet_quotes": [order_card(o, None, True) for o in quotes],
        "owing": [order_card(o, None, True) for o in owing[:50]],
        "quotes": db.execute(select(func.count(Order.id)).where(Order.status == OrderStatus.QUOTE, Order.shelf.is_(None))).scalar_one(),
        "to_receive": float(sum(max(0, i.order.price - i.order.paid) for i in plan.queue) + sum(o.price - o.paid for o in owing)),
    }


def _months(count: int) -> list[date]:
    first = today().replace(day=1)
    months = [first]
    while len(months) < count:
        first = (first - timedelta(1)).replace(day=1)
        months.append(first)
    return months[::-1]


@router.get("/reports")
def reports(months: int = Query(6, ge=1, le=24), _: User = Depends(manager), db: Session = Depends(get_db)):
    window = _months(months)
    hour_price = read_settings(db).hour_price
    rows = {m: {"month": m, "delivered": 0, "on_time": 0, "with_due": 0, "billed": 0.0, "received": 0.0, "profit": 0.0} for m in window}
    stages, kinds, used, customers = defaultdict(lambda: {"work": 0.0, "wait": 0.0, "count": 0}), defaultdict(float), {}, defaultdict(float)
    start = window[0]
    delivered = db.execute(select(Order).where(Order.status == OrderStatus.DELIVERED, Order.shelf.is_distinct_from("trash"), Order.delivered_at >= start - timedelta(1)).options(*CARD)).scalars()
    for o in delivered:
        day = local_day(o.delivered_at)
        row = rows.get(day.replace(day=1))
        if row is None:
            continue
        row["delivered"] += 1
        row["billed"] += float(o.price)
        row["profit"] += costs(o, hour_price)["profit"]
        if o.due_date:
            row["with_due"] += 1
            row["on_time"] += day <= o.due_date
        kinds[o.customer.kind] += float(o.price)
        customers[(o.customer.id, o.customer.name)] += float(o.price)
        ready = o.approved_at
        for s in o.stages:
            if s.started_at and s.finished_at:
                line = stages[(s.stage.position, s.stage.name)]
                line["work"] += (s.finished_at - s.started_at).total_seconds() / 86400
                line["wait"] += max(0, (s.started_at - ready).total_seconds() / 86400) if ready else 0
                line["count"] += 1
                ready = s.finished_at
        for m in o.materials:
            line = used.setdefault(m.material_id, {"id": m.material_id, "name": m.material.name, "unit": m.material.unit, "color": m.material.color, "quantity": 0.0, "cost": 0.0})
            line["quantity"] += float(m.quantity)
            line["cost"] += float(m.quantity * m.unit_price)
    for amount, day in db.execute(select(Payment.amount, Payment.paid_on).join(Order).where(Payment.shelf.is_(None), Order.shelf.is_distinct_from("trash"), Payment.paid_on >= start)):
        if day.replace(day=1) in rows:
            rows[day.replace(day=1)]["received"] += float(amount)
    return {
        "months": list(rows.values()),
        "stages": [{"name": name, "work": round(v["work"] / v["count"], 1), "wait": round(v["wait"] / v["count"], 1)} for (_, name), v in sorted(stages.items())],
        "kinds": {"person": kinds["person"], "company": kinds["company"]},
        "materials": sorted(used.values(), key=lambda m: -m["cost"])[:10],
        "customers": [{"id": id, "name": name, "total": total} for (id, name), total in sorted(customers.items(), key=lambda c: -c[1])[:10]],
    }


@router.get("/search")
def search(q: str = Query(min_length=1, max_length=100), _: User = Depends(manager), db: Session = Depends(get_db)):
    words = [w.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") for w in q.replace("\0", "").split()]
    if not words:
        return {"orders": [], "customers": [], "materials": []}

    def every(*columns):
        joined = columns[0]
        for c in columns[1:]:
            joined = joined + " " + c
        return [joined.ilike(f"%{w}%") for w in words]

    number = q.strip().removeprefix("#")
    by_number = Order.id == int(number) if number.isdecimal() and len(number) < 9 else None
    texts = every(Order.title, Customer.name, Order.external_ref)
    orders = db.execute(select(Order).join(Customer).where(Order.shelf.is_(None), by_number if by_number is not None else texts[0], *(texts[1:] if by_number is None else [])).options(joinedload(Order.customer)).order_by(Order.id.desc()).limit(8)).scalars()
    return {
        "orders": [{"id": o.id, "title": o.title, "customer": o.customer.name, "status": o.status} for o in orders],
        "customers": [{"id": c.id, "name": c.name, "phone": c.phone} for c in db.execute(select(Customer).where(Customer.shelf.is_(None), *every(Customer.name, Customer.phone)).order_by(Customer.name).limit(6)).scalars()],
        "materials": [{"id": m.id, "name": m.name, "color": m.color} for m in db.execute(select(Material).where(Material.shelf.is_(None), *every(Material.name)).order_by(Material.name).limit(6)).scalars()],
    }


def _safe(value):
    """Texto que começa com = + - @ viraria fórmula ao abrir no Excel."""
    return "'" + value if isinstance(value, str) and value[:1] in "=+-@\t\r" and value else value


@router.get("/export")
def export(_: User = Depends(manager), db: Session = Depends(get_db)):
    """Tudo em uma planilha: pedidos, materiais e clientes."""
    book = Workbook()

    def tab(name: str, header: list[str], lines, first=False):
        ws = book.active if first else book.create_sheet()
        ws.title = name
        ws.append(header)
        for line in lines:
            ws.append([_safe(v) for v in line])
        for cell in ws[1]:
            cell.font = Font(bold=True)
        for column in ws.columns:
            ws.column_dimensions[column[0].column_letter].width = min(45, max(len(str(c.value or "")) for c in column) + 3)
        ws.freeze_panes = "A2"

    columns = read_workspace(db).columns

    def own(column, value):
        if column.type == "check":
            return "sim" if value else ""
        return date.fromisoformat(value) if column.type == "date" and isinstance(value, str) else value

    orders = db.execute(select(Order).where(Order.shelf.is_distinct_from("trash")).options(*CARD).order_by(Order.id)).scalars().all()
    tab("Pedidos", ["Nº", "Cliente", "Pedido", "Situação", "Etapa atual", "Entrega", "Entregue em", "Valor", "Recebido", "Falta receber", "Nº no CorteCloud", *(c.name for c in columns)], [
        [o.id, o.customer.name, o.title, STATUS_NAMES[o.status], next((s.stage.name for s in o.stages if not s.finished_at), "") if o.status == OrderStatus.ACTIVE else "", o.due_date,
         local_day(o.delivered_at) if o.delivered_at else None, float(o.price), float(o.paid), float(o.price - o.paid), o.external_ref, *(own(c, o.custom.get(c.key)) for c in columns)] for o in orders], first=True)
    tab("Materiais", ["Material", "Estoque", "Unidade", "Mínimo", "Preço", "Fornecedor", "Onde fica"], [
        [m.name, float(m.stock), m.unit, float(m.min_stock), float(m.price), m.supplier, m.place] for m in db.execute(select(Material).where(Material.shelf.is_distinct_from("trash")).order_by(Material.name)).scalars()])
    tab("Clientes", ["Nome", "Tipo", "Telefone", "Endereço", "Observações"], [
        [c.name, "Empresa" if c.kind == "company" else "Pessoa", c.phone, c.address, c.notes] for c in db.execute(select(Customer).where(Customer.shelf.is_distinct_from("trash")).order_by(Customer.name)).scalars()])
    out = io.BytesIO()
    book.save(out)
    return Response(out.getvalue(), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", headers={"Content-Disposition": f'attachment; filename="lsa-{today()}.xlsx"'})
