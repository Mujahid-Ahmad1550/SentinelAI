from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.timeutil import utcnow
from app.db.models import Camera, CameraStatusLog
from app.services.notification_service import notify


def set_online(db: Session, cam: Camera, online: bool, *, seen: bool = False) -> bool:
    """Update online flag, write a status-log row on change. Returns True if it changed."""
    now = utcnow()
    if seen:
        cam.last_seen = now
    if cam.online == online and db.scalar(select(CameraStatusLog.id).where(CameraStatusLog.camera_id == cam.id).limit(1)):
        return False
    changed = cam.online != online
    cam.online = online
    db.add(CameraStatusLog(camera_id=cam.id, online=online, at=now))
    if changed and not online:
        notify(db, "offline", "Camera offline", f"{cam.id} · {cam.location} lost connection", cam.id)
    return changed


def uptime_pct(db: Session, cam: Camera, days: int = 7) -> float:
    """% of the last `days` (or since the camera was added) spent online, from the status log."""
    now = utcnow()
    start = max(now - timedelta(days=days), cam.created_at)
    logs = db.scalars(select(CameraStatusLog).where(CameraStatusLog.camera_id == cam.id).order_by(CameraStatusLog.at)).all()
    if not logs:
        return 100.0 if cam.online else 0.0
    state = None
    for lg in logs:  # state at window start
        if lg.at <= start:
            state = lg.online
    if state is None:
        state = logs[0].online
    cursor, online_s = start, 0.0
    for lg in logs:
        if lg.at <= start:
            continue
        if state:
            online_s += (lg.at - cursor).total_seconds()
        cursor, state = lg.at, lg.online
    if state:
        online_s += (now - cursor).total_seconds()
    total = (now - start).total_seconds()
    return 100.0 if total <= 0 else max(0.0, min(100.0, online_s / total * 100))
