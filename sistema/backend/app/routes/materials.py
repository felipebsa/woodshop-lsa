from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.clock import now
from app.core.plan_data import load_plan
from app.core.present import material_view, offcut_view, purchase_view
from app.core.security import current_user, manager
from app.core.stock import move_stock, serve_started_orders
from app.database import get_db, one_at_a_time
from app.models import Material, MoveReason, Offcut, Purchase, Role, StockMove, User
from app.schemas.base import Amount, Day, Id, Input, Money, Quantity, required, text

router = APIRouter(tags=["materials"])
Side = Annotated[int, Field(ge=10, le=10_000)]


class MaterialInput(Input):
    name: required(120)
    category: Literal["sheet", "edge", "hardware", "other"]
    unit: required(20)
    min_stock: Quantity = 0
    price: Money = 0
    color: Annotated[str, Field(pattern=r"^#[0-9a-fA-F]{6}$")] = "#d9d4c7"
    supplier: text(120) = ""
    place: text(80) = ""


class NewMaterialInput(MaterialInput):
    stock: Quantity = 0


class CountInput(Input):
    stock: Quantity


class PurchaseInput(Input):
    material_id: Id
    quantity: Amount
    supplier: text(120) = ""
    expected_on: Day | None = None


class ArrivalInput(Input):
    quantity: Amount | None = None  # vazio: chegou tudo


class OffcutInput(Input):
    material_id: Id
    width: Side
    height: Side
    place: text(80) = ""


def get_material(db: Session, material_id: int) -> Material:
    material = db.get(Material, material_id)
    if material is None or material.shelf == "trash":
        raise HTTPException(404, "Este material não existe mais ou está na lixeira.")
    return material


@router.get("/materials")
def list_materials(archived: bool = False, user: User = Depends(current_user), db: Session = Depends(get_db)):
    money = user.role == Role.MANAGER
    if archived:
        return [material_view(m, money) for m in db.execute(select(Material).where(Material.shelf == "archive").order_by(Material.name)).scalars()]
    plan = load_plan(db)
    reserved, coming = {}, {}
    for item in plan.queue:
        short = {m.material.id: m.quantity for m in item.missing}
        for line in item.order.materials:
            need = line.quantity - line.used
            if need > 0:
                reserved[line.material_id] = reserved.get(line.material_id, 0) + need - min(need, short.get(line.material_id, 0))
    for p in db.execute(select(Purchase).where(Purchase.arrived_at.is_(None))).scalars():
        coming[p.material_id] = coming.get(p.material_id, 0) + p.quantity
    buy = {line.material.id: line for line in plan.to_buy}
    return [
        material_view(m, money) | {
            "reserved": float(reserved.get(m.id, 0)), "coming": float(coming.get(m.id, 0)),
            "to_buy": float(buy[m.id].for_orders + buy[m.id].for_minimum) if m.id in buy else 0,
        }
        for m in db.execute(select(Material).where(Material.shelf.is_(None)).order_by(Material.name)).scalars()
    ]


@router.post("/materials", status_code=201)
def create_material(data: NewMaterialInput, user: User = Depends(manager), db: Session = Depends(get_db)):
    material = Material(**data.model_dump(exclude={"stock"}), stock=0)
    db.add(material)
    db.flush()
    move_stock(db, material, data.stock, MoveReason.COUNT, user)
    db.commit()
    return material_view(material, True)


@router.get("/materials/{material_id}")
def read_material(material_id: Id, user: User = Depends(current_user), db: Session = Depends(get_db)):
    material = get_material(db, material_id)
    moves = db.execute(select(StockMove).where(StockMove.material_id == material.id).options(joinedload(StockMove.user), joinedload(StockMove.order)).order_by(StockMove.id.desc()).limit(40)).scalars()
    coming = db.execute(select(Purchase).where(Purchase.material_id == material.id, Purchase.arrived_at.is_(None)).order_by(Purchase.expected_on)).scalars()
    waiting = [
        {"id": i.order.id, "title": i.order.title, "customer": i.order.customer.name, "due_date": i.order.due_date, "quantity": float(sum(l.quantity - l.used for l in i.order.materials if l.material_id == material.id)), "short": float(sum(m.quantity for m in i.missing if m.material.id == material.id))}
        for i in load_plan(db).queue if any(l.material_id == material.id and l.quantity > l.used for l in i.order.materials)
    ]
    return material_view(material, user.role == Role.MANAGER) | {
        "orders": waiting, "coming": [purchase_view(p) for p in coming],
        "moves": [{"id": m.id, "quantity": float(m.quantity), "reason": m.reason, "created_at": m.created_at, "user": m.user.name if m.user else None, "order": {"id": m.order.id, "title": m.order.title} if m.order and m.order.shelf != "trash" else None} for m in moves],
    }


@router.put("/materials/{material_id}")
def edit_material(material_id: Id, data: MaterialInput, _: User = Depends(manager), db: Session = Depends(get_db)):
    material = get_material(db, material_id)
    for key, value in data.model_dump().items():
        setattr(material, key, value)
    db.commit()
    return material_view(material, True)


@router.post("/materials/{material_id}/count")
def count_material(material_id: Id, data: CountInput, user: User = Depends(manager), db: Session = Depends(get_db)):
    """Alguém contou: o sistema guarda a diferença. Devolve o valor de antes, para o Desfazer."""
    one_at_a_time(db)
    material = get_material(db, material_id)
    db.refresh(material)
    before = material.stock
    move_stock(db, material, data.stock - before, MoveReason.COUNT, user)
    if data.stock > before:
        serve_started_orders(db, user)
    db.commit()
    return {"before": float(before)}


