from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

LOCAL = ZoneInfo("America/Sao_Paulo")


def now() -> datetime:
    return datetime.now(timezone.utc)


def today() -> date:
    """O dia na marcenaria. O servidor roda em UTC e, à noite, já estaria no dia seguinte."""
    return datetime.now(LOCAL).date()


def local_day(moment: datetime) -> date:
    return moment.astimezone(LOCAL).date()


def workdays_between(start: date, end: date, work_days: set[int]) -> int:
    """Dias de trabalho de start (incluído) até end (fora)."""
    return sum((start + timedelta(n)).weekday() in work_days for n in range(max(0, (end - start).days)))


def add_workdays(start: date, count: int, work_days: set[int]) -> date:
    """O dia de trabalho de número count a partir de start; 0 é o próprio start, ou o próximo dia em que se trabalha."""
    day = start
    while day.weekday() not in work_days:
        day += timedelta(1)
    for _ in range(count):
        day += timedelta(1)
        while day.weekday() not in work_days:
            day += timedelta(1)
    return day


def subtract_workdays(end: date, count: int, work_days: set[int]) -> date:
    day = end
    for _ in range(count):
        day -= timedelta(1)
        while day.weekday() not in work_days:
            day -= timedelta(1)
    return day
