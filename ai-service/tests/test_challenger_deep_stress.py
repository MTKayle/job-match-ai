"""Empirical Challenger Adversarial Stress Suite.

Designed to independently stress-test:
1. Malformed, injection, traversal, and case-variant locales (EN, Vi, ' OR 1=1, ../../, <script>, fr, de, empty).
2. Cache switch integrity: exact numeric score preservation and zero stale language leakage.
3. Dual-perspective isolation: Candidate coaching vs Recruiter vetting schema separation.
4. Precedence resolution: body > query > Accept-Language header.
"""

from __future__ import annotations

import uuid
from typing import Any
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.api.internal.matching_router import get_ai_provider, normalize_locale, resolve_request_locale
from app.integrations.providers import AIProvider
from app.ai.match_calculator import (
    CandidateInsightResult,
    RecruiterScreeningResult,
    RiskAnalysis,
    SuggestedInterviewQuestion,
)

INTERNAL_HEADERS = {"X-Internal-Key": "dev-internal-key-change-in-prod"}


class CapturingAIProvider(AIProvider):
    def __init__(self, structured_return: Any = None) -> None:
        self.last_prompt: str = ""
        self.structured_return = structured_return

    async def generate(self, prompt: str, *, metadata: Any = None) -> str:
        self.last_prompt = prompt
        return "Generated match text"

    async def generate_structured(self, prompt: str, schema: Any, *, metadata: Any = None) -> Any:
        self.last_prompt = prompt
        if self.structured_return is not None:
            return self.structured_return
        return schema.model_validate({})

    async def generate_embedding(self, text: str, *, task_type: str | None = None) -> list[float]:
        return [0.05] * 768


# ===========================================================================
# 1. Locale Normalization & Resolution Stress Unit Tests
# ===========================================================================

class TestChallengerLocaleSanitization:
    @pytest.mark.parametrize(
        "raw_locale,expected",
        [
            ("", "vi"),
            ("   ", "vi"),
            ("EN", "en"),
            ("Vi", "vi"),
            ("VI", "vi"),
            ("eN", "en"),
            ("en-US", "en"),
            ("vi-VN", "vi"),
            ("fr", "vi"),
            ("de", "vi"),
            ("../../", "vi"),
            ("..\\..\\", "vi"),
            ("' OR 1=1 --", "vi"),
            ("<script>alert(1)</script>", "vi"),
            ("null", "vi"),
            ("undefined", "vi"),
            ("en-US,en;q=0.9,vi;q=0.8", "en"),
            ("vi-VN,vi;q=0.9,en;q=0.8", "vi"),
            ("fr-FR,fr;q=0.9", "vi"),
            ("*", "vi"),
            ("A" * 500, "vi"),
        ],
    )
    def test_normalize_locale_adversarial_inputs(self, raw_locale: str, expected: str):
        result = normalize_locale(raw_locale)
        assert result == expected, f"Failed for {raw_locale!r}: expected {expected!r}, got {result!r}"

    def test_precedence_resolution(self):
        # Body > Query > Header
        assert resolve_request_locale("en", "vi", "vi") == "en"
        assert resolve_request_locale(None, "en", "vi") == "en"
        assert resolve_request_locale(None, None, "en") == "en"
        assert resolve_request_locale(None, None, None) == "vi"
        # Case insensitive precedence
        assert resolve_request_locale("EN", "vi", "vi") == "en"
        assert resolve_request_locale(None, "VI", "en") == "vi"
        # Attack in body falls back to default
        assert resolve_request_locale("' OR 1=1", None, None) == "vi"


# ===========================================================================
# 2. HTTP Endpoint Stress Testing: Malformed Locales & Case Variations
# ===========================================================================

