"""Unit tests for MatchCalculator (P3-5).

All external I/O (Gemini API, database) is mocked so tests run fully offline.
"""

from __future__ import annotations

import math
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest

from app.ai.match_calculator import (
    CandidateInsightResult,
    DeepMatchResult,
    FastMatchResult,
    MatchCalculator,
    RecruiterScreeningResult,
    RiskAnalysis,
    SectionScore,
    SkillGap,
    SuggestedInterviewQuestion,
    _cosine_similarity,
    _compute_role_relevance,
    _score_to_recommendation,
    make_match_calculator,
)


# ---------------------------------------------------------------------------
# Helpers / Fixtures
# ---------------------------------------------------------------------------

def make_unit_vec(dim: int, idx: int) -> list[float]:
    """Return a unit vector with 1.0 at position `idx`, 0.0 elsewhere."""
    v = [0.0] * dim
    v[idx] = 1.0
    return v


def _make_mock_provider(
    structured_result=None,
    structured_raise: Exception | None = None,
) -> MagicMock:
    provider = MagicMock()
    if structured_raise:
        provider.generate_structured = AsyncMock(side_effect=structured_raise)
    else:
        provider.generate_structured = AsyncMock(return_value=structured_result)
    return provider


def _make_mock_embedding_svc(
    candidate_embs: dict[str, list[float]] | None = None,
    job_embs: dict[str, list[float]] | None = None,
) -> MagicMock:
    svc = MagicMock()
    svc.get_candidate_embeddings = AsyncMock(return_value=candidate_embs or {})
    svc.get_job_embeddings = AsyncMock(return_value=job_embs or {})
    return svc


def _minimal_cv():
    """Return a minimal CVExtractedData-like mock object."""
    cv = MagicMock()
    cv.full_name = "Jane Doe"
    cv.total_experience_years = 3.0
    cv.skills = ["Python", "FastAPI", "Docker"]
    cv.programming_languages = ["Python"]
    cv.educations = []
    cv.certifications = []
    cv.professional_summary = "Backend engineer"
    cv.projects = []
    return cv


def _minimal_jd():
    """Return a minimal JDExtractedData-like mock object."""
    jd = MagicMock()
    jd.job_title = "Backend Engineer"
    jd.job_level = "mid"
    jd.job_type = "full-time"
    jd.location = "Remote"
    jd.min_experience_years = 2.0
    jd.education_level = "bachelor"
    jd.required_skills = []
    jd.preferred_skills = []
    jd.role_summary = "Build APIs."
    jd.responsibilities = "Develop and maintain REST APIs."
    jd.required_qualifications = "3+ years Python"
    return jd


# ---------------------------------------------------------------------------
# _cosine_similarity
# ---------------------------------------------------------------------------

class TestCosineSimilarity:
    def test_identical_vectors(self):
        v = [1.0, 2.0, 3.0]
        assert _cosine_similarity(v, v) == pytest.approx(1.0)

    def test_orthogonal_vectors(self):
        a = make_unit_vec(4, 0)
        b = make_unit_vec(4, 1)
        assert _cosine_similarity(a, b) == pytest.approx(0.0)

    def test_opposite_vectors_clamped_to_zero(self):
        a = [1.0, 0.0]
        b = [-1.0, 0.0]
        assert _cosine_similarity(a, b) == pytest.approx(0.0)

    def test_empty_vector_returns_zero(self):
        assert _cosine_similarity([], [1.0, 2.0]) == 0.0
        assert _cosine_similarity([1.0], []) == 0.0

    def test_mismatched_length_returns_zero(self):
        assert _cosine_similarity([1.0, 2.0], [1.0]) == 0.0

    def test_zero_vector_returns_zero(self):
        assert _cosine_similarity([0.0, 0.0], [1.0, 2.0]) == 0.0

    def test_known_angle_45_degrees(self):
        a = [1.0, 0.0]
        b = [1.0, 1.0]
        expected = math.cos(math.pi / 4)
        assert _cosine_similarity(a, b) == pytest.approx(expected, rel=1e-6)

    def test_result_clamped_to_one(self):
        v = [1.0, 0.0]
        result = _cosine_similarity(v, v)
        assert 0.0 <= result <= 1.0


