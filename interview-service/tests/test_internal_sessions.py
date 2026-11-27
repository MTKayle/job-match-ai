"""Unit and integration tests for internal session management REST APIs."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
from uuid import uuid4

import pytest
from app.api.adapter import (
    adapt_snapshot_data,
    extract_candidate_name,
    extract_job_title,
    extract_required_skills,
)
from app.db.models import InterviewSession
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession


class TestInternalSessionAuthentication:
    """Verify security constraints and X-Internal-Key validation on /internal endpoints."""

    def test_create_session_missing_internal_key(self, client: TestClient):
        payload = {
            "candidateId": str(uuid4()),
            "jobId": str(uuid4()),
        }
        resp = client.post("/internal/sessions", json=payload)
        assert resp.status_code == 403
        assert "Forbidden" in resp.json()["detail"]

    def test_create_session_invalid_internal_key(self, client: TestClient):
        payload = {
            "candidateId": str(uuid4()),
            "jobId": str(uuid4()),
        }
        resp = client.post(
            "/internal/sessions",
            json=payload,
            headers={"X-Internal-Key": "wrong-secret-key"},
        )
        assert resp.status_code == 403
        assert "Forbidden" in resp.json()["detail"]

    def test_get_session_missing_internal_key(self, client: TestClient):
        resp = client.get(f"/internal/sessions/{uuid4()}")
        assert resp.status_code == 403

    def test_get_candidate_sessions_missing_internal_key(self, client: TestClient):
        resp = client.get(f"/internal/candidates/{uuid4()}/sessions")
        assert resp.status_code == 403

    def test_get_session_report_missing_internal_key(self, client: TestClient):
        resp = client.get(f"/internal/sessions/{uuid4()}/report")
        assert resp.status_code == 403


class TestCreateInternalSession:
    """Verify POST /internal/sessions behavior, token TTL, conflict handling, and serialization."""

    def test_create_session_success_camel_case(
        self, client: TestClient, internal_headers: dict[str, str]
    ):
        candidate_id = str(uuid4())
        job_id = str(uuid4())
        cv_id = str(uuid4())
        snapshot = {
            "candidate": {"name": "Alice Smith", "skills": ["Python", "FastAPI"]},
            "job": {
                "title": "Senior Python Engineer",
                "requirements": [{"name": "Python", "isRequired": True}],
            },
        }

        payload = {
            "candidateId": candidate_id,
            "jobId": job_id,
            "cvId": cv_id,
            "mode": "TEXT",
            "language": "en",
            "maxQuestions": 5,
            "snapshotData": snapshot,
        }

        resp = client.post("/internal/sessions", json=payload, headers=internal_headers)
        assert resp.status_code == 201

        data = resp.json()
        assert data["candidateId"] == candidate_id
        assert data["jobId"] == job_id
        assert data["cvId"] == cv_id
        assert data["status"] == "PENDING"
        assert data["mode"] == "TEXT"
        assert data["language"] == "en"
        assert data["maxQuestions"] == 5
        assert data["sessionToken"] is not None
        assert len(data["sessionToken"]) > 20
        assert data["tokenExpiresAt"] is not None
        assert data["createdAt"] is not None
        assert data["updatedAt"] is not None

        # Verify 1-hour TTL on token
        expires_at = datetime.fromisoformat(data["tokenExpiresAt"])
        created_at = datetime.fromisoformat(data["createdAt"])
        delta = expires_at - created_at
        assert 3500 <= delta.total_seconds() <= 3700

    def test_create_session_success_snake_case(
        self, client: TestClient, internal_headers: dict[str, str]
    ):
        candidate_id = str(uuid4())
        job_id = str(uuid4())

        payload = {
            "candidate_id": candidate_id,
            "job_id": job_id,
            "mode": "VOICE",
            "language": "vi",
            "max_questions": 7,
        }

        resp = client.post("/internal/sessions", json=payload, headers=internal_headers)
        assert resp.status_code == 201
        data = resp.json()
        # Verify response is in camelCase even when input was snake_case
        assert data["candidateId"] == candidate_id
        assert data["jobId"] == job_id
        assert data["mode"] == "VOICE"
        assert data["language"] == "vi"
        assert data["maxQuestions"] == 7
        assert data["status"] == "PENDING"

    def test_create_session_conflict_when_pending(
        self, client: TestClient, internal_headers: dict[str, str]
    ):
        candidate_id = str(uuid4())
        job_id = str(uuid4())

        payload = {
            "candidateId": candidate_id,
            "jobId": job_id,
        }

        # First session creation -> 201
        r1 = client.post("/internal/sessions", json=payload, headers=internal_headers)
        assert r1.status_code == 201

        # Second session creation for same candidate and job -> 409 Conflict
        r2 = client.post("/internal/sessions", json=payload, headers=internal_headers)
        assert r2.status_code == 409
        assert (
            "active or pending interview session already exists" in r2.json()["detail"]
        )

    @pytest.mark.asyncio
    async def test_create_session_conflict_when_active(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
        db_session: AsyncSession,
    ):
        cand_id = uuid4()
        job_id = uuid4()

        # Seed an ACTIVE session in database
        active_sess = InterviewSession(
            candidate_id=cand_id,
            job_id=job_id,
            status="ACTIVE",
            mode="TEXT",
            language="flexible",
            max_questions=5,
        )
        db_session.add(active_sess)
        await db_session.commit()

        payload = {
            "candidateId": str(cand_id),
            "jobId": str(job_id),
        }
        resp = client.post("/internal/sessions", json=payload, headers=internal_headers)
        assert resp.status_code == 409

    @pytest.mark.asyncio
    async def test_create_session_allowed_when_previous_completed(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
        db_session: AsyncSession,
    ):
        cand_id = uuid4()
        job_id = uuid4()

        # Seed a COMPLETED session
        completed_sess = InterviewSession(
            candidate_id=cand_id,
            job_id=job_id,
            status="COMPLETED",
            mode="TEXT",
            language="flexible",
            max_questions=5,
        )
        db_session.add(completed_sess)
        await db_session.commit()

        # Creating a new session should now succeed
        payload = {
            "candidateId": str(cand_id),
            "jobId": str(job_id),
        }
        resp = client.post("/internal/sessions", json=payload, headers=internal_headers)
        assert resp.status_code == 201
        assert resp.json()["status"] == "PENDING"


class TestQueryInternalSessions:
    """Verify GET /internal/sessions endpoints, sessionToken masking, and dual routing."""

    def test_get_session_by_id(
        self, client: TestClient, internal_headers: dict[str, str]
    ):
        # Create session
        candidate_id = str(uuid4())
        job_id = str(uuid4())
        create_resp = client.post(
            "/internal/sessions",
            json={"candidateId": candidate_id, "jobId": job_id},
            headers=internal_headers,
        )
        assert create_resp.status_code == 201
        session_id = create_resp.json()["id"]

        # Fetch session
        get_resp = client.get(
            f"/internal/sessions/{session_id}", headers=internal_headers
        )
        assert get_resp.status_code == 200
        data = get_resp.json()
        assert data["id"] == session_id
        assert data["candidateId"] == candidate_id
        assert data["jobId"] == job_id
        # Java Core contract: sessionToken must be null in subsequent GET calls
        assert data["sessionToken"] is None

    def test_get_nonexistent_session_404(
        self, client: TestClient, internal_headers: dict[str, str]
    ):
        resp = client.get(f"/internal/sessions/{uuid4()}", headers=internal_headers)
        assert resp.status_code == 404

    def test_dual_routing_candidate_sessions(
        self, client: TestClient, internal_headers: dict[str, str]
    ):
        cand1 = str(uuid4())
        cand2 = str(uuid4())

        # Create 2 sessions for cand1 and 1 for cand2
        client.post(
            "/internal/sessions",
            json={"candidateId": cand1, "jobId": str(uuid4())},
            headers=internal_headers,
        )
        client.post(
            "/internal/sessions",
            json={"candidateId": cand1, "jobId": str(uuid4())},
            headers=internal_headers,
        )
        client.post(
            "/internal/sessions",
            json={"candidateId": cand2, "jobId": str(uuid4())},
            headers=internal_headers,
        )

        # Route A: GET /internal/candidates/{candidateId}/sessions
        resp_a = client.get(
            f"/internal/candidates/{cand1}/sessions", headers=internal_headers
        )
        assert resp_a.status_code == 200
        list_a = resp_a.json()
        assert len(list_a) == 2
        for s in list_a:
            assert s["candidateId"] == cand1
            assert s["sessionToken"] is None

        # Route B: GET /internal/sessions?candidateId={candidateId}
        resp_b = client.get(
            f"/internal/sessions?candidateId={cand1}", headers=internal_headers
        )
        assert resp_b.status_code == 200
        list_b = resp_b.json()
        assert len(list_b) == 2
        for s in list_b:
            assert s["candidateId"] == cand1
            assert s["sessionToken"] is None

        # Query candidate with no sessions -> empty list
        resp_empty = client.get(
            f"/internal/candidates/{uuid4()}/sessions", headers=internal_headers
        )
        assert resp_empty.status_code == 200
        assert resp_empty.json() == []

    def test_list_all_sessions(
        self, client: TestClient, internal_headers: dict[str, str]
    ):
        client.post(
            "/internal/sessions",
            json={"candidateId": str(uuid4()), "jobId": str(uuid4())},
            headers=internal_headers,
        )
        resp = client.get("/internal/sessions", headers=internal_headers)
        assert resp.status_code == 200
        assert len(resp.json()) >= 1
        assert int(resp.headers["X-Total-Count"]) >= 1

    def test_list_candidate_sessions_pagination_and_total_count_header(
        self, client: TestClient, internal_headers: dict[str, str]
    ):
        cand_id = str(uuid4())
        created_ids = []
        for _ in range(5):
            r = client.post(
                "/internal/sessions",
                json={"candidateId": cand_id, "jobId": str(uuid4())},
                headers=internal_headers,
            )
            assert r.status_code == 201
            created_ids.append(r.json()["id"])

        # Query route with page/size
        resp_p0 = client.get(
            f"/internal/sessions?candidateId={cand_id}&page=0&size=2",
            headers=internal_headers,
        )
        assert resp_p0.status_code == 200
        assert resp_p0.headers["X-Total-Count"] == "5"
        assert len(resp_p0.json()) == 2

        resp_p2 = client.get(
            f"/internal/sessions?candidateId={cand_id}&page=2&size=2",
            headers=internal_headers,
        )
        assert resp_p2.status_code == 200
        assert resp_p2.headers["X-Total-Count"] == "5"
        assert len(resp_p2.json()) == 1

        # Path route with page/size
        resp_path = client.get(
            f"/internal/candidates/{cand_id}/sessions?page=1&size=2",
            headers=internal_headers,
        )
        assert resp_path.status_code == 200
        assert resp_path.headers["X-Total-Count"] == "5"
        assert len(resp_path.json()) == 2

        # No overlap between pages 0, 1, 2
        ids_p0 = {s["id"] for s in resp_p0.json()}
        ids_p1 = {s["id"] for s in resp_path.json()}
        ids_p2 = {s["id"] for s in resp_p2.json()}
        assert len(ids_p0 | ids_p1 | ids_p2) == 5
        assert (ids_p0 | ids_p1 | ids_p2) == set(created_ids)


class TestInternalSessionReport:
    """Verify GET /internal/sessions/{sessionId}/report and jobTitle resolution."""

    @pytest.mark.asyncio
    async def test_get_report_success(
        self,
        client: TestClient,
        internal_headers: dict[str, str],
        db_session: AsyncSession,
    ):
        cand_id = uuid4()
        job_id = uuid4()
        snapshot = {
            "candidate": {"name": "Bob Builder"},
            "job": {
                "title": "Principal Architect",
                "requirements": [{"name": "System Design", "isRequired": True}],
            },
        }
        report_data = {
            "overallScore": 0.88,
            "strengths": ["Strong architectural insight"],
            "weaknesses": ["Needs deeper cloud cost optimization knowledge"],
        }

        # Seed completed session with report
        sess = InterviewSession(
            candidate_id=cand_id,
            job_id=job_id,
            status="COMPLETED",
            mode="TEXT",
            language="en",
            max_questions=5,
            snapshot_data=snapshot,
            overall_score=Decimal("0.8800"),
            final_report=report_data,
            completed_at=datetime.now(UTC),
        )
        db_session.add(sess)
        await db_session.commit()
        await db_session.refresh(sess)

        resp = client.get(
            f"/internal/sessions/{sess.id}/report", headers=internal_headers
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["sessionId"] == str(sess.id)
        assert data["candidateId"] == str(cand_id)
        assert data["jobId"] == str(job_id)
        assert data["jobTitle"] == "Principal Architect"
        assert data["status"] == "COMPLETED"
        assert float(data["overallScore"]) == 0.88
        assert data["finalReport"]["overallScore"] == 0.88

    def test_get_report_not_generated_404(
        self, client: TestClient, internal_headers: dict[str, str]
    ):
        # Create session without report
        create_resp = client.post(
            "/internal/sessions",
            json={"candidateId": str(uuid4()), "jobId": str(uuid4())},
            headers=internal_headers,
        )
        session_id = create_resp.json()["id"]

        resp = client.get(
            f"/internal/sessions/{session_id}/report", headers=internal_headers
        )
        assert resp.status_code == 404
        assert "not found" in resp.json()["detail"].lower()

    def test_get_report_nonexistent_session_404(
        self, client: TestClient, internal_headers: dict[str, str]
    ):
        resp = client.get(
            f"/internal/sessions/{uuid4()}/report", headers=internal_headers
        )
        assert resp.status_code == 404


class TestSnapshotDataAdapter:
    """Verify helper adapter extracting candidate_name, job_title, and required_skills."""

    def test_extract_from_nested_java_core_snapshot(self):
        snapshot = {
            "candidate": {
                "id": str(uuid4()),
                "name": "Jane Doe",
                "summary": "Full Stack Dev",
                "skills": ["Python", "React", {"name": "Docker"}],
                "certificates": ["AWS Developer"],
                "experiences": [{"title": "Dev", "company": "Acme Corp"}],
            },
            "job": {
                "id": str(uuid4()),
                "title": "Lead Software Engineer",
                "company": "TechNova",
                "description": "Lead high performance distributed systems",
                "requirements": [
                    {"name": "Python", "isRequired": True},
                    {"name": "Kubernetes", "isRequired": True},
                    {"name": "GraphQL", "isRequired": False},
                ],
            },
        }

        assert extract_candidate_name(snapshot) == "Jane Doe"
        assert extract_job_title(snapshot) == "Lead Software Engineer"
        req_skills = extract_required_skills(snapshot)
        assert "Python" in req_skills
        assert "Kubernetes" in req_skills
        assert "GraphQL" not in req_skills  # isRequired: False

        adapted = adapt_snapshot_data(snapshot)
        cv = adapted["cv_context"]
        jd = adapted["jd_context"]

        assert cv["candidate_name"] == "Jane Doe"
        assert cv["summary"] == "Full Stack Dev"
        assert "Python" in cv["skills"]
        assert "Docker" in cv["skills"]
        assert "AWS Developer" in cv["certifications"]

        assert jd["job_title"] == "Lead Software Engineer"
        assert jd["company_name"] == "TechNova"
        assert "Python" in jd["required_skills"]
        assert "Kubernetes" in jd["required_skills"]
        assert "GraphQL" in jd["preferred_skills"]

    def test_extract_from_flat_dictionary(self):
        flat_data = {
            "candidate_name": "John Wick",
            "job_title": "Security Specialist",
            "required_skills": ["Python", "Rust"],
        }
        assert extract_candidate_name(flat_data) == "John Wick"
        assert extract_job_title(flat_data) == "Security Specialist"
        assert extract_required_skills(flat_data) == ["Python", "Rust"]

    def test_extract_empty_or_none(self):
        assert extract_candidate_name(None) == ""
        assert extract_job_title(None) == ""
        assert extract_required_skills(None) == []

        adapted = adapt_snapshot_data(None)
        assert adapted["cv_context"]["candidate_name"] == ""
        assert adapted["jd_context"]["job_title"] == ""
        assert adapted["jd_context"]["required_skills"] == []

    def test_adapt_snapshot_data_without_cv(self):
        """Verify Pure JD Practice without CV clears cv_context skills and keeps candidate profile separate."""
        from app.ai.prompt_composer import build_live_system_instruction

        snapshot = {
            "hasCv": False,
            "withoutCv": True,
            "cv": None,
            "candidate": {
                "name": "Lương Minh Tân",
                "skills": ["Java", "Spring Boot", "Docker", "PostgreSQL"],
                "headline": "Backend Developer",
            },
            "job": {
                "title": "Intern Business Analyst",
                "level": "FRESHER",
                "requirements": [{"name": "Agile", "isRequired": True}],
            },
        }

        adapted = adapt_snapshot_data(snapshot)
        assert adapted["has_cv"] is False
        assert adapted["cv_context"]["candidate_name"] == "Lương Minh Tân"
        assert adapted["cv_context"]["skills"] == []
        assert adapted["cv_context"]["experiences"] == []
        assert adapted["cv_context"]["summary"] == ""

        # Candidate platform profile is preserved separately
        assert adapted["candidate_context"]["skills"] == ["Java", "Spring Boot", "Docker", "PostgreSQL"]

        # Verify live prompt instruction contains Pure JD practice rules and no CV verification
        instruction = build_live_system_instruction(snapshot, has_cv=False, language="vi")
        assert "Pure JD Practice" in instruction
        assert "Do NOT assume or ask about any CV" in instruction
        assert "Intern Business Analyst" in instruction

    def test_adapt_snapshot_data_with_cv_isolates_cv_metadata(self):
        """Verify With-CV practice extracts CV metadata skills/filename while preserving candidate profile."""
        from app.ai.prompt_composer import build_live_system_instruction

        snapshot = {
            "hasCv": True,
            "cvId": str(uuid4()),
            "cv": {
                "originalFilename": "CV_Luong_Minh_Tan_BA.pdf",
                "skills": ["BRD", "SRS", "Agile", "Scrum"],
                "summary": "Aspiring Business Analyst",
                "projects": [{"name": "E-Commerce BA", "role": "BA Lead"}],
            },
            "candidate": {
                "name": "Lương Minh Tân",
                "skills": ["Java", "Spring Boot"],  # Profile general skills
            },
            "job": {
                "title": "Intern Business Analyst",
                "level": "FRESHER",
            },
        }

        adapted = adapt_snapshot_data(snapshot)
        assert adapted["has_cv"] is True
        assert adapted["cv_context"]["candidate_name"] == "Lương Minh Tân"
        assert adapted["cv_context"]["filename"] == "CV_Luong_Minh_Tan_BA.pdf"
        assert adapted["cv_context"]["skills"] == ["BRD", "SRS", "Agile", "Scrum"]
        assert adapted["cv_context"]["summary"] == "Aspiring Business Analyst"
        assert adapted["candidate_context"]["skills"] == ["Java", "Spring Boot"]

        instruction = build_live_system_instruction(snapshot, has_cv=True, language="vi")
        assert "CV_Luong_Minh_Tan_BA.pdf" in instruction
        assert "BRD" in instruction
        assert "STAGE 1 INSTRUCTION" in instruction

    def test_adapt_standardized_snapshot_without_candidate_block(self):
        """Standardized snapshot without redundant candidate block extracts all CV, project, and experience details cleanly."""
        snapshot = {
            "hasCv": True,
            "cvId": str(uuid4()),
            "candidate_name": "Lương Minh Tân",
            "cv": {
                "id": str(uuid4()),
                "originalFilename": "CV_LuongMinhTan.pdf",
                "candidate_name": "Lương Minh Tân",
                "email": "tan@example.com",
                "phone": "0776583827",
                "summary": "Detail-oriented Backend Developer with microservices expertise.",
                "skills": ["Java", "Spring Boot", "RabbitMQ", "PostgreSQL", "Docker"],
                "programming_languages": ["Java", "Python"],
                "projects": [
                    {
                        "name": "Story Reading Platform",
                        "role": "Backend Lead",
                        "description": "Designed microservices-based story reading platform handling authentication, payments, notifications, and automated ingestion using RabbitMQ and distributed locking.",
                        "technologies": ["Java", "Spring Boot", "RabbitMQ", "PostgreSQL"],
                        "url": "https://github.com/example/story-reading",
                    }
                ],
                "experiences": [
                    {
                        "company": "Tech Corp",
                        "title": "Backend Intern",
                        "start_date": "2023-01",
                        "end_date": "2023-06",
                        "description": "Developed high-concurrency payment APIs and optimized database indexes, reducing P99 latency by 35%.",
                        "skills_used": ["Java", "Spring Boot", "PostgreSQL"],
                    }
                ],
                "educations": [
                    {"institution": "Ton Duc Thang University", "degree": "Bachelor", "field": "Software Engineering"}
                ],
                "certifications": ["AWS Certified Cloud Practitioner"],
            },
            "job": {
                "id": str(uuid4()),
                "title": "Intern Backend Developer",
                "company_name": "Tech Innovations",
                "description": "Develop and maintain core banking and payment microservices.",
                "requirements": [
                    {"name": "Java", "category": "TECHNICAL", "minimumYears": 1, "isRequired": True},
                    {"name": "Spring Boot", "category": "TECHNICAL", "minimumYears": 1, "isRequired": True},
                ],
            },
        }

        # 1. Candidate name extracted correctly without candidate block
        cand_name = extract_candidate_name(snapshot)
        assert cand_name == "Lương Minh Tân"

        # 2. Adapted data extracts clean cv context
        adapted = adapt_snapshot_data(snapshot)
        assert adapted["has_cv"] is True
        assert adapted["cv_context"]["candidate_name"] == "Lương Minh Tân"
        assert adapted["cv_context"]["filename"] == "CV_LuongMinhTan.pdf"
        assert adapted["cv_context"]["skills"] == ["Java", "Spring Boot", "RabbitMQ", "PostgreSQL", "Docker"]
        assert "microservices expertise" in adapted["cv_context"]["summary"]

        # 3. Rich project details preserved without truncation
        assert len(adapted["cv_context"]["projects"]) == 1
        proj = adapted["cv_context"]["projects"][0]
        assert proj["name"] == "Story Reading Platform"
        assert proj["role"] == "Backend Lead"
        assert "distributed locking" in proj["description"]
        assert "RabbitMQ" in proj["technologies"]

        # 4. Rich experience details preserved without truncation
        assert len(adapted["cv_context"]["experiences"]) == 1
        exp = adapted["cv_context"]["experiences"][0]
        assert exp["company"] == "Tech Corp"
        assert exp["title"] == "Backend Intern"
        assert "reducing P99 latency by 35%" in exp["description"]
        assert "PostgreSQL" in exp["skills_used"]

        # 5. Job details
        assert adapted["jd_context"]["job_title"] == "Intern Backend Developer"
        assert adapted["jd_context"]["company_name"] == "Tech Innovations"
        assert "Java" in adapted["jd_context"]["required_skills"]


class TestIntegrityErrorClassification:
    """Ensure non-unique DB constraint violations are not masked as 409 duplicate-session conflicts."""

    def test_create_session_with_null_max_questions_succeeds(
        self, client: TestClient, internal_headers: dict[str, str]
    ):
        resp = client.post(
            "/internal/sessions",
            json={
                "candidateId": str(uuid4()),
                "jobId": str(uuid4()),
                "mode": "VOICE",
                "language": "vi",
                "maxQuestions": None,
                "voiceProvider": "LIVE_S2S",
            },
            headers=internal_headers,
        )
        assert resp.status_code == 201
        assert resp.json()["maxQuestions"] is None

    def test_non_unique_integrity_error_returns_500_not_misleading_409(
        self, client: TestClient, internal_headers: dict[str, str], monkeypatch: pytest.MonkeyPatch
    ):
        from sqlalchemy.exc import IntegrityError as SAIntegrityError
        from sqlalchemy.ext.asyncio import AsyncSession

        async def _fake_commit(self):
            raise SAIntegrityError(
                "INSERT INTO interview_sessions ...",
                {},
                Exception('null value in column "max_questions" violates not-null constraint'),
            )

        monkeypatch.setattr(AsyncSession, "commit", _fake_commit)
        resp = client.post(
            "/internal/sessions",
            json={"candidateId": str(uuid4()), "jobId": str(uuid4())},
            headers=internal_headers,
        )
        assert resp.status_code == 500
        assert "Database constraint error" in resp.json()["detail"]
