"""Unit tests for ExplanationGenerator (P3-6).

All external I/O (Gemini API) is mocked so tests run fully offline.
Tests cover:
  - CandidateExplanation generation (happy path & LLM fallback)
  - RecruiterBrief generation (happy path & LLM fallback)
  - SkillGapAdvice generation (happy path, empty gaps, LLM fallback)
  - generate_all() concurrency (all three in one call)
  - Fallback logic: score thresholds, label mapping, recommendation labels
  - Prompt construction: fast_hint, skill gap formatting, score injection
  - Schema validation: field types, score clamping, list defaults
  - Factory function
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest

from app.ai.explanation_generator import (
    CandidateExplanation,
    ExplanationGenerator,
    LearningResource,
    RecruiterBrief,
    SkillGapAction,
    _SkillGapActionList,
    _candidate_prompt,
    _recruiter_prompt,
    _skill_gap_prompt,
    make_explanation_generator,
)
from app.ai.match_calculator import (
    DeepMatchResult,
    FastMatchResult,
    SectionScore,
    SkillGap,
)


# ---------------------------------------------------------------------------
# Shared helpers / fixtures
# ---------------------------------------------------------------------------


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


def _make_fast_result(score: float = 0.75) -> FastMatchResult:
    return FastMatchResult(
        candidate_id=uuid4(),
        job_id=uuid4(),
        overall_score=score,
        section_scores=[
            SectionScore(
                candidate_section="skills",
                job_section="requirements",
                score=score,
                weight=0.35,
            )
        ],
        sections_missing_candidate=[],
        sections_missing_job=[],
    )


def _make_deep_result(
    score: float = 0.75,
    recommendation: str = "good_match",
    num_gaps: int = 2,
) -> DeepMatchResult:
    from app.ai.match_calculator import SectionBreakdown

    gaps = [
        SkillGap(
            skill=f"Skill{i}",
            is_required=True,
            gap_severity="medium",
            suggestion=f"Learn Skill{i} via online course.",
        )
        for i in range(num_gaps)
    ]
    sections = [
        SectionBreakdown(section="skills", score=score, rationale="Good skill match."),
        SectionBreakdown(section="experience", score=score - 0.1, rationale="Slightly under required years."),
    ]
    return DeepMatchResult(
        overall_score=score,
        section_breakdown=sections,
        skill_gaps=gaps,
        candidate_explanation="You match well.",
        recruiter_summary="Strong candidate.",
        recommendation=recommendation,
    )


def _make_cv() -> MagicMock:
    edu = MagicMock()
    edu.degree = "Bachelor's"
    edu.field_of_study = "Computer Science"
    edu.institution = "Tech University"

    cert = MagicMock()
    cert.name = "AWS Solutions Architect"

    exp = MagicMock()
    exp.title = "Backend Engineer"
    exp.company = "StartupCo"
    exp.start_date = "2021-01"
    exp.end_date = "Present"
    exp.description = "Built REST APIs."
    exp.skills_used = ["Python", "FastAPI"]

    cv = MagicMock()
    cv.full_name = "Jane Doe"
    cv.total_experience_years = 3.0
    cv.skills = ["Python", "FastAPI", "Docker", "PostgreSQL"]
    cv.programming_languages = ["Python"]
    cv.educations = [edu]
    cv.certifications = [cert]
    cv.experiences = [exp]
    cv.professional_summary = "Passionate backend engineer with 3 years of experience."
    cv.projects = []
    return cv


def _make_jd() -> MagicMock:
    req_skill = MagicMock()
    req_skill.skill_name = "Python"
    req_skill.is_required = True
    req_skill.minimum_years = 3.0
    req_skill.proficiency_level = "advanced"

    jd = MagicMock()
    jd.job_title = "Senior Backend Engineer"
    jd.company_name = "TechCorp"
    jd.job_level = "senior"
    jd.job_type = "full-time"
    jd.location = "Remote"
    jd.min_experience_years = 5.0
    jd.education_level = "bachelor"
    jd.required_skills = [req_skill]
    jd.preferred_skills = []
    jd.role_summary = "Build scalable backend systems for millions of users."
    jd.responsibilities = "Design, implement and maintain microservices."
    jd.required_qualifications = "5+ years Python, FastAPI experience."
    jd.company_description = "Leading fintech company."
    return jd


def _make_gaps(n: int = 3) -> list[SkillGap]:
    severities = ["high", "medium", "low"]
    return [
        SkillGap(
            skill=f"Gap{i}",
            is_required=i < 2,
            gap_severity=severities[i % 3],
            suggestion=f"Study Gap{i}.",
        )
        for i in range(n)
    ]


# ---------------------------------------------------------------------------
# CandidateExplanation – happy path
# ---------------------------------------------------------------------------


class TestCandidateExplanationHappyPath:
    @pytest.mark.asyncio
    async def test_returns_candidate_explanation_object(self):
        fast = _make_fast_result(0.72)
        deep = _make_deep_result(0.72)
        cv = _make_cv()
        jd = _make_jd()

        expected = CandidateExplanation(
            headline="Great match!",
            strength_summary="Strong Python skills.",
            improvement_summary="Needs more cloud experience.",
            next_steps=["Apply now", "Study AWS"],
            encouragement="Keep going!",
            match_label="Good Match",
        )
        provider = _make_mock_provider(structured_result=expected)
        gen = ExplanationGenerator(provider=provider)

        result = await gen.candidate_explanation(cv, jd, fast, deep)

        assert isinstance(result, CandidateExplanation)
        assert result.headline == "Great match!"
        assert result.match_label == "Good Match"
        assert len(result.next_steps) == 2

    @pytest.mark.asyncio
    async def test_llm_called_once(self):
        fast = _make_fast_result(0.80)
        deep = _make_deep_result(0.80)
        cv = _make_cv()
        jd = _make_jd()

        expected = CandidateExplanation(headline="Excellent!", match_label="Excellent Match")
        provider = _make_mock_provider(structured_result=expected)
        gen = ExplanationGenerator(provider=provider)

        await gen.candidate_explanation(cv, jd, fast, deep)

        provider.generate_structured.assert_called_once()

    @pytest.mark.asyncio
    async def test_schema_passed_to_provider(self):
        fast = _make_fast_result(0.60)
        deep = _make_deep_result(0.60)
        cv = _make_cv()
        jd = _make_jd()

        expected = CandidateExplanation(match_label="Partial Match")
        provider = _make_mock_provider(structured_result=expected)
        gen = ExplanationGenerator(provider=provider)

        await gen.candidate_explanation(cv, jd, fast, deep)

        _, kwargs = provider.generate_structured.call_args
        assert kwargs["schema"] is CandidateExplanation


# ---------------------------------------------------------------------------
# CandidateExplanation – fallback
# ---------------------------------------------------------------------------


class TestCandidateExplanationFallback:
    @pytest.mark.asyncio
    async def test_fallback_on_llm_error(self):
        fast = _make_fast_result(0.55)
        deep = _make_deep_result(0.55, recommendation="partial_match")
        cv = _make_cv()
        jd = _make_jd()

        provider = _make_mock_provider(structured_raise=RuntimeError("API timeout"))
        gen = ExplanationGenerator(provider=provider)

        result = await gen.candidate_explanation(cv, jd, fast, deep)

        assert isinstance(result, CandidateExplanation)
        assert result.encouragement != ""
        assert len(result.next_steps) >= 1

    @pytest.mark.asyncio
    async def test_fallback_high_score_positive_headline(self):
        fast = _make_fast_result(0.85)
        deep = _make_deep_result(0.85, recommendation="strong_match")
        cv = _make_cv()
        jd = _make_jd()

        provider = _make_mock_provider(structured_raise=ValueError("Schema error"))
        gen = ExplanationGenerator(provider=provider)

        result = await gen.candidate_explanation(cv, jd, fast, deep)

        # High score should yield positive headline
        assert "strong" in result.headline.lower() or "match" in result.headline.lower()

    @pytest.mark.asyncio
    async def test_fallback_low_score_improvement_message(self):
        fast = _make_fast_result(0.25)
        deep = _make_deep_result(0.25, recommendation="weak_match")
        cv = _make_cv()
        jd = _make_jd()

        provider = _make_mock_provider(structured_raise=ConnectionError("Network"))
        gen = ExplanationGenerator(provider=provider)

        result = await gen.candidate_explanation(cv, jd, fast, deep)

        # Low score should mention gaps
        assert "strengthen" in result.headline.lower() or "area" in result.headline.lower()

    @pytest.mark.asyncio
    async def test_fallback_never_raises(self):
        """Even catastrophic provider failure must not raise from candidate_explanation."""
        fast = _make_fast_result(0.50)
        deep = _make_deep_result(0.50)
        cv = _make_cv()
        jd = _make_jd()

        provider = _make_mock_provider(structured_raise=Exception("Catastrophic"))
        gen = ExplanationGenerator(provider=provider)

        result = await gen.candidate_explanation(cv, jd, fast, deep)
        assert isinstance(result, CandidateExplanation)


# ---------------------------------------------------------------------------
# RecruiterBrief – happy path
# ---------------------------------------------------------------------------


class TestRecruiterBriefHappyPath:
    @pytest.mark.asyncio
    async def test_returns_recruiter_brief_object(self):
        fast = _make_fast_result(0.78)
        deep = _make_deep_result(0.78, recommendation="good_match")
        cv = _make_cv()
        jd = _make_jd()

        expected = RecruiterBrief(
            verdict="Strong backend profile.",
            key_strengths=["Python expert", "FastAPI experience"],
            risk_flags=["Only 3 years vs 5 required"],
            screening_questions=["Tell me about your biggest API project."],
            recommendation="phone_screen",
            fast_score=0.0,
            deep_score=0.0,
        )
        provider = _make_mock_provider(structured_result=expected)
        gen = ExplanationGenerator(provider=provider)

        result = await gen.recruiter_brief(cv, jd, fast, deep)

        assert isinstance(result, RecruiterBrief)
        assert result.recommendation == "phone_screen"
        assert len(result.key_strengths) == 2

    @pytest.mark.asyncio
    async def test_scores_always_overwritten_with_actual(self):
        """Provider may return wrong scores – we overwrite them with actual values."""
        fast = _make_fast_result(0.73)
        deep = _make_deep_result(0.80)
        cv = _make_cv()
        jd = _make_jd()

        expected = RecruiterBrief(
            verdict="Good fit.",
            recommendation="proceed_to_interview",
            fast_score=0.99,  # wrong – should be overwritten
            deep_score=0.01,  # wrong – should be overwritten
        )
        provider = _make_mock_provider(structured_result=expected)
        gen = ExplanationGenerator(provider=provider)

        result = await gen.recruiter_brief(cv, jd, fast, deep)

        assert result.fast_score == pytest.approx(0.73, abs=0.001)
        assert result.deep_score == pytest.approx(0.80, abs=0.001)

    @pytest.mark.asyncio
    async def test_schema_passed_to_provider(self):
        fast = _make_fast_result(0.65)
        deep = _make_deep_result(0.65)
        cv = _make_cv()
        jd = _make_jd()

        provider = _make_mock_provider(structured_result=RecruiterBrief(recommendation="phone_screen"))
        gen = ExplanationGenerator(provider=provider)

        await gen.recruiter_brief(cv, jd, fast, deep)

        _, kwargs = provider.generate_structured.call_args
        assert kwargs["schema"] is RecruiterBrief


# ---------------------------------------------------------------------------
# RecruiterBrief – fallback
# ---------------------------------------------------------------------------


class TestRecruiterBriefFallback:
    @pytest.mark.asyncio
    async def test_fallback_on_llm_error(self):
        fast = _make_fast_result(0.82)
        deep = _make_deep_result(0.82, recommendation="strong_match")
        cv = _make_cv()
        jd = _make_jd()

        provider = _make_mock_provider(structured_raise=RuntimeError("Quota exceeded"))
        gen = ExplanationGenerator(provider=provider)

        result = await gen.recruiter_brief(cv, jd, fast, deep)

        assert isinstance(result, RecruiterBrief)
        assert result.recommendation == "proceed_to_interview"
        assert result.fast_score == pytest.approx(0.82, abs=0.001)
        assert result.deep_score == pytest.approx(0.82, abs=0.001)

    @pytest.mark.parametrize("score,expected_rec", [
        (0.85, "proceed_to_interview"),
        (0.80, "proceed_to_interview"),
        (0.65, "phone_screen"),
        (0.60, "phone_screen"),
        (0.45, "hold_for_later"),
        (0.40, "hold_for_later"),
        (0.39, "reject"),
        (0.10, "reject"),
    ])
    @pytest.mark.asyncio
    async def test_fallback_recommendation_thresholds(self, score: float, expected_rec: str):
        fast = _make_fast_result(score)
        deep = _make_deep_result(score)
        cv = _make_cv()
        jd = _make_jd()

        provider = _make_mock_provider(structured_raise=RuntimeError("LLM down"))
        gen = ExplanationGenerator(provider=provider)

        result = await gen.recruiter_brief(cv, jd, fast, deep)
        assert result.recommendation == expected_rec

    @pytest.mark.asyncio
    async def test_fallback_never_raises(self):
        fast = _make_fast_result(0.50)
        deep = _make_deep_result(0.50)
        cv = _make_cv()
        jd = _make_jd()

        provider = _make_mock_provider(structured_raise=Exception("Fatal"))
        gen = ExplanationGenerator(provider=provider)

        result = await gen.recruiter_brief(cv, jd, fast, deep)
        assert isinstance(result, RecruiterBrief)


# ---------------------------------------------------------------------------
# SkillGapAdvice – happy path
# ---------------------------------------------------------------------------


class TestSkillGapAdviceHappyPath:
    @pytest.mark.asyncio
    async def test_returns_list_of_skill_gap_actions(self):
        jd = _make_jd()
        gaps = _make_gaps(2)

        actions = [
            SkillGapAction(
                skill="Kubernetes",
                gap_severity="high",
                is_required=True,
                why_it_matters="Core infrastructure skill for the role.",
                action_steps=["Complete CKA course", "Build demo cluster"],
                resources=[
                    LearningResource(
                        title="Kubernetes Official Docs",
                        type="documentation",
                        url="https://kubernetes.io/docs",
                        estimated_hours=20,
                    )
                ],
                estimated_weeks=8,
            )
        ]
        expected = _SkillGapActionList(items=actions)
        provider = _make_mock_provider(structured_result=expected)
        gen = ExplanationGenerator(provider=provider)

        result = await gen.skill_gap_advice(gaps, jd)

        assert isinstance(result, list)
        assert len(result) == 1
        assert result[0].skill == "Kubernetes"
        assert result[0].estimated_weeks == 8
        assert len(result[0].resources) == 1

    @pytest.mark.asyncio
    async def test_empty_gaps_returns_empty_without_llm_call(self):
        jd = _make_jd()
        provider = _make_mock_provider(structured_result=_SkillGapActionList(items=[]))
        gen = ExplanationGenerator(provider=provider)

        result = await gen.skill_gap_advice([], jd)

        assert result == []
        provider.generate_structured.assert_not_called()

    @pytest.mark.asyncio
    async def test_truncates_gaps_to_top_5(self):
        jd = _make_jd()
        gaps = _make_gaps(10)  # 10 gaps provided

        provider = _make_mock_provider(structured_result=_SkillGapActionList(items=[]))
        gen = ExplanationGenerator(provider=provider)

        await gen.skill_gap_advice(gaps, jd)

        # Prompt should only include top 5
        call_kwargs = provider.generate_structured.call_args[1]
        prompt: str = call_kwargs["prompt"]
        # Gaps 5-9 (index 5+) should NOT appear in prompt
        assert "Gap5" not in prompt
        assert "Gap4" in prompt  # index 4 is the 5th item, should be included

    @pytest.mark.asyncio
    async def test_schema_is_skill_gap_action_list(self):
        jd = _make_jd()
        gaps = _make_gaps(1)

        provider = _make_mock_provider(structured_result=_SkillGapActionList(items=[]))
        gen = ExplanationGenerator(provider=provider)

        await gen.skill_gap_advice(gaps, jd)

        _, kwargs = provider.generate_structured.call_args
        assert kwargs["schema"] is _SkillGapActionList


# ---------------------------------------------------------------------------
# SkillGapAdvice – fallback
# ---------------------------------------------------------------------------


class TestSkillGapAdviceFallback:
    @pytest.mark.asyncio
    async def test_fallback_on_llm_error_preserves_gaps(self):
        jd = _make_jd()
        gaps = _make_gaps(3)

        provider = _make_mock_provider(structured_raise=RuntimeError("LLM error"))
        gen = ExplanationGenerator(provider=provider)

        result = await gen.skill_gap_advice(gaps, jd)

        assert isinstance(result, list)
        assert len(result) == 3
        assert result[0].skill == "Gap0"
        assert result[1].skill == "Gap1"
        assert result[2].skill == "Gap2"

    @pytest.mark.asyncio
    async def test_fallback_preserves_severity_and_required(self):
        jd = _make_jd()
        gaps = [
            SkillGap(skill="Kubernetes", is_required=True, gap_severity="high", suggestion="Take CKA."),
            SkillGap(skill="Terraform", is_required=False, gap_severity="low", suggestion=""),
        ]

        provider = _make_mock_provider(structured_raise=ValueError("Parsing failed"))
        gen = ExplanationGenerator(provider=provider)

        result = await gen.skill_gap_advice(gaps, jd)

        k8s = result[0]
        assert k8s.skill == "Kubernetes"
        assert k8s.is_required is True
        assert k8s.gap_severity == "high"
        assert "CKA" in k8s.action_steps[0]

        tf = result[1]
        assert tf.skill == "Terraform"
        assert tf.is_required is False

    @pytest.mark.asyncio
    async def test_fallback_empty_suggestion_still_works(self):
        jd = _make_jd()
        gaps = [SkillGap(skill="Redis", is_required=True, gap_severity="medium", suggestion="")]

        provider = _make_mock_provider(structured_raise=RuntimeError("Oops"))
        gen = ExplanationGenerator(provider=provider)

        result = await gen.skill_gap_advice(gaps, jd)

        assert result[0].skill == "Redis"
        assert len(result[0].action_steps) >= 1  # fallback provides a default step


# ---------------------------------------------------------------------------
# generate_all() – concurrency
# ---------------------------------------------------------------------------


class TestGenerateAll:
    @pytest.mark.asyncio
    async def test_returns_all_three_results(self):
        fast = _make_fast_result(0.70)
        deep = _make_deep_result(0.70, num_gaps=2)
        cv = _make_cv()
        jd = _make_jd()

        explanation = CandidateExplanation(headline="Nice!", match_label="Good Match")
        brief = RecruiterBrief(verdict="Good candidate.", recommendation="phone_screen")
        advice_list = _SkillGapActionList(
            items=[SkillGapAction(skill="Gap0", gap_severity="medium", is_required=True)]
        )

        provider = MagicMock()
        provider.generate_structured = AsyncMock(
            side_effect=[explanation, brief, advice_list]
        )
        gen = ExplanationGenerator(provider=provider)

        exp, rec, adv = await gen.generate_all(cv, jd, fast, deep)

        assert isinstance(exp, CandidateExplanation)
        assert isinstance(rec, RecruiterBrief)
        assert isinstance(adv, list)
        assert exp.headline == "Nice!"
        assert rec.recommendation == "phone_screen"

    @pytest.mark.asyncio
    async def test_generate_all_calls_provider_three_times(self):
        fast = _make_fast_result(0.65)
        deep = _make_deep_result(0.65, num_gaps=1)
        cv = _make_cv()
        jd = _make_jd()

        provider = MagicMock()
        provider.generate_structured = AsyncMock(
            side_effect=[
                CandidateExplanation(match_label="Partial Match"),
                RecruiterBrief(recommendation="hold_for_later"),
                _SkillGapActionList(items=[]),
            ]
        )
        gen = ExplanationGenerator(provider=provider)

        await gen.generate_all(cv, jd, fast, deep)

        assert provider.generate_structured.call_count == 3

    @pytest.mark.asyncio
    async def test_generate_all_with_no_gaps(self):
        fast = _make_fast_result(0.90)
        deep = _make_deep_result(0.90, num_gaps=0)
        cv = _make_cv()
        jd = _make_jd()

        provider = MagicMock()
        provider.generate_structured = AsyncMock(
            side_effect=[
                CandidateExplanation(match_label="Excellent Match"),
                RecruiterBrief(recommendation="proceed_to_interview"),
            ]
        )
        gen = ExplanationGenerator(provider=provider)

        exp, rec, adv = await gen.generate_all(cv, jd, fast, deep)

        # No gaps → skill_gap_advice skips LLM, only 2 LLM calls
        assert provider.generate_structured.call_count == 2
        assert adv == []

    @pytest.mark.asyncio
    async def test_generate_all_partial_failure_still_returns(self):
        """Even if one generator fails, the others succeed via their own fallbacks."""
        fast = _make_fast_result(0.55)
        deep = _make_deep_result(0.55, num_gaps=1)
        cv = _make_cv()
        jd = _make_jd()

        provider = MagicMock()
        provider.generate_structured = AsyncMock(
            side_effect=[
                CandidateExplanation(match_label="Partial Match"),
                RuntimeError("Brief LLM failed"),  # recruiter_brief fails
                _SkillGapActionList(items=[]),
            ]
        )
        gen = ExplanationGenerator(provider=provider)

        exp, rec, adv = await gen.generate_all(cv, jd, fast, deep)

        assert isinstance(exp, CandidateExplanation)
        assert isinstance(rec, RecruiterBrief)  # fallback kicks in
        assert isinstance(adv, list)


# ---------------------------------------------------------------------------
# Prompt builders
# ---------------------------------------------------------------------------


class TestPromptBuilders:
    def test_candidate_prompt_contains_score(self):
        fast = _make_fast_result(0.74)
        deep = _make_deep_result(0.74)
        cv = _make_cv()
        jd = _make_jd()

        prompt = _candidate_prompt(cv, jd, fast, deep)

        assert "74%" in prompt
        assert "Jane Doe" in prompt
        assert "Senior Backend Engineer" in prompt

    def test_candidate_prompt_contains_skill_gaps(self):
        fast = _make_fast_result(0.60)
        deep = _make_deep_result(0.60, num_gaps=3)
        cv = _make_cv()
        jd = _make_jd()

        prompt = _candidate_prompt(cv, jd, fast, deep)
        assert "Skill0" in prompt
        assert "Skill1" in prompt

    def test_recruiter_prompt_contains_both_scores(self):
        fast = _make_fast_result(0.71)
        deep = _make_deep_result(0.83)
        cv = _make_cv()
        jd = _make_jd()

        prompt = _recruiter_prompt(cv, jd, fast, deep)

        assert "0.7100" in prompt
        assert "0.8300" in prompt

    def test_recruiter_prompt_mentions_missing_sections(self):
        fast = FastMatchResult(
            candidate_id=uuid4(),
            job_id=uuid4(),
            overall_score=0.55,
            sections_missing_candidate=["projects"],
            sections_missing_job=["preferred"],
        )
        deep = _make_deep_result(0.55)
        cv = _make_cv()
        jd = _make_jd()

        prompt = _recruiter_prompt(cv, jd, fast, deep)

        assert "projects" in prompt
        assert "preferred" in prompt

    def test_skill_gap_prompt_contains_gap_names(self):
        jd = _make_jd()
        gaps = _make_gaps(3)

        prompt = _skill_gap_prompt(gaps, jd)

        assert "Gap0" in prompt
        assert "Gap1" in prompt
        assert "Gap2" in prompt
        assert "Senior Backend Engineer" in prompt

    def test_skill_gap_prompt_includes_role_summary(self):
        jd = _make_jd()
        jd.role_summary = "Build real-time data pipelines for fintech."
        gaps = _make_gaps(1)

        prompt = _skill_gap_prompt(gaps, jd)

        assert "real-time data pipelines" in prompt

    def test_candidate_prompt_no_crash_with_empty_cv(self):
        """Prompt builder must handle minimal/empty CV gracefully."""
        fast = _make_fast_result(0.30)
        deep = _make_deep_result(0.30, num_gaps=0)
        jd = _make_jd()

        cv = MagicMock()
        cv.full_name = ""
        cv.total_experience_years = 0.0
        cv.skills = []
        cv.educations = []
        cv.certifications = []
        cv.professional_summary = ""

        # Should not raise
        prompt = _candidate_prompt(cv, jd, fast, deep)
        assert isinstance(prompt, str)
        assert len(prompt) > 0


# ---------------------------------------------------------------------------
# Schema validation
# ---------------------------------------------------------------------------


class TestSchemaValidation:
    def test_candidate_explanation_defaults(self):
        obj = CandidateExplanation()
        assert obj.headline == ""
        assert obj.next_steps == []
        assert obj.match_label == ""

    def test_recruiter_brief_score_defaults(self):
        obj = RecruiterBrief()
        assert obj.fast_score == 0.0
        assert obj.deep_score == 0.0
        assert obj.key_strengths == []
        assert obj.risk_flags == []
        assert obj.screening_questions == []

    def test_skill_gap_action_defaults(self):
        obj = SkillGapAction(skill="Python")
        assert obj.skill == "Python"
        assert obj.gap_severity == "medium"
        assert obj.is_required is True
        assert obj.action_steps == []
        assert obj.resources == []
        assert obj.estimated_weeks == 0

    def test_learning_resource_defaults(self):
        obj = LearningResource()
        assert obj.title == ""
        assert obj.type == ""
        assert obj.url == ""
        assert obj.estimated_hours == 0

    def test_skill_gap_action_list_wrapper(self):
        actions = [SkillGapAction(skill="Go"), SkillGapAction(skill="Rust")]
        wrapper = _SkillGapActionList(items=actions)
        assert len(wrapper.items) == 2
        assert wrapper.items[0].skill == "Go"


# ---------------------------------------------------------------------------
# Factory function
# ---------------------------------------------------------------------------


class TestFactory:
    def test_make_explanation_generator_returns_instance(self):
        provider = MagicMock()
        gen = make_explanation_generator(provider)
        assert isinstance(gen, ExplanationGenerator)

    def test_make_explanation_generator_stores_provider(self):
        provider = MagicMock()
        gen = make_explanation_generator(provider)
        assert gen._provider is provider
