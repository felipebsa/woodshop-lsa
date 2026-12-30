from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import DATABASE_URL

# pool_pre_ping: troca conexões que o banco hospedado derrubou por inatividade
engine = create_engine(DATABASE_URL, pool_pre_ping=True, pool_size=15, max_overflow=25)
SessionLocal = sessionmaker(bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def one_at_a_time(db: Session) -> None:
    """Uma mudança por vez no estoque e nas etapas, até o commit. Sem isso, dois celulares poderiam usar a mesma chapa."""
    db.execute(text("SELECT pg_advisory_xact_lock(1)"))