# ---------------------------------------------------------------------------
# _score_to_recommendation
# ---------------------------------------------------------------------------

class TestScoreToRecommendation:
    @pytest.mark.parametrize("score,expected", [
        (0.90, "strong_match"),
        (0.85, "strong_match"),
        (0.84, "good_match"),
        (0.70, "good_match"),
        (0.69, "partial_match"),
        (0.50, "partial_match"),
        (0.49, "weak_match"),
        (0.30, "weak_match"),
        (0.29, "not_recommended"),
        (0.00, "not_recommended"),
    ])
    def test_thresholds(self, score: float, expected: str):
        assert _score_to_recommendation(score) == expected


# ---------------------------------------------------------------------------
# DeepMatchResult schema
# ---------------------------------------------------------------------------

class TestDeepMatchResultSchema:
    def test_defaults_all_empty(self):
        r = DeepMatchResult()
        assert r.overall_score == 0.0
        assert r.section_breakdown == []
        assert r.skill_gaps == []
        assert r.candidate_explanation == ""
        assert r.recruiter_summary == ""
        assert r.recommendation == ""

    def test_overall_score_set(self):
        r = DeepMatchResult(overall_score=0.75)
        assert r.overall_score == 0.75

    def test_skill_gap_defaults(self):
        gap = SkillGap(skill="Kafka")
        assert gap.is_required is True
        assert gap.gap_severity == "medium"
        assert gap.suggestion == ""


# ---------------------------------------------------------------------------
# FastMatchResult - full embedding coverage
# ---------------------------------------------------------------------------

class TestFastMatchFullCoverage:
    @pytest.mark.asyncio
    async def test_identical_embeddings_score_one(self):
        dim = 8
        vec = [1.0 / math.sqrt(dim)] * dim
        candidate_embs = {
            "skills": vec, "experience": vec, "education": vec,
            "summary": vec, "projects": vec, "full": vec,
        }
        job_embs = {
            "requirements": vec, "preferred": vec, "summary": vec, "full": vec,
        }
        svc = _make_mock_embedding_svc(candidate_embs, job_embs)
        provider = _make_mock_provider()
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        result = await calc.fast_match(uuid4(), uuid4())

        assert isinstance(result, FastMatchResult)
        assert result.overall_score == pytest.approx(1.0, abs=1e-6)
        assert all(ss.score == pytest.approx(1.0) for ss in result.section_scores)

    @pytest.mark.asyncio
    async def test_orthogonal_embeddings_score_zero(self):
        dim = 8
        c_vec = make_unit_vec(dim, 0)
        j_vec = make_unit_vec(dim, 1)
        candidate_embs = {
            "skills": c_vec, "experience": c_vec, "education": c_vec,
            "summary": c_vec, "projects": c_vec, "full": c_vec,
        }
        job_embs = {
            "requirements": j_vec, "preferred": j_vec, "summary": j_vec, "full": j_vec,
        }
        svc = _make_mock_embedding_svc(candidate_embs, job_embs)
        provider = _make_mock_provider()
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        result = await calc.fast_match(uuid4(), uuid4())

        assert result.overall_score == pytest.approx(0.0, abs=1e-6)


# ---------------------------------------------------------------------------
# FastMatchResult - partial embedding coverage
# ---------------------------------------------------------------------------

