"""Idempotent first-run seeding: roles, permissions, admin, camera/zone roster, optional demo incidents."""
import logging
import random
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.permissions import DEFAULT_MATRIX, PERMISSIONS, ROLES
from app.core.security import hash_password, verify_password
from app.core.timeutil import utcnow
from app.db import seed_data as sd
from app.db.models import AppSetting, Camera, CameraStatusLog, Incident, Role, RolePermission, User, Zone
from app.services.incident_service import TITLES, create_incident

log = logging.getLogger("sentinelai.seed")

DEFAULT_SETTINGS = {
    "general": {"org": "My Organisation", "tz": "Asia/Kolkata", "lang": "English", "mode": "campus", "retention": 30},
    "detection": {
        "campus": {"threshold": 70, "enabled": {"zone": True, "person": True, "access": True, "fire": True}},
        "industry": {"threshold": 70, "enabled": {"helmet": True, "vest": True, "zone": True, "unsafe": True, "fire": True}},
    },
    "access_hours": {"Restricted Zone": {"start": "07:00", "end": "19:00"}, "High-Security Zone": {"start": "08:00", "end": "18:00"}},
    "video": {"default_restricted_polygon": {"campus": None, "industry": None}},
}


def seed_core(db: Session) -> None:
    for r in ROLES:
        if not db.get(Role, r):
            db.add(Role(name=r))
    db.flush()
    for role, flags in DEFAULT_MATRIX.items():
        for perm, allowed in zip(PERMISSIONS, flags):
            if not db.get(RolePermission, (role, perm)):
                db.add(RolePermission(role=role, permission=perm, allowed=allowed))
    for key, val in DEFAULT_SETTINGS.items():
        if not db.get(AppSetting, key):
            db.add(AppSetting(key=key, value=val))
    s = get_settings()
    admin = db.scalar(select(User).where(User.email == s.admin_email.lower()))
    if s.reset_admin_password:
        if not admin or admin.role != "Super Admin":
            raise RuntimeError("Cannot reset ADMIN_PASSWORD: configured Super Admin account was not found")
        if not verify_password(s.admin_password, admin.password_hash):
            admin.password_hash = hash_password(s.admin_password)
            admin.failed_attempts = 0
            admin.locked_until = None
            admin.token_version += 1
            log.warning("Reset password for configured Super Admin %s", s.admin_email)
    elif not db.scalar(select(User.id).where(User.role == "Super Admin").limit(1)):
        db.add(User(name=s.admin_name, email=s.admin_email.lower(), role="Super Admin", password_hash=hash_password(s.admin_password)))
        log.info("Created first Super Admin %s", s.admin_email)
    db.commit()


def seed_roster(db: Session, demo: bool) -> None:
    """Camera + zone roster. With demo=True the sample online/offline states from the frontend are applied manually."""
    if db.scalar(select(Camera.id).limit(1)):
        return
    now = utcnow()
    for env, rows, ip_base in (("campus", sd.CAMPUS_CAMERAS, "10.10.1."), ("industry", sd.INDUSTRY_CAMERAS, "10.20.1.")):
        for i, (cid, loc, scene, zone, online) in enumerate(rows):
            on = bool(demo and online)
            c = Camera(id=cid, env=env, location=loc, scene=scene, zone=zone, ip=f"{ip_base}{20 + i}", online=on,
                       auto_status=not demo, last_seen=now if on else None, created_at=now - timedelta(days=7))
            db.add(c)
            db.flush()
            db.add(CameraStatusLog(camera_id=cid, online=on, at=c.created_at))
    db.flush()
    for zid, env, name, ztype, status, cams, gx, gy, w, d, h, cam_id, notes in sd.ZONES:
        z = Zone(id=zid, env=env, name=name, zone_type=ztype, status=status, notes=notes, gx=gx, gy=gy, w=w, d=d, h=h, cam_id=cam_id)
        z.cameras = list(db.scalars(select(Camera).where(Camera.id.in_(cams))))
        db.add(z)
    db.commit()


def seed_demo_incidents(db: Session, days: int = 14) -> int:
    """Sample incidents, flagged is_demo=True so they're labelled as sample data everywhere."""
    if db.scalar(select(Incident.id).where(Incident.is_demo.is_(True)).limit(1)):
        return 0
    rnd = random.Random(7)
    cams = list(db.scalars(select(Camera).where(Camera.online.is_(True))))
    now = utcnow()
    n = 0
    weights = {"campus": ["Restricted Entry"] * 3 + ["PPE Violation"] * 2 + ["Unauthorized Access"] * 2 + ["Fire / Smoke", "Others"],
               "industry": ["PPE Violation"] * 3 + ["Restricted Entry"] * 2 + ["Fire / Smoke", "Unauthorized Access", "Others", "Others"]}
    sev = {"Restricted Entry": ["High", "High", "Medium", "Critical"], "PPE Violation": ["Medium", "Medium", "Low", "High"],
           "Unauthorized Access": ["High", "Medium", "Critical"], "Fire / Smoke": ["Critical", "Critical", "High"], "Others": ["Low", "Low", "Medium"]}
    for env in ("campus", "industry"):
        ecams = [c for c in cams if c.env == env]
        if not ecams:
            continue
        for day in range(days):
            for _ in range(rnd.randint(2, 6)):
                t = rnd.choice(weights[env])
                cam = rnd.choice(ecams)
                mins = rnd.randint(2, 600) if day == 0 else day * 1440 - rnd.randint(0, 1000)
                age_h = mins / 60
                status = rnd.choice(["New", "New", "Under Review"]) if age_h < 3 else (
                    rnd.choice(["New", "Under Review", "Under Review", "Verified"]) if age_h < 30 else rnd.choice(["Resolved", "Resolved", "Verified", "Dismissed"]))
                inc = create_incident(db, env=env, type_=t, camera=cam, severity=rnd.choice(sev[t]), confidence=rnd.randint(72, 96),
                                      source="AI alert (demo data)", at=now - timedelta(minutes=mins), is_demo=True, notify=False)
                inc.status = status
                if status in ("Verified", "Resolved"):
                    inc.verified_by = "Demo reviewer"
                n += 1
    db.commit()
    return n


def run_seed(db: Session) -> None:
    s = get_settings()
    seed_core(db)
    seed_roster(db, demo=s.seed_demo_data)
    if s.seed_demo_data:
        count = seed_demo_incidents(db)
        if count:
            log.info("Seeded %d demo incidents (flagged is_demo)", count)
