from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import Field
from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.core.config import DEMO
from app.core.preferences import Preferences, read_settings, save_settings
from app.core.security import manager
from app.core.workspace import Workspace, read_workspace, save_workspace
from app.database import get_db, one_at_a_time
from app.models import Order, OrderStage, OrderStatus, Stage, User
from app.schemas.base import Id, Input, required

router = APIRouter(tags=["settings"])


class StageInput(Input):
    id: Id | None = None
    name: required(40)
    hours_per_day: Annotated[float, Field(ge=0.5, le=999)]
    is_delivery: bool = False


def stage_list(db: Session) -> list[dict]:
    return [{"id": s.id, "name": s.name, "hours_per_day": float(s.hours_per_day), "is_delivery": s.is_delivery} for s in db.execute(select(Stage).where(Stage.active).order_by(Stage.position, Stage.id)).scalars()]


@router.get("/settings")
def read(_: User = Depends(manager), db: Session = Depends(get_db)):
    return {"preferences": read_settings(db), "stages": stage_list(db), "demo": DEMO}


@router.put("/settings")
def save(data: Preferences, _: User = Depends(manager), db: Session = Depends(get_db)):
    save_settings(db, data)
    db.commit()
    return read_settings(db)


@router.get("/workspace")
def workspace(_: User = Depends(manager), db: Session = Depends(get_db)):
    return read_workspace(db)


@router.put("/workspace")
def change_workspace(data: Workspace, _: User = Depends(manager), db: Session = Depends(get_db)):
    save_workspace(db, data)
    db.commit()
    return read_workspace(db)


@router.put("/stages")
def save_stages(data: Annotated[list[StageInput], Field(min_length=1, max_length=15)], _: User = Depends(manager), db: Session = Depends(get_db)):
    """A lista inteira, na ordem nova. Etapa que sai da lista some dos pedidos novos e fica no histórico dos antigos."""
    one_at_a_time(db)
    if len({s.name.lower() for s in data}) != len(data):
        raise HTTPException(422, "Duas etapas estão com o mesmo nome.")
    current = {s.id: s for s in db.execute(select(Stage).where(Stage.active)).scalars()}
    kept = {s.id for s in data if s.id}
    if kept - set(current):
        raise HTTPException(409, "As etapas mudaram em outro aparelho. Atualize a página.")
    for id, stage in current.items():
        if id in kept:
            continue
        busy = db.execute(select(exists().where(OrderStage.stage_id == id, OrderStage.finished_at.is_(None), OrderStage.order_id == Order.id, Order.status.in_([OrderStatus.ACTIVE, OrderStatus.QUOTE]), Order.shelf.is_(None)))).scalar_one()
        if busy:
            raise HTTPException(409, f"Ainda há pedidos que passam por {stage.name}. Tire a etapa deles antes.")
        stage.active = False
    for position, line in enumerate(data):
        stage = current.get(line.id) or Stage()
        stage.name, stage.hours_per_day, stage.is_delivery, stage.position, stage.active = line.name, line.hours_per_day, line.is_delivery, position, True
        db.add(stage)
    db.commit()
    return stage_list(db)


@router.post("/demo/reset")
def reset_demo(_: User = Depends(manager), db: Session = Depends(get_db)):
    if not DEMO:
        raise HTTPException(404, "Não encontrado")
    from app.demo import fill
    one_at_a_time(db)
    fill(db)
    db.commit()
    return {}
