"""Unit and integration tests verifying private service isolation and internal candidate endpoints.

In the JobMatch AI architecture:
- Frontend Client calls Java Core (BFF Gateway @ /api/v1/interviews/*).
- Java Core validates JWT, verifies candidate ownership (BOLA), and delegates to interview-service via /internal/* with X-Internal-Key.
- interview-service is a private microservice and does NOT expose public /api/v1/* routes.
"""

from __future__ import annotations

from uuid import uuid4

import pytest
from app.db.models import InterviewSession
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession


class TestCandidateDirectAccessBlocked:
    """Verify that candidate-facing /api/v1 endpoints are unmounted on interview-service."""

    def test_unauthenticated_v1_me_rejected_with_404(self, client: TestClient):
        resp = client.get("/api/v1/interviews/me")
        assert resp.status_code == 404, "Public /api/v1/interviews/me must return 404"

    def test_authenticated_v1_me_rejected_with_404(self, client: TestClient):
        resp = client.get(
            "/api/v1/interviews/me",
            headers={"Authorization": "Bearer some-jwt-token"},
        )
        assert resp.status_code == 404, "Direct client calls to /api/v1 must return 404"

    def test_v1_session_detail_rejected_with_404(self, client: TestClient):
        resp = client.get(f"/api/v1/interviews/{uuid4()}")
        assert resp.status_code == 404, "Direct client calls to /api/v1/{sessionId} must return 404"

    def test_v1_session_report_rejected_with_404(self, client: TestClient):
        resp = client.get(f"/api/v1/interviews/{uuid4()}/report")
        assert resp.status_code == 404, "Direct client calls to /api/v1/{sessionId}/report must return 404"

    def test_v1_create_session_rejected_with_404(self, client: TestClient):
        resp = client.post(
            "/api/v1/interviews/session",
            json={"jobId": str(uuid4())},
        )
        assert resp.status_code == 404, "Session creation must go through Java Core gatekeeper"


class TestInternalCandidateSessionsForJavaCore:
    """Verify internal candidate query endpoints used by Java Core InterviewServiceClient."""

    def test_internal_list_candidate_sessions_success(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
    ):
        cand1 = uuid4()
        cand2 = uuid4()

        # Create 2 sessions for cand1 and 1 for cand2
        client.post(
            "/internal/sessions",
            json={"candidateId": str(cand1), "jobId": str(uuid4())},
            headers=internal_headers,
        )
        client.post(
            "/internal/sessions",
            json={"candidateId": str(cand1), "jobId": str(uuid4())},
            headers=internal_headers,
        )
        client.post(
            "/internal/sessions",
            json={"candidateId": str(cand2), "jobId": str(uuid4())},
            headers=internal_headers,
        )

        # Java Core queries cand1 sessions via path
        resp1 = client.get(
            f"/internal/candidates/{cand1}/sessions",
            headers=internal_headers,
        )
        assert resp1.status_code == 200
        list1 = resp1.json()
        assert len(list1) == 2
        for s in list1:
            assert s["candidateId"] == str(cand1)
            assert s["sessionToken"] is None

        # Java Core queries cand2 sessions via query param
        resp2 = client.get(
            f"/internal/sessions?candidateId={cand2}",
            headers=internal_headers,
        )
        assert resp2.status_code == 200
        list2 = resp2.json()
        assert len(list2) == 1
        assert list2[0]["candidateId"] == str(cand2)
        assert list2[0]["sessionToken"] is None

    def test_internal_list_candidate_sessions_empty(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
    ):
        resp = client.get(
            f"/internal/candidates/{uuid4()}/sessions",
            headers=internal_headers,
        )
        assert resp.status_code == 200
        assert resp.json() == []

    def test_internal_get_session_by_id_success(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
    ):
        cand_id = uuid4()
        create_resp = client.post(
            "/internal/sessions",
            json={"candidateId": str(cand_id), "jobId": str(uuid4())},
            headers=internal_headers,
        )
        session_id = create_resp.json()["id"]

        resp = client.get(
            f"/internal/sessions/{session_id}",
            headers=internal_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["id"] == session_id
        assert data["candidateId"] == str(cand_id)
        assert data["sessionToken"] is None

    def test_internal_get_session_not_found(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
    ):
        resp = client.get(
            f"/internal/sessions/{uuid4()}",
            headers=internal_headers,
        )
        assert resp.status_code == 404
        assert "not found" in resp.json()["detail"].lower()

    @pytest.mark.asyncio
    async def test_internal_get_session_report_success(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
        db_session: AsyncSession,
    ):
        cand_id = uuid4()
        job_id = uuid4()
        create_resp = client.post(
            "/internal/sessions",
            json={
                "candidateId": str(cand_id),
                "jobId": str(job_id),
                "snapshotData": {
                    "candidate": {"name": "Test Candidate"},
                    "job": {"title": "Fullstack Lead"},
                },
            },
            headers=internal_headers,
        )
        session_id = create_resp.json()["id"]

        from uuid import UUID

        # Populate final report in DB
        session = await db_session.get(InterviewSession, UUID(session_id))
        assert session is not None
        session.final_report = {
            "summary": "Excellent technical competence",
            "strengths": ["Architecture", "System Design"],
            "weaknesses": ["Minor timing on explanations"],
        }
        session.overall_score = 88.5
        await db_session.commit()

        report_resp = client.get(
            f"/internal/sessions/{session_id}/report",
            headers=internal_headers,
        )
        assert report_resp.status_code == 200
        report = report_resp.json()
        assert report["sessionId"] == str(session_id)
        assert report["candidateId"] == str(cand_id)
        assert report["jobTitle"] == "Fullstack Lead"
        assert float(report["overallScore"]) == 88.5

    def test_internal_endpoints_strictly_require_key(
        self,
        client: TestClient,
    ):
        random_id = uuid4()
        # Missing header
        assert client.get(f"/internal/sessions/{random_id}").status_code == 403
        assert client.get(f"/internal/candidates/{random_id}/sessions").status_code == 403
        assert client.get(f"/internal/sessions/{random_id}/report").status_code == 403
        assert client.get(f"/internal/sessions?candidateId={random_id}").status_code == 403

        # Invalid key
        bad_header = {"X-Internal-Key": "unauthorized-key"}
        assert client.get(f"/internal/sessions/{random_id}", headers=bad_header).status_code == 403
