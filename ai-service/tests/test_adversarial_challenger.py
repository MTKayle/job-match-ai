"""Adversarial Stress Testing Suite - Challenger 2.

Tests:
1. Malformed and unsupported locales (locale="fr", locale="; DROP TABLE;", locale="../../../etc/passwd", locale="", Accept-Language: *)
2. Bilingual CV and JD inputs (Vietnamese summary + English experience against English JD)
3. Dual-perspective privacy isolation (Candidate coaching vs Recruiter screening data leakage)
4. Multilingual persistence & cache keying across language switch
"""

from __future__ import annotations

import uuid
from typing import Any
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.api.internal.matching_router import get_ai_provider
from app.integrations.providers import AIProvider
from app.ai.cv_extractor import CVExtractedData, WorkExperience
from app.ai.jd_extractor import JDExtractedData, SkillRequirement
from app.ai.match_calculator import (
    CandidateInsightResult,
    RecruiterScreeningResult,
    RiskAnalysis,
    SuggestedInterviewQuestion,
    _build_candidate_insight_prompt,
    _build_recruiter_screening_prompt,
)

INTERNAL_HEADERS = {"X-Internal-Key": "dev-internal-key-change-in-prod"}


class CapturingAIProvider(AIProvider):
    """Mock AI Provider that captures the prompt passed to it."""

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
# 1. Malformed & Unsupported Locales Stress Testing
# ===========================================================================

class TestMalformedAndUnsupportedLocales:
    @pytest.mark.parametrize(
        "malicious_locale",
        [
            "fr",
            "; DROP TABLE candidate_job_insights; --",
            "../../../etc/passwd",
            "..\\..\\..\\windows\\system32\\calc.exe",
            "",
            "   ",
            "en-US,en;q=0.9,vi;q=0.8",
            "<script>alert(1)</script>",
            "A" * 1000,
        ],
    )
    def test_candidate_endpoint_with_malformed_locale_payload(
        self, client: TestClient, malicious_locale: str
    ):
        """Test sending malformed/malicious locale in JSON body and query string."""
        cid = uuid.uuid4()
        cvid = uuid.uuid4()
        jid = uuid.uuid4()

        b2c_data = CandidateInsightResult(
            match_score=0.85,
            strengths=["Strong engineering background"],
            skill_gaps=[],
            cv_customization_tips=[],
            interview_talking_points=[],
        )
        provider = CapturingAIProvider(structured_return=b2c_data)
        app.dependency_overrides[get_ai_provider] = lambda: provider

        try:
            # Test payload with malformed locale
            payload = {
                "candidate_id": str(cid),
                "cv_id": str(cvid),
                "job_id": str(jid),
                "locale": malicious_locale,
                "force_refresh": True,
            }
            resp = client.post(
                f"/internal/matching/deep-match/candidate?locale={malicious_locale}",
                json=payload,
                headers={**INTERNAL_HEADERS, "Accept-Language": malicious_locale},
            )

            # System must NOT return 500 Internal Server Error
            assert resp.status_code != 500, f"500 Internal Server Error on locale={malicious_locale!r}"
            assert resp.status_code in (200, 400, 422), f"Unexpected status {resp.status_code}"

            if resp.status_code == 200:
                data = resp.json()
                # Verify prompt does not inject unescaped SQL or break prompt
                assert "DROP TABLE" not in provider.last_prompt
                assert data["locale"] in ("vi", "en")
        finally:
            app.dependency_overrides.pop(get_ai_provider, None)


# ===========================================================================
# 2. Bilingual CV & JD Prompt Analysis
# ===========================================================================

