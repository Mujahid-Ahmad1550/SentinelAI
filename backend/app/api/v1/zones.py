import uuid

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require
from app.api.schemas import ZoneIn
from app.core.permissions import ENVS
from app.db.models import Camera, User, Zone
from app.db.session import get_db
from app.services.audit import audit
from app.services.serializers import zone_out
from app.services.zone_service import computed_status

router = APIRouter(prefix="/zones", tags=["zones"])


def _apply(db: Session, z: Zone, body: ZoneIn) -> None:
    cams = db.scalars(select(Camera).where(Camera.id.in_(body.cameras))).all()
    missing = set(body.cameras) - {c.id for c in cams}
    if missing:
        raise HTTPException(422, f"Unknown camera(s): {', '.join(sorted(missing))}")
    wrong = [c.id for c in cams if c.env != body.env]
    if wrong:
        raise HTTPException(422, f"Camera(s) belong to the other environment: {', '.join(wrong)}")
    dup = db.scalar(select(Zone.id).where(Zone.env == body.env, Zone.id != z.id, Zone.name.ilike(body.name.strip())))
    if dup:
        raise HTTPException(409, "A zone with this name already exists.")
    z.env, z.name, z.zone_type, z.notes = body.env, body.name.strip(), body.zone_type, body.notes
    z.cameras = list(cams)
    z.cam_id = cams[0].id
    for f in ("gx", "gy", "w", "d", "h"):
        val = getattr(body, f)
        if val is not None:
            setattr(z, f, val)
    if body.status is not None and body.status != z.status:
        z.status, z.status_mode = body.status, "manual"


@router.get("/{env}")
def list_zones(env: str, _: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if env not in ENVS:
        raise HTTPException(404, "Environment must be campus or industry.")
    return [zone_out(z, computed_status(db, z)) for z in db.scalars(select(Zone).where(Zone.env == env).order_by(Zone.name))]


@router.post("", status_code=201)
def create_zone(body: ZoneIn, actor: User = Depends(require("Manage zones")), db: Session = Depends(get_db)):
    z = Zone(id=body.id or f"z-{uuid.uuid4().hex[:10]}", env=body.env, name=body.name)
    if db.get(Zone, z.id):
        raise HTTPException(409, "A zone with this ID already exists.")
    db.add(z)
    _apply(db, z, body)
    audit(db, actor, "zone_create", "zone", z.id, z.name)
    db.commit()
    return zone_out(z, computed_status(db, z))


@router.put("/{zone_id}")
def update_zone(zone_id: str, body: ZoneIn, actor: User = Depends(require("Manage zones")), db: Session = Depends(get_db)):
    z = db.get(Zone, zone_id)
    if not z:
        raise HTTPException(404, "Zone not found.")
    _apply(db, z, body)
    audit(db, actor, "zone_update", "zone", z.id, z.name)
    db.commit()
    return zone_out(z, computed_status(db, z))


@router.delete("/{zone_id}", status_code=204)
def delete_zone(zone_id: str, actor: User = Depends(require("Manage zones")), db: Session = Depends(get_db)):
    z = db.get(Zone, zone_id)
    if not z:
        raise HTTPException(404, "Zone not found.")
    audit(db, actor, "zone_delete", "zone", z.id, z.name)
    db.delete(z)
    db.commit()
    return Response(status_code=204)
