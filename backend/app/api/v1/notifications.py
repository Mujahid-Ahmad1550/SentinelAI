from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.api.schemas import NotifPrefsIn
from app.db.models import Notification, NotificationPref, NotificationRead, User
from app.db.session import get_db
from app.services.notification_service import DEFAULT_PREFS, prefs_for, visible_for

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("")
def list_notifications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return visible_for(db, user)


@router.post("/read-all")
def read_all(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    for n in visible_for(db, user, limit=200):
        if not n["read"]:
            db.add(NotificationRead(user_id=user.id, notification_id=n["id"]))
    db.commit()
    return {"ok": True}


@router.post("/{notification_id}/read")
def read_one(notification_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not db.get(Notification, notification_id):
        raise HTTPException(404, "Notification not found.")
    if not db.get(NotificationRead, (user.id, notification_id)):
        db.add(NotificationRead(user_id=user.id, notification_id=notification_id))
        db.commit()
    return {"ok": True}


@router.get("/prefs")
def get_prefs(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    prefs, email = prefs_for(db, user)
    return {"prefs": prefs, "email": email}


@router.put("/prefs")
def set_prefs(body: NotifPrefsIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    unknown = set(body.prefs) - set(DEFAULT_PREFS)
    if unknown:
        raise HTTPException(422, f"Unknown preference(s): {', '.join(sorted(unknown))}")
    row = db.get(NotificationPref, user.id) or NotificationPref(user_id=user.id)
    row.prefs = {**DEFAULT_PREFS, **body.prefs}
    row.email = body.email.strip()
    db.add(row)
    db.commit()
    return {"prefs": row.prefs, "email": row.email or user.email}
