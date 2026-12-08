"""Endpoints for camera workers / external detectors. Authenticated with the X-Camera-Key header (CAMERA_API_KEY)."""
import hmac

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.api.schemas import HeartbeatIn, IngestAlertIn
from app.core.config import get_settings
from app.core.timeutil import utcnow
from app.db.models import Camera
from app.db.session import get_db
from app.services.camera_service import set_online
from app.services.email_service import send_email
from app.services.incident_service import create_incident
from app.services.notification_service import email_recipients
from app.services.serializers import incident_out

router = APIRouter(prefix="/ingest", tags=["camera workers"])


def camera_key(x_camera_key: str = Header(default="")) -> None:
    if not hmac.compare_digest(x_camera_key.encode(), get_settings().camera_api_key.encode()):
        raise HTTPException(401, "Invalid camera key.")


@router.post("/heartbeat", dependencies=[Depends(camera_key)])
def heartbeat(body: HeartbeatIn, db: Session = Depends(get_db)):
    cam = db.get(Camera, body.camera_id)
    if not cam:
        raise HTTPException(404, "Camera not found.")
    if cam.auto_status:
        set_online(db, cam, body.online, seen=body.online)
    elif body.online:
        cam.last_seen = utcnow()
    db.commit()
    return {"ok": True, "online": cam.online}


@router.post("/alert", status_code=201, dependencies=[Depends(camera_key)])
def alert(body: IngestAlertIn, bg: BackgroundTasks, db: Session = Depends(get_db)):
    cam = db.get(Camera, body.camera_id)
    if not cam:
        raise HTTPException(404, "Camera not found.")
    if not cam.enabled:
        raise HTTPException(409, "Camera is disabled.")
    inc = create_incident(db, env=cam.env, type_=body.type, camera=cam, severity=body.severity, confidence=body.confidence,
                          source="Camera worker (AI alert)", notes=body.notes)
    kind = inc.severity.lower()
    recipients = email_recipients(db, kind) if kind in ("critical", "high") else []
    db.commit()
    for to in recipients:
        bg.add_task(send_email, to, f"[SentinelAI] {inc.severity}: {inc.title}", f"{inc.id}\n{cam.id} · {cam.location}\nConfidence {inc.confidence}%\nReview it in the console.")
    return incident_out(inc)
