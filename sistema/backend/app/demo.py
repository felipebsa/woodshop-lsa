"""Dados inventados, para mostrar o sistema. Nenhum cliente, preço ou prazo daqui é real."""
import random
from datetime import datetime, time, timedelta
from decimal import Decimal

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.clock import LOCAL, now, today
from app.core.security import hash_password
from app.core.setup import add_stages
from app.core.workspace import Column, Workspace, save_workspace
from app.models import Customer, Event, Issue, Material, Memo, MoveReason, Offcut, Order, OrderMaterial, OrderStage, Payment, Purchase, Role, Settings, Stage, StockMove, User

PASSWORD = "marcenaria123"
TEAM = [("Sofia", "gestao", Role.MANAGER), ("Bruno", "oficina", Role.WORKER), ("Tiago", "tiago", Role.WORKER)]
# nome, tipo, unidade, estoque, mínimo, preço, cor, onde fica
MATERIALS = [
    ("MDF branco TX 15 mm", "sheet", "chapa", 14, 6, 219, "#f4f3ef", "Baia 1"),
    ("MDF branco TX 18 mm", "sheet", "chapa", 7, 4, 259, "#f4f3ef", "Baia 1"),
    ("MDF freijó 18 mm", "sheet", "chapa", 5, 4, 389, "#b98a5a", "Baia 2"),
    ("MDF verde sálvia 18 mm", "sheet", "chapa", 2, 2, 412, "#8c9c7f", "Baia 2"),
    ("MDF grafite 18 mm", "sheet", "chapa", 4, 2, 398, "#4b4d50", "Baia 3"),
    ("MDF carvalho 15 mm", "sheet", "chapa", 3, 3, 345, "#c9a77a", "Baia 3"),
    ("Fundo branco 6 mm", "sheet", "chapa", 12, 5, 118, "#f7f6f2", "Baia 4"),
    ("Fita branca 22 mm", "edge", "metro", 420, 150, Decimal("0.9"), "#f4f3ef", "Prateleira A"),
    ("Fita freijó 22 mm", "edge", "metro", 160, 100, Decimal("1.4"), "#b98a5a", "Prateleira A"),
    ("Fita verde sálvia 22 mm", "edge", "metro", 60, 50, Decimal("1.6"), "#8c9c7f", "Prateleira A"),
    ("Fita grafite 22 mm", "edge", "metro", 130, 50, Decimal("1.5"), "#4b4d50", "Prateleira A"),
    ("Dobradiça com amortecedor", "hardware", "peça", 96, 60, Decimal("11.5"), "#c3c7cc", "Gaveteiro 1"),
    ("Corrediça telescópica 45 cm", "hardware", "par", 14, 12, 41, "#aeb3b9", "Gaveteiro 2"),
    ("Puxador perfil preto", "hardware", "peça", 30, 15, 27, "#2b2c2e", "Gaveteiro 3"),
    ("Cola de contato", "other", "lata", 3, 2, 68, "#e8c16e", "Armário"),
]
PEOPLE = ["Helena Prado", "Caio Furtado", "Renata Lobo", "Otávio Reis", "Sônia Alencar", "Davi Porto", "Lúcia Meireles", "Marcos Tavela", "Bianca Rocha", "Ivo Santana", "Clara Nunes Dias", "Paulo Arantes", "Teresa Vidal", "Gustavo Leme"]
COMPANIES = ["Móveis Aroeira", "Clínica Arco", "Marcenaria do Vale", "Café Miúdo", "Planejados Ipê"]
# pedido, chapa principal, chapas, fita, metros, ferragens, horas (corte, fita, montagem, entrega), valor
PROJECTS = [
    ("Cozinha em L com ilha", 3, 9, 9, 140, 26, (9, 8, 34, 8), 28500), ("Guarda-roupa 2,60 m", 2, 6, 8, 90, 14, (6, 5, 20, 5), 14800), ("Painel de TV ripado", 2, 2, 8, 36, 0, (3, 3, 7, 3), 6900),
    ("Gabinete de banheiro", 0, 1, 7, 16, 4, (1, 1, 4, 2), 2900), ("Estante com escrivaninha", 5, 4, 7, 60, 6, (4, 4, 14, 4), 9800), ("Armário de lavanderia", 1, 3, 7, 42, 8, (3, 3, 8, 3), 5400),
    ("Home office grafite", 4, 4, 10, 58, 8, (4, 4, 12, 4), 9200), ("Cabeceira com criados", 2, 2, 8, 30, 4, (2, 2, 8, 3), 5600), ("Balcão de recepção", 4, 3, 10, 34, 6, (3, 3, 12, 5), 11200), ("Closet aberto", 0, 7, 7, 120, 12, (7, 6, 24, 6), 17300),
]
OUTSOURCED = [("Corte de 6 chapas", ("Corte",), 6, 480), ("Corte e fita de 4 chapas", ("Corte", "Fita"), 4, 760), ("Colagem de 80 m de fita", ("Fita",), 0, 320), ("Corte de 12 chapas", ("Corte",), 12, 900)]


