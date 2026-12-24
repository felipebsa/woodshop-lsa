"""A regra da LSA, só com contas: sem banco e sem API."""
from datetime import date, timedelta
from decimal import Decimal
from types import SimpleNamespace as Obj

from app.core.planner import build_plan

MONDAY = date(2027, 1, 4)
WEEK = {0, 1, 2, 3, 4}
CUT, BUILD = Obj(id=1, hours_per_day=8), Obj(id=2, hours_per_day=8)


def material(id, stock, minimum=0):
    return Obj(id=id, name=f"M{id}", stock=Decimal(stock), min_stock=Decimal(minimum), shelf=None)


def order(id, due=None, needs=(), hours=(8, 8), started=False, **more):
    stages = [Obj(stage_id=n + 1, hours=h, started_at=started and n == 0 or None, finished_at=None) for n, h in enumerate(hours)]
    lines = [Obj(material_id=m.id, material=m, quantity=Decimal(q), used=Decimal(0)) for m, q in needs]
    return Obj(**{"id": id, "due_date": due and MONDAY + timedelta(due), "materials": lines, "stages": stages, "started": started, "pinned": False, "paused": False, "customer_material": False, "customer_material_arrived": False} | more)


def plan(orders, materials=(), purchases=()):
    return build_plan(orders, materials, purchases, [CUT, BUILD], WEEK, MONDAY)


def buying(m, quantity, days=None):
    return Obj(material_id=m.id, quantity=Decimal(quantity), expected_on=None if days is None else MONDAY + timedelta(days))


def ids(result):
    return [i.order.id for i in result.queue]


def test_complete_material_goes_before_a_tighter_deadline():
    white, oak = material(1, 5), material(2, 0)
    urgent, complete = order(1, 3, [(white, 5), (oak, 1)]), order(2, 20, [(white, 5)])
    result = plan([urgent, complete], [white, oak])
    assert ids(result) == [2, 1]
    assert result.by_id[2].state == "ready" and result.by_id[1].state == "waiting"


def test_incomplete_order_does_not_hold_stock_but_all_shortages_are_listed():
    white, oak = material(1, 5), material(2, 0)
    result = plan([order(1, 3, [(white, 5), (oak, 1)]), order(2, 20, [(white, 5)])], [white, oak])
    assert {l.material.id: l.for_orders for l in result.to_buy} == {1: 5, 2: 1}


def test_between_complete_orders_the_deadline_decides_and_pinned_wins():
    assert ids(plan([order(1, 9), order(2, 4), order(3, 30, pinned=True)])) == [3, 2, 1]


def test_two_orders_never_count_the_same_sheet():
    white = material(1, 3)
    result = plan([order(1, 5, [(white, 2)]), order(2, 6, [(white, 2)])], [white])
    assert [i.state for i in result.queue] == ["ready", "waiting"]
    assert result.by_id[2].missing[0].quantity == 1


def test_purchase_on_the_way_leaves_the_list_and_gives_a_date():
    white = material(1, 0)
    result = plan([order(1, 20, [(white, 4)])], [white], [buying(white, 4, 2)])
    assert result.to_buy == []
    item = result.by_id[1]
    assert item.missing[0].arrives_on == MONDAY + timedelta(2)
    assert item.forecast == MONDAY + timedelta(3)  # chega na quarta: corta na quarta, monta na quinta


def test_partial_purchase_keeps_the_rest_on_the_list():
    white = material(1, 0)
    result = plan([order(1, 20, [(white, 4)])], [white], [buying(white, 3, 2)])
    assert result.to_buy[0].for_orders == 1 and result.by_id[1].forecast is None


def test_buy_by_is_the_last_day_that_still_makes_the_deadline():
    white = material(1, 0)
    result = plan([order(1, 11, [(white, 1)])], [white])  # sexta da outra semana, dois dias de trabalho
    assert result.to_buy[0].buy_by == MONDAY + timedelta(9)


def test_forecast_shares_the_machine_and_skips_the_weekend():
    result = plan([order(n, 30, hours=(8, 8)) for n in range(1, 7)])
    assert [i.forecast for i in result.queue] == [MONDAY + timedelta(n) for n in (1, 2, 3, 4, 7, 8)]


def test_warns_before_being_late():
    result = plan([order(1, 5, hours=(40, 40)), order(2, -1), order(3, 2)])
    assert result.by_id[1].risk == "risk" and result.by_id[2].risk == "late"


def test_waiting_without_date_is_at_risk_only_when_there_is_no_time_left():
    white = material(1, 0)
    result = plan([order(1, 1, [(white, 1)]), order(2, 25, [(white, 1)])], [white])
    assert result.by_id[1].risk == "risk" and result.by_id[2].risk == ""


def test_customer_material_and_paused_do_not_enter_the_line():
    result = plan([order(1, 5, customer_material=True), order(2, 5, paused=True), order(3, 20)])
    assert ids(result)[0] == 3
    assert result.by_id[1].state == "waiting" and result.by_id[1].waits_customer and result.by_id[2].state == "paused"


def test_minimum_stock_counts_what_the_orders_will_use():
    white = material(1, 10, 4)
    result = plan([order(1, 20, [(white, 8)])], [white])
    assert result.to_buy[0].for_minimum == 2 and result.to_buy[0].for_orders == 0


def test_started_order_keeps_going_even_with_a_missing_item():
    white = material(1, 0)
    item = plan([order(1, 20, [(white, 1)], started=True)], [white]).queue[0]
    assert item.state == "doing" and item.missing


def test_a_hundred_orders():
    white = material(1, 50)
    result = plan([order(n, n % 40, [(white, 1)]) for n in range(1, 121)], [white])
    assert len(result.queue) == 120 and sum(i.state == "ready" for i in result.queue) == 50
    assert result.to_buy[0].for_orders == 70
