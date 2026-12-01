"""Core notification processing: idempotency, preference check, live re-validation & Brevo send."""

from __future__ import annotations

import json
import logging
from datetime import date, datetime, timezone
from typing import Any
from uuid import NAMESPACE_URL, UUID, uuid5

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.rate_limiter import AsyncTokenBucket
from app.core.security import generate_unsubscribe_token
from app.providers.base import EmailDeliveryError, EmailMessage, EmailProvider
from app.templates.email_renderer import (
    render_application_status_email,
    render_job_alert_digest_email,
    render_password_reset_otp_email,
    render_payment_succeeded_email,
)

logger = logging.getLogger(__name__)


async def handle_application_status_changed(
    *,
    db: AsyncSession,
    provider: EmailProvider,
    rate_limiter: AsyncTokenBucket,
    payload: dict[str, Any],
) -> str:
    """Process APPLICATION_STATUS_CHANGED Kafka event idempotently."""
    app_id_raw = payload.get("application_id") or payload.get("applicationId")
    new_status = str(payload.get("new_status") or payload.get("newStatus") or "").strip().upper()
    event_id = str(payload.get("event_id") or payload.get("eventId") or "")

    if not app_id_raw or not new_status:
        return "SKIPPED_INVALID"

    # Ignore initial APPLIED notification if desired? Keep status updates only when changed.
    if new_status == "APPLIED":
        return "SKIPPED_INITIAL"

    app_id = UUID(str(app_id_raw))
    idempotency_key = (
        f"APP_STATUS:{app_id}:{new_status}:{event_id}"
        if event_id
        else f"APP_STATUS:{app_id}:{new_status}"
    )[:200]

    if await _is_already_sent(db, idempotency_key):
        return "SKIPPED_DUPLICATE"

    row = await _fetch_application_email_context(db, app_id)
    if row is None:
        return "SKIPPED_NOT_FOUND"

    user_id = row["user_id"]
    recipient_email = row["email"]
    candidate_name = row["full_name"] or recipient_email
    current_status = str(row["current_status"] or "").upper()
    locale = str(row.get("preferred_locale") or "vi")

    # Guard against stale flapped events (HR changed status again immediately)
    if current_status and current_status != new_status:
        await _record_log(
            db,
            idempotency_key=idempotency_key,
            user_id=user_id,
            recipient_email=recipient_email,
            notification_type="APP_STATUS_CHANGED",
            reference_id=app_id,
            status="SKIPPED_STALE",
        )
        await db.commit()
        return "SKIPPED_STALE"

    if row.get("email_bounced") or row.get("email_application_updates") is False:
        await _record_log(
            db,
            idempotency_key=idempotency_key,
            user_id=user_id,
            recipient_email=recipient_email,
            notification_type="APP_STATUS_CHANGED",
            reference_id=app_id,
            status="SKIPPED_PREFERENCE",
        )
        await db.commit()
        return "SKIPPED_PREFERENCE"

    token = generate_unsubscribe_token(user_id, category="application_updates")
    unsub_url = f"{settings.notification_public_base_url.rstrip('/')}/unsubscribe?token={token}"
    subject, html_body, text_body = render_application_status_email(
        candidate_name=candidate_name,
        job_title=row["job_title"] or "Position",
        company_name=row["company_name"] or "Company",
        new_status=new_status,
        application_id=str(app_id),
        locale=locale,
        unsubscribe_url=unsub_url,
    )

    return await _deliver_and_audit(
        db=db,
        provider=provider,
        rate_limiter=rate_limiter,
        idempotency_key=idempotency_key,
        user_id=user_id,
        notification_type="APP_STATUS_CHANGED",
        reference_id=app_id,
        email_msg=EmailMessage(
            to_email=recipient_email,
            to_name=candidate_name,
            subject=subject,
            html_body=html_body,
            text_body=text_body,
            unsubscribe_url=unsub_url,
            tags=["application-status", new_status.lower()],
        ),
    )


