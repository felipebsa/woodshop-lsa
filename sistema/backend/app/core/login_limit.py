import os
import time
from threading import Lock

from fastapi import HTTPException, Request

WINDOW_SECONDS = 15 * 60

# Fica na memória do processo: zera ao reiniciar e vale para uma instância só da API.
_attempts: dict[str, list[float]] = {}
_lock = Lock()


def check_limit(limits: dict[str, int]) -> None:
    """Conta antes de conferir a senha, para que pedidos simultâneos não passem do limite."""
    now = time.monotonic()
    with _lock:
        for key in [k for k, times in _attempts.items() if times[-1] <= now - WINDOW_SECONDS]:
            del _attempts[key]
        recent = {key: [t for t in _attempts.get(key, []) if t > now - WINDOW_SECONDS] for key in limits}
        blocked = [times[0] for key, times in recent.items() if len(times) >= limits[key]]
        if blocked:
            minutes = int((max(blocked) + WINDOW_SECONDS - now) // 60) + 1
            raise HTTPException(429, f"Muitas tentativas. Espere {minutes} min e tente de novo.")
        for key, times in recent.items():
            _attempts[key] = times + [now]


def visitor_ip(request: Request) -> str:
    """No Railway, quem conecta é o proxy deles, que manda o endereço real em X-Real-IP. Fora dele o cabeçalho não vale."""
    if os.getenv("RAILWAY_ENVIRONMENT_NAME") and (real := request.headers.get("x-real-ip")):
        return real
    return request.client.host if request.client else "?"


def clear_attempts(key: str) -> None:
    with _lock:
        _attempts.pop(key, None)