class TestChallengerEndpointAdversarialLocales:
    @pytest.mark.parametrize(
        "case_variant,expected_locale",
        [
            ("EN", "en"),
            ("Vi", "vi"),
            ("VI", "vi"),
            ("eN", "en"),
        ],
    )
    def test_case_variations_handled_cleanly(self, client: TestClient, case_variant: str, expected_locale: str):
        cid = uuid.uuid4()
        cvid = uuid.uuid4()
        jid = uuid.uuid4()

        b2c_data = CandidateInsightResult(
            match_score=0.88,
            strengths=["Strong engineering"],
            skill_gaps=[],
            cv_customization_tips=[],
            interview_talking_points=[],
        )
        provider = CapturingAIProvider(structured_return=b2c_data)
        app.dependency_overrides[get_ai_provider] = lambda: provider

        try:
            resp = client.post(
                "/internal/matching/deep-match/candidate",
                json={
                    "candidate_id": str(cid),
                    "cv_id": str(cvid),
                    "job_id": str(jid),
                    "locale": case_variant,
                    "force_refresh": True,
                },
                headers=INTERNAL_HEADERS,
            )
            assert resp.status_code == 200
            data = resp.json()
            assert data["locale"] == expected_locale
        finally:
            app.dependency_overrides.pop(get_ai_provider, None)

    @pytest.mark.parametrize(
        "attack_locale",
        [
            "' OR 1=1 --",
            "../../../etc/passwd",
            "<script>alert(1)</script>",
            "de",
            "fr",
            "A" * 400,
        ],
    )
    def test_recruiter_endpoint_attack_locales(self, client: TestClient, attack_locale: str):
        rid = uuid.uuid4()
        appid = uuid.uuid4()
        jid = uuid.uuid4()

        b2b_data = RecruiterScreeningResult(
            hiring_recommendation="HIRE",
            risk_analysis=RiskAnalysis(risk_level="LOW"),
            technical_fit_summary="Fit summary",
            suggested_interview_questions=[],
        )
        provider = CapturingAIProvider(structured_return=b2b_data)
        app.dependency_overrides[get_ai_provider] = lambda: provider

        try:
            resp = client.post(
                "/internal/matching/deep-match/recruiter",
                json={
                    "recruiter_id": str(rid),
                    "application_id": str(appid),
                    "job_id": str(jid),
                    "locale": attack_locale,
                    "force_refresh": True,
                },
                headers={**INTERNAL_HEADERS, "Accept-Language": attack_locale},
            )
            assert resp.status_code == 200
            data = resp.json()
            assert data["locale"] in ("vi", "en")
            assert "DROP" not in provider.last_prompt
        finally:
            app.dependency_overrides.pop(get_ai_provider, None)


# ===========================================================================
# 3. Cache Switch Integrity & Numeric Score Preservation
# ===========================================================================

class TestChallengerCacheSwitchScorePreservation:
    def test_candidate_language_switch_strictly_preserves_score(self, client: TestClient):
        cid = uuid.uuid4()
        cvid = uuid.uuid4()
        jid = uuid.uuid4()

        original_score = 0.8765

        vi_candidate_data = CandidateInsightResult(
            match_score=original_score,
            strengths=["Kỹ năng lập trình Java xuất sắc"],
            skill_gaps=[],
            cv_customization_tips=["Cập nhật các chứng chỉ cloud"],
            interview_talking_points=["Nêu bật các dự án Spring"],
        )
        en_candidate_data = CandidateInsightResult(
            match_score=0.1234,  # Notice: AI returned a different score on re-prompt, BUT cache layer must preserve original_score!
            strengths=["Excellent Java programming skills"],
            skill_gaps=[],
            cv_customization_tips=["Update cloud certifications"],
            interview_talking_points=["Highlight Spring projects"],
        )

        class SwitchingProvider(AIProvider):
            def __init__(self):
                self.last_prompt = ""
            async def generate(self, prompt: str, *, metadata: Any = None) -> str:
                self.last_prompt = prompt
                return ""
            async def generate_structured(self, prompt: str, schema: Any, *, metadata: Any = None) -> Any:
                self.last_prompt = prompt
                if "requirements (english)" in prompt.lower():
                    return en_candidate_data
                return vi_candidate_data
            async def generate_embedding(self, text: str, *, task_type: str | None = None) -> list[float]:
                return [0.05] * 768

        provider = SwitchingProvider()
        app.dependency_overrides[get_ai_provider] = lambda: provider

        try:
            # 1. Initial match in 'vi'
            payload_vi = {"candidate_id": str(cid), "cv_id": str(cvid), "job_id": str(jid), "locale": "vi"}
            r1 = client.post("/internal/matching/deep-match/candidate", json=payload_vi, headers=INTERNAL_HEADERS)
            assert r1.status_code == 200
            d1 = r1.json()
            assert d1["locale"] == "vi"
            assert d1["match_score"] == pytest.approx(original_score, abs=1e-4)
            assert "Kỹ năng lập trình" in d1["strengths"][0]

            # 2. Switch to 'en'
            payload_en = {"candidate_id": str(cid), "cv_id": str(cvid), "job_id": str(jid), "locale": "en"}
            r2 = client.post("/internal/matching/deep-match/candidate", json=payload_en, headers=INTERNAL_HEADERS)
            assert r2.status_code == 200
            d2 = r2.json()
            assert d2["locale"] == "en"
            # MUST preserve the original score, ignoring the drift from the second AI call!
            assert d2["match_score"] == pytest.approx(original_score, abs=1e-4)
            assert "Excellent Java" in d2["strengths"][0]
            assert "Kỹ năng" not in d2["strengths"][0]

            # 3. Subsequent 'en' call must hit cache with preserved score
            r3 = client.post("/internal/matching/deep-match/candidate", json=payload_en, headers=INTERNAL_HEADERS)
            assert r3.status_code == 200
            d3 = r3.json()
            assert d3["cached"] is True
            assert d3["locale"] == "en"
            assert d3["match_score"] == pytest.approx(original_score, abs=1e-4)
            assert "Excellent Java" in d3["strengths"][0]

            # 4. Switch back to 'vi' must hit cache with preserved score
            r4 = client.post("/internal/matching/deep-match/candidate", json=payload_vi, headers=INTERNAL_HEADERS)
            assert r4.status_code == 200
            d4 = r4.json()
            assert d4["cached"] is True
            assert d4["locale"] == "vi"
            assert d4["match_score"] == pytest.approx(original_score, abs=1e-4)
            assert "Kỹ năng lập trình" in d4["strengths"][0]
        finally:
            app.dependency_overrides.pop(get_ai_provider, None)


