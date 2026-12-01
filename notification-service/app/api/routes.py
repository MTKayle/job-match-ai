"""Public & Internal HTTP endpoints: health, 1-click unsubscribe, Brevo webhooks, manual digest trigger."""

from __future__ import annotations

import hmac
import logging
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from fastapi.responses import HTMLResponse
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import require_internal_key, verify_unsubscribe_token
from app.db.session import get_db_session

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/health", tags=["health"])
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "jobmatch-notification-service", "provider": settings.mail_provider}


async def _apply_unsubscribe(db: AsyncSession, token: str) -> tuple[str, str]:
    user_id, category = verify_unsubscribe_token(token)
    now = datetime.now(timezone.utc)
    if category == "application_updates":
        sql = text(
            """
            INSERT INTO user_notification_preferences (user_id, email_application_updates, unsubscribed_at, updated_at)
            VALUES (:uid, false, :now, :now)
            ON CONFLICT (user_id) DO UPDATE SET
                email_application_updates = false,
                unsubscribed_at = :now,
                updated_at = :now
            """
        )
    else:
        sql = text(
            """
            INSERT INTO user_notification_preferences (user_id, email_job_alerts, job_alert_frequency, unsubscribed_at, updated_at)
            VALUES (:uid, false, 'OFF', :now, :now)
            ON CONFLICT (user_id) DO UPDATE SET
                email_job_alerts = false,
                job_alert_frequency = 'OFF',
                unsubscribed_at = :now,
                updated_at = :now
            """
        )
    await db.execute(sql, {"uid": user_id, "now": now})
    await db.commit()
    return str(user_id), category


@router.get("/unsubscribe", response_class=HTMLResponse, tags=["preferences"])
async def unsubscribe_get(
    token: str = Query(...),
    db: AsyncSession = Depends(get_db_session),
) -> HTMLResponse:
    _, category = await _apply_unsubscribe(db, token)
    return HTMLResponse(
        content=f"""<!DOCTYPE html>
<html><body style="font-family:sans-serif;max-width:520px;margin:60px auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
  <h2>Đã hủy đăng ký nhận email / Unsubscribed</h2>
  <p>Bạn đã tắt nhận thông báo loại <strong>{category}</strong> từ JobMatch AI thành công.</p>
  <p>Bạn có thể bật lại bất kỳ lúc nào trong phần Cài đặt trên JobMatch AI.</p>
</body></html>""",
        status_code=200,
    )


@router.post("/unsubscribe", tags=["preferences"])
async def unsubscribe_one_click(
    token: str = Query(...),
    db: AsyncSession = Depends(get_db_session),
) -> dict[str, str]:
    """RFC 8058 One-Click Unsubscribe endpoint invoked automatically by Gmail / Yahoo."""
    user_id, category = await _apply_unsubscribe(db, token)
    return {"status": "unsubscribed", "user_id": user_id, "category": category}


