import io
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app.core.clock import today
from app.main import app
from app.routes import auth, customers, files, materials, orders, production, reports, settings, shelf as shelf_routes
from tests.conftest import PASSWORD, enter

SOON, LATER = today() + timedelta(5), today() + timedelta(40)
JPEG = b"\xff\xd8\xff\xe0" + b"0" * 50


def test_every_private_route_asks_for_login():
    client, checked = TestClient(app), 0
    modules = (auth, customers, files, materials, orders, production, reports, settings, shelf_routes)
    for route in [r for m in modules for r in m.router.routes]:
        if route.path in {"/login", "/logout", "/config"}:
            continue
        for method in route.methods - {"HEAD"}:
            path = "/api" + route.path.replace("{shelf}", "trash")
            for name in ("order_id", "material_id", "customer_id", "purchase_id", "offcut_id", "issue_id", "file_id", "user_id"):
                path = path.replace("{%s}" % name, "1")
            assert client.request(method, path).status_code == 401, (method, path)
            checked += 1
    assert checked > 40


def test_login_limit_and_wrong_password():
    client = TestClient(app)
    for _ in range(10):
        assert client.post("/api/login", json={"login": "joca", "password": "errada"}).status_code == 401
    assert client.post("/api/login", json={"login": "joca", "password": PASSWORD}).status_code == 429


def test_changing_password_logs_out_other_devices(worker):
    other_phone = enter("joca")
    assert worker.post("/api/me/password", json={"current": PASSWORD, "new": "outra-senha-boa"}).status_code == 200
    assert worker.get("/api/me").status_code == 200
    assert other_phone.get("/api/me").status_code == 401


def test_deactivated_person_loses_access(boss, worker):
    joca = next(u for u in boss.get("/api/team").json() if u["login"] == "joca")
    boss.put(f"/api/team/{joca['id']}", json={"name": "Joca", "login": "joca", "role": "worker", "active": False})
    assert worker.get("/api/queue").status_code == 401


def test_last_manager_cannot_be_removed(boss):
    me = boss.get("/api/me").json()
    r = boss.put(f"/api/team/{me['id']}", json={"name": "Gestora", "login": "gestora", "role": "worker"})
    assert r.status_code == 409
    assert boss.get("/api/team").status_code == 200


def money_words(value, path=""):
    if isinstance(value, dict):
        for k, v in value.items():
            if k in {"price", "paid", "payments", "costs", "pricing", "unit_price", "share_token", "supplier", "owes", "total"}:
                yield f"{path}.{k}"
            yield from money_words(v, f"{path}.{k}")
    elif isinstance(value, list):
        for v in value:
            yield from money_words(v, path)


def test_worker_never_receives_money(boss, worker, make):
    m = make.material(stock=5)
    id = make.order(materials={m: 1})
    boss.post(f"/api/orders/{id}/payments", json={"amount": 300, "paid_on": str(today())})
    for path in ("/api/queue", f"/api/orders/{id}", "/api/materials", f"/api/materials/{m}", "/api/offcuts", "/api/issues"):
        r = worker.get(path)
        assert r.status_code == 200, path
        assert list(money_words(r.json())) == [], path
        assert "R$" not in r.text, path
    assert "R$" in boss.get(f"/api/orders/{id}").text
    for path in ("/api/orders", "/api/overview", "/api/reports", "/api/export", "/api/customers", "/api/purchases", "/api/settings", "/api/search?q=a", "/api/team", "/api/shelf/trash"):
        assert worker.get(path).status_code == 403, path


def test_worker_does_not_see_quotes(worker, make):
    assert worker.get(f"/api/orders/{make.order(approve=False)}").status_code == 404


def test_full_path_of_an_order(boss, worker, make):
    m = make.material(stock=5)
    id = make.order(due=SOON, materials={m: 2})
    for name in ("corte", "montagem", "entrega"):
        assert worker.post(f"/api/orders/{id}/start", json={}).json()["current"]["started_at"]
        order = worker.post(f"/api/orders/{id}/finish").json()
    assert order["status"] == "delivered" and order["delivered_at"]
    assert boss.get(f"/api/materials/{m}").json()["stock"] == 3
    assert worker.get("/api/queue").json()["items"] == []
    assert worker.post(f"/api/orders/{id}/undo").json()["status"] == "active"


