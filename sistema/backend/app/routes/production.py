"""O dia a dia da oficina: começar, terminar, desfazer e avisar."""
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.clock import now
from app.core.plan_data import load_plan
from app.core.present import issue_view, next_stage, order_card
from app.core.security import current_user, manager
from app.core.snapshot import take_snapshot
from app.core.stock import return_materials, use_materials
from app.database import get_db, one_at_a_time
from app.models import Issue, Material, Order, OrderStage, OrderStatus, Role, Stage, User
from app.routes.orders import editable, get_order, log, sheet
from app.schemas.base import Id
from app.schemas.order import ForceInput, IssueInput, MoveInput

router = APIRouter(tags=["production"])


@router.get("/queue")
def queue(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """A fila inteira, na ordem em que a oficina deve seguir."""
    money = user.role == Role.MANAGER
    stages = db.execute(select(Stage).where(Stage.active).order_by(Stage.position, Stage.id)).scalars()
    return {
        "stages": [{"id": s.id, "name": s.name, "is_delivery": s.is_delivery} for s in stages],
        "items": [order_card(i.order, i, money) for i in load_plan(db).queue],
    }


def _working(db: Session, order_id: int, user: User) -> Order:
    one_at_a_time(db)
    order = editable(get_order(db, order_id, user))
    if order.status != OrderStatus.ACTIVE:
        raise HTTPException(409, "Este pedido não está em produção.")
    return order


def _check_can_start(db: Session, order: Order, user: User, force: bool) -> None:
    """Material incompleto não começa. A gestão pode decidir diferente, e aí precisa confirmar."""
    if order.paused:
        raise HTTPException(409, "Este pedido está parado por um aviso. A gestão precisa resolver antes.")
    if order.started or force and user.role == Role.MANAGER:
        return
    item = load_plan(db).by_id[order.id]
    if item.waits_customer:
        raise HTTPException(409, "O material do cliente ainda não chegou.")
    if item.missing:
        raise HTTPException(409, "Ainda falta material: " + ", ".join(m.material.name for m in item.missing) + ".")


@router.post("/orders/{order_id}/start")
def start(order_id: Id, data: ForceInput, user: User = Depends(current_user), db: Session = Depends(get_db)):
    order = _working(db, order_id, user)
    stage = next_stage(order)
    if stage is None:
        raise HTTPException(409, "Todas as etapas deste pedido já terminaram.")
    if stage.started_at:
        raise HTTPException(409, f"{stage.user.name if stage.user else 'Alguém'} já começou {stage.stage.name.lower()} neste pedido.")
    _check_can_start(db, order, user, data.force)
    take_snapshot(order, user)
    if not order.started:
        use_materials(db, order, user)
    stage.started_at, stage.user_id = now(), user.id
    log(db, order, user, f"Começou {stage.stage.name.lower()}")
    db.commit()
    return sheet(db, order.id, user)


@router.post("/orders/{order_id}/finish")
def finish(order_id: Id, user: User = Depends(current_user), db: Session = Depends(get_db)):
    order = _working(db, order_id, user)
    stage = next_stage(order)
    if stage is None or not stage.started_at:
        raise HTTPException(409, "Esta etapa já foi terminada por outra pessoa. Confira a fila.")
    take_snapshot(order, user)
    stage.finished_at, stage.user_id = now(), user.id
    log(db, order, user, f"Terminou {stage.stage.name.lower()}")
    if next_stage(order) is None and stage.stage.is_delivery:
        order.status, order.delivered_at = OrderStatus.DELIVERED, now()
    db.commit()
    return sheet(db, order.id, user)


@router.post("/orders/{order_id}/move")
def move(order_id: Id, data: MoveInput, user: User = Depends(manager), db: Session = Depends(get_db)):
    """Arrastar no quadro: o que vem antes da etapa escolhida fica pronto, ela e as seguintes voltam a esperar."""
    order = _working(db, order_id, user)
    target = next((n for n, s in enumerate(order.stages) if s.stage_id == data.stage_id), None)
    if data.stage_id is None:
        target = len(order.stages)
    was_started = order.started
    added = None
    if target is None:  # a etapa é nova para este pedido: entra no caminho dele, na posição que tem na oficina
        stage = db.get(Stage, data.stage_id)
        if stage is None or not stage.active:
            raise HTTPException(409, "Esta etapa não existe mais. Atualize a página.")
        target = sum((s.stage.position, s.stage_id) < (stage.position, stage.id) for s in order.stages)
        added = OrderStage(stage_id=stage.id, stage=stage, position=target, hours=0)
    if target > 0 and not was_started:
        _check_can_start(db, order, user, data.force)
    take_snapshot(order, user)
    if added:
        order.stages.insert(target, added)
        for n, s in enumerate(order.stages):
            s.position = n
    moment = now()
    for n, s in enumerate(order.stages):
        if n < target:
            s.started_at, s.finished_at, s.user_id = s.started_at or moment, s.finished_at or moment, s.user_id or user.id
        else:
            s.started_at = s.finished_at = s.user_id = None
    if order.started and not was_started:
        use_materials(db, order, user)
    if was_started and not order.started:
        return_materials(db, order, user)
    log(db, order, user, f"Passou para {order.stages[target].stage.name.lower()}" if target < len(order.stages) else "Marcou todas as etapas como prontas")
    db.commit()
    return sheet(db, order.id, user)


@router.post("/orders/{order_id}/undo")
def undo(order_id: Id, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Volta o último passo. Quem é da oficina só desfaz o que ele mesmo fez."""
    one_at_a_time(db)
    order = editable(get_order(db, order_id, user))
    last = order.snapshot
    if not last:
        raise HTTPException(409, "Não há nada para desfazer neste pedido.")
    if user.role != Role.MANAGER and last["user_id"] != user.id:
        raise HTTPException(409, "O último passo foi de outra pessoa. Peça para a gestão desfazer.")
    was_started = order.started
    order.status = last["status"]
    order.approved_at = datetime.fromisoformat(last["approved_at"]) if last["approved_at"] else None
    order.delivered_at = datetime.fromisoformat(last["delivered_at"]) if last["delivered_at"] else None
    before = {s["id"]: s for s in last["stages"]}
    order.stages = [s for s in order.stages if s.id in before]  # a etapa que entrou no último passo sai
    for s in order.stages:
        old = before[s.id]
        s.started_at = datetime.fromisoformat(old["started_at"]) if old["started_at"] else None
        s.finished_at = datetime.fromisoformat(old["finished_at"]) if old["finished_at"] else None
        s.user_id = old["user_id"]
    if was_started and not order.started:
        return_materials(db, order, user)
    if order.started and not was_started:
        use_materials(db, order, user)
    order.snapshot = None
    log(db, order, user, "Desfez o último passo")
    db.commit()
    return sheet(db, order.id, user) if user.role == Role.MANAGER or order.status in (OrderStatus.ACTIVE, OrderStatus.DELIVERED) else {}


@router.get("/issues")
def list_issues(_: User = Depends(current_user), db: Session = Depends(get_db)):
    query = select(Issue).where(Issue.resolved_at.is_(None)).options(joinedload(Issue.user), joinedload(Issue.order).joinedload(Order.customer), joinedload(Issue.material)).order_by(Issue.blocks.desc(), Issue.id.desc())
    return [issue_view(i) for i in db.execute(query).scalars() if not (i.order and i.order.shelf)]


@router.post("/issues", status_code=201)
def report_issue(data: IssueInput, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if data.order_id:
        order = editable(get_order(db, data.order_id, user))
        log(db, order, user, f"Avisou: {data.text}")
    if data.material_id and db.get(Material, data.material_id) is None:
        raise HTTPException(404, "Material não encontrado.")
    issue = Issue(user_id=user.id, **data.model_dump(exclude={"blocks"}), blocks=data.blocks and bool(data.order_id))
    db.add(issue)
    db.commit()
    return {"id": issue.id}


@router.post("/issues/{issue_id}/resolve")
def resolve_issue(issue_id: Id, resolved: bool = True, user: User = Depends(manager), db: Session = Depends(get_db)):
    issue = db.get(Issue, issue_id)
    if issue is None:
        raise HTTPException(404, "Este aviso não existe mais.")
    issue.resolved_at = now() if resolved else None
    if issue.order:
        log(db, issue.order, user, f"{'Resolveu' if resolved else 'Reabriu'} o aviso: {issue.text}")
    db.commit()
    return {}
