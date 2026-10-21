"""Unit and integration tests for matching_router (P1-1).

Tests cover:
  - Header authentication with X-Internal-Key (403 on missing/invalid)
  - GET  /internal/matching/fast-match (happy path, empty DB, score schemas)
  - POST /internal/matching/deep-match (snake_case, camelCase, LLM fallback, score schemas)
  - GET  /internal/matching/recommendations (limit query, fallback handling, empty list)
"""

from __future__ import annotations

import uuid
from typing import Any
from unittest.mock import AsyncMock

import pytest
from app.ai.match_calculator import DeepMatchResult, FastMatchResult, SectionBreakdown, SkillGap
from app.api.internal.matching_router import get_ai_provider
from app.integrations.providers import AIProvider
from app.main import app
from fastapi.testclient import TestClient

INTERNAL_HEADERS = {"X-Internal-Key": "dev-internal-key-change-in-prod"}


class MockAIProvider(AIProvider):
    """Stub AIProvider for testing matching router."""

    def __init__(self, structured_return: Any = None, should_fail: bool = False) -> None:
        self.structured_return = structured_return
        self.should_fail = should_fail

    async def generate(self, prompt: str, *, metadata: Any = None) -> str:
        if self.should_fail:
            raise RuntimeError("LLM error")
        return "Generated match text"

    async def generate_structured(self, prompt: str, schema: Any, *, metadata: Any = None) -> Any:
        if self.should_fail:
            raise RuntimeError("LLM structured error")
        if self.structured_return is not None:
            return self.structured_return
        return schema.model_validate({})

    async def generate_embedding(self, text: str, *, task_type: str | None = None) -> list[float]:
        return [0.05] * 768


# ---------------------------------------------------------------------------
# Authentication Tests
# ---------------------------------------------------------------------------


class TestInternalAuthentication:
    def test_fast_match_forbidden_without_key(self, client: TestClient):
        cid = uuid.uuid4()
        jid = uuid.uuid4()
        resp = client.get(f"/internal/matching/fast-match?candidate_id={cid}&job_id={jid}")
        assert resp.status_code == 403

    def test_deep_match_forbidden_without_key(self, client: TestClient):
        cid = uuid.uuid4()
        jid = uuid.uuid4()
        resp = client.post(
            "/internal/matching/deep-match",
            json={"candidate_id": str(cid), "job_id": str(jid)},
        )
        assert resp.status_code == 403

    def test_recommendations_forbidden_without_key(self, client: TestClient):
        cid = uuid.uuid4()
        resp = client.get(f"/internal/matching/recommendations?candidate_id={cid}&limit=5")
        assert resp.status_code == 403

    def test_invalid_key_forbidden(self, client: TestClient):
        cid = uuid.uuid4()
        jid = uuid.uuid4()
        headers = {"X-Internal-Key": "wrong-secret-key"}
        resp = client.get(
            f"/internal/matching/fast-match?candidate_id={cid}&job_id={jid}",
            headers=headers,
        )
        assert resp.status_code == 403


# ---------------------------------------------------------------------------
# Fast Match Tests
# ---------------------------------------------------------------------------