def fill(db: Session) -> None:
    """Apaga tudo e monta de novo. Só é chamado com DEMO=true."""
    for model in (Memo, Issue, Event, Payment, OrderMaterial, OrderStage, StockMove, Purchase, Offcut, Order, Customer, Material, Settings, Stage):
        db.execute(delete(model))
    db.expire_all()
    luck = random.Random(7)
    day, stages = today(), add_stages(db)
    by_name = {s.name: s for s in stages}
    users = {u.login: u for u in db.execute(select(User)).scalars()}
    for name, login, role in TEAM:
        if login not in users:
            users[login] = User(name=name, login=login, role=role, password_hash=hash_password(PASSWORD), active=True)
            db.add(users[login])
    boss, workers = users["gestao"], [users["oficina"], users["tiago"]]
    materials = [Material(name=n, category=c, unit=u, stock=s, min_stock=m, price=p, color=color, place=place, supplier="Distribuidora Exemplo") for n, c, u, s, m, p, color, place in MATERIALS]
    people = [Customer(name=n, kind="person", phone=f"(11) 90000-{1000 + i}", address=f"Rua Exemplo, {40 + i * 17}, Jundiaí") for i, n in enumerate(PEOPLE)]
    companies = [Customer(name=n, kind="company", phone=f"(11) 90000-{2000 + i}", address=f"Avenida Exemplo, {200 + i * 31}, Jundiaí") for i, n in enumerate(COMPANIES)]
    db.add_all([*materials, *people, *companies])
    db.flush()
    db.add_all(StockMove(material_id=m.id, user_id=boss.id, quantity=m.stock, reason=MoveReason.COUNT, created_at=now() - timedelta(20)) for m in materials)

    def at(days: float):
        return now() + timedelta(days=days)

    def project(n: int, customer, due: int, status="active", created=-12, name=""):
        title, sheet, sheets, edge, meters, hardware, hours, price = PROJECTS[n]
        order = Order(
            customer_id=customer.id, title=name or title, status=status, due_date=day + timedelta(due), price=price, address=customer.address, source=luck.choice(["whatsapp", "whatsapp", "cortecloud", "site"]),
            created_at=at(created), approved_at=at(created + 2) if status != "quote" else None, pricing={"mode": "project", "margin": 35, "extra": "0", "services": []},
            checklist=[{"text": t, "done": False} for t in ("Conferir medida no local", "Separar ferragens", "Regular portas")],
            stages=[OrderStage(stage_id=s.id, position=i, hours=h) for i, (s, h) in enumerate(zip(stages, hours))],
            materials=[OrderMaterial(material_id=materials[m].id, quantity=q, used=0, unit_price=materials[m].price) for m, q in ((sheet, sheets), (edge, meters), (6, max(1, sheets // 3)), (11, hardware)) if q],
        )
        db.add(order)
        return order

    def service(n: int, customer, due: int, status="active", created=-5, arrived=True):
        title, names, sheets, price = OUTSOURCED[n]
        order = Order(
            customer_id=customer.id, title=title, status=status, due_date=day + timedelta(due), price=price, source="cortecloud", external_ref=str(48210 + luck.randrange(900)), customer_material=True, customer_material_arrived=arrived,
            created_at=at(created), approved_at=at(created + 0.5) if status != "quote" else None, pricing={"mode": "table", "margin": 0, "extra": "0", "services": []}, checklist=[],
            stages=[OrderStage(stage_id=by_name[s].id, position=i, hours=2 if sheets < 8 else 4) for i, s in enumerate(names)],
        )
        db.add(order)
        return order

    def progress(order, done: int, doing=False):
        """Terminou `done` etapas; com doing, a seguinte está em andamento."""
        db.flush()
        step = (now() - order.approved_at) / (len(order.stages) + 1)
        for i, s in enumerate(order.stages):
            if i < done:
                s.started_at, s.finished_at, s.user_id = order.approved_at + step * (i + 0.3), order.approved_at + step * (i + 0.9), luck.choice(workers).id
            elif i == done and doing:
                s.started_at, s.user_id = now() - timedelta(hours=luck.uniform(1, 5)), workers[i % 2].id
        for m in order.materials:
            m.used = m.quantity
        return order

    def pay(order, share: float, days: int):
        db.flush()
        db.add(Payment(order_id=order.id, amount=(Decimal(order.price) * Decimal(str(share))).quantize(Decimal("0.01")), method=luck.choice(["pix", "pix", "transfer", "card"]), paid_on=min(day, day + timedelta(days))))

    # em produção
    active = [
        progress(project(0, people[0], 6, created=-22), 2, True), progress(project(1, people[1], -2, created=-25), 2, True), progress(project(8, companies[1], 1, created=-18), 3),
        progress(project(6, people[3], 9, created=-14), 1, True), progress(project(3, people[5], 3), 2), progress(service(1, companies[0], 1), 0, True), progress(service(0, companies[2], 0), 1),
    ]
    waiting = [
        project(2, people[2], 12), project(5, people[4], 8), project(7, people[6], 15), project(4, people[7], 10), project(9, people[8], 21), project(0, people[9], 27, name="Cozinha com torre quente"), project(3, people[10], 7, name="Gabinete com espelheira"), project(1, people[11], 24, name="Guarda-roupa infantil"),
        service(3, companies[4], 4, arrived=False), service(2, companies[2], 2), service(0, companies[0], 5), project(6, companies[3], 18, name="Bancada para duas pessoas"), project(2, people[12], 30, name="Painel do quarto"),
    ]
    for order in active:
        pay(order, 0.5, -15)
    for order in waiting[:9]:
        pay(order, 0.5, -6)
    for n, (customer, created) in enumerate([(people[13], -9), (people[4], -1), (companies[3], -6), (people[0], -2)]):
        project([4, 7, 8, 5][n], customer, 35, "quote", created, ["Estante da sala", "Cabeceira estofada", "Balcão de atendimento", "Lavanderia embutida"][n])

    # entregues nos últimos meses
    for n in range(70):
        ago = 3 + n * 2.4
        partner = n % 3 == 1
        lead = luck.randint(3, 6) if partner else luck.randint(12, 24)
        order = (service(luck.randrange(4), luck.choice(companies), 0, "delivered", -ago - lead) if partner else project(luck.randrange(10), luck.choice(people), 0, "delivered", -ago - lead))
        db.flush()
        finished = datetime.combine((now() - timedelta(ago)).astimezone(LOCAL).date(), time(15), LOCAL)
        order.delivered_at = finished
        order.due_date = finished.date() + timedelta(luck.choice([-3, 0, 1, 2, 4, 5]))
        order.checklist = [{**t, "done": True} for t in order.checklist]
        moment, room = order.approved_at, (finished - order.approved_at) / len(order.stages)
        for i, s in enumerate(order.stages):
            work = luck.uniform(0.15, 0.4) if i != 2 else luck.uniform(0.45, 0.8)
            s.started_at, s.finished_at, s.user_id = moment + room * (i + 1 - work), moment + room * (i + 1), luck.choice(workers).id
        for m in order.materials:
            m.used = m.quantity
        pay(order, 1 if n > 1 else 0.5, -int(ago))

    db.flush()
    waiting[0].pinned = False
    db.add_all([
        Purchase(material_id=materials[3].id, quantity=9, supplier="Distribuidora Exemplo", expected_on=day + timedelta(4)),
        Purchase(material_id=materials[9].id, quantity=100, supplier="Distribuidora Exemplo", expected_on=day + timedelta(4)),
        Issue(order_id=active[1].id, user_id=workers[0].id, text="Uma porta veio com a fita descolando. Preciso refazer.", blocks=False),
        Issue(material_id=materials[14].id, user_id=workers[1].id, text="A cola está acabando."),
        *(Offcut(material_id=materials[m].id, width=w, height=h, place=p) for m, w, h, p in [(0, 1200, 600, "Cavalete 1"), (0, 820, 410, "Cavalete 1"), (2, 1500, 450, "Cavalete 2"), (2, 600, 600, "Cavalete 2"), (4, 900, 700, "Cavalete 2"), (5, 1830, 380, "Cavalete 3"), (3, 700, 350, "Cavalete 3")]),
    ])
    # exemplos do que a gestão pode criar: duas colunas próprias e os recados
    save_workspace(db, Workspace(columns=[
        Column(key="c_puxador", name="Puxador", type="choice", options=["Cava", "Perfil", "Botão", "Sem puxador"], workshop=True),
        Column(key="c_medida", name="Medida conferida", type="check", workshop=True),
    ]))
    for n, order in enumerate([*active, *waiting]):
        if not order.customer_material and len(order.stages) > 2:
            order.custom = {"c_puxador": ["Cava", "Perfil", "Botão", "Sem puxador"][n % 4]} | ({"c_medida": True} if n % 3 else {})
    db.add_all([
        Memo(order_id=active[0].id, user_id=boss.id, text="A cliente trocou o puxador para cava. Não furar as portas.", seen=[{"id": workers[0].id, "name": workers[0].name, "at": now().isoformat()}], created_at=now() - timedelta(hours=20)),
        Memo(order_id=waiting[1].id, user_id=boss.id, text="Deixar 5 cm de folga atrás por causa do registro.", seen=[], created_at=now() - timedelta(hours=3)),
        Memo(customer_id=companies[0].id, user_id=boss.id, text="Etiquetar todas as peças com o número do serviço.", seen=[], created_at=now() - timedelta(days=2)),
    ])
    for order in db.execute(select(Order)).scalars():
        db.add(Event(order_id=order.id, user_id=boss.id, text="Criou o orçamento", created_at=order.created_at))
        if order.approved_at:
            db.add(Event(order_id=order.id, user_id=boss.id, text="Aprovou o pedido", created_at=order.approved_at))
        for s in order.stages:
            name = next(x.name for x in stages if x.id == s.stage_id).lower()
            if s.started_at:
                db.add(Event(order_id=order.id, user_id=s.user_id, text=f"Começou {name}", created_at=s.started_at))
            if s.finished_at:
                db.add(Event(order_id=order.id, user_id=s.user_id, text=f"Terminou {name}", created_at=s.finished_at))