async def handle_daily_job_alert_digest(
    *,
    db: AsyncSession,
    provider: EmailProvider,
    rate_limiter: AsyncTokenBucket,
    payload: dict[str, Any],
) -> str:
    """Process DAILY_JOB_ALERT_DIGEST event with live re-validation of job availability & applications."""
    user_id_raw = payload.get("user_id") or payload.get("userId")
    candidate_id_raw = payload.get("candidate_id") or payload.get("candidateId")
    digest_date = str(payload.get("digest_date") or payload.get("digestDate") or date.today().isoformat())
    candidate_jobs = payload.get("jobs") or []

    if not user_id_raw or not candidate_id_raw or not candidate_jobs:
        return "SKIPPED_INVALID"

    user_id = UUID(str(user_id_raw))
    candidate_id = UUID(str(candidate_id_raw))
    idempotency_key = f"JOB_DIGEST:{candidate_id}:{digest_date}"[:200]

    if await _is_already_sent(db, idempotency_key):
        return "SKIPPED_DUPLICATE"

    user_ctx = await _fetch_candidate_user_context(db, user_id)
    if user_ctx is None or not user_ctx["is_active"]:
        return "SKIPPED_INACTIVE"

    recipient_email = user_ctx["email"]
    if user_ctx.get("email_bounced") or user_ctx.get("email_job_alerts") is False or str(user_ctx.get("job_alert_frequency") or "DAILY").upper() == "OFF":
        await _record_log(
            db,
            idempotency_key=idempotency_key,
            user_id=user_id,
            recipient_email=recipient_email,
            notification_type="DAILY_JOB_ALERT_DIGEST",
            reference_id=candidate_id,
            status="SKIPPED_PREFERENCE",
        )
        await db.commit()
        return "SKIPPED_PREFERENCE"

    job_scores = {UUID(str(j["job_id"])): float(j.get("score") or 0.0) for j in candidate_jobs if j.get("job_id")}
    if not job_scores:
        return "SKIPPED_INVALID"

    # Re-validate in O(1) batch query: still PUBLISHED, is_active, closes_on >= today, NOT applied since 02:00 AM
    valid_jobs = await _revalidate_digest_jobs(
        db=db,
        candidate_id=candidate_id,
        job_ids=list(job_scores.keys()),
        score_map=job_scores,
    )
    if not valid_jobs:
        await _record_log(
            db,
            idempotency_key=idempotency_key,
            user_id=user_id,
            recipient_email=recipient_email,
            notification_type="DAILY_JOB_ALERT_DIGEST",
            reference_id=candidate_id,
            status="SKIPPED_NO_VALID_JOBS",
        )
        await db.commit()
        return "SKIPPED_NO_VALID_JOBS"

    locale = str(user_ctx.get("preferred_locale") or "vi")
    candidate_name = user_ctx["full_name"] or recipient_email
    token = generate_unsubscribe_token(user_id, category="job_alerts")
    unsub_url = f"{settings.notification_public_base_url.rstrip('/')}/unsubscribe?token={token}"
    subject, html_body, text_body = render_job_alert_digest_email(
        candidate_name=candidate_name,
        jobs=valid_jobs,
        locale=locale,
        unsubscribe_url=unsub_url,
    )

    outcome = await _deliver_and_audit(
        db=db,
        provider=provider,
        rate_limiter=rate_limiter,
        idempotency_key=idempotency_key,
        user_id=user_id,
        notification_type="DAILY_JOB_ALERT_DIGEST",
        reference_id=candidate_id,
        email_msg=EmailMessage(
            to_email=recipient_email,
            to_name=candidate_name,
            subject=subject,
            html_body=html_body,
            text_body=text_body,
            unsubscribe_url=unsub_url,
            tags=["job-alert-digest"],
        ),
    )
    if outcome == "SENT":
        await _record_job_alert_history(
            db=db,
            candidate_id=candidate_id,
            job_ids=[UUID(str(j["job_id"])) for j in valid_jobs],
        )
        await db.commit()
    return outcome


