from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require
from app.api.schemas import CameraCreate, CameraPatch
from app.core.security import verify_media
from app.db.models import Camera, CameraStatusLog, User
from app.db.session import get_db
from app.services.audit import audit
from app.services.camera_service import set_online, uptime_pct
from app.services.serializers import camera_out

router = APIRouter(prefix="/cameras", tags=["cameras"])


def _get(db: Session, cam_id: str) -> Camera:
    cam = db.get(Camera, cam_id)
    if not cam:
        raise HTTPException(404, "Camera not found.")
    return cam


@router.get("")
def list_cameras(env: str | None = None, _: User = Depends(require("View live cameras")), db: Session = Depends(get_db)):
    q = select(Camera).order_by(Camera.id)
    if env:
        q = q.where(Camera.env == env)
    return [camera_out(c, uptime_pct(db, c)) for c in db.scalars(q)]


@router.get("/{cam_id}")
def get_camera(cam_id: str, _: User = Depends(require("View live cameras")), db: Session = Depends(get_db)):
    c = _get(db, cam_id)
    return camera_out(c, uptime_pct(db, c))


@router.post("", status_code=201)
def create_camera(body: CameraCreate, actor: User = Depends(require("Change system settings")), db: Session = Depends(get_db)):
    if db.get(Camera, body.id):
        raise HTTPException(409, "A camera with this ID already exists.")
    c = Camera(id=body.id, env=body.env, location=body.location, scene=body.scene, zone=body.zone, ip=body.ip,
               stream_url=body.stream_url, resolution=body.resolution, fps=body.fps, online=False, auto_status=True)
    db.add(c)
    db.flush()
    db.add(CameraStatusLog(camera_id=c.id, online=False))
    audit(db, actor, "camera_create", "camera", c.id)
    db.commit()
    return camera_out(c, uptime_pct(db, c))


@router.patch("/{cam_id}")
def patch_camera(cam_id: str, body: CameraPatch, actor: User = Depends(require("Change system settings")), db: Session = Depends(get_db)):
    c = _get(db, cam_id)
    data = body.model_dump(exclude_unset=True)
    for key, val in data.items():
        if key == "polygons":
            for poly in val or []:
                if len(poly) < 3 or any(len(p) != 2 or not (0 <= p[0] <= 1 and 0 <= p[1] <= 1) for p in poly):
                    raise HTTPException(422, "Each polygon needs 3+ points with x,y between 0 and 1.")
        setattr(c, key, val)
    audit(db, actor, "camera_update", "camera", c.id, ", ".join(k for k in data if k != "stream_url"))
    db.commit()
    return camera_out(c, uptime_pct(db, c))


@router.delete("/{cam_id}", status_code=204)
def delete_camera(cam_id: str, actor: User = Depends(require("Change system settings")), db: Session = Depends(get_db)):
    c = _get(db, cam_id)
    audit(db, actor, "camera_delete", "camera", c.id)
    db.delete(c)
    db.commit()
    return Response(status_code=204)


@router.post("/{cam_id}/test-connection")
def test_connection(cam_id: str, _: User = Depends(require("Change system settings")), db: Session = Depends(get_db)):
    """Really tries to open the stream and read one frame. No stream URL configured = says so."""
    c = _get(db, cam_id)
    if not c.stream_url:
        return {"ok": False, "message": "No stream URL is configured for this camera."}
    from app.ml.streams import probe_stream
    ok, msg = probe_stream(c.stream_url)
    set_online(db, c, ok, seen=ok)
    db.commit()
    return {"ok": ok, "message": msg}


@router.get("/{cam_id}/snapshot")
async def snapshot(cam_id: str, sig: str, db: Session = Depends(get_db)):
    """Current frame from the camera's stream, for <img src>. Signed link instead of the bearer header."""
    if not verify_media(f"cam:{cam_id}", sig):
        raise HTTPException(403, "Link expired or invalid.")
    c = _get(db, cam_id)
    if not c.stream_url:
        raise HTTPException(404, "No stream URL is configured for this camera.")
    from app.ml.streams import grab_jpeg
    data = await run_in_threadpool(grab_jpeg, c.stream_url)
    if not data:
        raise HTTPException(503, "Could not read a frame from the camera.")
    return Response(data, media_type="image/jpeg", headers={"Cache-Control": "no-store"})
