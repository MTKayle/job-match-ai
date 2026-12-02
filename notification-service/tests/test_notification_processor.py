"""Tests for notification idempotency, stale-status guards, opt-out & digest re-validation."""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest

from app.core.rate_limiter import AsyncTokenBucket
from app.providers.base import EmailSendResult
from app.services.notification_processor import (
    handle_application_status_changed,
    handle_daily_job_alert_digest,
    handle_password_reset_otp_requested,
    handle_payment_succeeded,
)


@pytest.mark.asyncio
async def test_application_status_skips_when_stale() -> None:
    """If DB status has moved past event new_status (rapid toggling), skip stale notification."""
    app_id = uuid4()
    user_id = uuid4()
    mock_db = AsyncMock()
    mock_db.execute = AsyncMock(
        side_effect=[
            MagicMock(fetchone=MagicMock(return_value=None)),  # _is_already_sent
            MagicMock(
                mappings=MagicMock(
                    return_value=MagicMock(
                        first=MagicMock(
                            return_value={
                                "user_id": user_id,
                                "email": "cand@example.com",
                                "full_name": "Candidate",
                                "current_status": "REJECTED",  # Moved past SCREENING!
                                "job_title": "Backend Dev",
                                "company_name": "Acme",
                                "email_application_updates": True,
                                "email_bounced": False,
                                "preferred_locale": "vi",
                            }
                        )
                    )
                )
            ),
            MagicMock(),  # _record_log SKIPPED_STALE
        ]
    )
    mock_db.commit = AsyncMock()
    mock_provider = MagicMock()
    mock_provider.send = AsyncMock()

    res = await handle_application_status_changed(
        db=mock_db,
        provider=mock_provider,
        rate_limiter=AsyncTokenBucket(100),
        payload={"application_id": str(app_id), "new_status": "SCREENING", "event_id": "evt-1"},
    )
    assert res == "SKIPPED_STALE"
    mock_provider.send.assert_not_called()


@pytest.mark.asyncio
async def test_application_status_sends_and_audits() -> None:
    app_id = uuid4()
    user_id = uuid4()
    mock_db = AsyncMock()
    mock_db.execute = AsyncMock(
        side_effect=[
            MagicMock(fetchone=MagicMock(return_value=None)),
            MagicMock(
                mappings=MagicMock(
                    return_value=MagicMock(
                        first=MagicMock(
                            return_value={
                                "user_id": user_id,
                                "email": "cand@example.com",
                                "full_name": "Candidate",
                                "current_status": "INTERVIEW",
                                "job_title": "Backend Dev",
                                "company_name": "Acme",
                                "email_application_updates": True,
                                "email_bounced": False,
                                "preferred_locale": "vi",
                            }
                        )
                    )
                )
            ),
            MagicMock(),  # _record_log SENT
        ]
    )
    mock_db.commit = AsyncMock()
    mock_provider = MagicMock()
    mock_provider.send = AsyncMock(return_value=EmailSendResult(provider="brevo", message_id="msg-1"))

    res = await handle_application_status_changed(
        db=mock_db,
        provider=mock_provider,
        rate_limiter=AsyncTokenBucket(100),
        payload={"application_id": str(app_id), "new_status": "INTERVIEW", "event_id": "evt-2"},
    )
    assert res == "SENT"
    mock_provider.send.assert_awaited_once()