async def handle_payment_succeeded(
    *,
    db: AsyncSession,
    provider: EmailProvider,
    rate_limiter: AsyncTokenBucket,
    payload: dict[str, Any],
) -> str:
    """Process PAYMENT_SUCCEEDED transactional receipt event idempotently."""
    user_id_raw = payload.get("user_id") or payload.get("userId")
    order_code_raw = payload.get("order_code") or payload.get("orderCode")

    if not user_id_raw or order_code_raw is None:
        return "SKIPPED_INVALID"

    try:
        user_id = UUID(str(user_id_raw))
        order_code = int(order_code_raw)
    except (ValueError, TypeError):
        return "SKIPPED_INVALID"

    idempotency_key = f"PAYMENT_SUCCEEDED:{order_code}"[:200]
    if await _is_already_sent(db, idempotency_key):
        return "SKIPPED_DUPLICATE"

    ctx = await _fetch_payment_email_context(db, user_id=user_id, order_code=order_code)
    if ctx is None or not ctx.get("is_active"):
        return "SKIPPED_INACTIVE"

    order_status = ctx.get("order_status")
    if order_status is not None and str(order_status).upper() != "PAID":
        return "SKIPPED_NOT_PAID"

    recipient_email = ctx["email"]
    reference_id = uuid5(NAMESPACE_URL, f"PaymentOrder:{order_code}")
    if ctx.get("email_bounced"):
        await _record_log(
            db,
            idempotency_key=idempotency_key,
            user_id=user_id,
            recipient_email=recipient_email,
            notification_type="PAYMENT_SUCCEEDED",
            reference_id=reference_id,
            status="SKIPPED_PREFERENCE",
        )
        await db.commit()
        return "SKIPPED_PREFERENCE"

    recipient_name = ctx.get("full_name") or recipient_email
    locale = str(ctx.get("preferred_locale") or "vi")
    plan_name = str(
        ctx.get("db_plan_name")
        or payload.get("plan_name")
        or payload.get("planName")
        or payload.get("plan_id")
        or payload.get("planId")
        or "Pro Plan"
    )
    plan_tier = str(ctx.get("db_plan_tier") or payload.get("plan_tier") or payload.get("planTier") or "")
    billing_cycle = str(ctx.get("db_billing_cycle") or payload.get("billing_cycle") or payload.get("billingCycle") or "")
    amount_vnd = int(
        ctx.get("db_amount_vnd")
        if ctx.get("db_amount_vnd") is not None
        else (payload.get("amount_vnd") or payload.get("amountVnd") or 0)
    )
    gateway = str(ctx.get("db_gateway") or payload.get("gateway") or "PAYOS")
    paid_at = ctx.get("db_paid_at") or payload.get("paid_at") or payload.get("paidAt")
    expires_at = payload.get("subscription_expires_at") or payload.get("subscriptionExpiresAt")

    subject, html_body, text_body = render_payment_succeeded_email(
        recipient_name=recipient_name,
        order_code=order_code,
        plan_name=plan_name,
        plan_tier=plan_tier,
        billing_cycle=billing_cycle,
        amount_vnd=amount_vnd,
        gateway=gateway,
        paid_at=paid_at,
        expires_at=expires_at,
        locale=locale,
    )

    return await _deliver_and_audit(
        db=db,
        provider=provider,
        rate_limiter=rate_limiter,
        idempotency_key=idempotency_key,
        user_id=user_id,
        notification_type="PAYMENT_SUCCEEDED",
        reference_id=reference_id,
        email_msg=EmailMessage(
            to_email=recipient_email,
            to_name=recipient_name,
            subject=subject,
            html_body=html_body,
            text_body=text_body,
            tags=["billing", "payment-succeeded"],
        ),
    )