def test_two_people_cannot_start_or_finish_the_same_stage(worker, other, make):
    id = make.order()
    assert worker.post(f"/api/orders/{id}/start", json={}).status_code == 200
    r = other.post(f"/api/orders/{id}/start", json={})
    assert r.status_code == 409 and "Joca" in r.json()["detail"]
    assert worker.post(f"/api/orders/{id}/finish").status_code == 200
    assert other.post(f"/api/orders/{id}/finish").status_code == 409
    assert other.post(f"/api/orders/{id}/undo").status_code == 409


def test_missing_material_blocks_the_worker_and_asks_the_manager(boss, worker, make):
    m = make.material(stock=1)
    id = make.order(materials={m: 3})
    assert "MDF branco" in worker.post(f"/api/orders/{id}/start", json={"force": True}).json()["detail"]
    assert boss.post(f"/api/orders/{id}/start", json={}).status_code == 409
    assert boss.post(f"/api/orders/{id}/start", json={"force": True}).status_code == 200
    # usou a que tinha; as outras duas seguem na lista de compras
    assert boss.get(f"/api/materials/{m}").json()["stock"] == 0
    assert boss.get("/api/purchases").json()["to_buy"][0]["for_orders"] == 2
    [purchase] = boss.post("/api/purchases", json=[{"material_id": m, "quantity": 5}]).json()
    boss.post(f"/api/purchases/{purchase}/arrive", json={})
    assert boss.get(f"/api/orders/{id}").json()["materials"][0]["used"] == 3
    assert boss.get(f"/api/materials/{m}").json()["stock"] == 3


def test_undo_the_start_returns_the_material(boss, worker, make):
    m = make.material(stock=4)
    id = make.order(materials={m: 3})
    worker.post(f"/api/orders/{id}/start", json={})
    assert boss.get(f"/api/materials/{m}").json()["stock"] == 1
    assert worker.post(f"/api/orders/{id}/undo").status_code == 200
    assert boss.get(f"/api/materials/{m}").json()["stock"] == 4
    assert worker.post(f"/api/orders/{id}/undo").status_code == 409


def test_arrival_frees_orders_and_partial_arrival_keeps_the_rest(boss, make):
    m = make.material()
    make.order("Estante", materials={m: 2})
    [purchase] = boss.post("/api/purchases", json=[{"material_id": m, "quantity": 5}]).json()
    assert boss.post(f"/api/purchases/{purchase}/arrive", json={"quantity": 2}).json()["freed"] == ["Estante"]
    assert boss.get("/api/purchases").json()["coming"][0]["quantity"] == 3
    assert boss.post(f"/api/purchases/{purchase}/arrive", json={}).status_code == 409


def test_move_on_the_board_and_undo(boss, make, stage):
    m = make.material(stock=4)
    id = make.order(materials={m: 3})
    assert boss.post(f"/api/orders/{id}/move", json={"stage_id": stage["Montagem"]}).json()["current"]["name"] == "Montagem"
    assert boss.get(f"/api/materials/{m}").json()["stock"] == 1
    assert boss.post(f"/api/orders/{id}/undo").json()["current"]["name"] == "Corte"
    assert boss.get(f"/api/materials/{m}").json()["stock"] == 4
    assert boss.post(f"/api/orders/{id}/move", json={"stage_id": stage["Fita"]}).status_code == 409


def payload(boss, id, **changes):
    o = boss.get(f"/api/orders/{id}").json()
    return {
        "customer_id": o["customer"]["id"], "title": o["title"], "due_date": o["due_date"], "price": o["price"],
        "stages": [{"stage_id": s["stage_id"], "hours": s["hours"]} for s in o["stages"]], "materials": [{"material_id": m["material_id"], "quantity": m["quantity"]} for m in o["materials"]],
    } | changes


def test_editing_a_started_order_fixes_the_stock(boss, worker, make):
    m, extra = make.material(stock=5), make.material("Freijó", 1)
    id = make.order(materials={m: 3})
    worker.post(f"/api/orders/{id}/start", json={})
    boss.put(f"/api/orders/{id}", json=payload(boss, id, materials=[{"material_id": m, "quantity": 1}, {"material_id": extra, "quantity": 2}]))
    assert boss.get(f"/api/materials/{m}").json()["stock"] == 4
    assert boss.get(f"/api/materials/{extra}").json()["stock"] == 0
    order = boss.get(f"/api/orders/{id}").json()
    assert order["current"]["started_at"] and order["missing"][0]["quantity"] == 1
    assert boss.put(f"/api/orders/{id}", json=payload(boss, id, stages=[{"stage_id": order["stages"][1]["stage_id"], "hours": 2}])).status_code == 409


