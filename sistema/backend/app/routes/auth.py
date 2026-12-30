from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import DEMO, SITE_URL
from app.core.login_limit import check_limit, clear_attempts, visitor_ip
from app.core.security import COOKIE, SESSION_DAYS, create_session, current_user, hash_password, manager, verify_password
from app.database import get_db, one_at_a_time
from app.models import Role, User
from app.schemas.base import Id, Input, required

router = APIRouter(tags=["auth"])
Password = Annotated[str, Field(min_length=8, max_length=72)]


class LoginInput(Input):
    login: required(40)
    password: Annotated[str, Field(max_length=200)]


class PasswordInput(Input):
    current: Annotated[str, Field(max_length=200)]
    new: Password


class MemberInput(Input):
    name: required(80)
    login: Annotated[str, Field(min_length=3, max_length=40, pattern=r"^[a-zA-Z0-9._-]+$")]
    role: Literal["manager", "worker"]
    password: Password | None = None
    active: bool = True


def user_view(user: User) -> dict:
    return {"id": user.id, "name": user.name, "login": user.login, "role": user.role, "active": user.active}


def give_cookie(request: Request, response: Response, user: User) -> None:
    response.set_cookie(COOKIE, create_session(user), max_age=SESSION_DAYS * 86400, httponly=True, samesite="lax", secure="https" in (request.url.scheme, request.headers.get("x-forwarded-proto")), path="/")


@router.get("/config")
def config():
    return {"demo": DEMO, "site_url": SITE_URL}


@router.post("/login")
def login(data: LoginInput, request: Request, response: Response, db: Session = Depends(get_db)):
    name, address = data.login.lower(), visitor_ip(request)
    key = f"{address}|{name}"
    check_limit({key: 10, f"conta|{name}": 100, f"ip|{address}": 60})
    user = db.execute(select(User).where(User.login == name)).scalar_one_or_none()
    if not verify_password(data.password, user) or not user.active:
        raise HTTPException(401, "Usuário ou senha não conferem.")
    clear_attempts(key)
    give_cookie(request, response, user)
    return user_view(user)


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(COOKIE, path="/")
    return {}


@router.get("/me")
def me(user: User = Depends(current_user)):
    return user_view(user)


@router.post("/me/password")
def change_password(data: PasswordInput, request: Request, response: Response, user: User = Depends(current_user), db: Session = Depends(get_db)):
    check_limit({f"senha|{user.id}": 10})
    if not verify_password(data.current, user):
        raise HTTPException(400, "A senha atual não confere.")
    user.password_hash = hash_password(data.new)
    db.commit()
    give_cookie(request, response, user)
    return {}


@router.get("/team")
def team(_: User = Depends(manager), db: Session = Depends(get_db)):
    return [user_view(u) for u in db.execute(select(User).order_by(User.active.desc(), User.name)).scalars()]


def _save(db: Session, user: User, data: MemberInput) -> dict:
    login = data.login.lower()
    if db.execute(select(User.id).where(User.login == login, User.id != (user.id or 0))).first():
        raise HTTPException(409, "Já existe alguém com este usuário.")
    user.name, user.login, user.role, user.active = data.name, login, data.role, data.active
    if data.password:
        user.password_hash = hash_password(data.password)
    db.add(user)
    db.flush()
    if not db.execute(select(func.count(User.id)).where(User.role == Role.MANAGER, User.active)).scalar_one():
        raise HTTPException(409, "Precisa sobrar pelo menos uma pessoa na gestão.")
    db.commit()
    return user_view(user)


@router.post("/team", status_code=201)
def add_member(data: MemberInput, _: User = Depends(manager), db: Session = Depends(get_db)):
    if not data.password:
        raise HTTPException(422, "Crie uma senha com pelo menos 8 caracteres.")
    return _save(db, User(), data)


@router.put("/team/{user_id}")
def edit_member(user_id: Id, data: MemberInput, _: User = Depends(manager), db: Session = Depends(get_db)):
    one_at_a_time(db)
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(404, "Pessoa não encontrada.")
    return _save(db, user, data)
