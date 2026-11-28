"""Unit tests for multi-section vectorized FastMatch batch recommendation service & scheduler."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.config import settings
from app.main import app
from app.services.batch_scheduler import seconds_until_next_run
from app.services.recommendation_batch_service import (
    _parse_vector,
    compute_fast_match_score_from_vectors,
    refresh_candidate_recommendations,
    run_batch_recommendation_refresh,
)


def _norm_vec_str(vals: list[float]) -> str:
    return json.dumps(vals)


def test_compute_fast_match_score_from_vectors_weighted() -> None:
    """Weighted multi-section FastMatch scores high on matching skills/experience vectors and 0 LLM calls."""
    v1 = _parse_vector([1.0, 0.0, 0.0])
    v2 = _parse_vector([0.0, 1.0, 0.0])
    assert v1 is not None and v2 is not None

    cand = {"skills": v1, "experience": v1, "education": v1, "summary": v1, "projects": v1, "full": v1}
    good_job = {"requirements": v1, "preferred": v1, "summary": v1, "full": v1}
    poor_job = {"requirements": v2, "preferred": v2, "summary": v2, "full": v2}

    assert compute_fast_match_score_from_vectors(cand, good_job) == pytest.approx(1.0, rel=1e-4)
    assert compute_fast_match_score_from_vectors(cand, poor_job) == pytest.approx(0.0, abs=1e-4)

    # Missing core 'skills' section penalizes score in denominator
    cand_no_skills = {"experience": v1, "full": v1}
    penalized = compute_fast_match_score_from_vectors(cand_no_skills, good_job)
    assert 0.0 < penalized < 1.0


@pytest.mark.asyncio
async def test_batch_refresh_service_no_candidates() -> None:
    """When no active candidates exist, returns completed with 0 scanned."""
    mock_db = AsyncMock()
    mock_db.execute = AsyncMock(return_value=MagicMock(fetchall=MagicMock(return_value=[])))

    result = await run_batch_recommendation_refresh(mock_db, days_active=30, top_k=10)
    assert result["status"] == "completed"
    assert result["candidates_scanned"] == 0
    assert result["recommendations_upserted"] == 0


@pytest.mark.asyncio
async def test_batch_refresh_service_excludes_applied_and_ranks_topk() -> None:
    """Full batch refresh purges >60d/closed/applied jobs, excludes applied, and bulk-upserts Top-K."""
    mock_db = AsyncMock()
    candidate_id = uuid4()
    applied_job_id = uuid4()
    open_good_job_id = uuid4()
    open_low_job_id = uuid4()

    vec_match = _norm_vec_str([1.0, 0.0, 0.0])
    vec_mismatch = _norm_vec_str([0.0, 1.0, 0.0])

    # Sequence of db.execute calls (incremental=False):
    # 1. _prune_inactive_recommendations (closed/expired/>60d)
    # 2. _prune_inactive_recommendations (applied)
    # 3. _fetch_active_candidate_ids
    # 4. _load_active_job_vectors
    # 5. _process_candidate_chunk -> candidate embeddings
    # 6. _process_candidate_chunk -> applied jobs
    # 7. _process_candidate_chunk -> INSERT ... ON CONFLICT upsert
    # 8. _process_candidate_chunk -> DELETE stale (< :now)
    mock_db.execute = AsyncMock(
        side_effect=[
            MagicMock(),
            MagicMock(),
            MagicMock(fetchall=MagicMock(return_value=[(candidate_id,)])),
            MagicMock(
                fetchall=MagicMock(
                    return_value=[
                        (applied_job_id, "requirements", vec_match),
                        (open_good_job_id, "requirements", vec_match),
                        (open_good_job_id, "full", vec_match),
                        (open_low_job_id, "requirements", vec_mismatch),
                        (open_low_job_id, "full", vec_mismatch),
                    ]
                )
            ),
            MagicMock(
                fetchall=MagicMock(
                    return_value=[
                        (candidate_id, "skills", vec_match),
                        (candidate_id, "full", vec_match),
                    ]
                )
            ),
            MagicMock(fetchall=MagicMock(return_value=[(candidate_id, applied_job_id)])),
            MagicMock(),
            MagicMock(),
        ]
    )
    mock_db.commit = AsyncMock()

    result = await run_batch_recommendation_refresh(
        mock_db,
        days_active=30,
        top_k=5,
        batch_size=50,
        min_score=0.50,
        incremental=False,
        job_max_age_days=60,
    )

    assert result["status"] == "completed"
    assert result["candidates_scanned"] == 1
    assert result["recommendations_upserted"] == 1
    prune_call = mock_db.execute.call_args_list[0]
    assert "j.created_at < :job_cutoff" in str(prune_call.args[0])
    upsert_call = mock_db.execute.call_args_list[-2]
    inserted_rows = upsert_call.args[1]
    assert len(inserted_rows) == 1
    assert inserted_rows[0]["jid"] == open_good_job_id
    delete_call = mock_db.execute.call_args_list[-1]
    assert "updated_at < :now" in str(delete_call.args[0])
    mock_db.commit.assert_awaited()


@pytest.mark.asyncio
async def test_batch_refresh_incremental_26h_enforces_55pct_min_and_100_daily_cap() -> None:
    """Nightly 02:00 AM scans ~26h jobs, rejects <55% scores, caps 100/day, and keeps prior <60d rows."""
    mock_db = AsyncMock()
    candidate_id = uuid4()
    vec_cand = _norm_vec_str([1.0, 0.0, 0.0])
    # 105 jobs >= 0.55 (all exact match 1.0) + 1 job < 0.55 (score ~0.50 -> excluded!)
    vec_below_55 = _norm_vec_str([0.50, math.sqrt(1.0 - 0.50**2), 0.0]) if False else _norm_vec_str([0.5, 0.8660254, 0.0])

    job_rows = []
    for _ in range(105):
        jid = uuid4()
        job_rows.append((jid, "requirements", vec_cand))
        job_rows.append((jid, "full", vec_cand))
    low_jid = uuid4()
    job_rows.append((low_jid, "requirements", vec_below_55))
    job_rows.append((low_jid, "full", vec_below_55))

    mock_db.execute = AsyncMock(
        side_effect=[
            MagicMock(),
            MagicMock(),
            MagicMock(fetchall=MagicMock(return_value=[(candidate_id,)])),
            MagicMock(fetchall=MagicMock(return_value=[])),
            MagicMock(fetchall=MagicMock(return_value=job_rows)),
            MagicMock(
                fetchall=MagicMock(
                    return_value=[
                        (candidate_id, "skills", vec_cand),
                        (candidate_id, "full", vec_cand),
                    ]
                )
            ),
            MagicMock(fetchall=MagicMock(return_value=[])),
            MagicMock(),
        ]
    )
    mock_db.commit = AsyncMock()

    result = await run_batch_recommendation_refresh(
        mock_db, days_active=30, batch_size=50, incremental=True
    )
    assert result["status"] == "completed"
    # Capped at 100 jobs for the day's run; low_jid (<0.55) excluded; no total-table overflow delete
    assert result["recommendations_upserted"] == 100
    assert mock_db.execute.await_count == 8
    upsert_rows = mock_db.execute.call_args_list[-1].args[1]
    assert all(r["jid"] != low_jid for r in upsert_rows)
    assert all(r["score"] >= 0.55 for r in upsert_rows)
    load_jobs_call = mock_db.execute.call_args_list[4]
    assert "updated_since" in load_jobs_call.args[1]


@pytest.mark.asyncio
async def test_refresh_single_candidate_recommendations() -> None:
    """Single-candidate FastMatch refresh writes top matching open jobs for immediate UI availability."""
    mock_db = AsyncMock()
    candidate_id = uuid4()
    job_id = uuid4()
    vec = _norm_vec_str([1.0, 0.0])

    mock_db.execute = AsyncMock(
        side_effect=[
            MagicMock(fetchall=MagicMock(return_value=[(job_id, "requirements", vec), (job_id, "full", vec)])),
            MagicMock(fetchall=MagicMock(return_value=[(candidate_id, "skills", vec), (candidate_id, "full", vec)])),
            MagicMock(fetchall=MagicMock(return_value=[])),
            MagicMock(),
            MagicMock(),
        ]
    )
    mock_db.commit = AsyncMock()

    count = await refresh_candidate_recommendations(mock_db, candidate_id, top_k=10, min_score=0.40)
    assert count == 1
    mock_db.commit.assert_awaited_once()


def test_seconds_until_next_run_timezone_aware() -> None:
    """Verify 02:00 AM Asia/Ho_Chi_Minh target calculation handles before/after 2 AM correctly."""
    # 01:30 VN = 18:30 UTC previous day -> 30 minutes (1800s) until 02:00 AM VN
    now_before = datetime(2026, 11, 28, 18, 30, 0, tzinfo=timezone.utc)
    secs_before = seconds_until_next_run(hour=2, minute=0, tz_name="Asia/Ho_Chi_Minh", now_utc=now_before)
    # 18:30 UTC is 01:30+1d VN -> wait = 1800s
    assert secs_before == pytest.approx(1800.0, abs=1.0)

    # 03:00 VN = 20:00 UTC -> next run is 23h later (82800s)
    now_after = datetime(2026, 11, 28, 20, 0, 0, tzinfo=timezone.utc)
    secs_after = seconds_until_next_run(hour=2, minute=0, tz_name="Asia/Ho_Chi_Minh", now_utc=now_after)
    assert secs_after == pytest.approx(82800.0, abs=1.0)


@pytest.mark.asyncio
async def test_batch_refresh_endpoint() -> None:
    """Test POST /internal/matching/batch-refresh endpoint."""
    fake_metrics = {
        "status": "completed",
        "candidates_scanned": 15,
        "recommendations_upserted": 75,
        "duration_seconds": 1.25,
    }

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        with patch(
            "app.services.recommendation_batch_service.run_batch_recommendation_refresh",
            new_callable=AsyncMock,
            return_value=fake_metrics,
        ):
            resp = await client.post(
                "/internal/matching/batch-refresh",
                json={"days_active": 14, "top_k": 20, "batch_size": 100},
                headers={"X-Internal-Key": settings.ai_internal_key},
            )

    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "completed"
    assert data["candidates_scanned"] == 15
    assert data["recommendations_upserted"] == 75
    assert data["duration_seconds"] == 1.25
