import shutil
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require
from app.api.schemas import AnalyzeIn, ReviewIn
from app.core.config import get_settings
from app.core.security import sign_media, verify_media
from app.core.timeutil import iso, utcnow
from app.db.models import AnalysisJob, Camera, Video, VideoDetection, User
from app.db.session import SessionLocal, get_db
from app.ml import analyzer
from app.services.audit import audit
from app.services.incident_service import create_incident
from app.services.serializers import incident_out

router = APIRouter(prefix="/videos", tags=["video analysis"])
ALLOWED = {".mp4", ".avi", ".mov", ".mkv", ".webm", ".m4v"}
_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="analysis")  # one heavy job at a time; others wait in "queued"


def _detection_out(d: VideoDetection) -> dict:
    return {"id": d.id, "cat": d.cat, "label": d.label, "conf": d.conf, "t": d.t, "review": d.review, "bbox": d.bbox,
            "incidentId": d.incident_id, "objects": (d.meta or {}).get("objects", 1),
            "frame": f"/api/v1/videos/detections/{d.id}/frame?sig={sign_media(f'det:{d.id}', 6 * 3600)}" if d.frame_path else None}


def _job_out(job: AnalysisJob, db: Session, with_results: bool = True) -> dict:
    video = db.get(Video, job.video_id)
    out = {"id": job.id, "jobId": job.id, "videoId": job.video_id, "filename": video.filename if video else "", "env": job.env,
           "categories": job.categories, "status": job.status, "progress": job.progress, "error": job.error, "warnings": job.warnings,
           "summary": job.summary, "createdAt": iso(job.created_at), "finishedAt": iso(job.finished_at)}
    if with_results and job.status == "done":
        dets = db.scalars(select(VideoDetection).where(VideoDetection.job_id == job.id).order_by(VideoDetection.t, VideoDetection.id)).all()
        out["detections"] = [_detection_out(d) for d in dets]
    return out


@router.post("/upload", status_code=201)
def upload(file: UploadFile = File(...), user: User = Depends(require("Run video analysis")), db: Session = Depends(get_db)):
    s = get_settings()
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED:
        raise HTTPException(422, f"Unsupported file type. Use one of: {', '.join(sorted(ALLOWED))}.")
    folder = s.storage_path / "videos"
    folder.mkdir(parents=True, exist_ok=True)
    stored = f"{uuid.uuid4().hex}{ext}"
    dest = folder / stored
    limit = s.max_upload_mb * 1024 * 1024
    size = 0
    try:
        with dest.open("wb") as fh:
            while chunk := file.file.read(1024 * 1024):
                size += len(chunk)
                if size > limit:
                    raise HTTPException(413, f"File is larger than the {s.max_upload_mb} MB limit.")
                fh.write(chunk)
        try:
            meta = analyzer.probe_video(str(dest))
        except ValueError as e:
            raise HTTPException(422, str(e))
    except Exception:
        dest.unlink(missing_ok=True)
        raise
    v = Video(filename=(file.filename or "video")[:255], stored_name=stored, size=size, uploaded_by=user.id, **meta)
    db.add(v)
    audit(db, user, "video_upload", "video", v.id, v.filename)
    db.commit()
    return {"id": v.id, "videoId": v.id, "filename": v.filename, "size": v.size, "duration": v.duration, "fps": v.fps, "width": v.width, "height": v.height}


def _run_job(job_id: str) -> None:
    s = get_settings()
    with SessionLocal() as db:
        job = db.get(AnalysisJob, job_id)
        if not job or job.cancel_requested:
            if job:
                job.status, job.finished_at = "cancelled", utcnow()
                db.commit()
            return
        video = db.get(Video, job.video_id)
        job.status, job.progress = "running", 1
        db.commit()
        last = {"p": 0}

        def progress(p: int):
            if p - last["p"] >= 3 or p >= 100:
                last["p"] = p
                job.progress = p
                db.commit()

        def cancelled() -> bool:
            db.refresh(job)
            return job.cancel_requested

        try:
            params = job.params or {}
            out_dir = s.storage_path / "analysis" / job.id
            dets, warnings, summary = analyzer.analyze_video(
                str(s.storage_path / "videos" / video.stored_name), categories=job.categories, polygons=params.get("polygons", []),
                min_conf=params.get("confidence", s.default_confidence), sample_fps=s.analysis_sample_fps,
                max_results=s.max_results_per_video, out_dir=out_dir, settings=s, progress=progress, cancelled=cancelled)
            for d in dets:
                db.add(VideoDetection(job_id=job.id, video_id=video.id, cat=d["cat"], label=d["label"], conf=d["conf"], t=d["t"],
                                      bbox=d["bbox"], frame_path=f"analysis/{job.id}/{d['file']}", meta=d["meta"]))
            job.warnings, job.summary, job.status, job.progress = warnings, summary, "done", 100
        except analyzer.Cancelled:
            job.status, job.progress = "cancelled", 0
            shutil.rmtree(s.storage_path / "analysis" / job.id, ignore_errors=True)
        except analyzer.AnalyzerUnavailable as e:
            job.status, job.error = "failed", str(e)
        except Exception as e:  # noqa: BLE001
            analyzer.log.exception("analysis failed")
            job.status, job.error = "failed", f"Analysis failed: {e}"
        job.finished_at = utcnow()
        db.commit()


