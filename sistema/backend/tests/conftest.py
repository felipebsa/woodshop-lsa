import os

os.environ["DATABASE_URL"] = os.environ.get("DATABASE_URL_TEST", "postgresql://postgres:postgres@localhost:5435/lsa_test")
os.environ["SECRET_KEY"] = "chave-usada-somente-nos-testes-0123456789"
os.environ["DEMO"] = "false"

import bcrypt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text

bcrypt.gensalt = lambda rounds=4, _original=bcrypt.gensalt: _original(4)  # senha rápida: só nos testes

from app.core import login_limit
from app.core.security import hash_password
from app.core.setup import add_stages
from app.database import Base, SessionLocal, engine
from app.main import app
from app.models import Stage, User

PASSWORD = "senha-de-teste"
HASH = hash_password(PASSWORD)


@pytest.fixture(scope="session", autouse=True)
def tables():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)


@pytest.fixture(autouse=True)
def clean():
    login_limit._attempts.clear()
    with SessionLocal() as db:
        db.execute(text("TRUNCATE " + ", ".join(t.name for t in Base.metadata.sorted_tables) + " RESTART IDENTITY CASCADE"))
        add_stages(db)
        db.add_all([User(name=n, login=n.lower(), role=r, password_hash=HASH, active=True) for n, r in (("Gestora", "manager"), ("Joca", "worker"), ("Nina", "worker"))])
        db.commit()


def enter(login: str) -> TestClient:
    client = TestClient(app)
    assert client.post("/api/login", json={"login": login, "password": PASSWORD}).status_code == 200
    return client


@pytest.fixture
def boss():
    return enter("gestora")


@pytest.fixture
def worker():
    return enter("joca")


@pytest.fixture
def other():
    return enter("nina")


@pytest.fixture
def stage():
    with SessionLocal() as db:
        return {s.name: s.id for s in db.execute(select(Stage)).scalars()}


@pytest.fixture
def make(boss, stage):
    """Cria material e pedido em uma linha: make.material(stock=5), make.order(materials={id: 2})."""
    class Make:
        def material(self, name="MDF branco", stock=0, **more):
            return boss.post("/api/materials", json={"name": name, "category": "sheet", "unit": "chapa", "stock": stock, "price": 100, **more}).json()["id"]

        def order(self, title="Cozinha", due=None, materials=None, stages=("Corte", "Montagem", "Entrega"), hours=8, approve=True, **more):
            r = boss.post("/api/orders", json={
                "new_customer": {"name": f"Cliente de {title}"}, "title": title, "due_date": due and str(due), "price": 1000, "approve": approve,
                "stages": [{"stage_id": stage[s], "hours": hours} for s in stages],
                "materials": [{"material_id": id, "quantity": q} for id, q in (materials or {}).items()], **more,
            })
            assert r.status_code == 201, r.text
            return r.json()["id"]
    return Make()
