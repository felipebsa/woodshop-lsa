from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from urllib.parse import quote

from app.core.security import current_user
from app.database import get_db
from app.models import OrderFile, User
from app.routes.orders import editable, get_order, log, sheet
from app.schemas.base import Id, _clean

router = APIRouter(tags=["files"])

MAX_BYTES = 8 * 1024 * 1024
MAX_FILES = 60
# o tipo vem do começo do arquivo, não do nome que a pessoa enviou
SIGNATURES = {b"\xff\xd8\xff": "image/jpeg", b"\x89PNG\r\n\x1a\n": "image/png", b"%PDF-": "application/pdf"}


def detect(data: bytes) -> str | None:
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return next((mime for start, mime in SIGNATURES.items() if data.startswith(start)), None)


@router.post("/orders/{order_id}/files", status_code=201)
def upload(order_id: Id, file: UploadFile, user: User = Depends(current_user), db: Session = Depends(get_db)):
    order = editable(get_order(db, order_id, user))
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "O arquivo passa de 8 MB. Envie um menor.")
    mime = detect(data)
    if mime is None:
        raise HTTPException(415, "Envie uma foto (JPG, PNG, WebP) ou um PDF.")
    if db.execute(select(func.count(OrderFile.id)).where(OrderFile.order_id == order.id)).scalar_one() >= MAX_FILES:
        raise HTTPException(409, f"Este pedido já tem {MAX_FILES} arquivos.")
    name = _clean(file.filename or "")[:160] or "arquivo"
    db.add(OrderFile(order_id=order.id, user_id=user.id, name=name, mime=mime, data=data))
    log(db, order, user, f"Anexou {name}")
    db.commit()
    return sheet(db, order.id, user)


@router.get("/files/{file_id}")
def read_file(file_id: Id, user: User = Depends(current_user), db: Session = Depends(get_db)):
    file = db.get(OrderFile, file_id)
    if file is None or file.shelf:
        raise HTTPException(404, "Este arquivo não existe mais.")
    get_order(db, file.order_id, user)
    return Response(file.data, media_type=file.mime, headers={
        "Content-Disposition": f"inline; filename*=UTF-8''{quote(file.name)}", "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox", "Cache-Control": "private, max-age=86400",
    })