async def handle_password_reset_otp_requested(
    *,
    db: AsyncSession,
    provider: EmailProvider,
    rate_limiter: AsyncTokenBucket,
    payload: dict[str, Any],
) -> str:
    """Process PASSWORD_RESET_OTP_REQUESTED async email without ever logging the OTP."""
    otp_req_raw = payload.get("otp_request_id") or payload.get("otpRequestId")
    user_id_raw = payload.get("user_id") or payload.get("userId")
    email_raw = str(payload.get("email") or "").strip().lower()
    otp = str(payload.get("otp") or "").strip()

    if not otp_req_raw or not email_raw or not otp:
        return "SKIPPED_INVALID"

    try:
        otp_request_id = UUID(str(otp_req_raw))
        user_id = UUID(str(user_id_raw)) if user_id_raw else None
    except (ValueError, TypeError):
        return "SKIPPED_INVALID"

    idempotency_key = f"PWD_RESET_OTP:{otp_request_id}"[:200]
    if await _is_already_sent(db, idempotency_key):
        return "SKIPPED_DUPLICATE"

    ctx = await _fetch_password_reset_email_context(
        db, otp_request_id=otp_request_id, email=email_raw
    )
    if ctx is None or not ctx.get("is_active"):
        return "SKIPPED_INACTIVE"

    # If user already clicked resend / consumed / expired before Kafka delivery -> skip stale OTP
    if (
        ctx.get("consumed_at") is not None
        or ctx.get("invalidated_at") is not None
        or ctx.get("is_expired")
    ):
        await _record_log(
            db,
            idempotency_key=idempotency_key,
            user_id=ctx.get("user_id") or user_id,
            recipient_email=ctx["email"],
            notification_type="PASSWORD_RESET_OTP",
            reference_id=otp_request_id,
            status="SKIPPED_STALE",
        )
        await db.commit()
        return "SKIPPED_STALE"

    resolved_user_id = ctx.get("user_id") or user_id or otp_request_id
    recipient_email = ctx["email"]
    if ctx.get("email_bounced"):
        await _record_log(
            db,
            idempotency_key=idempotency_key,
            user_id=resolved_user_id,
            recipient_email=recipient_email,
            notification_type="PASSWORD_RESET_OTP",
            reference_id=otp_request_id,
            status="SKIPPED_PREFERENCE",
        )
        await db.commit()
        return "SKIPPED_PREFERENCE"

    recipient_name = str(
        ctx.get("full_name") or payload.get("recipient_name") or payload.get("recipientName") or recipient_email
    )
    locale = str(payload.get("locale") or ctx.get("preferred_locale") or "vi")
    expiry_minutes = int(payload.get("expiry_minutes") or payload.get("expiryMinutes") or 5)

    subject, html_body, text_body = render_password_reset_otp_email(
        recipient_name=recipient_name,
        otp=otp,
        expiry_minutes=expiry_minutes,
        locale=locale,
    )

    return await _deliver_and_audit(
        db=db,
        provider=provider,
        rate_limiter=rate_limiter,
        idempotency_key=idempotency_key,
        user_id=resolved_user_id,
        notification_type="PASSWORD_RESET_OTP",
        reference_id=otp_request_id,
        email_msg=EmailMessage(
            to_email=recipient_email,
            to_name=recipient_name,
            subject=subject,
            html_body=html_body,
            text_body=text_body,
            tags=["auth", "password-reset-otp"],
        ),
    )


async def _deliver_and_audit(
    *,
    db: AsyncSession,
    provider: EmailProvider,
    rate_limiter: AsyncTokenBucket,
    idempotency_key: str,
    user_id: UUID,
    notification_type: str,
    reference_id: UUID,
    email_msg: EmailMessage,
) -> str:
    await rate_limiter.acquire()
    try:
        res = await provider.send(email_msg)
        await _record_log(
            db,
            idempotency_key=idempotency_key,
            user_id=user_id,
            recipient_email=email_msg.to_email,
            notification_type=notification_type,
            reference_id=reference_id,
            status="SENT",
            provider_message_id=res.message_id,
            sent_at=datetime.now(timezone.utc),
        )
        await db.commit()
        return "SENT"
    except EmailDeliveryError as exc:
        await _record_log(
            db,
            idempotency_key=idempotency_key,
            user_id=user_id,
            recipient_email=email_msg.to_email,
            notification_type=notification_type,
            reference_id=reference_id,
            status="FAILED",
            error_message=str(exc),
        )
        await db.commit()
        raise