class TestFastMatchPartialCoverage:
    @pytest.mark.asyncio
    async def test_missing_sections_tracked(self):
        dim = 4
        vec = [0.5] * dim
        # Only 'full' sections present for both sides.
        # 'skills' is missing from candidate -> tracked in sections_missing_candidate.
        # 'requirements' is a job section; since we skip the pair when candidate
        # section is absent, job section is NOT added to sections_missing_job.
        candidate_embs = {"full": vec}
        job_embs = {"full": vec}
        svc = _make_mock_embedding_svc(candidate_embs, job_embs)
        provider = _make_mock_provider()
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        result = await calc.fast_match(uuid4(), uuid4())

        # Only the full<->full pair is matched
        assert len(result.section_scores) == 1
        assert result.section_scores[0].candidate_section == "full"
        assert result.section_scores[0].job_section == "full"
        # Candidate-side missing sections are tracked
        assert "skills" in result.sections_missing_candidate
        assert "experience" in result.sections_missing_candidate
        # When candidate section is missing, job section is NOT checked -> not in missing_job
        assert result.sections_missing_job == []

    @pytest.mark.asyncio
    async def test_no_embeddings_returns_zero(self):
        svc = _make_mock_embedding_svc({}, {})
        provider = _make_mock_provider()
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        result = await calc.fast_match(uuid4(), uuid4())

        assert result.overall_score == 0.0
        assert result.section_scores == []

    def test_section_weights_sum_to_one(self):
        from app.ai.match_calculator import _SECTION_WEIGHTS
        total = sum(_SECTION_WEIGHTS.values())
        assert total == pytest.approx(1.0, abs=1e-9)

    @pytest.mark.asyncio
    async def test_missing_core_skills_penalized_in_denominator(self):
        """A candidate with only experience is penalized for missing mandatory skills."""
        dim = 4
        vec = [1.0] * dim
        # Candidate has ONLY experience, missing core skills
        candidate_embs = {"experience": vec}
        # Job has requirements and experience
        job_embs = {"requirements": vec, "experience": vec}
        svc = _make_mock_embedding_svc(candidate_embs, job_embs)
        provider = _make_mock_provider()
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        result = await calc.fast_match(uuid4(), uuid4())

        # Experience ("experience", "requirements") score = 1.0 (weight 0.25)
        # Skills is missing (core weights 0.35 + 0.10 = 0.45 added to denominator)
        # Total weight = 0.25 + 0.45 = 0.70
        # Expected overall = (1.0 * 0.25) / 0.70 ≈ 0.3571
        assert result.overall_score == pytest.approx(0.3571, abs=1e-3)
        assert "skills" in result.sections_missing_candidate
        assert result.education_status == "NOT_REQUIRED_NA"
        assert result.education_score is None

    @pytest.mark.asyncio
    async def test_missing_optional_education_penalized_when_job_mandates_it(self):
        """When JD mandates a degree and candidate is missing education, it is penalized."""
        dim = 4
        vec = [1.0] * dim
        candidate_embs = {"skills": vec, "experience": vec}
        job_embs = {"requirements": vec, "experience": vec}
        svc = _make_mock_embedding_svc(candidate_embs, job_embs)
        provider = _make_mock_provider()
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        # Mock job education requirement check to True (mandatory)
        calc._check_job_education_requirement = AsyncMock(return_value=(True, True))

        result = await calc.fast_match(uuid4(), uuid4())

        # Skills ("skills", "requirements" = 0.35) + Exp ("experience", "requirements" = 0.25) = 0.60
        # Missing mandatory edu weight (0.10) added to denominator: 0.35 + 0.25 + 0.10 = 0.70
        # Expected overall = 0.60 / 0.70 ≈ 0.8571
        assert result.overall_score == pytest.approx(0.8571, abs=1e-3)
        assert result.education_score == 0.0
        assert result.education_status == "MISSING_MANDATORY"

    @pytest.mark.asyncio
    async def test_experience_3y_scores_higher_than_1y_for_5y_requirement(self):
        """When JD requires 5 years, candidate with 3 years must score higher than candidate with 1 year."""
        dim = 4
        vec = [1.0] * dim
        candidate_embs = {"skills": vec, "experience": vec}
        job_embs = {"requirements": vec, "preferred": vec, "summary": vec, "full": vec}

        # 1. Candidate with 1 year
        svc1 = _make_mock_embedding_svc(candidate_embs, job_embs)
        calc1 = MatchCalculator(provider=_make_mock_provider(), embedding_svc=svc1)
        calc1._check_job_experience_requirement = AsyncMock(return_value=(5.0, True))
        calc1._get_candidate_experience_years = AsyncMock(return_value=1.0)

        res1 = await calc1.fast_match(uuid4(), uuid4())

        # 2. Candidate with 3 years
        svc2 = _make_mock_embedding_svc(candidate_embs, job_embs)
        calc2 = MatchCalculator(provider=_make_mock_provider(), embedding_svc=svc2)
        calc2._check_job_experience_requirement = AsyncMock(return_value=(5.0, True))
        calc2._get_candidate_experience_years = AsyncMock(return_value=3.0)

        res2 = await calc2.fast_match(uuid4(), uuid4())

        # 3. Candidate with 5 years
        svc3 = _make_mock_embedding_svc(candidate_embs, job_embs)
        calc3 = MatchCalculator(provider=_make_mock_provider(), embedding_svc=svc3)
        calc3._check_job_experience_requirement = AsyncMock(return_value=(5.0, True))
        calc3._get_candidate_experience_years = AsyncMock(return_value=5.0)

        res3 = await calc3.fast_match(uuid4(), uuid4())

        # Verify: 3y score > 1y score, and 5y score > 3y score
        assert res1.experience_score is not None
        assert res2.experience_score is not None
        assert res3.experience_score is not None
        assert res2.experience_score > res1.experience_score
        assert res3.experience_score > res2.experience_score
        assert res2.overall_score > res1.overall_score
        assert res3.overall_score > res2.overall_score

    def test_compute_role_relevance_taxonomy(self):
        """Verify role relevance matches positions domain-agnostically across diverse industries."""
        # Exact / Acronym / Profession match in IT
        assert _compute_role_relevance("Project Manager", "", "Project Manager") == 1.0
        assert _compute_role_relevance("PM at FPT", "", "Project Manager") == 1.0
        assert _compute_role_relevance("Backend Developer", "", "Senior Java Backend Engineer") == 1.0

        # Multi-industry: Marketing, Accounting, Healthcare, Construction, Education
        assert _compute_role_relevance("Chuyên viên Marketing", "", "Trưởng phòng Marketing") >= 0.8
        assert _compute_role_relevance("Kế toán kho", "", "Kế toán trưởng") >= 0.8
        assert _compute_role_relevance("Điều dưỡng viên", "", "Y tá điều dưỡng") >= 0.8
        assert _compute_role_relevance("Kỹ sư xây dựng dân dụng", "", "Kỹ sư giám sát xây dựng") >= 0.7
        assert _compute_role_relevance("Giáo viên tiếng Anh", "", "Giảng viên tiếng Anh") >= 0.8

        # Unrelated roles get low relevance
        assert _compute_role_relevance("Lập trình viên", "", "Kế toán viên") == 0.15
        assert _compute_role_relevance("Đầu bếp", "", "Bác sĩ") == 0.15
        assert _compute_role_relevance("Nhân viên bán hàng", "", "Trưởng phòng Marketing") == 0.15

    @pytest.mark.asyncio
    async def test_candidate_pm_experience_scores_higher_than_ba_for_pm_job(self):
        """Candidate with 2y PM experience must score higher than candidate with 2y BA experience for a PM job."""
        dim = 4
        vec = [1.0] * dim
        candidate_embs = {"skills": vec, "experience": vec}
        job_embs = {"requirements": vec, "preferred": vec, "summary": vec, "full": vec}

        # 1. Candidate with 2 years as Business Analyst
        svc_ba = _make_mock_embedding_svc(candidate_embs, job_embs)
        calc_ba = MatchCalculator(provider=_make_mock_provider(), embedding_svc=svc_ba)
        calc_ba._check_job_experience_requirement = AsyncMock(return_value=(2.0, True))
        # 2 years BA -> relevant_years = 2.0 * 0.55 = 1.10
        calc_ba._get_candidate_experience_details = AsyncMock(
            return_value=(2.0, 1.10, [{"title": "Business Analyst", "duration_years": 2.0, "relevance": 0.55, "relevant_years": 1.10}])
        )
        res_ba = await calc_ba.fast_match(uuid4(), uuid4())

        # 2. Candidate with 2 years as Project Manager
        svc_pm = _make_mock_embedding_svc(candidate_embs, job_embs)
        calc_pm = MatchCalculator(provider=_make_mock_provider(), embedding_svc=svc_pm)
        calc_pm._check_job_experience_requirement = AsyncMock(return_value=(2.0, True))
        # 2 years PM -> relevant_years = 2.0 * 1.0 = 2.0
        calc_pm._get_candidate_experience_details = AsyncMock(
            return_value=(2.0, 2.0, [{"title": "PM at FPT", "duration_years": 2.0, "relevance": 1.0, "relevant_years": 2.0}])
        )
        res_pm = await calc_pm.fast_match(uuid4(), uuid4())

        # Verify: PM candidate gets significantly higher experience & overall score than BA candidate!
        assert res_pm.experience_score is not None
        assert res_ba.experience_score is not None
        assert res_pm.experience_score > res_ba.experience_score
        assert res_pm.overall_score > res_ba.overall_score

    @pytest.mark.asyncio
    async def test_experience_not_mandatory_does_not_penalize_missing_candidate(self):
        """When JD does NOT require experience (e.g. Intern/Fresher), candidate without experience is NOT penalized."""
        dim = 4
        vec = [1.0] * dim
        # Candidate has only skills, NO experience
        candidate_embs = {"skills": vec}
        job_embs = {"requirements": vec}
        svc = _make_mock_embedding_svc(candidate_embs, job_embs)
        calc = MatchCalculator(provider=_make_mock_provider(), embedding_svc=svc)

        # Job requires 0 years and not mandatory
        calc._check_job_experience_requirement = AsyncMock(return_value=(0.0, False))
        calc._get_candidate_experience_years = AsyncMock(return_value=0.0)

        result = await calc.fast_match(uuid4(), uuid4())

        # Skills ("skills", "requirements" = 0.35)
        # Experience weight is NOT added to denominator
        # So overall score is not penalized to 0!
        assert result.overall_score == pytest.approx(1.0, abs=1e-3)
        assert result.experience_status == "NOT_REQUIRED_NA"

    @pytest.mark.asyncio
    async def test_check_job_experience_from_job_embeddings(self):
        """Verify _check_job_experience_requirement extracts years from job_embeddings source_text."""
        mock_db = AsyncMock()
        mock_res = MagicMock()
        mock_res.fetchall.return_value = [
            ("requirements", "Minimum experience: 4.5 years\nRequired skills: Java (4.5y), Spring Boot"),
        ]
        mock_db.execute = AsyncMock(return_value=mock_res)

        svc = MagicMock()
        svc._db = mock_db
        calc = MatchCalculator(provider=_make_mock_provider(), embedding_svc=svc)

        years, is_mandatory = await calc._check_job_experience_requirement(uuid4())
        assert years == 4.5
        assert is_mandatory is True

    @pytest.mark.asyncio
    async def test_check_job_education_from_job_embeddings(self):
        """Verify _check_job_education_requirement extracts education from job_embeddings source_text."""
        mock_db = AsyncMock()
        mock_res = MagicMock()
        mock_res.fetchall.return_value = [
            ("requirements", "Education: Bachelor of Science in Computer Science\nRequired skills: Java"),
        ]
        mock_db.execute = AsyncMock(return_value=mock_res)

        svc = MagicMock()
        svc._db = mock_db
        calc = MatchCalculator(provider=_make_mock_provider(), embedding_svc=svc)

        has_edu, is_mandatory = await calc._check_job_education_requirement(uuid4())
        assert has_edu is True
        assert is_mandatory is True


