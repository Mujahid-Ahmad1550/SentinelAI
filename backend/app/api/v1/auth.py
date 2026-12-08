from datetime import timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, permissions_of
from app.api.schemas import ChangePasswordIn, ForgotIn, LoginIn, ProfileIn, ResetIn
from app.core.config import get_settings
from app.core.security import (create_access_token, hash_password, hash_token, new_reset_token, password_problem,
                               verify_password)
from app.core.timeutil import utcnow
from app.db.models import PasswordReset, User
from app.db.session import get_db
from app.services.audit import audit
from app.services.email_service import send_email
from app.services.serializers import user_out

router = APIRouter(prefix="/auth", tags=["auth"])
GENERIC_FAIL = "Invalid email or password."


def _ip(request: Request) -> str:
    return request.client.host if request.client else ""


@router.post("/login")
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    s = get_settings()
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    now = utcnow()
    if user and user.locked_until and user.locked_until > now:
        mins = int((user.locked_until - now).total_seconds() // 60) + 1
        raise HTTPException(429, f"Too many failed attempts. Try again in {mins} min.")
    if not user or not verify_password(body.password, user.password_hash):
        if user:
            user.failed_attempts += 1
            if user.failed_attempts >= s.login_max_attempts:
                user.locked_until = now + timedelta(minutes=s.lockout_minutes)
                user.failed_attempts = 0
            audit(db, user, "login_failed", "user", user.id, ip=_ip(request))
            db.commit()
        raise HTTPException(401, GENERIC_FAIL)
    if not user.active:
        raise HTTPException(403, "This account is deactivated. Contact an administrator.")
    user.failed_attempts, user.locked_until, user.last_login = 0, None, now
    audit(db, user, "login", "user", user.id, ip=_ip(request))
    db.commit()
    return {"demo": False, "user": {**user_out(user), "permissions": permissions_of(db, user)},
            "token": create_access_token(user.id, user.token_version)}


@router.get("/me")
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {**user_out(user), "permissions": permissions_of(db, user)}


@router.patch("/me")
def update_me(body: ProfileIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.email and body.email.lower() != user.email:
        if db.scalar(select(User.id).where(User.email == body.email.lower(), User.id != user.id)):
            raise HTTPException(409, "This email is already in use.")
        user.email = body.email.lower()
    if body.name is not None:
        user.name = body.name.strip()
    if body.phone is not None:
        user.phone = body.phone.strip()
    audit(db, user, "profile_update", "user", user.id)
    db.commit()
    return user_out(user)


@router.post("/logout")
def logout(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Invalidates every token issued to this user (all devices)."""
    user.token_version += 1
    audit(db, user, "logout", "user", user.id)
    db.commit()
    return {"ok": True}


@router.post("/change-password")
def change_password(body: ChangePasswordIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(400, "Current password is incorrect.")
    if (p := password_problem(body.new_password)):
        raise HTTPException(422, p)
    user.password_hash = hash_password(body.new_password)
    user.token_version += 1
    audit(db, user, "password_change", "user", user.id)
    db.commit()
    return {"ok": True, "token": create_access_token(user.id, user.token_version)}


@router.post("/forgot-password")
def forgot_password(body: ForgotIn, bg: BackgroundTasks, db: Session = Depends(get_db)):
    """Always answers the same way so it can't be used to discover which emails exist."""
    user = db.scalar(select(User).where(User.email == body.email.lower(), User.active.is_(True)))
    if user:
        raw, hashed = new_reset_token()
        db.add(PasswordReset(user_id=user.id, token_hash=hashed, expires_at=utcnow() + timedelta(minutes=30)))
        audit(db, user, "password_reset_requested", "user", user.id)
        db.commit()
        bg.add_task(send_email, user.email, "SentinelAI password reset",
                    f"Use this token to reset your password within 30 minutes:\n\n{raw}\n\nIf you didn't ask for this, ignore this email.")
    return {"ok": True, "message": "If that email is registered, a reset message has been sent."}


@router.post("/reset-password")
def reset_password(body: ResetIn, db: Session = Depends(get_db)):
    if (p := password_problem(body.new_password)):
        raise HTTPException(422, p)
    row = db.scalar(select(PasswordReset).where(PasswordReset.token_hash == hash_token(body.token), PasswordReset.used.is_(False)))
    if not row or row.expires_at < utcnow():
        raise HTTPException(400, "This reset link is invalid or has expired.")
    user = db.get(User, row.user_id)
    user.password_hash = hash_password(body.new_password)
    user.token_version += 1
    user.failed_attempts, user.locked_until = 0, None
    row.used = True
    audit(db, user, "password_reset", "user", user.id)
    db.commit()
    return {"ok": True}