async def _is_already_sent(db: AsyncSession, idempotency_key: str) -> bool:
    res = await db.execute(
        text("SELECT status FROM notification_logs WHERE idempotency_key = :k LIMIT 1"),
        {"k": idempotency_key},
    )
    row = res.fetchone()
    return row is not None and str(row[0]) in {"SENT", "SKIPPED_PREFERENCE", "SKIPPED_STALE", "SKIPPED_NO_VALID_JOBS"}


async def _record_log(
    db: AsyncSession,
    *,
    idempotency_key: str,
    user_id: UUID | None,
    recipient_email: str,
    notification_type: str,
    reference_id: UUID | None,
    status: str,
    provider_message_id: str | None = None,
    error_message: str | None = None,
    sent_at: datetime | None = None,
) -> None:
    await db.execute(
        text(
            """
            INSERT INTO notification_logs (
                idempotency_key, user_id, recipient_email, notification_type,
                reference_id, channel, status, attempt_count, provider_message_id,
                error_message, sent_at
            ) VALUES (
                :ikey, :uid, :email, :ntype,
                :ref_id, 'EMAIL', :status, 1, :msg_id,
                :err, :sent_at
            )
            ON CONFLICT (idempotency_key) DO UPDATE SET
                status = EXCLUDED.status,
                attempt_count = notification_logs.attempt_count + 1,
                provider_message_id = COALESCE(EXCLUDED.provider_message_id, notification_logs.provider_message_id),
                error_message = EXCLUDED.error_message,
                sent_at = COALESCE(EXCLUDED.sent_at, notification_logs.sent_at)
            """
        ),
        {
            "ikey": idempotency_key,
            "uid": user_id,
            "email": recipient_email,
            "ntype": notification_type,
            "ref_id": reference_id,
            "status": status,
            "msg_id": provider_message_id,
            "err": error_message,
            "sent_at": sent_at,
        },
    )


async def _fetch_application_email_context(db: AsyncSession, app_id: UUID) -> dict[str, Any] | None:
    res = await db.execute(
        text(
            """
            SELECT u.id AS user_id,
                   u.email,
                   u.full_name,
                   CAST(a.status AS VARCHAR) AS current_status,
                   j.title AS job_title,
                   c.name AS company_name,
                   COALESCE(unp.email_application_updates, true) AS email_application_updates,
                   COALESCE(unp.email_bounced, false) AS email_bounced,
                   COALESCE(unp.preferred_locale, 'vi') AS preferred_locale
            FROM applications a
            JOIN candidate_profiles cp ON a.candidate_id = cp.id
            JOIN users u ON cp.user_id = u.id
            JOIN jobs j ON a.job_id = j.id
            LEFT JOIN companies c ON j.company_id = c.id
            LEFT JOIN user_notification_preferences unp ON unp.user_id = u.id
            WHERE a.id = :app_id
              AND u.is_active = true
            """
        ),
        {"app_id": app_id},
    )
    row = res.mappings().first()
    return dict(row) if row else None


async def _fetch_candidate_user_context(db: AsyncSession, user_id: UUID) -> dict[str, Any] | None:
    res = await db.execute(
        text(
            """
            SELECT u.id AS user_id,
                   u.email,
                   u.full_name,
                   u.is_active,
                   COALESCE(unp.email_job_alerts, true) AS email_job_alerts,
                   COALESCE(unp.job_alert_frequency, 'DAILY') AS job_alert_frequency,
                   COALESCE(unp.email_bounced, false) AS email_bounced,
                   COALESCE(unp.preferred_locale, 'vi') AS preferred_locale
            FROM users u
            LEFT JOIN user_notification_preferences unp ON unp.user_id = u.id
            WHERE u.id = :uid
            """
        ),
        {"uid": user_id},
    )
    row = res.mappings().first()
    return dict(row) if row else None