# ---------------------------------------------------------------------------
# DeepMatch - LLM happy path
# ---------------------------------------------------------------------------

class TestDeepMatchLLMHappyPath:
    @pytest.mark.asyncio
    async def test_returns_deep_match_result(self):
        expected = DeepMatchResult(
            overall_score=0.82,
            recommendation="good_match",
            candidate_explanation="Strong Python skills.",
            recruiter_summary="Good fit for backend role.",
            skill_gaps=[SkillGap(skill="Kubernetes", gap_severity="low")],
        )
        dim = 4
        vec = [0.5] * dim
        svc = _make_mock_embedding_svc(
            {"skills": vec, "experience": vec, "education": vec,
             "summary": vec, "projects": vec, "full": vec},
            {"requirements": vec, "preferred": vec, "summary": vec, "full": vec},
        )
        provider = _make_mock_provider(structured_result=expected)
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        result = await calc.deep_match(_minimal_cv(), _minimal_jd(), uuid4(), uuid4())

        assert isinstance(result, DeepMatchResult)
        assert result.overall_score == 0.82
        assert result.recommendation == "good_match"
        assert len(result.skill_gaps) == 1
        assert result.skill_gaps[0].skill == "Kubernetes"

    @pytest.mark.asyncio
    async def test_include_fast_hint_false_skips_embeddings(self):
        expected = DeepMatchResult(overall_score=0.75, recommendation="good_match")
        svc = _make_mock_embedding_svc()
        provider = _make_mock_provider(structured_result=expected)
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        result = await calc.deep_match(
            _minimal_cv(), _minimal_jd(), uuid4(), uuid4(),
            include_fast_hint=False,
        )

        svc.get_candidate_embeddings.assert_not_called()
        assert result.overall_score == 0.75


