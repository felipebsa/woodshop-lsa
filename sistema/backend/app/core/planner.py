"""A fila da oficina. Só contas: recebe os pedidos e o estoque, devolve a ordem, o que falta e a previsão. Não grava nada.

A regra da LSA: pedido com o material completo passa na frente de outro com prazo menor que ainda espera material,
e o que espera só começa quando chegar tudo. Por isso a chapa em estoque nunca fica presa a um pedido incompleto.
"""
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from math import ceil

from app.core.clock import add_workdays, subtract_workdays, workdays_between

ZERO = Decimal(0)


@dataclass
class Missing:
    material: object
    quantity: Decimal
    arrives_on: date | None  # None: ainda não foi comprado ou não tem data
    to_buy: Decimal = ZERO


@dataclass
class Item:
    order: object
    state: str  # doing, ready, waiting, paused, done
    missing: list[Missing] = field(default_factory=list)
    waits_customer: bool = False
    forecast: date | None = None
    start_by: date | None = None  # último dia para começar sem atrasar
    risk: str = ""  # late (já passou), risk (não vai dar tempo), soon (até 2 dias)


@dataclass
class ToBuy:
    material: object
    for_orders: Decimal = ZERO
    for_minimum: Decimal = ZERO
    buy_by: date | None = None
    orders: list = field(default_factory=list)


@dataclass
class Plan:
    queue: list[Item]
    to_buy: list[ToBuy]

    def __post_init__(self):
        self.by_id = {item.order.id: item for item in self.queue}


def _rank(order):
    return (not order.started, not order.pinned, order.due_date or date.max, order.id)


def _needs(order) -> dict[int, Decimal]:
    needs = defaultdict(lambda: ZERO)
    for line in order.materials:
        if line.quantity > line.used:
            needs[line.material_id] += line.quantity - line.used
    return needs


def build_plan(orders, materials, purchases, stages, work_days: set[int], today: date) -> Plan:
    """orders: os aprovados. materials: todos em uso. purchases: compras que ainda não chegaram. stages: etapas com hours_per_day."""
    known = {m.id: m for m in materials}
    for order in orders:
        known.update({line.material_id: line.material for line in order.materials})
    free = {id: max(m.stock, ZERO) for id, m in known.items()}
    ordered = sorted(orders, key=_rank)

    # 1. Quem consegue o material inteiro leva; quem não consegue não segura nada.
    complete, waiting = [], []
    for order in ordered:
        needs = _needs(order)
        if all(free[id] >= quantity for id, quantity in needs.items()):
            for id, quantity in needs.items():
                free[id] -= quantity
            complete.append(order)
        else:
            waiting.append(order)

    # 2. Para quem espera, o que falta, quando chega e o que ainda precisa ser comprado.
    coming = defaultdict(list)
    for p in sorted(purchases, key=lambda p: p.expected_on or date.max):
        coming[p.material_id].append([p.quantity, p.expected_on])
    pool, to_buy, items = dict(free), {}, {}
    for order in waiting:
        missing = []
        for id, quantity in _needs(order).items():
            short = max(ZERO, quantity - pool[id])
            pool[id] = max(ZERO, pool[id] - quantity)
            if not short:
                continue
            rest, arrives = short, None
            for batch in coming[id]:
                take = min(rest, batch[0])
                batch[0] -= take
                rest -= take
                if take:
                    arrives = batch[1]
                if not rest:
                    break
            missing.append(Missing(known[id], short, None if rest else arrives, rest))
        items[order.id] = Item(order, "waiting", missing)

    # 3. Situação de cada um, e a previsão: cada etapa atende um pedido por vez, na ordem da fila.
    capacity = {s.id: float(s.hours_per_day) or 8.0 for s in stages}

    def days_left(order) -> float:
        return sum(float(s.hours) / capacity.get(s.stage_id, 8.0) for s in order.stages if not s.finished_at)

    for order in complete:
        items[order.id] = Item(order, "ready")
    for item in items.values():
        order = item.order
        item.waits_customer = order.customer_material and not order.customer_material_arrived and not order.started
        if all(s.finished_at for s in order.stages):
            item.state = "done"
        elif order.paused:
            item.state = "paused"
        elif any(s.started_at and not s.finished_at for s in order.stages):
            item.state = "doing"
        elif order.started:
            item.state = "ready"  # já começou: segue para a próxima etapa mesmo se faltar um item
        elif item.waits_customer:
            item.state = "waiting"
        if order.due_date:
            item.start_by = subtract_workdays(order.due_date, ceil(days_left(order)), work_days)

    def arrival(item: Item) -> date | None:
        """Quando o pedido pode começar. None: não dá para saber."""
        if item.state == "paused" or item.waits_customer and not item.order.started:
            return None
        if item.state != "waiting":
            return today
        dates = [m.arrives_on for m in item.missing]
        return None if None in dates else max([*dates, today])

    place = {"done": 0, "doing": 1, "ready": 2, "waiting": 3, "paused": 3}
    queue = sorted(items.values(), key=lambda i: (place[i.state], arrival(i) or date.max if i.state in ("waiting", "paused") else today, _rank(i.order)))
    busy = defaultdict(float)  # em dias de trabalho a partir de hoje
    for item in queue:
        start = arrival(item)
        if start is None:
            continue
        clock = float(workdays_between(today, start, work_days))
        for s in item.order.stages:
            if s.finished_at:
                continue
            hours = float(s.hours) * (0.5 if s.started_at else 1)  # em andamento: conta que está na metade
            clock = max(clock, busy[s.stage_id]) + hours / capacity.get(s.stage_id, 8.0)
            busy[s.stage_id] = clock
        item.forecast = add_workdays(today, max(0, ceil(round(clock, 4)) - 1), work_days)
    for item in queue:
        due = item.order.due_date
        if not due:
            continue
        if due < today:
            item.risk = "late"
        elif item.state != "done" and (item.forecast > due if item.forecast else item.start_by < today):
            item.risk = "risk"
        elif (due - today).days <= 2:
            item.risk = "soon"

    # 4. A lista de compras: primeiro o que segura pedido, depois o que está abaixo do mínimo.
    for order in waiting:
        item = items[order.id]
        for m in item.missing:
            if m.to_buy:
                line = to_buy.setdefault(m.material.id, ToBuy(m.material))
                line.for_orders += m.to_buy
                line.orders.append(order)
                if item.start_by and (line.buy_by is None or item.start_by < line.buy_by):
                    line.buy_by = max(item.start_by, today)
    for id, m in known.items():
        low = m.min_stock - pool[id] - sum(batch[0] for batch in coming[id])
        if m.shelf is None and m.min_stock and low > 0:
            to_buy.setdefault(id, ToBuy(m)).for_minimum = low
    lines = sorted(to_buy.values(), key=lambda l: (not l.for_orders, l.buy_by or date.max, l.material.name))
    return Plan(queue, lines)
