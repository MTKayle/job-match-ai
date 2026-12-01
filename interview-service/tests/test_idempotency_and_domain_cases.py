"""Unit and integration tests for Idempotency Key, Safe Replay, and Practice Interview Domain cases.

Covers the 3 distinct concurrency / retry cases:
1. Retry of the same operation: Safe Replay via Idempotency Key (returns existing session, no 409).
2. New operation while active session exists: Returns 409 Conflict.
3. Multiple practice sessions for the same Job allowed once prior session is COMPLETED.
"""

from __future__ import annotations

import asyncio
from uuid import UUID, uuid4

import pytest
from app.db.models import InterviewSession
from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker


class TestIdempotencyAndSafeReplay:
    """Verify Idempotency-Key handling, Safe Replay, and conflict differentiation."""

    def test_idempotent_retry_returns_existing_session_without_conflict(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
    ):
        """Case 1: Client retries with identical Idempotency-Key -> returns same session (Safe Replay)."""
        cand_id = str(uuid4())
        job_id = str(uuid4())
        idemp_key = f"idemp-{uuid4()}"

        payload = {
            "candidateId": cand_id,
            "jobId": job_id,
            "idempotencyKey": idemp_key,
            "mode": "TEXT",
            "snapshotData": {"job": {"title": "Backend Architect"}},
        }

        # First call (original operation)
        resp1 = client.post(
            "/internal/sessions",
            json=payload,
            headers={**internal_headers, "Idempotency-Key": idemp_key},
        )
        assert resp1.status_code == 201
        data1 = resp1.json()
        session1_id = data1["id"]
        token1 = data1["sessionToken"]
        assert token1 is not None

        # Second call (retry of identical operation e.g. due to client timeout)
        resp2 = client.post(
            "/internal/sessions",
            json=payload,
            headers={**internal_headers, "Idempotency-Key": idemp_key},
        )
        assert resp2.status_code == 201 or resp2.status_code == 200
        data2 = resp2.json()

        # Must return the EXACT SAME session and token
        assert data2["id"] == session1_id
        assert data2["sessionToken"] == token1
        assert data2["candidateId"] == cand_id
        assert data2["jobId"] == job_id

    def test_new_operation_while_pending_session_exists_returns_409(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
    ):
        """Case 2: Distinct new operation (different or omitted Idempotency-Key) while PENDING exists -> 409 Conflict."""
        cand_id = str(uuid4())
        job_id = str(uuid4())

        # First operation
        resp1 = client.post(
            "/internal/sessions",
            json={"candidateId": cand_id, "jobId": job_id, "idempotencyKey": f"key-1-{uuid4()}"},
            headers=internal_headers,
        )
        assert resp1.status_code == 201

        # Second distinct operation for the same (candidate, job) with new idempotency key
        resp2 = client.post(
            "/internal/sessions",
            json={"candidateId": cand_id, "jobId": job_id, "idempotencyKey": f"key-2-{uuid4()}"},
            headers=internal_headers,
        )
        assert resp2.status_code == 409
        assert "already exists" in resp2.json()["detail"]

    @pytest.mark.asyncio
    async def test_completed_session_allows_new_practice_session_for_same_job(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
        db_session: AsyncSession,
    ):
        """Case 3: Candidate can practice the same Job multiple times once earlier session is COMPLETED."""
        cand_id = uuid4()
        job_id = uuid4()

        # 1. First practice session
        resp1 = client.post(
            "/internal/sessions",
            json={
                "candidateId": str(cand_id),
                "jobId": str(job_id),
                "idempotencyKey": f"attempt-1-{uuid4()}",
            },
            headers=internal_headers,
        )
        assert resp1.status_code == 201
        session1_id = UUID(resp1.json()["id"])

        # 2. Complete session 1
        s1 = await db_session.get(InterviewSession, session1_id)
        assert s1 is not None
        s1.status = "COMPLETED"
        await db_session.commit()

        # 3. Candidate creates a SECOND practice session for the SAME job
        resp2 = client.post(
            "/internal/sessions",
            json={
                "candidateId": str(cand_id),
                "jobId": str(job_id),
                "idempotencyKey": f"attempt-2-{uuid4()}",
            },
            headers=internal_headers,
        )
        assert resp2.status_code == 201
        data2 = resp2.json()
        session2_id = UUID(data2["id"])

        # Must be a NEW, independent session record
        assert session2_id != session1_id
        assert data2["candidateId"] == str(cand_id)
        assert data2["jobId"] == str(job_id)
        assert data2["status"] == "PENDING"

        # Verify DB has both sessions
        result = await db_session.execute(
            select(InterviewSession).where(
                InterviewSession.candidate_id == cand_id,
                InterviewSession.job_id == job_id,
            )
        )
        sessions = result.scalars().all()
        assert len(sessions) == 2
        statuses = {s.status for s in sessions}
        assert statuses == {"COMPLETED", "PENDING"}


class TestPracticeDomainCases:
    """Verify application linkage, JD-only practice without CV, and custom CV attachment."""

    def test_practice_with_application_link_and_applied_cv(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
    ):
        """Case: Candidate applied to job -> application_id and cv_id are linked."""
        cand_id = str(uuid4())
        job_id = str(uuid4())
        app_id = str(uuid4())
        cv_id = str(uuid4())

        resp = client.post(
            "/internal/sessions",
            json={
                "candidateId": cand_id,
                "jobId": job_id,
                "applicationId": app_id,
                "cvId": cv_id,
                "interviewType": "PRACTICE",
            },
            headers=internal_headers,
        )
        assert resp.status_code == 201
        data = resp.json()
        assert data["applicationId"] == app_id
        assert data["cvId"] == cv_id
        assert data["interviewType"] == "PRACTICE"

    def test_practice_pure_jd_without_cv(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
    ):
        """Case: Candidate practices based on JD only without attaching a CV (cv_id=None)."""
        cand_id = str(uuid4())
        job_id = str(uuid4())

        resp = client.post(
            "/internal/sessions",
            json={
                "candidateId": cand_id,
                "jobId": job_id,
                "cvId": None,
                "applicationId": None,
                "interviewType": "PRACTICE",
                "snapshotData": {
                    "hasCv": False,
                    "job": {"title": "Site Reliability Engineer", "requirements": []},
                },
            },
            headers=internal_headers,
        )
        assert resp.status_code == 201
        data = resp.json()
        assert data["cvId"] is None
        assert data["applicationId"] is None
        assert data["interviewType"] == "PRACTICE"