# ---------------------------------------------------------------------------
# DeepMatch - LLM failure fallback
# ---------------------------------------------------------------------------

class TestDeepMatchFallback:
    @pytest.mark.asyncio
    async def test_llm_failure_falls_back_to_fast_score(self):
        dim = 4
        vec = [0.5] * dim
        svc = _make_mock_embedding_svc(
            {"skills": vec, "experience": vec, "education": vec,
             "summary": vec, "projects": vec, "full": vec},
            {"requirements": vec, "preferred": vec, "summary": vec, "full": vec},
        )
        provider = _make_mock_provider(structured_raise=RuntimeError("API down"))
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        result = await calc.deep_match(_minimal_cv(), _minimal_jd(), uuid4(), uuid4())

        assert isinstance(result, DeepMatchResult)
        assert result.overall_score > 0.0
        assert result.recommendation in {
            "strong_match", "good_match", "partial_match", "weak_match", "not_recommended"
        }
        assert "Preliminary match score" in result.candidate_explanation

    @pytest.mark.asyncio
    async def test_llm_failure_no_embeddings_score_zero(self):
        svc = _make_mock_embedding_svc({}, {})
        provider = _make_mock_provider(structured_raise=RuntimeError("oops"))
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        result = await calc.deep_match(
            _minimal_cv(), _minimal_jd(), uuid4(), uuid4(),
            include_fast_hint=True,
        )

        assert result.overall_score == 0.0
        assert result.recommendation == "not_recommended"


