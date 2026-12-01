"""Tests for 08:00 AM digest scheduler keyset fan-out & timezone timing."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest

from app.services.digest_scheduler import (
    dispatch_morning_job_alert_digests,
    seconds_until_next_run,
)


def test_digest_seconds_until_0800_vn() -> None:
    # 07:30 VN = 00:30 UTC -> 30 minutes (1800s) before 08:00 VN
    now_before = datetime(2026, 11, 28, 0, 30, 0, tzinfo=timezone.utc)
    assert seconds_until_next_run(hour=8, minute=0, tz_name="Asia/Ho_Chi_Minh", now_utc=now_before) == pytest.approx(1800.0, abs=1.0)


@pytest.mark.asyncio
async def test_dispatch_morning_digest_keyset_pagination() -> None:
    cand_id = uuid4()
    user_id = uuid4()
    job_id = uuid4()

    mock_db = AsyncMock()
    mock_db.execute = AsyncMock(
        side_effect=[
            MagicMock(
                mappings=MagicMock(
                    return_value=MagicMock(
                        all=MagicMock(
                            return_value=[
                                {"candidate_id": cand_id, "user_id": user_id, "job_alert_frequency": "DAILY"}
                            ]
                        )
                    )
                )
            ),
            MagicMock(
                mappings=MagicMock(
                    return_value=MagicMock(
                        all=MagicMock(
                            return_value=[
                                {"candidate_id": cand_id, "job_id": job_id, "score": 0.85}
                            ]
                        )
                    )
                )
            ),
            MagicMock(mappings=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[])))),
        ]
    )

    mock_producer = MagicMock()
    mock_producer.send_and_wait = AsyncMock()

    res = await dispatch_morning_job_alert_digests(mock_db, mock_producer, digest_date="2026-11-28")
    assert res["status"] == "completed"
    assert res["candidates_dispatched"] == 1
    mock_producer.send_and_wait.assert_awaited_once()
    sent_value = json.loads(mock_producer.send_and_wait.call_args.kwargs["value"].decode("utf-8"))
    assert sent_value["event_type"] == "DAILY_JOB_ALERT_DIGEST"
    assert sent_value["jobs"][0]["job_id"] == str(job_id)