@router.get("/purchases")
def purchases(_: User = Depends(manager), db: Session = Depends(get_db)):
    recent = select(Purchase).join(Material).options(joinedload(Purchase.material))
    return {
        "to_buy": [
            {
                **material_view(line.material, True), "for_orders": float(line.for_orders), "for_minimum": float(line.for_minimum), "buy_by": line.buy_by,
                "orders": [{"id": o.id, "title": o.title, "customer": o.customer.name} for o in line.orders],
            }
            for line in load_plan(db).to_buy
        ],
        "coming": [purchase_view(p) for p in db.execute(recent.where(Purchase.arrived_at.is_(None)).order_by(Purchase.expected_on.nulls_last(), Purchase.id)).scalars()],
        "arrived": [purchase_view(p) for p in db.execute(recent.where(Purchase.arrived_at.is_not(None)).order_by(Purchase.arrived_at.desc()).limit(20)).scalars()],
    }


@router.post("/purchases", status_code=201)
def buy(data: list[PurchaseInput], _: User = Depends(manager), db: Session = Depends(get_db)):
    if not 0 < len(data) <= 100:
        raise HTTPException(422, "Escolha o que foi comprado.")
    bought = [Purchase(**line.model_dump()) for line in data]
    for line in bought:
        get_material(db, line.material_id)
    db.add_all(bought)
    db.commit()
    return [p.id for p in bought]


def get_purchase(db: Session, purchase_id: int) -> Purchase:
    one_at_a_time(db)
    purchase = db.get(Purchase, purchase_id)
    if purchase is None:
        raise HTTPException(404, "Esta compra não existe mais. Atualize a página.")
    return purchase


@router.put("/purchases/{purchase_id}")
def edit_purchase(purchase_id: Id, data: PurchaseInput, _: User = Depends(manager), db: Session = Depends(get_db)):
    purchase = get_purchase(db, purchase_id)
    if purchase.arrived_at:
        raise HTTPException(409, "Esta compra já chegou.")
    purchase.quantity, purchase.supplier, purchase.expected_on = data.quantity, data.supplier, data.expected_on
    db.commit()
    return {}


@router.post("/purchases/{purchase_id}/arrive")
def arrive(purchase_id: Id, data: ArrivalInput, user: User = Depends(manager), db: Session = Depends(get_db)):
    """Chegou: entra no estoque e a fila se reorganiza. Se veio menos, o resto continua a caminho."""
    purchase = get_purchase(db, purchase_id)
    if purchase.arrived_at:
        raise HTTPException(409, "Esta compra já foi recebida.")
    quantity = data.quantity or purchase.quantity
    ready = {i.order.id for i in load_plan(db).queue if i.state in ("ready", "doing")}
    if quantity < purchase.quantity:
        db.add(Purchase(material_id=purchase.material_id, quantity=purchase.quantity - quantity, supplier=purchase.supplier, expected_on=purchase.expected_on))
    purchase.quantity, purchase.arrived_at = quantity, now()
    move_stock(db, purchase.material, quantity, MoveReason.PURCHASE, user)
    serve_started_orders(db, user)
    db.commit()
    freed = [i.order.title for i in load_plan(db).queue if i.state == "ready" and i.order.id not in ready]
    return {"freed": freed}


@router.delete("/purchases/{purchase_id}")
def cancel_purchase(purchase_id: Id, _: User = Depends(manager), db: Session = Depends(get_db)):
    purchase = get_purchase(db, purchase_id)
    if purchase.arrived_at:
        raise HTTPException(409, "Esta compra já chegou. Se a quantidade está errada, corrija o estoque do material.")
    db.delete(purchase)
    db.commit()
    return {}


@router.get("/offcuts")
def offcuts(
    material_id: Id | None = None, width: int | None = Query(None, ge=1, le=100_000), height: int | None = Query(None, ge=1, le=100_000),
    _: User = Depends(current_user), db: Session = Depends(get_db),
):
    """Com medidas, só as sobras em que a peça cabe, deitada ou em pé, da mais justa para a maior."""
    query = select(Offcut).join(Material).options(joinedload(Offcut.material)).where(Offcut.shelf.is_(None), Offcut.used_at.is_(None))
    if material_id:
        query = query.where(Offcut.material_id == material_id)
    w, h = width or 0, height or 0
    query = query.where(or_((Offcut.width >= w) & (Offcut.height >= h), (Offcut.width >= h) & (Offcut.height >= w)))
    return [offcut_view(o) for o in db.execute(query.order_by(Offcut.width * Offcut.height, Offcut.id).limit(500)).scalars()]


@router.post("/offcuts", status_code=201)
def add_offcut(data: OffcutInput, _: User = Depends(current_user), db: Session = Depends(get_db)):
    get_material(db, data.material_id)
    offcut = Offcut(**data.model_dump())
    db.add(offcut)
    db.commit()
    return offcut_view(offcut)


@router.put("/offcuts/{offcut_id}")
def edit_offcut(offcut_id: Id, data: OffcutInput, _: User = Depends(current_user), db: Session = Depends(get_db)):
    offcut = db.get(Offcut, offcut_id)
    if offcut is None or offcut.shelf:
        raise HTTPException(404, "Esta sobra não existe mais.")
    get_material(db, data.material_id)
    for key, value in data.model_dump().items():
        setattr(offcut, key, value)
    db.commit()
    return offcut_view(offcut)


@router.post("/offcuts/{offcut_id}/use")
def use_offcut(offcut_id: Id, used: bool = True, _: User = Depends(current_user), db: Session = Depends(get_db)):
    offcut = db.get(Offcut, offcut_id)
    if offcut is None or offcut.shelf:
        raise HTTPException(404, "Esta sobra não existe mais.")
    if used and offcut.used_at:
        raise HTTPException(409, "Alguém já usou esta sobra.")
    offcut.used_at = now() if used else None
    db.commit()
    return {}