# ===========================================================================
# 4. Dual-Perspective Strict Schema Isolation
# ===========================================================================

class TestChallengerDualPerspectiveSeparation:
    def test_strict_isolation_candidate_deep_match(self, client: TestClient):
        cid = uuid.uuid4()
        cvid = uuid.uuid4()
        jid = uuid.uuid4()

        b2c_data = CandidateInsightResult(
            match_score=0.91,
            strengths=["Strong problem solver"],
            skill_gaps=[],
            cv_customization_tips=["Add portfolio"],
            interview_talking_points=["Explain system design"],
        )
        provider = CapturingAIProvider(structured_return=b2c_data)
        app.dependency_overrides[get_ai_provider] = lambda: provider

        try:
            resp = client.post(
                "/internal/matching/deep-match/candidate",
                json={"candidate_id": str(cid), "cv_id": str(cvid), "job_id": str(jid)},
                headers=INTERNAL_HEADERS,
            )
            assert resp.status_code == 200
            data = resp.json()

            # Forbidden recruiter keys in candidate coaching response
            forbidden_recruiter_keys = {
                "hiring_recommendation",
                "risk_analysis",
                "red_flags",
                "job_hopping_risk",
                "technical_depth_gaps",
                "technical_fit_summary",
                "suggested_interview_questions",
            }
            leaked = forbidden_recruiter_keys.intersection(data.keys())
            assert not leaked, f"Candidate Deep Match response leaked recruiter data: {leaked}"
        finally:
            app.dependency_overrides.pop(get_ai_provider, None)

    def test_strict_isolation_recruiter_deep_match(self, client: TestClient):
        rid = uuid.uuid4()
        appid = uuid.uuid4()
        jid = uuid.uuid4()

        b2b_data = RecruiterScreeningResult(
            hiring_recommendation="STRONG_HIRE",
            risk_analysis=RiskAnalysis(risk_level="LOW"),
            technical_fit_summary="Outstanding architect.",
            suggested_interview_questions=[],
        )
        provider = CapturingAIProvider(structured_return=b2b_data)
        app.dependency_overrides[get_ai_provider] = lambda: provider

        try:
            resp = client.post(
                "/internal/matching/deep-match/recruiter",
                json={"recruiter_id": str(rid), "application_id": str(appid), "job_id": str(jid)},
                headers=INTERNAL_HEADERS,
            )
            assert resp.status_code == 200
            data = resp.json()

            # Forbidden candidate coaching keys in recruiter response
            forbidden_candidate_keys = {
                "cv_customization_tips",
                "interview_talking_points",
            }
            leaked = forbidden_candidate_keys.intersection(data.keys())
            assert not leaked, f"Recruiter Deep Match response leaked coaching advisory: {leaked}"
        finally:
            app.dependency_overrides.pop(get_ai_provider, None)