class TestFastMatchEndpoint:
    def test_fast_match_missing_params(self, client: TestClient):
        resp = client.get("/internal/matching/fast-match", headers=INTERNAL_HEADERS)
        assert resp.status_code == 422

    def test_fast_match_empty_db_returns_zero_scores(self, client: TestClient):
        cid = uuid.uuid4()
        jid = uuid.uuid4()
        resp = client.get(
            f"/internal/matching/fast-match?candidate_id={cid}&job_id={jid}",
            headers=INTERNAL_HEADERS,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["candidate_id"] == str(cid)
        assert data["job_id"] == str(jid)
        assert data["overall_score"] == 0.0
        assert data["skill_score"] == 0.0
        assert data["experience_score"] == 0.0
        assert data["education_score"] == 0.0

    def test_fast_match_with_custom_provider_override(self, client: TestClient):
        cid = uuid.uuid4()
        jid = uuid.uuid4()
        mock_provider = MockAIProvider()

        app.dependency_overrides[get_ai_provider] = lambda: mock_provider
        try:
            resp = client.get(
                f"/internal/matching/fast-match?candidate_id={cid}&job_id={jid}",
                headers=INTERNAL_HEADERS,
            )
            assert resp.status_code == 200
            data = resp.json()
            assert "overall_score" in data
            assert 0.0 <= data["overall_score"] <= 1.0
        finally:
            app.dependency_overrides.pop(get_ai_provider, None)


# ---------------------------------------------------------------------------
# Deep Match Tests
# ---------------------------------------------------------------------------


class TestDeepMatchEndpoint:
    def test_deep_match_happy_path(self, client: TestClient):
        cid = uuid.uuid4()
        jid = uuid.uuid4()

        mock_deep = DeepMatchResult(
            overall_score=0.88,
            section_breakdown=[
                SectionBreakdown(
                    section="skills",
                    score=0.90,
                    rationale="Strong Java and Spring Boot experience.",
                ),
                SectionBreakdown(
                    section="experience",
                    score=0.85,
                    rationale="4 years of relevant backend work.",
                ),
                SectionBreakdown(
                    section="education",
                    score=0.80,
                    rationale="Degree in Computer Science.",
                ),
            ],
            skill_gaps=[
                SkillGap(skill="Kubernetes", is_required=False, suggestion="Learn basic pods and deployments")
            ],
            candidate_explanation="Excellent match with solid backend architecture experience.",
            recruiter_summary="Highly qualified senior engineer for the backend role.",
        )
        mock_provider = MockAIProvider(structured_return=mock_deep)

        app.dependency_overrides[get_ai_provider] = lambda: mock_provider
        try:
            payload = {"candidate_id": str(cid), "job_id": str(jid)}
            resp = client.post(
                "/internal/matching/deep-match",
                json=payload,
                headers=INTERNAL_HEADERS,
            )
            assert resp.status_code == 200
            data = resp.json()
            assert data["candidate_id"] == str(cid)
            assert data["job_id"] == str(jid)
            assert data["overall_score"] == 0.88
            assert data["skill_score"] == 0.90
            assert data["experience_score"] == 0.85
            assert data["education_score"] == 0.80
            assert "Kubernetes" in data["skill_gap"]
            assert len(data["strengths"]) >= 1
            assert "Excellent match" in data["explanation"]
        finally:
            app.dependency_overrides.pop(get_ai_provider, None)

    def test_deep_match_camelcase_payload_accepted(self, client: TestClient):
        cid = uuid.uuid4()
        jid = uuid.uuid4()
        mock_provider = MockAIProvider()

        app.dependency_overrides[get_ai_provider] = lambda: mock_provider
        try:
            payload = {"candidateId": str(cid), "jobId": str(jid)}
            resp = client.post(
                "/internal/matching/deep-match",
                json=payload,
                headers=INTERNAL_HEADERS,
            )
            assert resp.status_code == 200
            data = resp.json()
            assert data["candidate_id"] == str(cid)
            assert data["job_id"] == str(jid)
        finally:
            app.dependency_overrides.pop(get_ai_provider, None)

    def test_deep_match_llm_failure_falls_back_gracefully(self, client: TestClient):
        cid = uuid.uuid4()
        jid = uuid.uuid4()
        mock_provider = MockAIProvider(should_fail=True)

        app.dependency_overrides[get_ai_provider] = lambda: mock_provider
        try:
            payload = {"candidate_id": str(cid), "job_id": str(jid)}
            resp = client.post(
                "/internal/matching/deep-match",
                json=payload,
                headers=INTERNAL_HEADERS,
            )
            assert resp.status_code == 200
            data = resp.json()
            assert data["candidate_id"] == str(cid)
            assert "explanation" in data
            assert isinstance(data["skill_gap"], list)
        finally:
            app.dependency_overrides.pop(get_ai_provider, None)


# ---------------------------------------------------------------------------
# Recommendations Tests
# ---------------------------------------------------------------------------


class TestRecommendationsEndpoint:
    def test_recommendations_empty_db_returns_empty_list(self, client: TestClient):
        cid = uuid.uuid4()
        resp = client.get(
            f"/internal/matching/recommendations?candidate_id={cid}&limit=5",
            headers=INTERNAL_HEADERS,
        )
        assert resp.status_code == 200
        assert resp.json() == []

    def test_recommendations_limit_validation(self, client: TestClient):
        cid = uuid.uuid4()
        # limit < 1
        resp = client.get(
            f"/internal/matching/recommendations?candidate_id={cid}&limit=0",
            headers=INTERNAL_HEADERS,
        )
        assert resp.status_code == 422

        # limit > 50
        resp2 = client.get(
            f"/internal/matching/recommendations?candidate_id={cid}&limit=100",
            headers=INTERNAL_HEADERS,
        )
        assert resp2.status_code == 422

    def test_recommendations_default_limit(self, client: TestClient):
        cid = uuid.uuid4()
        resp = client.get(
            f"/internal/matching/recommendations?candidate_id={cid}",
            headers=INTERNAL_HEADERS,
        )
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)
