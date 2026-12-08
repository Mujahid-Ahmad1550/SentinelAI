from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.responses import FileResponse
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require
from app.api.schemas import IncidentCreate, IncidentPatch, StatusIn
from app.core.config import get_settings
from app.core.permissions import ENVS, SEVERITIES, STATUSES, TYPES
from app.core.security import sign_media, verify_media
from app.core.timeutil import iso
from app.db.models import Camera, Incident, User
from app.db.session import get_db
from app.services.audit import audit
from app.services.incident_service import apply_status, create_incident
from app.services.serializers import incident_out

router = APIRouter(prefix="/incidents", tags=["incidents"])


def _get(db: Session, inc_id: str) -> Incident:
    inc = db.get(Incident, inc_id)
    if not inc:
        raise HTTPException(404, "Incident not found.")
    return inc


@router.get("")
def list_incidents(
    response: Response, env: str | None = None, status: str | None = None, severity: str | None = None,
    type: str | None = None, camera_id: str | None = Query(None, alias="cameraId"),
    date_from: datetime | None = Query(None, alias="from"), date_to: datetime | None = Query(None, alias="to"),
    q: str | None = None, limit: int = Query(5000, ge=1, le=20000), offset: int = Query(0, ge=0),
    _: User = Depends(require("View dashboard")), db: Session = Depends(get_db),
):
    """Returns a plain array (what the frontend expects). Total count is in the X-Total-Count header."""
    from sqlalchemy import func
    conds = []
    if env in ENVS:
        conds.append(Incident.env == env)
    if status in STATUSES:
        conds.append(Incident.status == status)
    if severity in SEVERITIES:
        conds.append(Incident.severity == severity)
    if type in TYPES:
        conds.append(Incident.type == type)
    if camera_id:
        conds.append(Incident.camera_id == camera_id)
    if date_from:
        conds.append(Incident.at >= date_from)
    if date_to:
        conds.append(Incident.at <= date_to)
    if q:
        like = f"%{q.strip()}%"
        conds.append(or_(Incident.id.ilike(like), Incident.title.ilike(like), Incident.location.ilike(like), Incident.camera_id.ilike(like)))
    total = db.scalar(select(func.count()).select_from(Incident).where(*conds)) or 0
    rows = db.scalars(select(Incident).where(*conds).order_by(Incident.at.desc()).limit(limit).offset(offset)).unique().all()
    response.headers["X-Total-Count"] = str(total)
    return [incident_out(i) for i in rows]


@router.get("/{inc_id}")
def get_incident(inc_id: str, _: User = Depends(require("View dashboard")), db: Session = Depends(get_db)):
    inc = _get(db, inc_id)
    out = incident_out(inc)
    out["history"] = [{"action": e.action, "from": e.from_value, "to": e.to_value, "by": e.by, "note": e.note, "at": iso(e.at)} for e in inc.events]
    if inc.evidence_path:
        out["evidenceUrl"] = f"/api/v1/incidents/{inc.id}/evidence?sig={sign_media(inc.id)}"
    return out


@router.patch("/{inc_id}/status")
def update_status(inc_id: str, body: StatusIn, user: User = Depends(require("Update incident status")), db: Session = Depends(get_db)):
    inc = _get(db, inc_id)
    apply_status(db, inc, body.status, user, body.notes)
    audit(db, user, "incident_status", "incident", inc.id, f"-> {body.status}")
    db.commit()
    return {"id": inc.id, "status": inc.status, "verifiedBy": inc.verified_by, "notes": inc.notes}


@router.patch("/{inc_id}")
def patch_incident(inc_id: str, body: IncidentPatch, user: User = Depends(require("Update incident status")), db: Session = Depends(get_db)):
    inc = _get(db, inc_id)
    if body.notes is not None:
        inc.notes = body.notes
    if body.severity is not None and body.severity != inc.severity:
        from app.db.models import IncidentEvent
        db.add(IncidentEvent(incident_id=inc.id, action="severity", from_value=inc.severity, to_value=body.severity, by=user.name))
        inc.severity = body.severity
    audit(db, user, "incident_update", "incident", inc.id)
    db.commit()
    return incident_out(inc)


@router.post("", status_code=201)
def create_manual_incident(body: IncidentCreate, user: User = Depends(require("Update incident status")), db: Session = Depends(get_db)):
    cam = db.get(Camera, body.camera_id)
    if not cam:
        raise HTTPException(422, "Unknown camera.")
    inc = create_incident(db, env=cam.env, type_=body.type, camera=cam, severity=body.severity, confidence=body.confidence,
                          source=f"Manual report by {user.name}", title=body.title, notes=body.notes, created_by=user.name)
    audit(db, user, "incident_create", "incident", inc.id)
    db.commit()
    return incident_out(inc)


@router.get("/{inc_id}/evidence")
def evidence(inc_id: str, sig: str, db: Session = Depends(get_db)):
    """Image evidence for <img src>. Protected by a short-lived signature instead of the bearer header."""
    if not verify_media(inc_id, sig):
        raise HTTPException(403, "Link expired or invalid.")
    inc = _get(db, inc_id)
    if not inc.evidence_path:
        raise HTTPException(404, "No evidence stored for this incident.")
    root = get_settings().storage_path.resolve()
    p = (root / inc.evidence_path).resolve()
    if root not in p.parents or not p.exists():
        raise HTTPException(404, "Evidence file is missing.")
    return FileResponse(p, media_type="image/jpeg")
