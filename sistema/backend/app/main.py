from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import DataError, IntegrityError

from app.core.setup import prepare
from app.routes import auth, customers, files, materials, memos, orders, production, public, reports, settings, shelf

STATIC = Path(__file__).parent.parent / "static"
MAX_BODY = 9 * 1024 * 1024  # um arquivo de 8 MB e o que o envolve no envio


@asynccontextmanager
async def lifespan(_: FastAPI):
    prepare()
    yield


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
api = APIRouter(prefix="/api")
for module in (auth, public, production, orders, memos, materials, customers, files, shelf, settings, reports):
    api.include_router(module.router)


@app.middleware("http")
async def headers(request: Request, call_next):
    length = request.headers.get("content-length", "0")
    if not length.isdecimal() or int(length) > MAX_BODY:
        return JSONResponse({"detail": "O arquivo passa de 8 MB. Envie um menor."}, 413)
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "same-origin")
    if request.url.path.startswith("/api"):
        response.headers.setdefault("Cache-Control", "no-store")
    return response


# diz o campo e o motivo, sem devolver o valor recebido: infinito e NaN nem cabem em um JSON
@app.exception_handler(RequestValidationError)
def invalid_request(_, error):
    fields = [str(e["loc"][-1]) for e in error.errors()]
    return JSONResponse({"detail": "Confira os campos preenchidos.", "fields": fields}, 422)


@app.exception_handler(DataError)
def invalid_data(_, error):
    return JSONResponse({"detail": "Um dos valores não é aceito."}, 422)


@app.exception_handler(IntegrityError)
def conflict(_, error):
    return JSONResponse({"detail": "Outra pessoa mudou isto agora. Atualize a página."}, 409)


@api.get("/health", tags=["health"])
def health():
    return {"status": "ok"}


@api.api_route("/{path:path}", methods=["GET", "POST", "PUT", "DELETE"], include_in_schema=False)
def unknown(path: str):
    raise HTTPException(404, "Não encontrado")


app.include_router(api)

if STATIC.exists():
    for folder in ("assets", "fonts"):
        app.mount(f"/{folder}", StaticFiles(directory=STATIC / folder))
    FILES = {f.name for f in STATIC.iterdir() if f.is_file()}

    @app.get("/{path:path}", include_in_schema=False)
    def screen(path: str):
        """As telas têm endereço próprio, mas são todas a mesma página."""
        return FileResponse(STATIC / (path if path in FILES else "index.html"), headers={"Cache-Control": "no-cache"})