@router.post("/webhooks/brevo", tags=["webhooks"])
async def brevo_webhook(
    request: Request,
    token: str | None = Query(default=None),
    x_sib_token: str | None = Header(default=None, alias="X-Sib-Token"),
    db: AsyncSession = Depends(get_db_session),
) -> dict[str, Any]:
    """Handle Brevo transactional webhook events (hard_bounce, spam, blocked, unsubscribed)."""
    if settings.brevo_webhook_token:
        supplied = x_sib_token or token or ""
        if not hmac.compare_digest(supplied, settings.brevo_webhook_token):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid webhook token")

    body = await request.json()
    events = body if isinstance(body, list) else [body]
    processed = 0
    now = datetime.now(timezone.utc)

    for evt in events:
        if not isinstance(evt, dict):
            continue
        event_name = str(evt.get("event") or "").lower()
        email = str(evt.get("email") or "").strip().lower()
        msg_id = str(evt.get("message-id") or evt.get("messageId") or "").strip()

        if event_name in {"hard_bounce", "spam", "complaint", "blocked", "invalid_email"} and email:
            await db.execute(
                text(
                    """
                    INSERT INTO user_notification_preferences (user_id, email_bounced, unsubscribed_at, updated_at)
                    SELECT id, true, :now, :now FROM users WHERE LOWER(email) = :email
                    ON CONFLICT (user_id) DO UPDATE SET
                        email_bounced = true,
                        updated_at = :now
                    """
                ),
                {"email": email, "now": now},
            )
            if msg_id:
                await db.execute(
                    text("UPDATE notification_logs SET status = 'BOUNCED', error_message = :err WHERE provider_message_id = :mid"),
                    {"err": f"Brevo webhook: {event_name}", "mid": msg_id},
                )
            processed += 1
        elif event_name == "unsubscribed" and email:
            await db.execute(
                text(
                    """
                    INSERT INTO user_notification_preferences (user_id, email_job_alerts, job_alert_frequency, unsubscribed_at, updated_at)
                    SELECT id, false, 'OFF', :now, :now FROM users WHERE LOWER(email) = :email
                    ON CONFLICT (user_id) DO UPDATE SET
                        email_job_alerts = false,
                        job_alert_frequency = 'OFF',
                        unsubscribed_at = :now,
                        updated_at = :now
                    """
                ),
                {"email": email, "now": now},
            )
            processed += 1

    await db.commit()
    return {"status": "ok", "processed": processed}


@router.post("/webhooks/resend", tags=["webhooks"])
async def resend_webhook(
    request: Request,
    token: str | None = Query(default=None),
    x_webhook_token: str | None = Header(default=None, alias="X-Webhook-Token"),
    db: AsyncSession = Depends(get_db_session),
) -> dict[str, Any]:
    """Handle Resend webhook events (email.bounced, email.complained)."""
    if settings.resend_webhook_secret:
        supplied = x_webhook_token or token or ""
        if not hmac.compare_digest(supplied, settings.resend_webhook_secret):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid webhook token")

    body = await request.json()
    events = body if isinstance(body, list) else [body]
    processed = 0
    now = datetime.now(timezone.utc)

    for evt in events:
        if not isinstance(evt, dict):
            continue
        event_type = str(evt.get("type") or "").lower()
        data = evt.get("data") if isinstance(evt.get("data"), dict) else {}
        raw_to = data.get("to")
        recipients = raw_to if isinstance(raw_to, list) else ([raw_to] if raw_to else [])
        msg_id = str(data.get("email_id") or data.get("message_id") or "").strip()

        if event_type in {"email.bounced", "email.complained"} and recipients:
            for rec in recipients:
                email = str(rec or "").strip().lower()
                if not email:
                    continue
                await db.execute(
                    text(
                        """
                        INSERT INTO user_notification_preferences (user_id, email_bounced, unsubscribed_at, updated_at)
                        SELECT id, true, :now, :now FROM users WHERE LOWER(email) = :email
                        ON CONFLICT (user_id) DO UPDATE SET
                            email_bounced = true,
                            updated_at = :now
                        """
                    ),
                    {"email": email, "now": now},
                )
            if msg_id:
                await db.execute(
                    text("UPDATE notification_logs SET status = 'BOUNCED', error_message = :err WHERE provider_message_id = :mid"),
                    {"err": f"Resend webhook: {event_type}", "mid": msg_id},
                )
            processed += 1

    await db.commit()
    return {"status": "ok", "processed": processed}


@router.post("/internal/digest/trigger", dependencies=[Depends(require_internal_key)], tags=["internal"])
async def trigger_digest_manually(request: Request) -> dict[str, Any]:
    """Manually trigger morning job alert digest fan-out for ops/testing."""
    from app.services.digest_scheduler import run_digest_once

    producer = getattr(request.app.state, "kafka_producer", None)
    if producer is None:
        raise HTTPException(status_code=503, detail="Kafka producer is unavailable")
    return await run_digest_once(producer)
