import logging
import smtplib
from email.message import EmailMessage

from app.core.config import get_settings

log = logging.getLogger("sentinelai.email")


def send_email(to: str, subject: str, body: str) -> bool:
    """Sends via SMTP when configured. Without SMTP it logs that nothing was sent (never pretends)."""
    s = get_settings()
    if not s.smtp_host:
        log.warning("SMTP not configured; email to %s was NOT sent (subject: %s)", to, subject)
        return False
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = s.smtp_from, to, subject
    msg.set_content(body)
    try:
        with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=15) as smtp:
            smtp.starttls()
            if s.smtp_user:
                smtp.login(s.smtp_user, s.smtp_password)
            smtp.send_message(msg)
        return True
    except Exception as exc:  # noqa: BLE001
        log.error("Email to %s failed: %s", to, exc)
        return False
