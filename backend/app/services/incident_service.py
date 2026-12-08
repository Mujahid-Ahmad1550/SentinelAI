from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.timeutil import utcnow
from app.db.models import Camera, Counter, Incident, IncidentEvent, Notification, User

TITLES = {
    "Restricted Entry": "Restricted Zone Entry",
    "PPE Violation": "PPE Violation (Potential)",
    "Unauthorized Access": "Unauthorized Access Attempt (Potential)",
    "Fire / Smoke": "Smoke / Fire Indicator",
    "Others": "Unusual Activity (Potential)",
}
DEFAULT_SEVERITY = {"Restricted Entry": "High", "PPE Violation": "Medium", "Unauthorized Access": "High",
                    "Fire / Smoke": "Critical", "Others": "Low"}
START = {"campus": 1000, "industry": 2000}


def next_incident_id(db: Session, env: str) -> str:
    key = f"incident:{env}"
    row = db.execute(select(Counter).where(Counter.key == key).with_for_update()).scalar_one_or_none()
    if row is None:
        row = Counter(key=key, value=START.get(env, 0))
        db.add(row)
        db.flush()
    row.value += 1
    db.flush()
    return f"INC-{'C' if env == 'campus' else 'I'}-{row.value:04d}"


def create_incident(db: Session, *, env: str, type_: str, camera: Camera | None, severity: str | None = None,
                    confidence: int = 0, source: str = "AI alert", at: datetime | None = None, title: str | None = None,
                    notes: str = "", evidence_path: str | None = None, is_demo: bool = False,
                    created_by: str | None = None, notify: bool = True) -> Incident:
    inc = Incident(
        id=next_incident_id(db, env), env=env, type=type_, title=title or TITLES.get(type_, type_),
        severity=severity or DEFAULT_SEVERITY.get(type_, "Medium"), status="New",
        camera_id=camera.id if camera else None, location=camera.location if camera else "",
        at=at or utcnow(), confidence=int(confidence), source=source, notes=notes, evidence_path=evidence_path,
        is_demo=is_demo, created_by=created_by,
    )
    db.add(inc)
    db.flush()
    db.add(IncidentEvent(incident_id=inc.id, action="created", to_value="New", by=created_by or source, note=notes[:200]))
    if notify and inc.severity in ("Critical", "High", "Medium"):
        kind = inc.severity.lower()
        where = f"{camera.id} · {camera.location}" if camera else "—"
        db.add(Notification(kind=kind, title=f"{inc.title} flagged", body=where, ref=inc.id))
    db.refresh(inc)
    return inc


def apply_status(db: Session, inc: Incident, status: str, user: User, note: str | None = None) -> None:
    """Same verifier rules the frontend used locally, now enforced server-side."""
    old = inc.status
    inc.status = status
    if status in ("Verified", "Resolved"):
        inc.verified_by = inc.verified_by or user.name
    elif status in ("New", "Under Review"):
        inc.verified_by = None
    if note is not None:
        inc.notes = note
    if old != status:
        db.add(IncidentEvent(incident_id=inc.id, action="status", from_value=old, to_value=status, by=user.name, note=(note or "")[:200]))
