from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, has_permission, require
from app.api.schemas import PermissionsIn, UserCreate, UserPatch
from app.core.permissions import PERMISSIONS, ROLES
from app.core.security import hash_password, password_problem, random_password
from app.db.models import RolePermission, User
from app.db.session import get_db
from app.services.audit import audit
from app.services.email_service import send_email
from app.services.serializers import user_out

router = APIRouter(tags=["users & roles"])


def _active_super_admins(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(User).where(User.role == "Super Admin", User.active.is_(True))) or 0


@router.get("/users")
def list_users(_: User = Depends(require("Manage users")), db: Session = Depends(get_db)):
    return [user_out(u) for u in db.scalars(select(User).order_by(User.created_at))]


@router.post("/users", status_code=201)
def create_user(body: UserCreate, bg: BackgroundTasks, actor: User = Depends(require("Manage users")), db: Session = Depends(get_db)):
    if body.role not in ROLES:
        raise HTTPException(422, f"role must be one of {ROLES}")
    if body.role == "Super Admin" and actor.role != "Super Admin":
        raise HTTPException(403, "Only a Super Admin can create another Super Admin.")
    email = body.email.lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(409, "This email is already in use.")
    temp = None
    pw = body.password
    if pw:
        if (p := password_problem(pw)):
            raise HTTPException(422, p)
    else:
        pw = temp = random_password()
    u = User(name=body.name.strip(), email=email, role=body.role, active=body.active, password_hash=hash_password(pw))
    db.add(u)
    audit(db, actor, "user_create", "user", email, f"role={body.role}")
    db.commit()
    if temp:
        bg.add_task(send_email, email, "Your SentinelAI account",
                    f"An account was created for you.\nEmail: {email}\nTemporary password: {temp}\nPlease change it after signing in.")
    out = user_out(u)
    if temp:
        out["temporaryPassword"] = temp  # shown once; also emailed if SMTP is configured
    return out


@router.patch("/users/{user_id}")
def update_user(user_id: str, body: UserPatch, actor: User = Depends(require("Manage users")), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(404, "User not found.")
    if u.role == "Super Admin" and actor.role != "Super Admin":
        raise HTTPException(403, "Only a Super Admin can modify a Super Admin.")
    if body.role is not None:
        if body.role not in ROLES:
            raise HTTPException(422, f"role must be one of {ROLES}")
        if body.role == "Super Admin" and actor.role != "Super Admin":
            raise HTTPException(403, "Only a Super Admin can grant Super Admin.")
        if u.role == "Super Admin" and body.role != "Super Admin" and _active_super_admins(db) <= 1:
            raise HTTPException(409, "You can't demote the last active Super Admin.")
        u.role = body.role
    if body.active is not None:
        if not body.active and u.id == actor.id:
            raise HTTPException(409, "You can't deactivate your own account.")
        if not body.active and u.role == "Super Admin" and _active_super_admins(db) <= 1:
            raise HTTPException(409, "You can't deactivate the last active Super Admin.")
        u.active = body.active
        if not body.active:
            u.token_version += 1  # kicks them out immediately
    if body.email and body.email.lower() != u.email:
        if db.scalar(select(User.id).where(User.email == body.email.lower(), User.id != u.id)):
            raise HTTPException(409, "This email is already in use.")
        u.email = body.email.lower()
    if body.name is not None:
        u.name = body.name.strip()
    if body.phone is not None:
        u.phone = body.phone.strip()
    audit(db, actor, "user_update", "user", u.id, body.model_dump_json(exclude_none=True))
    db.commit()
    return user_out(u)


@router.post("/users/{user_id}/reset-password")
def admin_reset_password(user_id: str, bg: BackgroundTasks, actor: User = Depends(require("Manage users")), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(404, "User not found.")
    if u.role == "Super Admin" and actor.role != "Super Admin":
        raise HTTPException(403, "Only a Super Admin can reset a Super Admin's password.")
    temp = random_password()
    u.password_hash = hash_password(temp)
    u.token_version += 1
    audit(db, actor, "user_password_reset", "user", u.id)
    db.commit()
    bg.add_task(send_email, u.email, "Your SentinelAI password was reset", f"Temporary password: {temp}\nPlease change it after signing in.")
    return {"ok": True, "temporaryPassword": temp}


# ───────────── roles & permissions ─────────────
@router.get("/roles/permissions")
def get_matrix(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = {(r.role, r.permission): r.allowed for r in db.scalars(select(RolePermission))}
    matrix = {role: [True] * len(PERMISSIONS) if role == "Super Admin" else [bool(rows.get((role, p), False)) for p in PERMISSIONS] for role in ROLES}
    return {"roles": ROLES, "permissions": PERMISSIONS, "matrix": matrix}


@router.put("/roles/{role}/permissions")
def set_permissions(role: str, body: PermissionsIn, actor: User = Depends(require("Manage users")), db: Session = Depends(get_db)):
    if role not in ROLES:
        raise HTTPException(404, "Unknown role.")
    if role == "Super Admin":
        raise HTTPException(409, "Super Admin always has every permission.")
    if len(body.permissions) != len(PERMISSIONS):
        raise HTTPException(422, f"Send exactly {len(PERMISSIONS)} booleans, in this order: {PERMISSIONS}")
    for name, allowed in zip(PERMISSIONS, body.permissions):
        row = db.get(RolePermission, (role, name))
        if row:
            row.allowed = allowed
        else:
            db.add(RolePermission(role=role, permission=name, allowed=allowed))
    audit(db, actor, "role_permissions_update", "role", role)
    db.commit()
    return {"role": role, "permissions": body.permissions}