# ---------------------------------------------------------------------------
# full_match
# ---------------------------------------------------------------------------

class TestFullMatch:
    @pytest.mark.asyncio
    async def test_returns_tuple_fast_and_deep(self):
        dim = 4
        vec = [0.5] * dim
        svc = _make_mock_embedding_svc(
            {"skills": vec, "experience": vec, "education": vec,
             "summary": vec, "projects": vec, "full": vec},
            {"requirements": vec, "preferred": vec, "summary": vec, "full": vec},
        )
        deep_result = DeepMatchResult(overall_score=0.80, recommendation="good_match")
        provider = _make_mock_provider(structured_result=deep_result)
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        fast, deep = await calc.full_match(
            _minimal_cv(), _minimal_jd(), uuid4(), uuid4()
        )

        assert isinstance(fast, FastMatchResult)
        assert isinstance(deep, DeepMatchResult)
        assert deep.overall_score == 0.80

    @pytest.mark.asyncio
    async def test_full_match_llm_failure_uses_fast_score(self):
        dim = 4
        vec = [0.5] * dim
        svc = _make_mock_embedding_svc(
            {"skills": vec, "experience": vec, "education": vec,
             "summary": vec, "projects": vec, "full": vec},
            {"requirements": vec, "preferred": vec, "summary": vec, "full": vec},
        )
        provider = _make_mock_provider(structured_raise=RuntimeError("LLM error"))
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        fast, deep = await calc.full_match(
            _minimal_cv(), _minimal_jd(), uuid4(), uuid4()
        )

        assert deep.overall_score == fast.overall_score

    @pytest.mark.asyncio
    async def test_embedding_fetch_done_once(self):
        """full_match calls embedding service only once (not twice)."""
        dim = 4
        vec = [0.5] * dim
        svc = _make_mock_embedding_svc(
            {"skills": vec, "experience": vec, "education": vec,
             "summary": vec, "projects": vec, "full": vec},
            {"requirements": vec, "preferred": vec, "summary": vec, "full": vec},
        )
        deep_result = DeepMatchResult(overall_score=0.72, recommendation="good_match")
        provider = _make_mock_provider(structured_result=deep_result)
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        await calc.full_match(_minimal_cv(), _minimal_jd(), uuid4(), uuid4())

        assert svc.get_candidate_embeddings.call_count == 1
        assert svc.get_job_embeddings.call_count == 1



