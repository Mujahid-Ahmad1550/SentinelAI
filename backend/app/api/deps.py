from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWTError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import decode_token
from app.db.models import RolePermission, User
from app.db.session import get_db

bearer = HTTPBearer(auto_error=False)


def get_current_user(request: Request, creds: HTTPAuthorizationCredentials | None = Depends(bearer),
                     db: Session = Depends(get_db)) -> User:
    if not creds:
        raise HTTPException(401, "Not authenticated.", headers={"WWW-Authenticate": "Bearer"})
    try:
        payload = decode_token(creds.credentials)
    except PyJWTError:
        raise HTTPException(401, "Session expired or invalid. Please sign in again.", headers={"WWW-Authenticate": "Bearer"})
    user = db.get(User, payload.get("sub"))
    if not user or user.token_version != payload.get("tv"):
        raise HTTPException(401, "Session is no longer valid. Please sign in again.")
    if not user.active:
        raise HTTPException(403, "This account is deactivated.")
    request.state.user = user
    return user


def has_permission(db: Session, user: User, permission: str) -> bool:
    if user.role == "Super Admin":
        return True
    row = db.get(RolePermission, (user.role, permission))
    return bool(row and row.allowed)


def require(permission: str):
    def dep(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> User:
        if not has_permission(db, user, permission):
            raise HTTPException(403, f"Your role does not have the “{permission}” permission.")
        return user
    return dep


def permissions_of(db: Session, user: User) -> list[str]:
    if user.role == "Super Admin":
        from app.core.permissions import PERMISSIONS
        return list(PERMISSIONS)
    rows = db.scalars(select(RolePermission).where(RolePermission.role == user.role, RolePermission.allowed.is_(True))).all()
    return [r.permission for r in rows]
