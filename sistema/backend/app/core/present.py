"""Como os registros saem da API. Valores em dinheiro só entram na resposta quando quem pede é da gestão."""
from app.core.planner import Item
from app.models import Issue, Material, Memo, Offcut, Order, OrderStatus, Purchase


def stage_view(s) -> dict:
    return {
        "id": s.id, "stage_id": s.stage_id, "name": s.stage.name, "is_delivery": s.stage.is_delivery, "hours": float(s.hours),
        "started_at": s.started_at, "finished_at": s.finished_at, "user": s.user.name if s.user else None, "user_id": s.user_id,
    }


def memo_view(m: Memo) -> dict:
    return {"id": m.id, "text": m.text, "user": m.user.name if m.user else None, "created_at": m.created_at, "seen": m.seen}


def next_stage(order: Order):
    return next((s for s in order.stages if not s.finished_at), None)


def order_card(order: Order, item: Item | None, money: bool) -> dict:
    current = next_stage(order)
    card = {
        "id": order.id, "title": order.title, "status": order.status, "due_date": order.due_date, "pinned": order.pinned,
        "customer": {"id": order.customer.id, "name": order.customer.name, "kind": order.customer.kind},
        "stages": [stage_view(s) for s in order.stages],
        "current": stage_view(current) if current else None,
        "started": order.started,
        "customer_material": order.customer_material, "customer_material_arrived": order.customer_material_arrived,
        "colors": [line.material.color for line in order.materials if line.material.category == "sheet"][:3],
        "issues": [{"id": i.id, "text": i.text, "blocks": i.blocks} for i in order.issues if not i.resolved_at],
        # recados do pedido e os do cliente, que valem para todos os pedidos dele
        "memos": [memo_view(m) | {"about": about} for about, memos in (("order", order.memos), ("customer", order.customer.memos)) for m in memos if not m.removed_at],
        "created_at": order.created_at, "delivered_at": order.delivered_at, "shelf": order.shelf,
        "state": item.state if item else None,
        "risk": item.risk if item else "",
        "forecast": item.forecast if item else None,
        "start_by": item.start_by if item else None,
        "missing": [{"material_id": m.material.id, "name": m.material.name, "unit": m.material.unit, "color": m.material.color, "quantity": float(m.quantity), "to_buy": float(m.to_buy), "arrives_on": m.arrives_on} for m in item.missing] if item else [],
    }
    if money:
        card |= {"price": float(order.price), "paid": float(order.paid), "custom": order.custom}
    return card


def costs(order: Order, hour_price) -> dict:
    material = sum(line.quantity * line.unit_price for line in order.materials)
    labor = sum(s.hours for s in order.stages) * hour_price
    extra = order.pricing.get("extra") or 0
    return {"material": float(material), "labor": float(labor), "extra": float(extra), "profit": round(float(order.price) - float(material) - float(labor) - float(extra), 2)}


def order_sheet(order: Order, item: Item | None, money: bool, hour_price, columns=()) -> dict:
    """A ficha completa."""
    sheet = order_card(order, item, money)
    sheet["customer"] |= {"phone": order.customer.phone, "address": order.customer.address}
    sheet |= {
        "source": order.source, "external_ref": order.external_ref, "address": order.address, "notes": order.notes,
        # das colunas próprias, a oficina recebe só as que a gestão liberou
        "fields": [{"key": c.key, "name": c.name, "type": c.type, "value": order.custom.get(c.key)} for c in columns if c.workshop],
        "checklist": order.checklist, "can_undo": bool(order.snapshot),
        "materials": [
            {"material_id": m.material_id, "name": m.material.name, "unit": m.material.unit, "color": m.material.color, "category": m.material.category, "place": m.material.place, "quantity": float(m.quantity), "used": float(m.used)}
            | ({"unit_price": float(m.unit_price)} if money else {})
            for m in order.materials
        ],
        "files": [{"id": f.id, "name": f.name, "mime": f.mime, "user": f.user.name if f.user else None, "created_at": f.created_at} for f in order.files if not f.shelf],
        "events": [{"id": e.id, "text": e.text, "user": e.user.name if e.user else None, "created_at": e.created_at} for e in order.events[:60] if money or not e.money],
    }
    if money:
        sheet |= {
            "payments": [{"id": p.id, "amount": float(p.amount), "method": p.method, "paid_on": p.paid_on} for p in order.payments if not p.shelf],
            "pricing": order.pricing, "costs": costs(order, hour_price), "share_token": order.share_token,
        }
    return sheet


def material_view(m: Material, money: bool) -> dict:
    view = {"id": m.id, "name": m.name, "category": m.category, "unit": m.unit, "stock": float(m.stock), "min_stock": float(m.min_stock), "color": m.color, "place": m.place, "shelf": m.shelf}
    return view | ({"price": float(m.price), "supplier": m.supplier} if money else {})


def purchase_view(p: Purchase) -> dict:
    return {"id": p.id, "material_id": p.material_id, "name": p.material.name, "unit": p.material.unit, "color": p.material.color, "quantity": float(p.quantity), "supplier": p.supplier, "expected_on": p.expected_on, "arrived_at": p.arrived_at, "created_at": p.created_at}


def offcut_view(o: Offcut) -> dict:
    return {"id": o.id, "material_id": o.material_id, "name": o.material.name, "color": o.material.color, "width": o.width, "height": o.height, "place": o.place, "used_at": o.used_at, "created_at": o.created_at}


def issue_view(i: Issue) -> dict:
    return {
        "id": i.id, "text": i.text, "blocks": i.blocks, "user": i.user.name if i.user else None, "created_at": i.created_at,
        "order": {"id": i.order.id, "title": i.order.title, "customer": i.order.customer.name} if i.order else None,
        "material": {"id": i.material.id, "name": i.material.name} if i.material else None,
    }


STATUS_NAMES = {OrderStatus.QUOTE: "orçamento", OrderStatus.ACTIVE: "em produção", OrderStatus.DELIVERED: "entregue", OrderStatus.LOST: "recusado"}
