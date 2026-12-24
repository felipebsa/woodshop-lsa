import secrets
from decimal import ROUND_UP, Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, nulls_last, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.clock import now
from app.core.plan_data import CARD, load_plan
from app.core.preferences import read_settings
from app.core.present import STATUS_NAMES, order_card, order_sheet
from app.core.security import current_user, manager
from app.core.snapshot import take_snapshot
from app.core.stock import move_stock, serve_started_orders
from app.core.workspace import clean_value, read_workspace
from app.database import get_db, one_at_a_time
from app.models import Customer, Event, Material, MoveReason, Order, OrderFile, OrderMaterial, OrderStage, OrderStatus, Payment, Role, Stage, User
from app.schemas.base import Id
from app.schemas.order import BulkInput, CellsInput, Estimate, OrderInput, PaymentInput, StatusInput, TaskToggle

router = APIRouter(prefix="/orders", tags=["orders"])

SHEET = (*CARD, selectinload(Order.files).joinedload(OrderFile.user), selectinload(Order.events).joinedload(Event.user))


def log(db: Session, order: Order, user: User | None, text: str, money: bool = False) -> None:
    db.add(Event(order_id=order.id, user_id=user.id if user else None, text=text[:300], money=money))


def get_order(db: Session, order_id: int, user: User) -> Order:
    order = db.execute(select(Order).where(Order.id == order_id).options(*SHEET).execution_options(populate_existing=True)).scalar_one_or_none()
    # a oficina só enxerga o que foi aprovado e está em uso
    if order is None or order.shelf == "trash" or user.role != Role.MANAGER and (order.shelf or order.status not in (OrderStatus.ACTIVE, OrderStatus.DELIVERED)):
        raise HTTPException(404, "Este pedido não existe mais ou está na lixeira.")
    return order


def editable(order: Order) -> Order:
    if order.shelf:
        raise HTTPException(409, "Este pedido está guardado. Restaure antes de mudar.")
    return order


def sheet(db: Session, order_id: int, user: User) -> dict:
    db.expire_all()
    order = get_order(db, order_id, user)
    item = load_plan(db).by_id.get(order.id) if order.status == OrderStatus.ACTIVE else None
    return order_sheet(order, item, user.role == Role.MANAGER, read_settings(db).hour_price, read_workspace(db).columns)


View = Literal["active", "quote", "delivered", "lost", "archive", "all"]
Filter = Literal["", "late", "waiting", "ready", "doing", "paused", "done", "outsourced", "unpaid"]


STATES = ("paused", "waiting", "ready", "doing", "done")


def _sorted(items: list, sort: str, desc: bool) -> list:
    """Em produção: sem escolha, vale a ordem da fila. Célula vazia fica sempre no fim."""
    def value(i):
        o = i.order
        match sort:
            case "title": return o.title.lower()
            case "customer": return o.customer.name.lower()
            case "due_date": return o.due_date
            case "price": return o.price
            case "paid": return o.paid / o.price if o.price else None
            case "status": return STATES.index(i.state)
            case "progress": return sum(bool(s.finished_at) for s in o.stages) / max(1, len(o.stages))
            case _: return o.custom.get(sort)
    if not sort:
        return items
    pairs = [(value(i), i) for i in items]
    filled = [p for p in pairs if p[0] is not None]
    # uma coluna que mudou de tipo pode ter misturado número e texto
    filled.sort(key=lambda p: (isinstance(p[0], str), p[0]), reverse=desc)
    return [i for _, i in filled] + [i for v, i in pairs if v is None]


def _sql_order(db: Session, sort: str, desc: bool) -> list:
    paid = select(func.coalesce(func.sum(Payment.amount), 0)).where(Payment.order_id == Order.id, Payment.shelf.is_(None)).correlate(Order).scalar_subquery()
    known = {"title": func.lower(Order.title), "customer": func.lower(Customer.name), "due_date": Order.due_date, "price": Order.price, "paid": paid / func.nullif(Order.price, 0)}
    if any(c.key == sort for c in read_workspace(db).columns):
        known[sort] = Order.custom[sort]  # o banco já ordena número como número e texto como texto
    key = known.get(sort, Order.id)
    return [nulls_last(key.desc() if desc else key.asc()), Order.id.desc()]


