"""Report generation. Every figure comes from stored incidents; sample (demo) rows are always labelled."""
import csv
import io
from collections import Counter
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.timeutil import local_tz
from app.db.models import Incident

TITLES = {"daily": "Daily incident report", "weekly": "Weekly security report", "monthly": "Monthly security report",
          "campus": "Campus security report", "industry": "Industry safety report"}
COLUMNS = ["ID", "Type", "Title", "Environment", "Location", "Camera", "Time", "Severity", "Status", "Verified by", "Source", "Data"]
SEVERITIES = ["Critical", "High", "Medium", "Low"]
MAX_ROWS = 20000


def day_bounds(d_from: str, d_to: str):
    tz = local_tz()
    a = date.fromisoformat(d_from)
    b = date.fromisoformat(d_to)
    if a > b:
        raise ValueError("The start date must be before the end date.")
    if (b - a).days > 366:
        raise ValueError("Choose a range of at most one year.")
    start = datetime.combine(a, datetime.min.time(), tzinfo=tz).astimezone(timezone.utc)
    end = datetime.combine(b + timedelta(days=1), datetime.min.time(), tzinfo=tz).astimezone(timezone.utc)
    return start, end


def fetch(db: Session, d_from: str, d_to: str, env: str | None) -> list[Incident]:
    start, end = day_bounds(d_from, d_to)
    q = select(Incident).where(Incident.at >= start, Incident.at < end)
    if env:
        q = q.where(Incident.env == env)
    return list(db.scalars(q.order_by(Incident.at.desc()).limit(MAX_ROWS)).unique())


def summarise(incs: list[Incident]) -> dict:
    sev = Counter(i.severity for i in incs)
    return {
        "severity": {s: sev.get(s, 0) for s in SEVERITIES},
        "status": dict(Counter(i.status for i in incs)),
        "type": dict(Counter(i.type for i in incs)),
        "environment": dict(Counter(i.env for i in incs)),
        "humanVerified": sum(1 for i in incs if i.verified_by),
    }


def _safe(v):
    """Stops spreadsheet apps from running text such as =cmd(...) that starts with a formula character."""
    return "'" + v if isinstance(v, str) and v and v[0] in "=+-@" else v


def _row(i: Incident, tz) -> list:
    return [i.id, i.type, i.title, i.env, i.location, i.camera_id or "", i.at.astimezone(tz).strftime("%d %b %Y %I:%M %p"), i.severity,
            i.status, i.verified_by or "", i.source, "SAMPLE DATA" if i.is_demo else "real"]


def build_csv(incs: list[Incident]) -> bytes:
    tz = local_tz()
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(COLUMNS)
    for i in incs:
        w.writerow([_safe(v) for v in _row(i, tz)])  # block CSV formula injection
    return ("﻿" + buf.getvalue()).encode("utf-8")


def build_xlsx(title: str, d_from: str, d_to: str, incs: list[Incident]) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill

    tz = local_tz()
    wb = Workbook()
    ws = wb.active
    ws.title = "Incidents"
    ws.append([title])
    ws.append([f"{d_from} to {d_to} · {len(incs)} incidents"])
    if any(i.is_demo for i in incs):
        ws.append(["Contains SAMPLE DATA rows. Not real security records."])
    ws.append([])
    ws.append(COLUMNS)
    head = ws.max_row
    for c in ws[head]:
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor="1D4ED8")
    for i in incs:
        ws.append([_safe(v) for v in _row(i, tz)])
    for col, width in zip("ABCDEFGHIJKL", (14, 20, 34, 12, 24, 10, 22, 10, 14, 18, 24, 14)):
        ws.column_dimensions[col].width = width
    ws.freeze_panes = ws.cell(row=head + 1, column=1)
    s = wb.create_sheet("Summary")
    s.append(["Severity", "Count"])
    for k, v in summarise(incs)["severity"].items():
        s.append([k, v])
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def build_pdf(title: str, d_from: str, d_to: str, incs: list[Incident]) -> bytes:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    tz = local_tz()
    st = getSampleStyleSheet()
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4), leftMargin=24, rightMargin=24, topMargin=24, bottomMargin=24, title=title)
    el = [Paragraph(f"SentinelAI · {title}", st["Title"]), Paragraph(f"{d_from} to {d_to} · {len(incs)} incidents", st["Normal"])]
    if any(i.is_demo for i in incs):
        el.append(Paragraph("<font color='#b45309'><b>This report contains SAMPLE DATA rows. It is not based only on real security records.</b></font>", st["Normal"]))
    el.append(Spacer(1, 8))
    summ = summarise(incs)
    el.append(Paragraph("Severity: " + " · ".join(f"{k} {v}" for k, v in summ["severity"].items()) + f" · Human-verified {summ['humanVerified']}", st["Normal"]))
    el.append(Spacer(1, 8))
    rows = [["ID", "Type", "Location", "Camera", "Time", "Severity", "Status", "Verified by", "Data"]]
    for i in incs[:1500]:
        rows.append([i.id, i.type, i.location[:28], i.camera_id or "", i.at.astimezone(tz).strftime("%d %b %Y %H:%M"), i.severity, i.status,
                     i.verified_by or "", "SAMPLE" if i.is_demo else "real"])
    t = Table(rows, repeatRows=1)
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1D4ED8")), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                           ("FONTSIZE", (0, 0), (-1, -1), 8), ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#CBD5E1")),
                           ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F1F5F9")])]))
    el.append(t)
    if len(incs) > 1500:
        el.append(Paragraph(f"Showing the first 1500 of {len(incs)} incidents. Download the CSV or XLSX for the full list.", st["Italic"]))
    doc.build(el)
    return buf.getvalue()
