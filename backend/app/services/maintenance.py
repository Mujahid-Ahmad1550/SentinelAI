"""Background upkeep: camera online/offline status, media retention, crash recovery for analysis jobs."""
import asyncio
import logging
import shutil
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.timeutil import utcnow
from app.db.models import AnalysisJob, Camera, Incident, Video
from app.db.session import SessionLocal
from app.services.camera_service import set_online

log = logging.getLogger("sentinelai.maintenance")


def recover_jobs(db: Session) -> None:
    """Jobs that were running when the server stopped can never finish; say so instead of leaving them 'running'."""
    for j in db.scalars(select(AnalysisJob).where(AnalysisJob.status.in_(["queued", "running"]))):
        j.status, j.error, j.finished_at = "failed", "The server restarted while this analysis was running. Please run it again.", utcnow()
    db.commit()


def sweep_offline(db: Session) -> int:
    """Cameras reporting by heartbeat that went quiet are marked offline. Manually-set statuses are left alone."""
    s = get_settings()
    cutoff = utcnow() - timedelta(seconds=s.camera_offline_after_seconds)
    n = 0
    for c in db.scalars(select(Camera).where(Camera.auto_status.is_(True), Camera.online.is_(True), Camera.last_seen.is_not(None))):
        if c.last_seen < cutoff and set_online(db, c, False):
            n += 1
    db.commit()
    return n


def probe_streams(db: Session) -> None:
    from app.ml.streams import probe_stream
    for c in db.scalars(select(Camera).where(Camera.enabled.is_(True), Camera.stream_url != "", Camera.auto_status.is_(True))):
        ok, _ = probe_stream(c.stream_url, 4000)
        set_online(db, c, ok, seen=ok)
        db.commit()


def purge_old_media(db: Session) -> dict:
    """Applies the 'evidence retention (days)' setting: deletes old uploaded videos and incident evidence images."""
    from app.api.v1.settings import get_setting
    s = get_settings()
    days = int(get_setting(db, "general").get("retention", 30))
    cutoff = utcnow() - timedelta(days=days)
    root = s.storage_path
    videos = list(db.scalars(select(Video).where(Video.created_at < cutoff)))
    for v in videos:
        for j in db.scalars(select(AnalysisJob).where(AnalysisJob.video_id == v.id)):
            shutil.rmtree(root / "analysis" / j.id, ignore_errors=True)
        (root / "videos" / v.stored_name).unlink(missing_ok=True)
        db.delete(v)
    cleared = 0
    for i in db.scalars(select(Incident).where(Incident.at < cutoff, Incident.evidence_path.is_not(None))):
        (root / i.evidence_path).unlink(missing_ok=True)
        i.evidence_path = None
        cleared += 1
    db.commit()
    return {"videos": len(videos), "evidence": cleared}


async def run_forever() -> None:
    s = get_settings()
    tick = 0
    while True:
        try:
            with SessionLocal() as db:
                await asyncio.to_thread(sweep_offline, db)
                if s.enable_live_workers and tick % 2 == 0:
                    await asyncio.to_thread(probe_streams, db)
                if tick % 2880 == 0:  # about once a day at a 30 s tick
                    log.info("Retention purge: %s", await asyncio.to_thread(purge_old_media, db))
        except Exception:  # noqa: BLE001
            log.exception("maintenance tick failed")
        tick += 1
        await asyncio.sleep(30)