@router.get("")
def list_orders(
    view: View = "active", filter: Filter = "", search: str = Query("", max_length=100), customer_id: Id | None = None, material_id: Id | None = None,
    sort: str = Query("", pattern=r"^[a-z0-9_]{0,24}$"), desc: bool = False,
    page: int = Query(1, ge=1, le=100_000), limit: int = Query(40, ge=1, le=200),
    user: User = Depends(manager), db: Session = Depends(get_db),
):
    words = search.lower().replace("\0", "").split()
    plan = load_plan(db)
    counts = dict(db.execute(select(Order.status, func.count()).where(Order.shelf.is_(None)).group_by(Order.status)).all())
    counts["archive"] = db.execute(select(func.count(Order.id)).where(Order.shelf == "archive")).scalar_one()

    if view == "active" and not customer_id and not material_id:
        # a situação e a previsão vêm da fila, então o filtro acontece aqui
        def fits(i):
            o = i.order
            return {
                "": True, "late": i.risk in ("late", "risk"), "outsourced": o.customer.kind == "company", "unpaid": o.price > o.paid,
            }.get(filter, i.state == filter) and all(w == f"#{o.id}" or w in f"{o.title} {o.customer.name} {o.external_ref}".lower() for w in words)
        found = _sorted([i for i in plan.queue if fits(i)], sort, desc)
        sums = sum((i.order.price for i in found), Decimal(0)), sum((i.order.paid for i in found), Decimal(0))
        total, rows = len(found), [order_card(i.order, i, True) for i in found[(page - 1) * limit:page * limit]]
    else:
        query = select(Order).join(Customer)
        if view == "archive":
            query = query.where(Order.shelf == "archive")
        else:
            query = query.where(Order.shelf.is_(None))
            if view != "all":
                query = query.where(Order.status == view)
        if customer_id:
            query = query.where(Order.customer_id == customer_id)
        if material_id:
            query = query.where(Order.materials.any(OrderMaterial.material_id == material_id))
        for word in words:
            safe = word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            query = query.where(or_(Order.title.ilike(f"%{safe}%"), Customer.name.ilike(f"%{safe}%"), Order.external_ref.ilike(f"%{safe}%"), *([Order.id == int(word[1:])] if word[1:].isdecimal() and word[0] == "#" and len(word) < 10 else [])))
        ids = query.with_only_columns(Order.id).subquery()
        total, price = db.execute(select(func.count(), func.coalesce(func.sum(Order.price), 0)).join(ids, ids.c.id == Order.id)).one()
        sums = price, db.execute(select(func.coalesce(func.sum(Payment.amount), 0)).join(ids, ids.c.id == Payment.order_id).where(Payment.shelf.is_(None))).scalar_one()
        order_by = _sql_order(db, sort, desc) if sort else [Order.delivered_at.desc() if view == "delivered" else Order.id.desc()]
        rows = [order_card(o, plan.by_id.get(o.id), True) for o in db.execute(query.options(*CARD).order_by(*order_by).limit(limit).offset((page - 1) * limit)).scalars()]
    return {"items": rows, "total": total, "pages": max(1, -(-total // limit)), "counts": counts, "sums": {"price": float(sums[0]), "paid": float(sums[1])}}


def _fill(db: Session, order: Order, data: Estimate | OrderInput) -> None:
    """Etapas e materiais. O que já aconteceu com uma etapa e o que já saiu do estoque continuam valendo."""
    stages = {s.id: s for s in db.execute(select(Stage)).scalars()}
    wanted = [line for line in data.stages if line.stage_id in stages]
    if len(wanted) != len(data.stages) or len({line.stage_id for line in wanted}) != len(wanted):
        raise HTTPException(422, "Uma das etapas não existe mais. Atualize a página.")
    before = {s.stage_id: s for s in order.stages}
    for id, s in before.items():
        if s.started_at and id not in {line.stage_id for line in wanted}:
            raise HTTPException(409, f"{s.stage.name} já começou neste pedido e não pode sair.")
    order.stages = []
    for position, line in enumerate(sorted(wanted, key=lambda line: (stages[line.stage_id].position, line.stage_id))):
        s = before.get(line.stage_id) or OrderStage(stage_id=line.stage_id, stage=stages[line.stage_id])
        s.position, s.hours = position, line.hours
        order.stages.append(s)

    wanted = {}
    for line in data.materials:
        wanted[line.material_id] = wanted.get(line.material_id, Decimal(0)) + line.quantity
    materials = {m.id: m for m in db.execute(select(Material).where(Material.id.in_(wanted))).scalars()}
    if len(materials) != len(wanted):
        raise HTTPException(422, "Um dos materiais não existe mais. Atualize a página.")
    before = {m.material_id: m for m in order.materials}
    order.materials = [
        before.get(id) or OrderMaterial(material_id=id, material=materials[id], used=Decimal(0), unit_price=materials[id].price)
        for id in wanted
    ]
    for line in order.materials:
        line.quantity = wanted[line.material_id]


def suggest(order: Order, pricing, preferences) -> dict:
    """O preço sugerido. Projeto: material com perda, horas e margem. Tabela: serviços avulsos, já com o lucro no preço."""
    services = sum((s.quantity * s.price for s in pricing.services), Decimal(0))
    material = sum((m.quantity * m.unit_price for m in order.materials), Decimal(0))
    if pricing.mode == "table":
        price, labor, waste = services + material + pricing.extra, Decimal(0), Decimal(0)
    else:
        waste = material * preferences.waste / 100
        labor = sum((s.hours for s in order.stages), Decimal(0)) * preferences.hour_price
        price = (material + waste + labor) / (1 - Decimal(pricing.margin) / 100) + services + pricing.extra
        price = (price / 10).quantize(Decimal(1), ROUND_UP) * 10
    profit = price - material - waste - labor - pricing.extra - (services if pricing.mode == "project" else 0)
    return {k: round(float(v), 2) for k, v in {"price": price, "material": material, "waste": waste, "labor": labor, "services": services, "extra": pricing.extra, "profit": profit}.items()}


@router.post("/estimate")
def estimate(data: Estimate, _: User = Depends(manager), db: Session = Depends(get_db)):
    """Quanto cobrar e que dia dá para prometer, contando tudo o que já está na fila."""
    draft = Order(id=data.id or 2**31 - 1, title="", status=OrderStatus.ACTIVE, pinned=False, customer_material=False, customer_material_arrived=False, stages=[], materials=[], issues=[])
    with db.no_autoflush:
        _fill(db, draft, data)
        for line in draft.stages:
            line.stage_id = line.stage.id
        item = load_plan(db, draft).by_id[draft.id]
        result = suggest(draft, data.pricing, read_settings(db)) | {
            "forecast": item.forecast,
            "missing": [{"name": m.material.name, "unit": m.material.unit, "quantity": float(m.quantity), "arrives_on": m.arrives_on} for m in item.missing],
        }
    db.rollback()
    return result


FIELDS = ("title", "due_date", "price", "source", "external_ref", "address", "notes", "pinned", "customer_material")


def _save(db: Session, order: Order, data: OrderInput) -> None:
    if data.new_customer:
        customer = Customer(**data.new_customer.model_dump())
        db.add(customer)
    else:
        customer = db.get(Customer, data.customer_id) if data.customer_id else None
        if customer is None or customer.shelf:
            raise HTTPException(422, "Escolha o cliente deste pedido.")
    order.customer = customer
    for field in FIELDS:
        setattr(order, field, getattr(data, field))
    order.checklist = [t.model_dump() for t in data.checklist]
    order.pricing = data.pricing.model_dump(mode="json")


@router.post("", status_code=201)
def create_order(data: OrderInput, user: User = Depends(manager), db: Session = Depends(get_db)):
    one_at_a_time(db)
    order = Order(status=OrderStatus.ACTIVE if data.approve else OrderStatus.QUOTE, approved_at=now() if data.approve else None)
    with db.no_autoflush:
        _save(db, order, data)
        _fill(db, order, data)
    db.add(order)
    db.flush()
    log(db, order, user, "Criou o pedido, já aprovado" if data.approve else "Criou o orçamento")
    db.commit()
    return sheet(db, order.id, user)


@router.get("/{order_id}")
def read_order(order_id: Id, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return sheet(db, order_id, user)


@router.put("/{order_id}")
def edit_order(order_id: Id, data: OrderInput, user: User = Depends(manager), db: Session = Depends(get_db)):
    one_at_a_time(db)
    order = editable(get_order(db, order_id, user))
    old_due, old_price, used = order.due_date, order.price, {m.material_id: (m.material, m.used) for m in order.materials}
    with db.no_autoflush:
        _save(db, order, data)
        _fill(db, order, data)
    # tirou ou diminuiu um material que já tinha saído: a diferença volta para o estoque
    lines = {m.material_id: m for m in order.materials}
    for id, (material, amount) in used.items():
        keep = min(amount, lines[id].quantity) if id in lines else Decimal(0)
        move_stock(db, material, amount - keep, MoveReason.RETURN, user, order.id)
        if id in lines:
            lines[id].used = keep
    db.flush()
    if order.status == OrderStatus.ACTIVE and order.started:
        serve_started_orders(db, user)
    order.snapshot = None  # as etapas podem ter mudado: não há mais para onde desfazer
    log(db, order, user, "Editou o pedido")
    if old_due != order.due_date and order.due_date:
        log(db, order, user, f"Mudou a entrega para {order.due_date:%d/%m/%Y}")
    if old_price != order.price:
        log(db, order, user, f"Mudou o valor de R$ {old_price} para R$ {order.price}".replace(".", ","), money=True)
    db.commit()
    return sheet(db, order.id, user)


@router.post("/bulk")
def bulk(data: BulkInput, user: User = Depends(manager), db: Session = Depends(get_db)):
    one_at_a_time(db)
    orders = db.execute(select(Order).where(Order.id.in_(data.ids), Order.shelf.is_(None))).scalars().all()
    before = [{"id": o.id, "pinned": o.pinned, "due_date": o.due_date} for o in orders]
    for order in orders:
        if data.pinned is not None:
            order.pinned = data.pinned
            log(db, order, user, "Passou o pedido para a frente" if data.pinned else "Tirou o pedido da frente")
        if data.due_date is not None:
            order.due_date = data.due_date
            log(db, order, user, f"Mudou a entrega para {data.due_date:%d/%m/%Y}")
    db.commit()
    return before


@router.post("/cells")
def edit_cells(data: CellsInput, user: User = Depends(manager), db: Session = Depends(get_db)):
    """Edição direto na planilha, uma célula ou várias coladas de uma vez. Devolve como estava: enviar de volta desfaz."""
    one_at_a_time(db)
    orders = {o.id: o for o in db.execute(select(Order).where(Order.id.in_({c.id for c in data.changes}), Order.shelf.is_(None))).scalars()}
    columns = {c.key: c for c in read_workspace(db).columns}
    before = []
    for change in data.changes:
        order = orders.get(change.id)
        if order is None:
            raise HTTPException(409, "Um dos pedidos foi guardado ou apagado. Atualize a página.")
        old = {"id": order.id}
        for field in change.model_fields_set & {"title", "due_date", "price"}:
            value, was = getattr(change, field), getattr(order, field)
            if value is None and field != "due_date":
                raise HTTPException(422, "Este campo não pode ficar vazio.")
            if value == was:
                continue
            old[field] = was
            setattr(order, field, value)
            if field == "price":
                log(db, order, user, f"Mudou o valor de R$ {was} para R$ {value}".replace(".", ","), money=True)
            elif field == "due_date":
                log(db, order, user, f"Mudou a entrega para {value:%d/%m/%Y}" if value else "Tirou a data de entrega")
            else:
                log(db, order, user, f"Mudou o nome para {value}")
        custom = dict(order.custom)
        for key, value in change.custom.items():
            if key not in columns:
                raise HTTPException(409, "Esta coluna não existe mais. Atualize a página.")
            try:
                value = clean_value(columns[key], value)
            except ValueError as e:
                raise HTTPException(422, str(e))
            if value != custom.get(key):
                old.setdefault("custom", {})[key] = custom.get(key)
                custom[key] = value
                if value is None:
                    del custom[key]
        order.custom = custom
        if len(old) > 1:
            before.append(old)
    db.commit()
    return before


@router.post("/{order_id}/status")
def change_status(order_id: Id, data: StatusInput, user: User = Depends(manager), db: Session = Depends(get_db)):
    one_at_a_time(db)
    order = editable(get_order(db, order_id, user))
    if order.status == data.status:
        raise HTTPException(409, f"O pedido já está como {STATUS_NAMES[order.status]}.")
    if data.status in (OrderStatus.QUOTE, OrderStatus.LOST) and order.started:
        raise HTTPException(409, "A oficina já começou este pedido. Se ele foi cancelado, mande para a lixeira.")
    if data.status == OrderStatus.DELIVERED and order.status != OrderStatus.ACTIVE:
        raise HTTPException(409, "Aprove o orçamento antes de entregar.")
    take_snapshot(order, user)
    if data.status == OrderStatus.ACTIVE and order.status != OrderStatus.DELIVERED:
        order.approved_at = now()
    if data.status == OrderStatus.DELIVERED:
        for s in order.stages:
            if not s.finished_at:
                s.finished_at = now()
                s.user_id = s.user_id or user.id
    order.status = data.status
    order.delivered_at = now() if data.status == OrderStatus.DELIVERED else None
    log(db, order, user, {"quote": "Voltou para orçamento", "active": "Aprovou o pedido", "delivered": "Marcou como entregue", "lost": "O cliente não quis o orçamento"}[data.status])
    db.commit()
    return sheet(db, order.id, user)


@router.post("/{order_id}/duplicate", status_code=201)
def duplicate(order_id: Id, user: User = Depends(manager), db: Session = Depends(get_db)):
    source = get_order(db, order_id, user)
    if source.customer.shelf:
        raise HTTPException(409, "O cliente deste pedido está guardado. Restaure o cliente antes.")
    copy = Order(
        customer_id=source.customer_id, title=f"{source.title[:150]} (cópia)", status=OrderStatus.QUOTE, price=source.price, source=source.source, address=source.address,
        notes=source.notes, customer_material=source.customer_material, pricing=source.pricing, custom=source.custom, checklist=[{**t, "done": False} for t in source.checklist],
        stages=[OrderStage(stage_id=s.stage_id, position=s.position, hours=s.hours) for s in source.stages],
        materials=[OrderMaterial(material_id=m.material_id, quantity=m.quantity, unit_price=m.material.price) for m in source.materials if not m.material.shelf],
    )
    db.add(copy)
    db.flush()
    log(db, copy, user, f"Copiou do pedido #{source.id}")
    db.commit()
    return sheet(db, copy.id, user)


@router.post("/{order_id}/payments", status_code=201)
def add_payment(order_id: Id, data: PaymentInput, user: User = Depends(manager), db: Session = Depends(get_db)):
    order = editable(get_order(db, order_id, user))
    payment = Payment(order_id=order.id, **data.model_dump())
    db.add(payment)
    log(db, order, user, f"Registrou R$ {data.amount:.2f} recebidos".replace(".", ","), money=True)
    db.commit()
    return sheet(db, order.id, user) | {"payment_id": payment.id}


@router.post("/{order_id}/checklist")
def toggle_task(order_id: Id, data: TaskToggle, user: User = Depends(current_user), db: Session = Depends(get_db)):
    one_at_a_time(db)
    order = editable(get_order(db, order_id, user))
    if data.index >= len(order.checklist):
        raise HTTPException(409, "A lista mudou. Atualize a página.")
    order.checklist = [{**t, "done": data.done} if n == data.index else t for n, t in enumerate(order.checklist)]
    log(db, order, user, f"{'Marcou' if data.done else 'Desmarcou'} “{order.checklist[data.index]['text']}”")
    db.commit()
    return sheet(db, order.id, user)


@router.post("/{order_id}/customer-material")
def customer_material(order_id: Id, arrived: bool, user: User = Depends(current_user), db: Session = Depends(get_db)):
    order = editable(get_order(db, order_id, user))
    order.customer_material_arrived = arrived
    log(db, order, user, "O material do cliente chegou" if arrived else "O material do cliente ainda não chegou")
    db.commit()
    return sheet(db, order.id, user)


@router.post("/{order_id}/share")
def share(order_id: Id, on: bool, user: User = Depends(manager), db: Session = Depends(get_db)):
    """Link para o cliente acompanhar. Desligar invalida o link que já foi enviado."""
    order = editable(get_order(db, order_id, user))
    order.share_token = order.share_token or secrets.token_urlsafe(16) if on else None
    log(db, order, user, "Criou o link de acompanhamento" if on else "Desligou o link de acompanhamento")
    db.commit()
    return sheet(db, order.id, user)