async def _fetch_payment_email_context(
    db: AsyncSession,
    *,
    user_id: UUID,
    order_code: int,
) -> dict[str, Any] | None:
    res = await db.execute(
        text(
            """
            SELECT u.id AS user_id,
                   u.email,
                   u.full_name,
                   u.is_active,
                   COALESCE(unp.email_bounced, false) AS email_bounced,
                   COALESCE(unp.preferred_locale, 'vi') AS preferred_locale,
                   po.status AS order_status,
                   po.amount_vnd AS db_amount_vnd,
                   po.gateway AS db_gateway,
                   po.paid_at AS db_paid_at,
                   bp.name AS db_plan_name,
                   bp.plan_tier AS db_plan_tier,
                   bp.billing_cycle AS db_billing_cycle
            FROM users u
            LEFT JOIN user_notification_preferences unp ON unp.user_id = u.id
            LEFT JOIN payment_orders po ON po.order_code = :order_code AND po.user_id = u.id
            LEFT JOIN billing_plans bp ON bp.id = po.plan_id
            WHERE u.id = :uid
            """
        ),
        {"uid": user_id, "order_code": order_code},
    )
    row = res.mappings().first()
    return dict(row) if row else None


async def _fetch_password_reset_email_context(
    db: AsyncSession,
    *,
    otp_request_id: UUID,
    email: str,
) -> dict[str, Any] | None:
    res = await db.execute(
        text(
            """
            SELECT u.id AS user_id,
                   u.email,
                   u.full_name,
                   u.is_active,
                   COALESCE(unp.email_bounced, false) AS email_bounced,
                   COALESCE(unp.preferred_locale, 'vi') AS preferred_locale,
                   pro.consumed_at,
                   pro.invalidated_at,
                   (pro.expires_at < timezone('utc', now())) AS is_expired
            FROM password_reset_otps pro
            JOIN users u ON lower(u.email) = lower(pro.email)
            LEFT JOIN user_notification_preferences unp ON unp.user_id = u.id
            WHERE pro.id = :otp_id
              AND lower(pro.email) = :email
            """
        ),
        {"otp_id": otp_request_id, "email": email},
    )
    row = res.mappings().first()
    return dict(row) if row else None


async def _revalidate_digest_jobs(
    *,
    db: AsyncSession,
    candidate_id: UUID,
    job_ids: list[UUID],
    score_map: dict[UUID, float],
) -> list[dict[str, Any]]:
    res = await db.execute(
        text(
            """
            SELECT j.id AS job_id,
                   j.title,
                   c.name AS company_name,
                   j.location
            FROM jobs j
            LEFT JOIN companies c ON j.company_id = c.id
            WHERE j.id = ANY(:jids)
              AND j.is_active = true
              AND j.job_status = 'PUBLISHED'
              AND (j.closes_on IS NULL OR j.closes_on >= CURRENT_DATE)
              AND NOT EXISTS (
                  SELECT 1 FROM applications a
                  WHERE a.candidate_id = :cid
                    AND a.job_id = j.id
              )
            """
        ),
        {"jids": job_ids, "cid": candidate_id},
    )
    rows = res.mappings().all()
    items = []
    for r in rows:
        jid = r["job_id"]
        items.append(
            {
                "job_id": str(jid),
                "title": r["title"],
                "company_name": r["company_name"] or "Company",
                "location": r["location"],
                "score": score_map.get(jid, 0.0),
            }
        )
    items.sort(key=lambda x: float(x["score"]), reverse=True)
    return items[: settings.digest_top_jobs_per_email]


async def _record_job_alert_history(db: AsyncSession, *, candidate_id: UUID, job_ids: list[UUID]) -> None:
    if not job_ids:
        return
    now = datetime.now(timezone.utc)
    params = [{"cid": candidate_id, "jid": jid, "now": now} for jid in job_ids]
    await db.execute(
        text(
            """
            INSERT INTO job_alert_sent_history (candidate_id, job_id, last_sent_at)
            VALUES (:cid, :jid, :now)
            ON CONFLICT (candidate_id, job_id) DO UPDATE SET
                last_sent_at = EXCLUDED.last_sent_at
            """
        ),
        params,
    )