@pytest.mark.asyncio
async def test_daily_digest_revalidates_and_records_history() -> None:
    user_id = uuid4()
    cand_id = uuid4()
    job_id = uuid4()

    mock_db = AsyncMock()
    mock_db.execute = AsyncMock(
        side_effect=[
            MagicMock(fetchone=MagicMock(return_value=None)),  # _is_already_sent
            MagicMock(
                mappings=MagicMock(
                    return_value=MagicMock(
                        first=MagicMock(
                            return_value={
                                "user_id": user_id,
                                "email": "alice@example.com",
                                "full_name": "Alice",
                                "is_active": True,
                                "email_job_alerts": True,
                                "job_alert_frequency": "DAILY",
                                "email_bounced": False,
                                "preferred_locale": "en",
                            }
                        )
                    )
                )
            ),
            MagicMock(
                mappings=MagicMock(
                    return_value=MagicMock(
                        all=MagicMock(
                            return_value=[
                                {
                                    "job_id": job_id,
                                    "title": "Senior Java Engineer",
                                    "company_name": "TechCorp",
                                    "location": "Ho Chi Minh",
                                }
                            ]
                        )
                    )
                )
            ),
            MagicMock(),  # _record_log SENT
            MagicMock(),  # _record_job_alert_history
        ]
    )
    mock_db.commit = AsyncMock()
    mock_provider = MagicMock()
    mock_provider.send = AsyncMock(return_value=EmailSendResult(provider="brevo", message_id="digest-1"))

    res = await handle_daily_job_alert_digest(
        db=mock_db,
        provider=mock_provider,
        rate_limiter=AsyncTokenBucket(100),
        payload={
            "user_id": str(user_id),
            "candidate_id": str(cand_id),
            "digest_date": "2026-11-28",
            "jobs": [{"job_id": str(job_id), "score": 0.91}],
        },
    )
    assert res == "SENT"
    mock_provider.send.assert_awaited_once()


@pytest.mark.asyncio
async def test_payment_succeeded_sends_receipt_and_audits() -> None:
    user_id = uuid4()
    mock_db = AsyncMock()
    mock_db.execute = AsyncMock(
        side_effect=[
            MagicMock(fetchone=MagicMock(return_value=None)),  # _is_already_sent
            MagicMock(
                mappings=MagicMock(
                    return_value=MagicMock(
                        first=MagicMock(
                            return_value={
                                "user_id": user_id,
                                "email": "buyer@example.com",
                                "full_name": "Nguyen Van A",
                                "is_active": True,
                                "email_bounced": False,
                                "preferred_locale": "vi",
                                "order_status": "PAID",
                                "db_amount_vnd": 15000,
                                "db_gateway": "PAYOS",
                                "db_paid_at": "2026-11-28T17:00:00Z",
                                "db_plan_name": "Candidate Pro",
                                "db_plan_tier": "PRO",
                                "db_billing_cycle": "MONTHLY",
                            }
                        )
                    )
                )
            ),
            MagicMock(),  # _record_log SENT
        ]
    )
    mock_db.commit = AsyncMock()
    mock_provider = MagicMock()
    mock_provider.send = AsyncMock(return_value=EmailSendResult(provider="brevo", message_id="pay-msg-1"))

    res = await handle_payment_succeeded(
        db=mock_db,
        provider=mock_provider,
        rate_limiter=AsyncTokenBucket(100),
        payload={
            "user_id": str(user_id),
            "order_code": 100088,
            "plan_id": "CANDIDATE_PRO",
            "plan_name": "Candidate Pro",
            "amount_vnd": 15000,
        },
    )
    assert res == "SENT"
    mock_provider.send.assert_awaited_once()
    sent_msg = mock_provider.send.call_args.args[0]
    assert sent_msg.to_email == "buyer@example.com"
    assert "#100088" in sent_msg.subject
    assert "15.000 VND" in sent_msg.html_body