# ---------------------------------------------------------------------------
# Test Deep Match Candidate (B2C)
# ---------------------------------------------------------------------------

class TestDeepMatchCandidate:
    @pytest.mark.asyncio
    async def test_deep_match_candidate_happy_path(self):
        svc = MagicMock()
        svc.get_cv_embeddings = AsyncMock(return_value={"skills": [0.5, 0.5], "full": [0.5, 0.5]})
        svc.get_job_embeddings = AsyncMock(return_value={"requirements": [0.5, 0.5], "full": [0.5, 0.5]})

        b2c_result = CandidateInsightResult(
            match_score=0.88,
            strengths=["Strong Python backend skills", "Experience with FastAPI"],
            skill_gaps=["Kubernetes"],
            cv_customization_tips=["Highlight container orchestration projects"],
            interview_talking_points=["Discuss production deployment experience"],
        )
        provider = _make_mock_provider(structured_result=b2c_result)
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        res = await calc.deep_match_candidate(
            cv_data=_minimal_cv(),
            jd_data=_minimal_jd(),
            candidate_id=uuid4(),
            cv_id=uuid4(),
            job_id=uuid4(),
        )

        assert res.match_score == 0.88
        assert len(res.strengths) == 2
        assert res.skill_gaps == ["Kubernetes"]
        assert len(res.cv_customization_tips) == 1
        assert len(res.interview_talking_points) == 1

        # Verify provider received prompt containing token-pruned hints
        call_args = provider.generate_structured.call_args[1]
        assert "PRE-COMPUTED FAST MATCH HINTS" in call_args["prompt"]
        assert "PRUNED CANDIDATE DATA" in call_args["prompt"]
        assert "PRUNED JOB SPECIFICATION" in call_args["prompt"]

    @pytest.mark.asyncio
    async def test_deep_match_candidate_llm_failure_fallback(self):
        svc = MagicMock()
        svc.get_cv_embeddings = AsyncMock(return_value={})
        svc.get_candidate_profile_embeddings = AsyncMock(return_value={})
        svc.get_job_embeddings = AsyncMock(return_value={})

        provider = _make_mock_provider(structured_raise=RuntimeError("Gemini quota exceeded"))
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        res = await calc.deep_match_candidate(
            cv_data=_minimal_cv(),
            jd_data=_minimal_jd(),
            candidate_id=uuid4(),
            cv_id=uuid4(),
            job_id=uuid4(),
        )

        assert isinstance(res, CandidateInsightResult)
        assert res.match_score == 0.0
        assert len(res.strengths) > 0
        assert len(res.cv_customization_tips) > 0