def test_estimate_price_and_promise(boss, make, stage):
    m = make.material(stock=10, price=100)
    body = {"stages": [{"stage_id": stage["Corte"], "hours": 8}], "materials": [{"material_id": m, "quantity": 2}], "pricing": {"margin": 35}}
    first = boss.post("/api/orders/estimate", json=body).json()
    # (200 + 10% de perda + 8 h x 65) / 0,65, para cima de dez em dez
    assert first["price"] == 1140 and first["forecast"]
    for n in range(12):
        make.order(f"Fila {n}", due=SOON)
    assert boss.post("/api/orders/estimate", json=body).json()["forecast"] > first["forecast"]
    assert boss.get("/api/orders?view=active").json()["total"] == 12  # a conta não grava nada
    table = boss.post("/api/orders/estimate", json={"stages": body["stages"], "pricing": {"mode": "table", "services": [{"name": "Corte", "quantity": 6, "price": 45}]}}).json()
    assert table["price"] == 270


def test_issue_stops_the_order_until_solved(boss, worker, make):
    id = make.order()
    issue = worker.post("/api/issues", json={"order_id": id, "text": "Serra parada", "blocks": True}).json()["id"]
    assert worker.post(f"/api/orders/{id}/start", json={}).status_code == 409
    assert worker.post(f"/api/issues/{issue}/resolve").status_code == 403
    assert boss.post(f"/api/issues/{issue}/resolve").status_code == 200
    assert worker.post(f"/api/orders/{id}/start", json={}).status_code == 200


def shelf(client, where, *items):
    return client.post(f"/api/shelf/{where}", json={"items": [{"type": t, "id": i} for t, i in items]})


def test_trash_restores_customer_with_orders(boss, make):
    id = make.order()
    customer = boss.get(f"/api/orders/{id}").json()["customer"]["id"]
    assert shelf(boss, "trash", ("customer", customer)).status_code == 200
    assert boss.get(f"/api/orders/{id}").status_code == 404
    assert boss.get("/api/queue").json()["items"] == []
    [row] = boss.get("/api/shelf/trash").json()
    assert row["type"] == "customer" and row["orders"] == 1
    assert shelf(boss, "restore", ("customer", customer)).status_code == 200
    assert len(boss.get("/api/queue").json()["items"]) == 1


def test_restoring_an_order_brings_the_customer_back(boss, make):
    id = make.order()
    customer = boss.get(f"/api/orders/{id}").json()["customer"]["id"]
    shelf(boss, "trash", ("order", id))
    shelf(boss, "trash", ("customer", customer))
    assert shelf(boss, "restore", ("order", id)).status_code == 200
    assert boss.get("/api/customers").json()[0]["active"] == 1


def test_purge_only_from_the_trash(boss, make):
    id = make.order()
    assert shelf(boss, "purge", ("order", id)).status_code == 409
    shelf(boss, "trash", ("order", id))
    assert shelf(boss, "purge", ("order", id)).status_code == 200
    assert boss.get("/api/shelf/trash").json() == []
    assert boss.get("/api/overview").status_code == 200


def test_archive_refuses_what_is_in_production(boss, make):
    id = make.order()
    assert shelf(boss, "archive", ("order", id)).status_code == 409
    boss.post(f"/api/orders/{id}/status", json={"status": "delivered"})
    assert shelf(boss, "archive", ("order", id)).status_code == 200
    assert boss.get("/api/orders?view=archive").json()["total"] == 1
    assert boss.get("/api/reports").json()["months"][-1]["delivered"] == 1


def test_material_in_the_queue_cannot_be_trashed(boss, make):
    m = make.material()
    make.order(materials={m: 1})
    assert "fila" in shelf(boss, "trash", ("material", m)).json()["detail"]


def test_worker_cannot_trash_orders(worker, make):
    assert shelf(worker, "trash", ("order", make.order())).status_code == 403


def test_files_accept_only_photos_and_pdf(boss, worker, make):
    id = make.order()
    send = lambda name, data: worker.post(f"/api/orders/{id}/files", files={"file": (name, io.BytesIO(data))})
    assert send("foto.jpg", b"<script>alert(1)</script>").status_code == 415
    file = send("foto.jpg", JPEG).json()["files"][0]
    r = boss.get(f"/api/files/{file['id']}")
    assert r.content == JPEG and r.headers["content-type"] == "image/jpeg"
    assert shelf(worker, "trash", ("file", file["id"])).status_code == 200
    assert boss.get(f"/api/files/{file['id']}").status_code == 404
    assert shelf(worker, "restore", ("file", file["id"])).status_code == 200