class TestBilingualPromptResilience:
    def test_prompt_contains_locale_instruction(self):
        """Test whether prompt builder enforces the requested language and preserves technical terms."""
        cv_data = CVExtractedData(
            full_name="Nguyễn Văn A",
            professional_summary="Kỹ sư phần mềm 3 năm kinh nghiệm xây dựng ứng dụng với Spring Boot và React.",
            skills=["Spring Boot", "React", "Docker", "Next.js", "PostgreSQL"],
            experiences=[
                WorkExperience(
                    title="Senior Backend Engineer",
                    company="VNG",
                    start_date="2023",
                    end_date="2026",
                    description="Designed microservices architecture using Spring Boot and Kafka."
                )
            ],
            raw_text="Kỹ sư phần mềm với kinh nghiệm Spring Boot...",
        )
        jd_data = JDExtractedData(
            job_title="Senior Fullstack Developer",
            role_summary="Looking for a Senior Fullstack Developer proficient in React and Spring Boot.",
            required_skills=[
                SkillRequirement(skill_name="React", minimum_years=3.0, is_required=True),
                SkillRequirement(skill_name="Spring Boot", minimum_years=3.0, is_required=True),
            ],
            responsibilities="Develop scalable web platforms with Next.js and containerize services with Docker.",
            raw_text="Fullstack Developer requirements...",
        )

        # 1. Test Vietnamese prompt directives and technical preservation
        cand_vi_prompt = _build_candidate_insight_prompt(cv_data, jd_data, locale="vi")
        rec_vi_prompt = _build_recruiter_screening_prompt(cv_data, jd_data, locale="vi")

        assert "tiếng việt" in cand_vi_prompt.lower() or "vietnamese" in cand_vi_prompt.lower()
        assert "tiếng việt" in rec_vi_prompt.lower() or "vietnamese" in rec_vi_prompt.lower()
        assert "STRICT TECHNICAL TERM PRESERVATION" in cand_vi_prompt
        assert "STRICT TECHNICAL TERM PRESERVATION" in rec_vi_prompt

        for term in ("Spring Boot", "React", "Docker", "Next.js", "PostgreSQL"):
            assert term in cand_vi_prompt
            assert term in rec_vi_prompt

        # 2. Test English prompt directives and technical preservation
        cand_en_prompt = _build_candidate_insight_prompt(cv_data, jd_data, locale="en")
        rec_en_prompt = _build_recruiter_screening_prompt(cv_data, jd_data, locale="en")

        assert "english" in cand_en_prompt.lower()
        assert "english" in rec_en_prompt.lower()
        assert "STRICT TECHNICAL TERM PRESERVATION" in cand_en_prompt
        assert "STRICT TECHNICAL TERM PRESERVATION" in rec_en_prompt

        for term in ("Spring Boot", "React", "Docker", "Next.js", "PostgreSQL"):
            assert term in cand_en_prompt
            assert term in rec_en_prompt


# ===========================================================================
# 3. Dual-Perspective Privacy Isolation
# ===========================================================================

class TestDualPerspectivePrivacyIsolation:
    def test_candidate_endpoint_does_not_contain_recruiter_fields(self, client: TestClient):
        """Verify that Candidate Deep Match schema never leaks recruiter-only fields."""
        cid = uuid.uuid4()
        cvid = uuid.uuid4()
        jid = uuid.uuid4()

        b2c_data = CandidateInsightResult(
            match_score=0.82,
            strengths=["Excellent technical fundamentals"],
            skill_gaps=["Kubernetes"],
            cv_customization_tips=["Highlight cloud experience"],
            interview_talking_points=["Explain container orchestration"],
        )
        provider = CapturingAIProvider(structured_return=b2c_data)
        app.dependency_overrides[get_ai_provider] = lambda: provider

        try:
            resp = client.post(
                "/internal/matching/deep-match/candidate",
                json={"candidate_id": str(cid), "cv_id": str(cvid), "job_id": str(jid), "force_refresh": True},
                headers=INTERNAL_HEADERS,
            )
            assert resp.status_code == 200
            data = resp.json()

            # Strictly verify NO recruiter fields leak
            assert "hiring_recommendation" not in data
            assert "risk_analysis" not in data
            assert "red_flags" not in data
            assert "job_hopping_risk" not in data
            assert "technical_depth_gaps" not in data
            assert "technical_fit_summary" not in data
        finally:
            app.dependency_overrides.pop(get_ai_provider, None)

    def test_recruiter_endpoint_does_not_leak_coaching_advisory(self, client: TestClient):
        """Verify that Recruiter Deep Match evaluates objectively with bar-raiser criteria."""
        rid = uuid.uuid4()
        appid = uuid.uuid4()
        jid = uuid.uuid4()

        b2b_data = RecruiterScreeningResult(
            hiring_recommendation="HIRE",
            risk_analysis=RiskAnalysis(
                risk_level="LOW",
                red_flags=[],
                technical_depth_gaps=[],
                job_hopping_risk="LOW",
            ),
            technical_fit_summary="Strong alignment with architectural requirements.",
            suggested_interview_questions=[
                SuggestedInterviewQuestion(
                    question="How do you handle distributed transaction failures?",
                    purpose="Probe microservice resilience knowledge",
                    expected_answer_criteria="Mentions Saga pattern or 2PC with idempotency",
                )
            ],
        )
        provider = CapturingAIProvider(structured_return=b2b_data)
        app.dependency_overrides[get_ai_provider] = lambda: provider

        try:
            resp = client.post(
                "/internal/matching/deep-match/recruiter",
                json={"recruiter_id": str(rid), "application_id": str(appid), "job_id": str(jid), "force_refresh": True},
                headers=INTERNAL_HEADERS,
            )
            assert resp.status_code == 200
            data = resp.json()

            # Verify recruiter vetting fields exist
            assert data["hiring_recommendation"] == "HIRE"
            assert "risk_analysis" in data
            assert data["risk_analysis"]["risk_level"] == "LOW"
            assert len(data["suggested_interview_questions"]) == 1

            # Recruiter endpoint should NOT include candidate-facing coaching tips
            assert "cv_customization_tips" not in data
        finally:
            app.dependency_overrides.pop(get_ai_provider, None)


