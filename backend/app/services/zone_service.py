from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.permissions import OPEN_STATUSES
from app.core.timeutil import utcnow
from app.db.models import Incident, Zone


def computed_status(db: Session, z: Zone) -> str:
    """Manual status wins; otherwise derive from open incidents on the zone's cameras in the last 24h."""
    if z.status_mode == "manual" or not z.cameras:
        return z.status
    since = utcnow() - timedelta(hours=24)
    rows = db.scalars(select(Incident).where(
        Incident.camera_id.in_([c.id for c in z.cameras]), Incident.at >= since, Incident.status.in_(OPEN_STATUSES))).all()
    if any(r.severity in ("Critical", "High") for r in rows):
        return "Alert"
    return "Attention" if rows else "Normal"


# default isometric-map slots for zones created without a layout (frontend shows them as "not on map")
def default_layout():
    return {"gx": None, "gy": None, "w": None, "d": None, "h": None}
