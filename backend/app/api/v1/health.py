from fastapi import APIRouter
from sqlalchemy import text

from app.core.config import get_settings
from app.db.session import SessionLocal

router = APIRouter(tags=["health"])


@router.get("/health")
def health():
    s = get_settings()
    db_ok = True
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
    except Exception:  # noqa: BLE001
        db_ok = False
    return {"status": "ok" if db_ok else "degraded", "version": s.version, "database": "ok" if db_ok else "unreachable",
            "databaseType": s.database_url.split(":", 1)[0].split("+", 1)[0], "environment": s.environment}
