"""Turn DB rows into the exact camelCase JSON shapes the React frontend expects."""
from sqlalchemy.orm import Session

from app.core.security import sign_media
from app.core.timeutil import ago_text, iso, utcnow
from app.db.models import Camera, Incident, User, Zone


def user_out(u: User) -> dict:
    return {"id": u.id, "name": u.name, "email": u.email, "phone": u.phone or "", "role": u.role, "active": u.active,
            "lastLogin": iso(u.last_login)}


def camera_out(c: Camera, uptime: float = 0.0, mask_stream: bool = True) -> dict:
    return {
        "id": c.id, "location": c.location, "scene": c.scene, "zone": c.zone, "online": bool(c.online and c.enabled),
        "env": c.env, "lastActive": "Just now" if c.online else ago_text(c.last_seen),
        "resolution": c.resolution, "fps": c.fps, "ip": c.ip, "uptime": round(uptime, 1), "enabled": c.enabled,
        "hasStream": bool(c.stream_url), "polygons": c.polygons or [], "autoStatus": c.auto_status,
        "snapshotUrl": (f"/api/v1/cameras/{c.id}/snapshot?sig={sign_media('cam:' + c.id, 900)}" if c.stream_url and c.online and c.enabled else None),
        "lastSeen": iso(c.last_seen),
    }


def incident_out(i: Incident) -> dict:
    cam = i.camera
    return {
        "id": i.id, "type": i.type, "title": i.title, "env": i.env, "severity": i.severity, "status": i.status,
        "cameraId": i.camera_id, "location": i.location or (cam.location if cam else ""),
        "scene": cam.scene if cam else "room", "at": iso(i.at), "confidence": i.confidence, "source": i.source,
        "verifiedBy": i.verified_by, "notes": i.notes or "", "hasEvidence": bool(i.evidence_path), "isDemo": i.is_demo,
    }


def zone_out(z: Zone, status: str | None = None) -> dict:
    return {
        "id": z.id, "env": z.env, "name": z.name, "zoneType": z.zone_type, "status": status or z.status,
        "cameras": [c.id for c in z.cameras], "gx": z.gx, "gy": z.gy, "w": z.w, "d": z.d, "h": z.h,
        "camId": z.cam_id or (z.cameras[0].id if z.cameras else None), "notes": z.notes or "",
    }
