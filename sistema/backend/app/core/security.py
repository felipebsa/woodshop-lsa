import hashlib
from datetime import timedelta

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.core.clock import now
from app.core.config import SECRET_KEY, SESSION_DAYS
from app.database import get_db
from app.models import Role, User

COOKIE = "lsa_sessao"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


# conferida quando a conta não existe, para a resposta demorar o mesmo que com uma conta de verdade
FAKE_HASH = hash_password("nenhuma conta usa esta senha")


def verify_password(password: str, user: User | None) -> bool:
    raw = password.encode(errors="replace")
    possible = user is not None and len(raw) <= 72 and b"\0" not in raw
    matches = bcrypt.checkpw(raw if possible else b"x", (user.password_hash if possible else FAKE_HASH).encode())
    return possible and matches


def password_mark(user: User) -> str:
    """Muda quando a senha muda: trocar a senha derruba os outros aparelhos."""
    return hashlib.sha256(user.password_hash.encode()).hexdigest()[:16]


def create_session(user: User) -> str:
    return jwt.encode({"sub": str(user.id), "pwd": password_mark(user), "exp": now() + timedelta(days=SESSION_DAYS)}, SECRET_KEY, algorithm="HS256")


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    try:
        payload = jwt.decode(request.cookies.get(COOKIE, ""), SECRET_KEY, algorithms=["HS256"], options={"require": ["exp", "sub", "pwd"]})
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Entre de novo para continuar.")
    user = db.get(User, int(payload["sub"]))
    if user is None or not user.active or payload["pwd"] != password_mark(user):
        raise HTTPException(401, "Entre de novo para continuar.")
    return user


def manager(user: User = Depends(current_user)) -> User:
    if user.role != Role.MANAGER:
        raise HTTPException(403, "Só a gestão pode fazer isso.")
    return user
