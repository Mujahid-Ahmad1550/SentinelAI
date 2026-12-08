from collections import Counter
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require
from app.core.permissions import ENVS
from app.core.timeutil import local_tz, utcnow
from app.db.models import Camera, Incident, User
from app.db.session import get_db
from app.services.camera_service import uptime_pct

router = APIRouter(tags=["analytics"])


def _series(rows: list[tuple[datetime, str]], days: int, label_fmt: str, tz) -> list[dict]:
    today = datetime.now(tz).date()
    buckets = {today - timedelta(days=i): Counter() for i in range(days - 1, -1, -1)}
    for at, env in rows:
        d = at.astimezone(tz).date()
        if d in buckets:
            buckets[d][env] += 1
    return [{"label": d.strftime(label_fmt), "date": d.isoformat(), "campus": c["campus"], "industry": c["industry"]} for d, c in buckets.items()]


@router.get("/analytics")
def analytics(rng: str = Query("weekly", alias="range", pattern="^(weekly|monthly)$"), env: str | None = None,
              _: User = Depends(require("View dashboard")), db: Session = Depends(get_db)):
    """Everything is computed from stored incidents and the camera status log. Nothing is estimated."""
    tz = local_tz()
    now_local = datetime.now(tz)
    start_local = datetime.combine(now_local.date() - timedelta(days=29), datetime.min.time(), tzinfo=tz)
    q = select(Incident).where(Incident.at >= start_local.astimezone(timezone.utc))
    if env in ENVS:
        q = q.where(Incident.env == env)
    incs = db.scalars(q).unique().all()
    rows = [(i.at, i.env) for i in incs]
    days = 7 if rng == "weekly" else 30
    cutoff = utcnow() - timedelta(days=days)
    in_range = [i for i in incs if i.at >= cutoff]

    hours = Counter(i.at.astimezone(tz).hour // 2 for i in in_range)
    hourly = [{"label": f"{h * 2:02d}:00", "alerts": hours.get(h, 0)} for h in range(12)]

    per_cam = Counter(i.camera_id for i in in_range if i.camera_id)
    cams = {c.id: c for c in db.scalars(select(Camera))}
    ranked = sorted(cams.values(), key=lambda c: (-per_cam.get(c.id, 0), c.id))[:8]
    camera_perf = [{"id": c.id, "location": c.location, "uptime": round(uptime_pct(db, c), 1), "alerts": per_cam.get(c.id, 0)} for c in ranked]

    return {
        "weekly": _series(rows, 7, "%a", tz), "monthly": _series(rows, 30, "%d %b", tz), "hourly": hourly,
        "cameraPerformance": camera_perf,
        "hasDemoData": any(i.is_demo for i in in_range),
        "totals": {"incidents": len(in_range), "days": days},
    }