# ---------------------------------------------------------------------------
# Test Deep Match Recruiter (B2B)
# ---------------------------------------------------------------------------

class TestDeepMatchRecruiter:
    @pytest.mark.asyncio
    async def test_deep_match_recruiter_happy_path(self):
        svc = MagicMock()
        svc.get_cv_embeddings = AsyncMock(return_value={"skills": [0.6, 0.6], "full": [0.6, 0.6]})
        svc.get_job_embeddings = AsyncMock(return_value={"requirements": [0.6, 0.6], "full": [0.6, 0.6]})

        b2b_result = RecruiterScreeningResult(
            hiring_recommendation="STRONG_HIRE",
            risk_analysis=RiskAnalysis(
                risk_level="LOW",
                red_flags=[],
                technical_depth_gaps=[],
                job_hopping_risk="LOW",
            ),
            technical_fit_summary="Candidate displays solid mastery in required backend stack.",
            suggested_interview_questions=[
                SuggestedInterviewQuestion(
                    question="How do you handle DB connection pool exhaustion?",
                    purpose="Test resilience design",
                    expected_answer_criteria="Explains backpressure and connection timeouts.",
                )
            ],
        )
        provider = _make_mock_provider(structured_result=b2b_result)
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        res = await calc.deep_match_recruiter(
            cv_data=_minimal_cv(),
            jd_data=_minimal_jd(),
            application_id=uuid4(),
            job_id=uuid4(),
            cv_id=uuid4(),
        )

        assert res.hiring_recommendation == "STRONG_HIRE"
        assert res.risk_analysis.risk_level == "LOW"
        assert len(res.suggested_interview_questions) == 1
        assert "connection pool" in res.suggested_interview_questions[0].question

    @pytest.mark.asyncio
    async def test_deep_match_recruiter_llm_failure_fallback(self):
        svc = MagicMock()
        svc.get_cv_embeddings = AsyncMock(return_value={})
        svc.get_job_embeddings = AsyncMock(return_value={})

        provider = _make_mock_provider(structured_raise=RuntimeError("Provider timeout"))
        calc = MatchCalculator(provider=provider, embedding_svc=svc)

        res = await calc.deep_match_recruiter(
            cv_data=_minimal_cv(),
            jd_data=_minimal_jd(),
            application_id=uuid4(),
            job_id=uuid4(),
            cv_id=uuid4(),
        )

        assert isinstance(res, RecruiterScreeningResult)
        assert res.hiring_recommendation in ["STRONG_HIRE", "HIRE", "NEUTRAL", "NO_HIRE", "STRONG_NO_HIRE"]
        assert res.risk_analysis.risk_level in ["LOW", "MEDIUM", "HIGH"]
        assert len(res.suggested_interview_questions) > 0


# ---------------------------------------------------------------------------
# Factory
# ---------------------------------------------------------------------------

class TestFactory:
    def test_returns_match_calculator(self):
        provider = MagicMock()
        svc = MagicMock()
        calc = make_match_calculator(provider, svc)
        assert isinstance(calc, MatchCalculator)
        assert calc._provider is provider
        assert calc._embedding_svc is svc
