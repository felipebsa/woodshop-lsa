from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import Field
from sqlalchemy.orm import Session

from app.core import shelf as core
from app.core.security import current_user, manager
from app.database import get_db, one_at_a_time
from app.models import OrderFile, Role, Shelf, User
from app.schemas.base import Id, Input

router = APIRouter(prefix="/shelf", tags=["shelf"])


class ShelfItem(Input):
    type: core.ShelfType
    id: Id


class ShelfInput(Input):
    items: Annotated[list[ShelfItem], Field(min_length=1, max_length=500)]

    def pairs(self) -> core.Items:
        return [(i.type, i.id) for i in self.items]


@router.get("/{shelf}")
def list_shelf(shelf: Literal["archive", "trash"], _: User = Depends(manager), db: Session = Depends(get_db)):
    return core.shelf_rows(db, Shelf(shelf))


def _allowed(db: Session, user: User, data: ShelfInput) -> None:
    """A oficina só tira sobras e os arquivos que a própria pessoa enviou."""
    if user.role == Role.MANAGER:
        return
    for kind, row in core.load(db, data.pairs()):
        if not (kind == core.ShelfType.OFFCUT or isinstance(row, OrderFile) and row.user_id == user.id):
            raise HTTPException(403, "Só a gestão pode fazer isso.")


@router.post("/restore")
def restore(data: ShelfInput, user: User = Depends(current_user), db: Session = Depends(get_db)):
    one_at_a_time(db)
    _allowed(db, user, data)
    core.restore(db, data.pairs())
    db.commit()
    return {}


@router.post("/purge")
def purge(data: ShelfInput | None = None, _: User = Depends(manager), db: Session = Depends(get_db)):
    one_at_a_time(db)
    kept = core.purge(db, data.pairs() if data else None)
    db.commit()
    return {"kept": kept}


@router.post("/{shelf}")
def put(shelf: Literal["archive", "trash"], data: ShelfInput, user: User = Depends(current_user), db: Session = Depends(get_db)):
    one_at_a_time(db)
    _allowed(db, user, data)
    core.shelve(db, Shelf(shelf), data.pairs())
    db.commit()
    return {}
