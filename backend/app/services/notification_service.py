from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Notification, NotificationPref, NotificationRead, User

DEFAULT_PREFS = {"critical": True, "high": True, "medium": False, "offline": True, "report": True}
KINDS = list(DEFAULT_PREFS)


def prefs_for(db: Session, user: User) -> tuple[dict, str]:
    row = db.get(NotificationPref, user.id)
    prefs = {**DEFAULT_PREFS, **(row.prefs if row else {})}
    return prefs, (row.email if row and row.email else user.email)


def notify(db: Session, kind: str, title: str, body: str = "", ref: str | None = None) -> Notification:
    n = Notification(kind=kind, title=title[:200], body=body[:400], ref=ref)
    db.add(n)
    return n


def email_recipients(db: Session, kind: str) -> list[str]:
    """Addresses of active users who opted in to e-mail for this kind of event."""
    out = []
    for u in db.scalars(select(User).where(User.active.is_(True))):
        prefs, email = prefs_for(db, u)
        if prefs.get(kind) and email:
            out.append(email)
    return sorted(set(out))


def visible_for(db: Session, user: User, limit: int = 60) -> list[dict]:
    from app.core.timeutil import iso
    prefs, _ = prefs_for(db, user)
    rows = db.scalars(select(Notification).order_by(Notification.created_at.desc(), Notification.id.desc()).limit(limit * 3)).all()
    read_ids = set(db.scalars(select(NotificationRead.notification_id).where(NotificationRead.user_id == user.id)))
    out = []
    for n in rows:
        if n.kind in prefs and not prefs[n.kind]:
            continue
        out.append({"id": n.id, "kind": n.kind, "title": n.title, "body": n.body, "ref": n.ref, "at": iso(n.created_at), "read": n.id in read_ids})
        if len(out) >= limit:
            break
    return out
