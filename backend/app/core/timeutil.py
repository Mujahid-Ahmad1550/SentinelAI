from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from app.core.config import get_settings


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def local_tz() -> ZoneInfo:
    try:
        return ZoneInfo(get_settings().timezone)
    except Exception:
        return ZoneInfo("UTC")


def iso(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def ago_text(dt: datetime | None, now: datetime | None = None) -> str:
    """Matches the frontend's wording: 'Just now', '5 min ago', '3 hr ago', '2 days ago'."""
    if dt is None:
        return "Never"
    now = now or utcnow()
    mins = max(0, int((now - dt).total_seconds() // 60))
    if mins < 1:
        return "Just now"
    if mins < 60:
        return f"{mins} min ago"
    h = mins // 60
    if h < 24:
        return f"{h} hr ago"
    d = h // 24
    return f"{d} day{'s' if d > 1 else ''} ago"
