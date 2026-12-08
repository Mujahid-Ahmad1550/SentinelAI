from zoneinfo import ZoneInfo, available_timezones

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require
from app.api.schemas import SettingIn
from app.core.config import get_settings
from app.core.permissions import ENVS
from app.db.models import AppSetting, Camera, Incident, User, Video
from app.db.seed import DEFAULT_SETTINGS
from app.db.session import get_db
from app.ml.analyzer import engine_status
from app.services.audit import audit

router = APIRouter(tags=["settings"])
EDITABLE = ("general", "detection", "access_hours")


def _check_general(v: dict) -> dict:
    org = str(v.get("org", "")).strip()
    if not 2 <= len(org) <= 120:
        raise HTTPException(422, "Organisation name must be 2–120 characters.")
    tz = str(v.get("tz", "UTC"))
    if tz not in available_timezones():
        raise HTTPException(422, "Unknown time zone.")
    mode = v.get("mode", "campus")
    if mode not in ENVS:
        raise HTTPException(422, "Default mode must be campus or industry.")
    try:
        retention = int(v.get("retention", 30))
    except (TypeError, ValueError):
        raise HTTPException(422, "Retention must be a number of days.")
    if not 1 <= retention <= 365:
        raise HTTPException(422, "Retention must be between 1 and 365 days.")
    return {"org": org, "tz": tz, "lang": str(v.get("lang", "English"))[:30], "mode": mode, "retention": retention}


def _check_detection(v: dict) -> dict:
    out = {}
    for env in ENVS:
        cfg = v.get(env) or {}
        try:
            th = int(cfg.get("threshold", 70))
        except (TypeError, ValueError):
            raise HTTPException(422, f"{env}: threshold must be a number.")
        if not 40 <= th <= 99:
            raise HTTPException(422, f"{env}: threshold must be between 40 and 99.")
        enabled = cfg.get("enabled") or {}
        out[env] = {"threshold": th, "enabled": {str(k): bool(x) for k, x in enabled.items()}}
    return out


def _check_hours(v: dict) -> dict:
    import re
    out = {}
    for zone, h in v.items():
        if not (isinstance(h, dict) and re.match(r"^\d{2}:\d{2}$", str(h.get("start", ""))) and re.match(r"^\d{2}:\d{2}$", str(h.get("end", "")))):
            raise HTTPException(422, f"{zone}: start and end must look like 07:00.")
        out[zone] = {"start": h["start"], "end": h["end"]}
    return out


CHECKS = {"general": _check_general, "detection": _check_detection, "access_hours": _check_hours}


def get_setting(db: Session, key: str) -> dict:
    row = db.get(AppSetting, key)
    return row.value if row else DEFAULT_SETTINGS.get(key, {})


@router.get("/settings")
def all_settings(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {k: get_setting(db, k) for k in EDITABLE}


@router.put("/settings/{key}")
def put_setting(key: str, body: SettingIn, actor: User = Depends(require("Change system settings")), db: Session = Depends(get_db)):
    if key not in EDITABLE:
        raise HTTPException(404, "Unknown setting.")
    value = CHECKS[key](body.value)
    row = db.get(AppSetting, key)
    if row:
        row.value = value
    else:
        db.add(AppSetting(key=key, value=value))
    audit(db, actor, "settings_update", "settings", key)
    db.commit()
    return value


@router.get("/system/info")
def system_info(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = get_settings()
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:  # noqa: BLE001
        db_ok = False
    count = lambda model: db.scalar(select(func.count()).select_from(model)) or 0  # noqa: E731
    return {
        "application": f"{s.app_name} {s.version}", "environment": s.environment,
        "database": {"type": s.database_url.split(":", 1)[0].split("+", 1)[0], "ok": db_ok},
        "counts": {"cameras": count(Camera), "incidents": count(Incident), "users": count(User), "videos": count(Video)},
        "demoIncidents": db.scalar(select(func.count()).select_from(Incident).where(Incident.is_demo.is_(True))) or 0,
        "ai": engine_status(s), "emailConfigured": bool(s.smtp_host), "liveWorkers": s.enable_live_workers,
        "timezone": s.timezone, "maxUploadMb": s.max_upload_mb,
    }