def test_payment_in_the_trash_does_not_count(boss, make):
    id = make.order()
    r = boss.post(f"/api/orders/{id}/payments", json={"amount": 400, "paid_on": str(today())}).json()
    assert r["paid"] == 400
    shelf(boss, "trash", ("payment", r["payment_id"]))
    assert boss.get(f"/api/orders/{id}").json()["paid"] == 0


def test_tracking_link_shows_only_progress(boss, make):
    id = make.order(due=SOON)
    token = boss.post(f"/api/orders/{id}/share?on=true").json()["share_token"]
    r = TestClient(app).get(f"/api/track/{token}")
    assert set(r.json()) == {"title", "customer", "due_date", "delivered_at", "stages"}
    boss.post(f"/api/orders/{id}/share?on=false")
    assert TestClient(app).get(f"/api/track/{token}").status_code == 404


def test_offcut_fits_in_both_directions(boss, worker, make):
    m = make.material()
    id = worker.post("/api/offcuts", json={"material_id": m, "width": 1200, "height": 400}).json()["id"]
    assert len(worker.get("/api/offcuts?width=350&height=1000").json()) == 1
    assert worker.get("/api/offcuts?width=500&height=500").json() == []
    assert worker.post(f"/api/offcuts/{id}/use").status_code == 200
    assert worker.post(f"/api/offcuts/{id}/use").status_code == 409


def test_stages_can_change_but_not_vanish_from_open_orders(boss, make):
    make.order(stages=("Corte",))
    stages = boss.get("/api/settings").json()["stages"]
    assert boss.put("/api/stages", json=[s for s in stages if s["name"] != "Corte"]).status_code == 409
    new = [s for s in stages if s["name"] != "Fita"] + [{"name": "Pintura", "hours_per_day": 6}]
    assert [s["name"] for s in boss.put("/api/stages", json=new).json()] == ["Corte", "Montagem", "Entrega", "Pintura"]


def test_lists_search_filter_and_pages(boss, make):
    for n in range(45):
        make.order(f"Móvel {n}", due=LATER)
    r = boss.get("/api/orders?view=active&page=2").json()
    assert r["total"] == 45 and len(r["items"]) == 5
    assert boss.get("/api/orders?view=active&search=móvel 44").json()["total"] == 1
    assert boss.get("/api/orders?view=all&search=100%").json()["total"] == 0
    assert boss.get("/api/search?q=%231").json()["orders"][0]["id"] == 1
    assert boss.get("/api/orders?view=active&filter=late").json()["total"] in range(46)


def test_bulk_and_export(boss, make):
    ids = [make.order("=cmd()", due=SOON), make.order("Mesa", due=SOON)]
    before = boss.post("/api/orders/bulk", json={"ids": ids, "due_date": str(LATER)}).json()
    assert {b["due_date"] for b in before} == {str(SOON)}
    from openpyxl import load_workbook
    book = load_workbook(io.BytesIO(boss.get("/api/export").content))
    assert book["Pedidos"]["C2"].value == "'=cmd()" and book["Pedidos"]["F3"].value.date() == LATER


@pytest.mark.parametrize("body", [{"title": ""}, {"price": -1}, {"price": 1e20}, {"stages": []}, {"due_date": "9999-01-01"}, {"campo_estranho": 1}, {"materials": [{"material_id": 99, "quantity": 1}]}])
def test_bad_orders_are_refused(boss, make, body):
    id = make.order()
    assert boss.put(f"/api/orders/{id}", json=payload(boss, id, **body)).status_code == 422


def test_demo_fills_and_every_screen_answers(boss):
    from app.database import SessionLocal
    from app.demo import fill
    with SessionLocal() as db:
        fill(db)
        db.commit()
    for path in ("/api/overview", "/api/orders", "/api/reports", "/api/purchases", "/api/materials", "/api/customers", "/api/queue", "/api/export"):
        assert boss.get(path).status_code == 200, path
    states = {i["state"] for i in boss.get("/api/queue").json()["items"]}
    assert {"doing", "ready", "waiting", "done"} <= states
