import asyncio
import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1 import api_router
from app.core.config import get_settings
from app.db.seed import run_seed
from app.db.session import Base, SessionLocal, engine
from app.services import maintenance

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("sentinelai")


@asynccontextmanager
async def lifespan(app: FastAPI):
    s = get_settings()
    s.validate_for_production()
    if s.auto_create_tables:
        import app.db.models  # noqa: F401
        Base.metadata.create_all(engine)
    with SessionLocal() as db:
        run_seed(db)
        maintenance.recover_jobs(db)
    s.storage_path  # ensure folder exists
    task = asyncio.create_task(maintenance.run_forever())
    log.info("SentinelAI API %s started (%s, db=%s)", s.version, s.environment, s.database_url.split(":", 1)[0])
    yield
    task.cancel()


def create_app() -> FastAPI:
    s = get_settings()
    app = FastAPI(title=s.app_name, version=s.version, lifespan=lifespan,
                  docs_url=None if s.is_production else "/docs", redoc_url=None, openapi_url=None if s.is_production else "/openapi.json")
    app.add_middleware(CORSMiddleware, allow_origins=s.cors_list, allow_credentials=True, allow_methods=["*"],
                       allow_headers=["*"], expose_headers=["X-Total-Count", "X-Request-ID"])

    @app.middleware("http")
    async def request_log(request: Request, call_next):
        rid = uuid.uuid4().hex[:12]
        t0 = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            log.exception("Unhandled error [%s] %s %s", rid, request.method, request.url.path)
            return JSONResponse({"detail": "Internal server error.", "requestId": rid}, status_code=500)
        response.headers["X-Request-ID"] = rid
        log.info("%s %s -> %s (%.0f ms) [%s]", request.method, request.url.path, response.status_code, (time.perf_counter() - t0) * 1000, rid)
        return response

    @app.exception_handler(RequestValidationError)
    async def validation_handler(_: Request, exc: RequestValidationError):
        msgs = []
        for e in exc.errors():
            loc = ".".join(str(x) for x in e["loc"] if x not in ("body", "query", "path"))
            msgs.append(f"{loc}: {e['msg']}" if loc else e["msg"])
        fields = [{"field": ".".join(str(x) for x in e["loc"] if x not in ("body", "query", "path")), "message": str(e["msg"])} for e in exc.errors()]
        return JSONResponse({"detail": "; ".join(msgs) or "Invalid request.", "errors": fields}, status_code=422)

    app.include_router(api_router, prefix="/api/v1")
    return app


app = create_app()
