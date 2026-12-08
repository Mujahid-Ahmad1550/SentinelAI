from sqlalchemy.orm import Session

from app.db.models import AuditLog, User


def audit(db: Session, user: User | str | None, action: str, entity: str = "", entity_id: str = "",
          detail: str = "", ip: str = "") -> None:
    who = user.email if isinstance(user, User) else user
    db.add(AuditLog(user=who, action=action, entity=entity, entity_id=str(entity_id), detail=detail[:2000], ip=ip))
