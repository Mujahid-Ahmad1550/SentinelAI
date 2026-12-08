from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require
from app.api.schemas import ReportIn
from app.core.timeutil import iso
from app.db.models import Report, User
from app.db.session import get_db
from app.services import report_service as rs
from app.services.audit import audit
from app.services.notification_service import notify
from app.services.serializers import incident_out

router = APIRouter(prefix="/reports", tags=["reports"])


def _meta(r: Report) -> dict:
    return {"id": r.id, "type": r.type, "title": r.title, "env": r.env, "from": r.date_from, "to": r.date_to, "rowCount": r.row_count,
            "summary": r.summary, "hasDemoData": r.has_demo_data, "createdBy": r.created_by, "generatedAt": iso(r.created_at)}


def _env_of(rtype: str) -> str | None:
    return rtype if rtype in ("campus", "industry") else None


@router.get("")
def history(_: User = Depends(require("Generate reports")), db: Session = Depends(get_db)):
    return [_meta(r) for r in db.scalars(select(Report).order_by(Report.created_at.desc()).limit(50))]


@router.post("", status_code=201)
def generate(body: ReportIn, user: User = Depends(require("Generate reports")), db: Session = Depends(get_db)):
    try:
        incs = rs.fetch(db, body.date_from, body.date_to, _env_of(body.type))
    except ValueError as e:
        raise HTTPException(422, str(e))
    r = Report(type=body.type, title=rs.TITLES[body.type], env=_env_of(body.type), date_from=body.date_from, date_to=body.date_to,
               row_count=len(incs), summary=rs.summarise(incs), has_demo_data=any(i.is_demo for i in incs), created_by=user.name)
    db.add(r)
    db.flush()
    notify(db, "report", f"{r.title} is ready", f"{r.date_from} to {r.date_to} · {r.row_count} incidents", r.id)
    audit(db, user, "report_generate", "report", r.id, f"{r.type} {r.date_from}..{r.date_to}")
    db.commit()
    return {**_meta(r), "rows": [incident_out(i) for i in incs[:500]], "truncated": len(incs) > 500}


def _load(db: Session, report_id: str) -> Report:
    r = db.get(Report, report_id)
    if not r:
        raise HTTPException(404, "Report not found.")
    return r


@router.get("/{report_id}")
def open_report(report_id: str, _: User = Depends(require("Generate reports")), db: Session = Depends(get_db)):
    """Re-runs the report over the stored range, so it reflects incident updates made since."""
    r = _load(db, report_id)
    incs = rs.fetch(db, r.date_from, r.date_to, r.env)
    return {**_meta(r), "rowCount": len(incs), "summary": rs.summarise(incs), "rows": [incident_out(i) for i in incs[:500]], "truncated": len(incs) > 500}


@router.get("/{report_id}/download")
def download(report_id: str, format: str = Query("csv", pattern="^(csv|xlsx|pdf)$"), user: User = Depends(require("Generate reports")),
             db: Session = Depends(get_db)):
    r = _load(db, report_id)
    incs = rs.fetch(db, r.date_from, r.date_to, r.env)
    name = f"sentinelai-{r.type}-report-{r.date_from}-to-{r.date_to}"
    if format == "csv":
        data, mime = rs.build_csv(incs), "text/csv; charset=utf-8"
    elif format == "xlsx":
        data, mime = rs.build_xlsx(r.title, r.date_from, r.date_to, incs), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    else:
        data, mime = rs.build_pdf(r.title, r.date_from, r.date_to, incs), "application/pdf"
    audit(db, user, "report_download", "report", r.id, format)
    db.commit()
    return Response(data, media_type=mime, headers={"Content-Disposition": f'attachment; filename="{name}.{format}"', "Access-Control-Expose-Headers": "Content-Disposition"})
