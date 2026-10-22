"""Unit tests for offline batch recommendation service and endpoint."""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.config import settings
from app.main import app
from app.services.recommendation_batch_service import run_batch_recommendation_refresh


@pytest.mark.asyncio
async def test_batch_refresh_service_no_candidates() -> None:
    """When no active candidates exist, returns completed with 0 scanned."""
    mock_db = AsyncMock()
    # Return empty list for candidate query
    mock_db.execute = AsyncMock(return_value=MagicMock(fetchall=MagicMock(return_value=[])))

    result = await run_batch_recommendation_refresh(mock_db, days_active=30, top_k=10)
    assert result["status"] == "completed"
    assert result["candidates_scanned"] == 0
    assert result["recommendations_upserted"] == 0


@pytest.mark.asyncio
async def test_batch_refresh_service_with_candidates() -> None:
    """When candidates exist, computes recommendations and commits."""
    mock_db = AsyncMock()
    candidate_id = uuid4()
    job_id = uuid4()

    # Sequence of execute returns:
    # 1. candidate_ids fetch -> [candidate_id]
    # 2. vector search top_jobs -> [(job_id, 0.88)]
    # 3. delete old recommendations
    # 4. insert new recommendation
    mock_db.execute = AsyncMock(
        side_effect=[
            MagicMock(fetchall=MagicMock(return_value=[(candidate_id,)])),
            MagicMock(fetchall=MagicMock(return_value=[(job_id, 0.88)])),
            MagicMock(),  # DELETE
            MagicMock(),  # INSERT
        ]
    )
    mock_db.commit = AsyncMock()

    result = await run_batch_recommendation_refresh(
        mock_db, days_active=30, top_k=5, batch_size=50
    )

    assert result["status"] == "completed"
    assert result["candidates_scanned"] == 1
    assert result["recommendations_upserted"] == 1
    mock_db.commit.assert_awaited()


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
