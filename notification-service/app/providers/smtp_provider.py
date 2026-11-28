"""Optional SMTP Email Provider (ideal for local Mailpit testing)."""

from __future__ import annotations

import asyncio
import smtplib
import uuid
from email.message import EmailMessage as StdEmailMessage

from app.core.config import settings
from app.providers.base import EmailDeliveryError, EmailMessage, EmailSendResult


class SmtpEmailProvider:
    """Async wrapper around smtplib for Mailpit / SMTP fallback."""

    async def send(self, msg: EmailMessage) -> EmailSendResult:
        return await asyncio.to_thread(self._send_sync, msg)

    def _send_sync(self, msg: EmailMessage) -> EmailSendResult:
        mime = StdEmailMessage()
        mime["Subject"] = msg.subject
        mime["From"] = f"{settings.mail_from_name} <{settings.mail_from_email}>"
        mime["To"] = msg.to_email
        if msg.unsubscribe_url:
            mime["List-Unsubscribe"] = f"<{msg.unsubscribe_url}>"
            mime["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click"
        for k, v in (msg.headers or {}).items():
            if k not in mime:
                mime[k] = v

        mime.set_content(msg.text_body or msg.subject)
        mime.add_alternative(msg.html_body, subtype="html")

        try:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as client:
                if settings.smtp_use_tls:
                    client.starttls()
                if settings.smtp_username and settings.smtp_password:
                    client.login(settings.smtp_username, settings.smtp_password)
                client.send_message(mime)
            return EmailSendResult(provider="smtp", message_id=f"smtp-{uuid.uuid4().hex[:12]}")
        except (smtplib.SMTPConnectError, smtplib.SMTPServerDisconnected, TimeoutError, OSError) as exc:
            raise EmailDeliveryError(f"SMTP transient error: {exc}", is_transient=True) from exc
        except smtplib.SMTPException as exc:
            raise EmailDeliveryError(f"SMTP permanent error: {exc}", is_transient=False) from exc

    async def close(self) -> None:
        return None
