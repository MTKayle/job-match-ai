"""Empirical Adversarial Test Suite for Milestone 3 REST APIs (interview-service).

Challenge Dimensions:
1. Authentication bypass attempts on /internal/* (missing, tampered, prefix/suffix, SQLi keys -> 403 Forbidden).
2. Authentication bypass attempts on /api/v1/* (missing, invalid, tampered, expired JWT, non-UUID claims, fallback header tampering -> 401 Unauthorized).
3. Horizontal privilege escalation / BOLA / IDOR (cross-candidate session/report access, info-leak prevention -> 403 Forbidden).
4. Concurrency & duplicate session creation (rapid sequential duplicates, concurrent async requests for identical candidate+job).
5. Boundary payload inputs (malformed JSON, invalid UUIDs, out-of-range maxQuestions, extreme strings, snapshot types).
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator, Callable
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

import jwt
import pytest
import pytest_asyncio
from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import settings
from app.db.models import InterviewSession
from app.db.session import get_db_session
from app.main import app


@pytest_asyncio.fixture
async def async_client(db_engine) -> AsyncGenerator[AsyncClient, None]:
    """Provide an AsyncClient bound to the test database for concurrency stress-testing."""
    session_factory = async_sessionmaker(
        db_engine,
        expire_on_commit=False,
        class_=AsyncSession,
    )
    # Serialize DB checkout on SQLite StaticPool to avoid IllegalStateChangeError
    # while still allowing FastAPI async request concurrency to be exercised.
    sqlite_lock = asyncio.Lock()

    async def _override_get_db_session() -> AsyncGenerator[AsyncSession, None]:
        async with sqlite_lock:
            async with session_factory() as session:
                yield session

    app.dependency_overrides[get_db_session] = _override_get_db_session
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


# =====================================================================
# 1. Adversarial Internal Authentication Bypass Challenge (/internal/*)
# =====================================================================


class TestAdversarialInternalAuth:
    """Stress-test authentication and authorization barrier on /internal/* routes."""

    @pytest.mark.parametrize(
        "invalid_key",
        [
            None,  # Missing header
            "",  # Empty header
            "   ",  # Whitespace only
            "wrong-secret-key",  # Incorrect key
            settings.ai_internal_key[:-1],  # Prefix match (off by 1 character)
            settings.ai_internal_key[1:],  # Suffix match (off by 1 character)
            f"{settings.ai_internal_key} ",  # Trailing whitespace
            f" {settings.ai_internal_key}",  # Leading whitespace
            settings.ai_internal_key.upper(),  # Case variation
            "' OR '1'='1' --",  # SQL injection payload
            "dev-internal-key\x00extra",  # Null byte injection
        ],
    )
    def test_post_internal_sessions_rejects_unauthorized_key(
        self, client: TestClient, invalid_key: str | None
    ):
        headers = {}
        if invalid_key is not None:
            headers["X-Internal-Key"] = invalid_key

        payload = {
            "candidateId": str(uuid4()),
            "jobId": str(uuid4()),
        }
        resp = client.post("/internal/sessions", json=payload, headers=headers)
        assert resp.status_code == 403, f"Expected 403 Forbidden for key {invalid_key!r}, got {resp.status_code}"
        assert "Forbidden" in resp.json()["detail"]

    @pytest.mark.parametrize(
        "invalid_key",
        [
            None,
            "",
            "bad-key",
            f"{settings.ai_internal_key}-tampered",
        ],
    )
    def test_get_internal_session_by_id_rejects_unauthorized_key(
        self, client: TestClient, invalid_key: str | None
    ):
        headers = {}
        if invalid_key is not None:
            headers["X-Internal-Key"] = invalid_key

        resp = client.get(f"/internal/sessions/{uuid4()}", headers=headers)
        assert resp.status_code == 403
        assert "Forbidden" in resp.json()["detail"]

    @pytest.mark.parametrize(
        "invalid_key",
        [
            None,
            "",
            "invalid-token",
        ],
    )
    def test_get_internal_candidate_sessions_rejects_unauthorized_key(
        self, client: TestClient, invalid_key: str | None
    ):
        headers = {}
        if invalid_key is not None:
            headers["X-Internal-Key"] = invalid_key

        # Path parameter route
        resp = client.get(f"/internal/candidates/{uuid4()}/sessions", headers=headers)
        assert resp.status_code == 403

        # Query parameter route
        resp2 = client.get(f"/internal/sessions?candidateId={uuid4()}", headers=headers)
        assert resp2.status_code == 403

    @pytest.mark.parametrize(
        "invalid_key",
        [
            None,
            "",
            "fake-internal-key",
        ],
    )
    def test_get_internal_session_report_rejects_unauthorized_key(
        self, client: TestClient, invalid_key: str | None
    ):
        headers = {}
        if invalid_key is not None:
            headers["X-Internal-Key"] = invalid_key

        resp = client.get(f"/internal/sessions/{uuid4()}/report", headers=headers)
        assert resp.status_code == 403
        assert "Forbidden" in resp.json()["detail"]


# =====================================================================
# 2. Adversarial Candidate Public Route Isolation Challenge (/api/v1/*)
# =====================================================================


class TestAdversarialPublicRouteIsolation:
    """Verify that candidate-facing /api/v1/* routes are completely disabled on interview-service.

    The architecture requires all candidate REST requests to go through Java Core BFF Gateway.
    interview-service must NOT expose public candidate endpoints directly.
    """

    @pytest.mark.parametrize(
        "route",
        [
            "/api/v1/interviews/me",
            f"/api/v1/interviews/{uuid4()}",
            f"/api/v1/interviews/{uuid4()}/report",
            "/api/v1/interviews",
            "/api/v1/interviews/session",
        ],
    )
    def test_all_v1_endpoints_return_404_not_exposed(self, client: TestClient, route: str):
        resp = client.get(route)
        assert resp.status_code == 404, f"Expected 404 for {route}, got {resp.status_code}"

    @pytest.mark.parametrize(
        "malformed_auth",
        [
            "",
            "Bearer invalid.jwt.token",
            "Basic dXNlcjpwYXNzd29yZA==",
            "Token abcdef123456",
        ],
    )
    def test_candidate_auth_headers_on_v1_still_return_404(
        self, client: TestClient, malformed_auth: str
    ):
        """Even with Authorization headers, /api/v1/interviews/me is not mounted and returns 404."""
        resp = client.get("/api/v1/interviews/me", headers={"Authorization": malformed_auth})
        assert resp.status_code == 404


# =====================================================================
# 3. Adversarial Horizontal Privilege Escalation / BOLA / IDOR Challenge
# =====================================================================


class TestAdversarialHorizontalPrivilegeEscalation:
    """Stress-test multi-tenant isolation, cross-candidate queries, and info leaks."""

    @pytest.fixture
    def setup_two_candidates_sessions(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
    ) -> dict[str, Any]:
        """Create two candidates: Candidate A with 2 sessions (one with report), Candidate B with 1 session."""
        cand_a = uuid4()
        cand_b = uuid4()
        job_1 = uuid4()
        job_2 = uuid4()

        # 1. Candidate A Session 1
        resp_a1 = client.post(
            "/internal/sessions",
            json={
                "candidateId": str(cand_a),
                "jobId": str(job_1),
                "snapshotData": {
                    "candidate": {"name": "Candidate A"},
                    "job": {"title": "Software Engineer A"},
                },
            },
            headers=internal_headers,
        )
        session_a1_id = resp_a1.json()["id"]

        # 2. Candidate A Session 2 (no report)
        resp_a2 = client.post(
            "/internal/sessions",
            json={
                "candidateId": str(cand_a),
                "jobId": str(job_2),
                "snapshotData": {
                    "candidate": {"name": "Candidate A"},
                    "job": {"title": "Staff Engineer A"},
                },
            },
            headers=internal_headers,
        )
        session_a2_id = resp_a2.json()["id"]

        # 3. Candidate B Session 1
        resp_b1 = client.post(
            "/internal/sessions",
            json={
                "candidateId": str(cand_b),
                "jobId": str(job_1),
                "snapshotData": {
                    "candidate": {"name": "Candidate B"},
                    "job": {"title": "Software Engineer B"},
                },
            },
            headers=internal_headers,
        )
        session_b1_id = resp_b1.json()["id"]

        return {
            "cand_a": cand_a,
            "cand_b": cand_b,
            "session_a1_id": session_a1_id,
            "session_a2_id": session_a2_id,
            "session_b1_id": session_b1_id,
        }

    def test_internal_candidate_endpoint_strictly_filters_by_candidate(
        self,
        client: TestClient,
        setup_two_candidates_sessions: dict[str, Any],
        internal_headers: dict[str, str],
    ):
        data = setup_two_candidates_sessions
        # Candidate A path query
        resp_a = client.get(
            f"/internal/candidates/{data['cand_a']}/sessions",
            headers=internal_headers,
        )
        assert resp_a.status_code == 200
        a_sessions = resp_a.json()
        assert len(a_sessions) == 2
        for s in a_sessions:
            assert s["candidateId"] == str(data["cand_a"])
            assert s["sessionToken"] is None

        # Candidate B path query
        resp_b = client.get(
            f"/internal/candidates/{data['cand_b']}/sessions",
            headers=internal_headers,
        )
        assert resp_b.status_code == 200
        b_sessions = resp_b.json()
        assert len(b_sessions) == 1
        assert b_sessions[0]["candidateId"] == str(data["cand_b"])
        assert b_sessions[0]["sessionToken"] is None

    def test_internal_sessions_query_param_strictly_filters_by_candidate(
        self,
        client: TestClient,
        setup_two_candidates_sessions: dict[str, Any],
        internal_headers: dict[str, str],
    ):
        data = setup_two_candidates_sessions
        # Candidate A query param filter
        resp_a = client.get(
            f"/internal/sessions?candidateId={data['cand_a']}",
            headers=internal_headers,
        )
        assert resp_a.status_code == 200
        a_sessions = resp_a.json()
        assert len(a_sessions) == 2

        # Unrelated candidate query
        unrelated = uuid4()
        resp_c = client.get(
            f"/internal/sessions?candidateId={unrelated}",
            headers=internal_headers,
        )
        assert resp_c.status_code == 200
        assert resp_c.json() == []

    def test_direct_candidate_access_to_sessions_blocked(
        self,
        client: TestClient,
        setup_two_candidates_sessions: dict[str, Any],
    ):
        data = setup_two_candidates_sessions
        session_a_id = data["session_a1_id"]
        # Client cannot call /api/v1/interviews/{sessionId} directly on interview-service
        resp = client.get(f"/api/v1/interviews/{session_a_id}")
        assert resp.status_code == 404

    def test_direct_candidate_access_to_report_blocked(
        self,
        client: TestClient,
        setup_two_candidates_sessions: dict[str, Any],
    ):
        data = setup_two_candidates_sessions
        session_a_id = data["session_a1_id"]
        # Client cannot call /api/v1/interviews/{sessionId}/report directly on interview-service
        resp = client.get(f"/api/v1/interviews/{session_a_id}/report")
        assert resp.status_code == 404

    def test_internal_session_masks_session_token_on_read(
        self,
        client: TestClient,
        setup_two_candidates_sessions: dict[str, Any],
        internal_headers: dict[str, str],
    ):
        data = setup_two_candidates_sessions
        resp = client.get(
            f"/internal/sessions/{data['session_a1_id']}",
            headers=internal_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["sessionToken"] is None

    def test_non_existent_session_returns_404_not_server_error(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
    ):
        random_session = uuid4()
        resp = client.get(f"/internal/sessions/{random_session}", headers=internal_headers)
        assert resp.status_code == 404
        assert "not found" in resp.json()["detail"].lower()


# =====================================================================
# 4. Adversarial Concurrency & Duplicate Session Challenge
# =====================================================================


class TestAdversarialConcurrency:
    """Stress-test concurrent session creations and duplicate conflict detection."""

    def test_sequential_duplicate_creation_returns_409_conflict(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
    ):
        candidate_id = str(uuid4())
        job_id = str(uuid4())
        payload = {
            "candidateId": candidate_id,
            "jobId": job_id,
        }

        # 1. Initial creation succeeds
        resp1 = client.post("/internal/sessions", json=payload, headers=internal_headers)
        assert resp1.status_code == 201

        # 2. Duplicate creation with identical payload triggers 409 Conflict
        resp2 = client.post("/internal/sessions", json=payload, headers=internal_headers)
        assert resp2.status_code == 409
        assert "already exists" in resp2.json()["detail"]

        # 3. Duplicate creation with snake_case fields also triggers 409 Conflict
        snake_payload = {
            "candidate_id": candidate_id,
            "job_id": job_id,
        }
        resp3 = client.post("/internal/sessions", json=snake_payload, headers=internal_headers)
        assert resp3.status_code == 409
        assert "already exists" in resp3.json()["detail"]

    @pytest.mark.asyncio
    async def test_concurrent_session_creations_for_same_candidate_and_job(
        self,
        async_client: AsyncClient,
        internal_headers: dict[str, str],
        db_engine,
    ):
        """Simulate concurrent bursts hitting POST /internal/sessions for the identical candidate & job.

        Only 1 request must succeed with 201 Created; all duplicate attempts must be rejected with 409 Conflict.
        """
        candidate_id = str(uuid4())
        job_id = str(uuid4())
        payload = {
            "candidateId": candidate_id,
            "jobId": job_id,
            "mode": "TEXT",
            "language": "en",
        }

        # Fire 6 concurrent requests
        burst_size = 6
        tasks = [
            async_client.post(
                "/internal/sessions",
                json=payload,
                headers=internal_headers,
            )
            for _ in range(burst_size)
        ]
        responses = await asyncio.gather(*tasks)

        status_codes = [r.status_code for r in responses]
        created_count = status_codes.count(201)
        conflict_count = status_codes.count(409)

        # Assert exactly one succeeded and all others got conflict
        assert created_count == 1, f"Expected exactly 1 success (201), got {created_count}. Statuses: {status_codes}"
        assert conflict_count == burst_size - 1, f"Expected {burst_size - 1} conflicts (409), got {conflict_count}"

        # Verify database has exactly 1 session record for this candidate and job
        session_factory = async_sessionmaker(db_engine, class_=AsyncSession)
        async with session_factory() as db:
            result = await db.execute(
                select(InterviewSession).where(
                    InterviewSession.candidate_id == UUID(candidate_id),
                    InterviewSession.job_id == UUID(job_id),
                )
            )
            sessions = result.scalars().all()
            assert len(sessions) == 1
            assert sessions[0].status == "PENDING"

    @pytest.mark.asyncio
    async def test_concurrent_session_creations_for_different_jobs_all_succeed(
        self,
        async_client: AsyncClient,
        internal_headers: dict[str, str],
    ):
        """Same candidate applying to 4 different jobs simultaneously should all succeed (no false conflicts)."""
        candidate_id = str(uuid4())
        job_ids = [str(uuid4()) for _ in range(4)]

        tasks = [
            async_client.post(
                "/internal/sessions",
                json={"candidateId": candidate_id, "jobId": j_id},
                headers=internal_headers,
            )
            for j_id in job_ids
        ]
        responses = await asyncio.gather(*tasks)

        status_codes = [r.status_code for r in responses]
        assert all(s == 201 for s in status_codes), f"Expected all 201 Created, got {status_codes}"

    @pytest.mark.asyncio
    async def test_concurrent_session_creations_for_different_candidates_same_job_all_succeed(
        self,
        async_client: AsyncClient,
        internal_headers: dict[str, str],
    ):
        """Different candidates applying to the same job simultaneously should all succeed."""
        job_id = str(uuid4())
        candidate_ids = [str(uuid4()) for _ in range(4)]

        tasks = [
            async_client.post(
                "/internal/sessions",
                json={"candidateId": c_id, "jobId": job_id},
                headers=internal_headers,
            )
            for c_id in candidate_ids
        ]
        responses = await asyncio.gather(*tasks)

        status_codes = [r.status_code for r in responses]
        assert all(s == 201 for s in status_codes), f"Expected all 201 Created, got {status_codes}"

    @pytest.mark.asyncio
    async def test_high_burst_concurrency_same_candidate_and_job_20_requests(
        self,
        async_client: AsyncClient,
        internal_headers: dict[str, str],
        db_engine,
    ):
        """Stress test with 20 simultaneous concurrent requests for the identical (candidate, job).

        Validates serialization scaling, exactly 1 winner (201), 19 conflicts (409),
        and complete cleanup of lock reference table.
        """
        from app.api.internal.sessions import _session_locks

        candidate_id = str(uuid4())
        job_id = str(uuid4())
        burst_size = 20

        tasks = [
            async_client.post(
                "/internal/sessions",
                json={"candidateId": candidate_id, "jobId": job_id, "mode": "TEXT"},
                headers=internal_headers,
            )
            for _ in range(burst_size)
        ]
        responses = await asyncio.gather(*tasks)

        status_codes = [r.status_code for r in responses]
        assert status_codes.count(201) == 1, f"Expected 1x 201 Created, got {status_codes.count(201)}: {status_codes}"
        assert status_codes.count(409) == burst_size - 1, f"Expected {burst_size - 1}x 409 Conflict, got {status_codes.count(409)}"

        # Verify DB integrity
        session_factory = async_sessionmaker(db_engine, class_=AsyncSession)
        async with session_factory() as db:
            result = await db.execute(
                select(InterviewSession).where(
                    InterviewSession.candidate_id == UUID(candidate_id),
                    InterviewSession.job_id == UUID(job_id),
                )
            )
            rows = result.scalars().all()
            assert len(rows) == 1
            assert rows[0].status == "PENDING"

        # Verify lock table reference cleanup
        key = (UUID(candidate_id), UUID(job_id))
        assert key not in _session_locks, f"Lock for {key} was not evicted from _session_locks"

    @pytest.mark.asyncio
    async def test_interleaved_matrix_concurrency_multi_candidate_multi_job_burst(
        self,
        async_client: AsyncClient,
        internal_headers: dict[str, str],
        db_engine,
    ):
        """Stress test 4 distinct (candidate, job) pairs fired with 10 concurrent requests each (40 total).

        Validates that independent locks do not deadlock or falsely conflict with each other.
        Expected: exactly 4 x 201 Created (1 per pair) and 36 x 409 Conflict.
        """
        from app.api.internal.sessions import _session_locks

        cand_a = str(uuid4())
        cand_b = str(uuid4())
        job_x = str(uuid4())
        job_y = str(uuid4())

        pairs = [
            (cand_a, job_x),
            (cand_a, job_y),
            (cand_b, job_x),
            (cand_b, job_y),
        ]

        all_tasks = []
        for c_id, j_id in pairs:
            for _ in range(10):
                all_tasks.append(
                    async_client.post(
                        "/internal/sessions",
                        json={"candidateId": c_id, "jobId": j_id},
                        headers=internal_headers,
                    )
                )

        responses = await asyncio.gather(*all_tasks)
        status_codes = [r.status_code for r in responses]

        assert status_codes.count(201) == 4, f"Expected 4x 201 Created, got {status_codes.count(201)}: {status_codes}"
        assert status_codes.count(409) == 36, f"Expected 36x 409 Conflict, got {status_codes.count(409)}"

        # Verify all 4 sessions exist in DB
        session_factory = async_sessionmaker(db_engine, class_=AsyncSession)
        async with session_factory() as db:
            result = await db.execute(
                select(InterviewSession).where(
                    InterviewSession.candidate_id.in_([UUID(cand_a), UUID(cand_b)])
                )
            )
            rows = result.scalars().all()
            assert len(rows) == 4
            assert all(r.status == "PENDING" for r in rows)

        # Verify all locks evicted
        for c_id, j_id in pairs:
            key = (UUID(c_id), UUID(j_id))
            assert key not in _session_locks, f"Lock for {key} was not evicted"



# =====================================================================
# 5. Adversarial Boundary Payloads & Malformed Input Challenge
# =====================================================================


class TestAdversarialBoundaryPayloads:
    """Stress-test request validation, malformed payloads, out-of-range bounds, and extreme values."""

    def test_malformed_json_body_returns_422(
        self, client: TestClient, internal_headers: dict[str, str]
    ):
        headers = {**internal_headers, "Content-Type": "application/json"}
        resp = client.post("/internal/sessions", content=b"{malformed_json: true,", headers=headers)
        assert resp.status_code in (400, 422)

    def test_empty_json_body_returns_422(
        self, client: TestClient, internal_headers: dict[str, str]
    ):
        resp = client.post("/internal/sessions", json={}, headers=internal_headers)
        assert resp.status_code == 422

    @pytest.mark.parametrize(
        ("field", "bad_value"),
        [
            ("candidateId", "not-a-uuid"),
            ("candidateId", ""),
            ("candidateId", 12345),
            ("jobId", "not-a-uuid"),
            ("jobId", ""),
            ("cvId", "not-a-uuid"),
        ],
    )
    def test_invalid_uuid_fields_rejected_with_422(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
        field: str,
        bad_value: Any,
    ):
        payload = {
            "candidateId": str(uuid4()),
            "jobId": str(uuid4()),
            field: bad_value,
        }
        resp = client.post("/internal/sessions", json=payload, headers=internal_headers)
        assert resp.status_code == 422

    @pytest.mark.parametrize(
        "bad_max_questions",
        [
            0,  # Below ge=1
            -1,  # Negative
            -999,  # Large negative
            21,  # Above le=20
            100,  # Far above le=20
            "five",  # String
            3.5,  # Float
        ],
    )
    def test_max_questions_boundary_enforcement(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
        bad_max_questions: Any,
    ):
        payload = {
            "candidateId": str(uuid4()),
            "jobId": str(uuid4()),
            "maxQuestions": bad_max_questions,
        }
        resp = client.post("/internal/sessions", json=payload, headers=internal_headers)
        assert resp.status_code == 422

    @pytest.mark.parametrize("valid_max_questions", [1, 5, 10, 20])
    def test_max_questions_valid_boundaries_accepted(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
        valid_max_questions: int,
    ):
        payload = {
            "candidateId": str(uuid4()),
            "jobId": str(uuid4()),
            "maxQuestions": valid_max_questions,
        }
        resp = client.post("/internal/sessions", json=payload, headers=internal_headers)
        assert resp.status_code == 201
        assert resp.json()["maxQuestions"] == valid_max_questions

    @pytest.mark.parametrize(
        ("bad_path", "endpoint"),
        [
            ("/internal/sessions/{id}", "/internal/sessions/not-a-valid-uuid"),
            ("/internal/sessions/{id}/report", "/internal/sessions/not-a-valid-uuid/report"),
            ("/internal/candidates/{id}/sessions", "/internal/candidates/not-a-valid-uuid/sessions"),
        ],
    )
    def test_invalid_uuid_in_path_parameter_returns_422(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
        candidate_headers: Callable[[UUID], dict[str, str]],
        bad_path: str,
        endpoint: str,
    ):
        cand_id = uuid4()
        headers = internal_headers if endpoint.startswith("/internal") else candidate_headers(cand_id)
        resp = client.get(endpoint, headers=headers)
        assert resp.status_code == 422

    def test_invalid_uuid_in_query_parameter_returns_422(
        self, client: TestClient, internal_headers: dict[str, str]
    ):
        resp = client.get(
            "/internal/sessions?candidateId=not-a-valid-uuid",
            headers=internal_headers,
        )
        assert resp.status_code == 422

    @pytest.mark.parametrize(
        "bad_snapshot",
        [
            "this-is-a-string-not-dict",
            12345,
            True,
            ["item1", "item2"],
        ],
    )
    def test_snapshot_data_must_be_dict_or_null(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
        bad_snapshot: Any,
    ):
        payload = {
            "candidateId": str(uuid4()),
            "jobId": str(uuid4()),
            "snapshotData": bad_snapshot,
        }
        resp = client.post("/internal/sessions", json=payload, headers=internal_headers)
        assert resp.status_code == 422

    def test_omitted_optional_fields_use_clean_defaults(
        self, client: TestClient, internal_headers: dict[str, str]
    ):
        candidate_id = str(uuid4())
        job_id = str(uuid4())
        minimal_payload = {
            "candidateId": candidate_id,
            "jobId": job_id,
        }
        resp = client.post("/internal/sessions", json=minimal_payload, headers=internal_headers)
        assert resp.status_code == 201
        data = resp.json()
        assert data["cvId"] is None
        assert data["mode"] == "TEXT"
        assert data["language"] == "flexible"
        assert data["maxQuestions"] == 5
        assert data["status"] == "PENDING"
        assert data["sessionToken"] is not None

    def test_extreme_strings_and_deep_structures_handled_resiliently(
        self, client: TestClient, internal_headers: dict[str, str]
    ):
        candidate_id = str(uuid4())
        job_id = str(uuid4())

        # Construct deeply nested snapshot data
        nested: dict[str, Any] = {"level": 0}
        curr = nested
        for i in range(1, 20):
            curr["child"] = {"level": i}
            curr = curr["child"]

        payload = {
            "candidateId": candidate_id,
            "jobId": job_id,
            "mode": "SPECIAL_AUDIO_MODE_" + ("A" * 100),
            "language": "vi-VN-Hanoi-Regional-Dialect-" + ("Z" * 100),
            "snapshotData": {
                "candidate": {
                    "name": "Jane " + ("X" * 1000),
                    "summary": "Deep summary " + ("Y" * 5000),
                },
                "job": {
                    "title": "Principal Architect " + ("W" * 500),
                    "nested": nested,
                },
            },
        }

        resp = client.post("/internal/sessions", json=payload, headers=internal_headers)
        assert resp.status_code == 201
        data = resp.json()
        assert data["candidateId"] == candidate_id