@router.post("/analyze", status_code=202)
def analyze(body: AnalyzeIn, user: User = Depends(require("Run video analysis")), db: Session = Depends(get_db)):
    s = get_settings()
    video = db.get(Video, body.video_id)
    if not video:
        raise HTTPException(404, "Video not found. Upload it first.")
    if not s.ml_enabled:
        raise HTTPException(503, "AI analysis is switched off on this server (ML_ENABLED=false).")
    polygons = []
    if body.polygon:
        polygons = [body.polygon]
    elif body.camera_id:
        cam = db.get(Camera, body.camera_id)
        if not cam:
            raise HTTPException(422, "Unknown camera.")
        polygons = cam.polygons or []
    else:
        from app.api.v1.settings import get_setting
        default = (get_setting(db, "video").get("default_restricted_polygon") or {}).get(body.environment)
        polygons = [default] if default else []
    conf = body.confidence
    if conf is None:
        from app.api.v1.settings import get_setting
        conf = (get_setting(db, "detection").get(body.environment, {}).get("threshold", int(s.default_confidence * 100))) / 100
    job = AnalysisJob(video_id=video.id, env=body.environment, categories=body.categories, status="queued",
                      params={"polygons": polygons, "confidence": conf, "cameraId": body.camera_id}, created_by=user.id)
    db.add(job)
    audit(db, user, "video_analyze", "video", video.id, ",".join(body.categories))
    db.commit()
    _pool.submit(_run_job, job.id)
    return _job_out(job, db)


def _job(db: Session, job_id: str) -> AnalysisJob:
    job = db.get(AnalysisJob, job_id)
    if not job:
        raise HTTPException(404, "Analysis job not found.")
    return job


@router.get("/jobs")
def recent_jobs(_: User = Depends(require("Run video analysis")), db: Session = Depends(get_db)):
    jobs = db.scalars(select(AnalysisJob).order_by(AnalysisJob.created_at.desc()).limit(20)).all()
    return [_job_out(j, db, with_results=False) for j in jobs]


@router.get("/jobs/{job_id}")
def job_status(job_id: str, _: User = Depends(require("Run video analysis")), db: Session = Depends(get_db)):
    return _job_out(_job(db, job_id), db)


@router.post("/jobs/{job_id}/cancel")
def cancel(job_id: str, _: User = Depends(require("Run video analysis")), db: Session = Depends(get_db)):
    job = _job(db, job_id)
    if job.status in ("queued", "running"):
        job.cancel_requested = True
        db.commit()
    return _job_out(job, db, with_results=False)


def _det(db: Session, det_id: int) -> VideoDetection:
    d = db.get(VideoDetection, det_id)
    if not d:
        raise HTTPException(404, "Detection not found.")
    return d


@router.patch("/detections/{det_id}/review")
def review(det_id: int, body: ReviewIn, user: User = Depends(require("Run video analysis")), db: Session = Depends(get_db)):
    d = _det(db, det_id)
    d.review = body.review
    audit(db, user, "detection_review", "detection", d.id, body.review)
    db.commit()
    return _detection_out(d)


@router.post("/detections/{det_id}/incident", status_code=201)
def make_incident(det_id: int, user: User = Depends(require("Update incident status")), db: Session = Depends(get_db)):
    """Turns a reviewed detection into a regular incident, with the annotated frame as evidence."""
    d = _det(db, det_id)
    if d.incident_id:
        raise HTTPException(409, f"Already raised as {d.incident_id}.")
    job = db.get(AnalysisJob, d.job_id)
    video = db.get(Video, d.video_id)
    cam = db.get(Camera, (job.params or {}).get("cameraId")) if (job.params or {}).get("cameraId") else None
    inc = create_incident(db, env=job.env, type_=analyzer.INCIDENT_TYPE[d.cat], camera=cam, severity=analyzer.INCIDENT_SEVERITY[d.cat],
                          confidence=d.conf, source=f"Video analysis ({video.filename})", title=f"{d.cat} at {int(d.t // 60):02d}:{int(d.t % 60):02d}",
                          notes=f"Raised by {user.name} from video analysis. Review status: {d.review}.", evidence_path=d.frame_path, created_by=user.name)
    if not cam:
        inc.location = f"Video: {video.filename}"
    d.incident_id = inc.id
    d.review = "Confirmed by reviewer"
    audit(db, user, "incident_from_detection", "incident", inc.id, f"detection {d.id}")
    db.commit()
    return incident_out(inc)


@router.get("/detections/{det_id}/frame")
def frame(det_id: int, sig: str, db: Session = Depends(get_db)):
    if not verify_media(f"det:{det_id}", sig):
        raise HTTPException(403, "Link expired or invalid.")
    d = _det(db, det_id)
    root = get_settings().storage_path.resolve()
    p = (root / (d.frame_path or "")).resolve()
    if root not in p.parents or not p.exists():
        raise HTTPException(404, "Frame file is missing.")
    return FileResponse(p, media_type="image/jpeg")


@router.delete("/{video_id}", status_code=204)
def delete_video(video_id: str, user: User = Depends(require("Run video analysis")), db: Session = Depends(get_db)):
    v = db.get(Video, video_id)
    if not v:
        raise HTTPException(404, "Video not found.")
    s = get_settings()
    for j in db.scalars(select(AnalysisJob).where(AnalysisJob.video_id == v.id)):
        shutil.rmtree(s.storage_path / "analysis" / j.id, ignore_errors=True)
    (s.storage_path / "videos" / v.stored_name).unlink(missing_ok=True)
    audit(db, user, "video_delete", "video", v.id, v.filename)
    db.delete(v)
    db.commit()
    return Response(status_code=204)
