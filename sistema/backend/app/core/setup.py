from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import ADMIN_LOGIN, ADMIN_PASSWORD, DEMO
from app.core.security import hash_password
from app.database import SessionLocal, one_at_a_time
from app.models import Role, Stage, User

# (nome, horas que a equipe dá conta por dia, entrega o pedido?). As horas são exemplo.
STAGES = [("Corte", 8, False), ("Fita", 8, False), ("Montagem", 16, False), ("Entrega", 8, True)]


def add_stages(db: Session) -> list[Stage]:
    stages = [Stage(name=name, hours_per_day=hours, is_delivery=delivery, position=n, active=True) for n, (name, hours, delivery) in enumerate(STAGES)]
    db.add_all(stages)
    db.flush()
    return stages


def prepare() -> None:
    """Ao ligar com o banco vazio: cria as etapas e a primeira conta, ou os dados de demonstração."""
    with SessionLocal() as db:
        one_at_a_time(db)
        if db.execute(select(User.id).limit(1)).first() is None:
            if DEMO:
                from app.demo import fill
                fill(db)
            elif ADMIN_LOGIN and len(ADMIN_PASSWORD) >= 8:
                db.add(User(name="Gestão", login=ADMIN_LOGIN, password_hash=hash_password(ADMIN_PASSWORD), role=Role.MANAGER, active=True))
        if db.execute(select(Stage.id).limit(1)).first() is None:
            add_stages(db)
        db.commit()