@pytest.mark.asyncio
async def test_payment_succeeded_skips_when_order_not_paid_in_db() -> None:
    user_id = uuid4()
    mock_db = AsyncMock()
    mock_db.execute = AsyncMock(
        side_effect=[
            MagicMock(fetchone=MagicMock(return_value=None)),
            MagicMock(
                mappings=MagicMock(
                    return_value=MagicMock(
                        first=MagicMock(
                            return_value={
                                "user_id": user_id,
                                "email": "buyer@example.com",
                                "full_name": "Nguyen Van A",
                                "is_active": True,
                                "email_bounced": False,
                                "preferred_locale": "vi",
                                "order_status": "PENDING",
                                "db_amount_vnd": 15000,
                                "db_gateway": "PAYOS",
                                "db_paid_at": None,
                                "db_plan_name": "Candidate Pro",
                                "db_plan_tier": "PRO",
                                "db_billing_cycle": "MONTHLY",
                            }
                        )
                    )
                )
            ),
        ]
    )
    mock_provider = MagicMock()
    mock_provider.send = AsyncMock()

    res = await handle_payment_succeeded(
        db=mock_db,
        provider=mock_provider,
        rate_limiter=AsyncTokenBucket(100),
        payload={"user_id": str(user_id), "order_code": 100089},
    )
    assert res == "SKIPPED_NOT_PAID"
    mock_provider.send.assert_not_called()


@pytest.mark.asyncio
async def test_password_reset_otp_sends_and_audits() -> None:
    user_id = uuid4()
    otp_req_id = uuid4()
    mock_db = AsyncMock()
    mock_db.execute = AsyncMock(
        side_effect=[
            MagicMock(fetchone=MagicMock(return_value=None)),
            MagicMock(
                mappings=MagicMock(
                    return_value=MagicMock(
                        first=MagicMock(
                            return_value={
                                "user_id": user_id,
                                "email": "reset@example.com",
                                "full_name": "Reset User",
                                "is_active": True,
                                "email_bounced": False,
                                "preferred_locale": "vi",
                                "consumed_at": None,
                                "invalidated_at": None,
                                "is_expired": False,
                            }
                        )
                    )
                )
            ),
            MagicMock(),  # _record_log SENT
        ]
    )
    mock_db.commit = AsyncMock()
    mock_provider = MagicMock()
    mock_provider.send = AsyncMock(return_value=EmailSendResult(provider="brevo", message_id="otp-msg-1"))

    res = await handle_password_reset_otp_requested(
        db=mock_db,
        provider=mock_provider,
        rate_limiter=AsyncTokenBucket(100),
        payload={
            "user_id": str(user_id),
            "otp_request_id": str(otp_req_id),
            "email": "reset@example.com",
            "otp": "739201",
            "expiry_minutes": 5,
            "locale": "vi",
        },
    )
    assert res == "SENT"
    mock_provider.send.assert_awaited_once()
    sent_msg = mock_provider.send.call_args.args[0]
    assert sent_msg.to_email == "reset@example.com"
    assert "739201" in sent_msg.html_body


@pytest.mark.asyncio
async def test_password_reset_otp_skips_when_invalidated_by_resend() -> None:
    user_id = uuid4()
    otp_req_id = uuid4()
    mock_db = AsyncMock()
    mock_db.execute = AsyncMock(
        side_effect=[
            MagicMock(fetchone=MagicMock(return_value=None)),
            MagicMock(
                mappings=MagicMock(
                    return_value=MagicMock(
                        first=MagicMock(
                            return_value={
                                "user_id": user_id,
                                "email": "reset@example.com",
                                "full_name": "Reset User",
                                "is_active": True,
                                "email_bounced": False,
                                "preferred_locale": "vi",
                                "consumed_at": None,
                                "invalidated_at": "2026-11-28T17:10:00Z",
                                "is_expired": False,
                            }
                        )
                    )
                )
            ),
            MagicMock(),  # _record_log SKIPPED_STALE
        ]
    )
    mock_db.commit = AsyncMock()
    mock_provider = MagicMock()
    mock_provider.send = AsyncMock()

    res = await handle_password_reset_otp_requested(
        db=mock_db,
        provider=mock_provider,
        rate_limiter=AsyncTokenBucket(100),
        payload={
            "user_id": str(user_id),
            "otp_request_id": str(otp_req_id),
            "email": "reset@example.com",
            "otp": "111222",
        },
    )
    assert res == "SKIPPED_STALE"
    mock_provider.send.assert_not_called()