# ===========================================================================
# 4. Multilingual Persistence & Language-Switch Cache Collision
# ===========================================================================

class TestMultilingualPersistenceAndLanguageSwitch:
    def test_language_switch_returns_fresh_localized_content_and_caches_cleanly(self, client: TestClient):
        """Stress-test candidate deep match language switch:
        When a match is computed for locale='vi', subsequent request for locale='en'
        must return English insights without returning stale Vietnamese, while strictly
        preserving deterministic numeric match score and caching under translations['en'].
        """
        cid = uuid.uuid4()
        cvid = uuid.uuid4()
        jid = uuid.uuid4()

        vi_candidate_data = CandidateInsightResult(
            match_score=0.88,
            strengths=["Thành thạo kiến trúc microservices và Spring Boot"],
            skill_gaps=["Thiếu kinh nghiệm với Kubernetes"],
            cv_customization_tips=["Nêu bật các dự án đã triển khai bằng Spring Boot"],
            interview_talking_points=["Giải thích cơ chế xử lý lỗi phân tán với Kafka"],
        )
        en_candidate_data = CandidateInsightResult(
            match_score=0.88,
            strengths=["Proficient in microservices architecture and Spring Boot"],
            skill_gaps=["Lacks Kubernetes experience"],
            cv_customization_tips=["Highlight Spring Boot projects"],
            interview_talking_points=["Explain Kafka distributed error handling"],
        )

        class BilingualCapturingProvider(AIProvider):
            def __init__(self):
                self.last_prompt = ""
            async def generate(self, prompt: str, *, metadata: Any = None) -> str:
                self.last_prompt = prompt
                return ""
            async def generate_structured(self, prompt: str, schema: Any, *, metadata: Any = None) -> Any:
                self.last_prompt = prompt
                if schema == CandidateInsightResult:
                    if "requirements (english)" in prompt.lower():
                        return en_candidate_data
                    return vi_candidate_data
                return schema.model_validate({})
            async def generate_embedding(self, text: str, *, task_type: str | None = None) -> list[float]:
                return [0.05] * 768

        provider = BilingualCapturingProvider()
        app.dependency_overrides[get_ai_provider] = lambda: provider

        try:
            # 1. First call in Vietnamese ('vi')
            payload_vi = {
                "candidate_id": str(cid),
                "cv_id": str(cvid),
                "job_id": str(jid),
                "locale": "vi",
            }
            resp_vi = client.post(
                "/internal/matching/deep-match/candidate",
                json=payload_vi,
                headers=INTERNAL_HEADERS,
            )
            assert resp_vi.status_code == 200
            res_vi_data = resp_vi.json()
            assert res_vi_data["cached"] is False
            assert res_vi_data["locale"] == "vi"
            assert "Thành thạo" in res_vi_data["strengths"][0]

            # 2. Second call: User switches language to English ('en')
            # The system MUST provide English narrative while strictly preserving 0.88 score.
            payload_en = {
                "candidate_id": str(cid),
                "cv_id": str(cvid),
                "job_id": str(jid),
                "locale": "en",
            }
            resp_en = client.post(
                "/internal/matching/deep-match/candidate",
                json=payload_en,
                headers=INTERNAL_HEADERS,
            )
            assert resp_en.status_code == 200
            res_en_data = resp_en.json()

            assert res_en_data["cached"] is False
            assert res_en_data["locale"] == "en"
            assert res_en_data["match_score"] == 0.88  # Deterministic score strictly preserved
            assert "Proficient" in res_en_data["strengths"][0]
            assert "Thành thạo" not in res_en_data["strengths"][0]  # No stale Vietnamese

            # 3. Third call: Subsequent request in English ('en') -> Must be instant CACHE HIT (<5ms)
            resp_en_cache = client.post(
                "/internal/matching/deep-match/candidate",
                json=payload_en,
                headers=INTERNAL_HEADERS,
            )
            assert resp_en_cache.status_code == 200
            res_en_cache_data = resp_en_cache.json()
            assert res_en_cache_data["cached"] is True
            assert res_en_cache_data["locale"] == "en"
            assert "Proficient" in res_en_cache_data["strengths"][0]

            # 4. Fourth call: User switches back to Vietnamese ('vi') -> Must be instant CACHE HIT (<5ms)
            resp_vi_cache = client.post(
                "/internal/matching/deep-match/candidate",
                json=payload_vi,
                headers=INTERNAL_HEADERS,
            )
            assert resp_vi_cache.status_code == 200
            res_vi_cache_data = resp_vi_cache.json()
            assert res_vi_cache_data["cached"] is True
            assert res_vi_cache_data["locale"] == "vi"
            assert "Thành thạo" in res_vi_cache_data["strengths"][0]
        finally:
            app.dependency_overrides.pop(get_ai_provider, None)

    def test_recruiter_screening_language_switch_preserves_recommendation_and_caches(self, client: TestClient):
        """Stress-test recruiter deep match language switch:
        When a screening is computed for locale='vi', subsequent request for locale='en'
        must return English screening while strictly preserving the hiring recommendation
        and caching under translations['en'].
        """
        rid = uuid.uuid4()
        appid = uuid.uuid4()
        jid = uuid.uuid4()

        class BilingualRecruiterProvider(AIProvider):
            def __init__(self):
                self.last_prompt = ""
            async def generate(self, prompt: str, *, metadata: Any = None) -> str:
                self.last_prompt = prompt
                return ""
            async def generate_structured(self, prompt: str, schema: Any, *, metadata: Any = None) -> Any:
                self.last_prompt = prompt
                if "requirements (english)" in prompt.lower():
                    return RecruiterScreeningResult(
                        hiring_recommendation="HIRE",
                        risk_analysis=RiskAnalysis(risk_level="LOW"),
                        technical_fit_summary="Strong technical depth in microservices and distributed systems.",
                        suggested_interview_questions=[
                            SuggestedInterviewQuestion(
                                question="How do you handle distributed transaction failures?",
                                purpose="Assess resiliency",
                                expected_answer_criteria="Mentions Saga or 2PC",
                            )
                        ],
                    )
                return RecruiterScreeningResult(
                    hiring_recommendation="HIRE",
                    risk_analysis=RiskAnalysis(risk_level="LOW"),
                    technical_fit_summary="Nền tảng kỹ thuật vững chắc về kiến trúc microservices và hệ thống phân tán.",
                    suggested_interview_questions=[
                        SuggestedInterviewQuestion(
                            question="Bạn xử lý sự cố giao dịch phân tán như thế nào?",
                            purpose="Đánh giá khả năng chịu lỗi",
                            expected_answer_criteria="Đề cập đến Saga hoặc 2PC",
                        )
                    ],
                )
            async def generate_embedding(self, text: str, *, task_type: str | None = None) -> list[float]:
                return [0.05] * 768

        provider = BilingualRecruiterProvider()
        app.dependency_overrides[get_ai_provider] = lambda: provider

        try:
            # 1. First call in Vietnamese
            payload_vi = {
                "recruiter_id": str(rid),
                "application_id": str(appid),
                "job_id": str(jid),
                "locale": "vi",
            }
            resp_vi = client.post(
                "/internal/matching/deep-match/recruiter",
                json=payload_vi,
                headers=INTERNAL_HEADERS,
            )
            assert resp_vi.status_code == 200
            res_vi_data = resp_vi.json()
            assert res_vi_data["cached"] is False
            assert res_vi_data["locale"] == "vi"
            assert "Nền tảng kỹ thuật" in res_vi_data["technical_fit_summary"]

            # 2. Second call in English ('en')
            payload_en = {
                "recruiter_id": str(rid),
                "application_id": str(appid),
                "job_id": str(jid),
                "locale": "en",
            }
            resp_en = client.post(
                "/internal/matching/deep-match/recruiter",
                json=payload_en,
                headers=INTERNAL_HEADERS,
            )
            assert resp_en.status_code == 200
            res_en_data = resp_en.json()
            assert res_en_data["cached"] is False
            assert res_en_data["locale"] == "en"
            assert res_en_data["hiring_recommendation"] == "HIRE"
            assert "Strong technical depth" in res_en_data["technical_fit_summary"]
            assert "Nền tảng kỹ thuật" not in res_en_data["technical_fit_summary"]

            # 3. Third call in English ('en') -> Cache HIT
            resp_en_cache = client.post(
                "/internal/matching/deep-match/recruiter",
                json=payload_en,
                headers=INTERNAL_HEADERS,
            )
            assert resp_en_cache.status_code == 200
            res_en_cache_data = resp_en_cache.json()
            assert res_en_cache_data["cached"] is True
            assert res_en_cache_data["locale"] == "en"
            assert "Strong technical depth" in res_en_cache_data["technical_fit_summary"]

            # 4. Fourth call in Vietnamese ('vi') -> Cache HIT
            resp_vi_cache = client.post(
                "/internal/matching/deep-match/recruiter",
                json=payload_vi,
                headers=INTERNAL_HEADERS,
            )
            assert resp_vi_cache.status_code == 200
            res_vi_cache_data = resp_vi_cache.json()
            assert res_vi_cache_data["cached"] is True
            assert res_vi_cache_data["locale"] == "vi"
            assert "Nền tảng kỹ thuật" in res_vi_cache_data["technical_fit_summary"]
        finally:
            app.dependency_overrides.pop(get_ai_provider, None)

