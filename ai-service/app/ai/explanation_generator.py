"""Explanation Generator – LLM-powered human-readable explanations + skill gap advice.

This module builds on top of the match results produced by ``MatchCalculator``
and uses Gemini to generate three distinct types of output:

1. **CandidateExplanation**: A personalised, encouraging, actionable explanation
   for the candidate explaining their match score and what to do next.

2. **RecruiterBrief**: A concise, structured brief for the recruiter/hiring manager
   summarising match quality, key strengths, risk flags, and a screening recommendation.

3. **SkillGapAdvice**: A dedicated, actionable learning roadmap for each skill gap
   found by the Deep Match, with resource recommendations and timelines.

Design decisions:
- **Separation of concerns**: ``MatchCalculator`` owns scoring; this module owns
  *communication* of those scores to humans.  The two concerns evolve independently.
- **Audience-aware language**: Candidate copy is empathetic and forward-looking;
  Recruiter copy is crisp, professional, and data-backed.
- **Structured output (Pydantic → Gemini)**: Every response schema is strictly typed
  so callers never need to parse free text.
- **Graceful fallback**: LLM errors produce a minimal, still-useful object rather
  than raising (never causes a 500 for the caller).
- **No database I/O here**: pure in-memory generation; persistence is the caller's
  responsibility.
"""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING

from pydantic import BaseModel, Field

if TYPE_CHECKING:
    from app.ai.cv_extractor import CVExtractedData
    from app.ai.jd_extractor import JDExtractedData
    from app.ai.match_calculator import DeepMatchResult, FastMatchResult, SkillGap
    from app.integrations.providers import AIProvider

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Output schemas
# ---------------------------------------------------------------------------


class LearningResource(BaseModel):
    """A single recommended resource for closing a skill gap."""

    title: str = Field(default="", description="Name of the course, book, or resource.")
    type: str = Field(
        default="",
        description="Resource type: 'course', 'book', 'documentation', 'project', 'certification'.",
    )
    url: str = Field(default="", description="URL to the resource (empty if N/A).")
    estimated_hours: int = Field(
        default=0,
        description="Estimated hours to complete (0 if unknown).",
    )


class SkillGapAction(BaseModel):
    """Actionable learning plan for a single skill gap."""

    skill: str = Field(description="The missing skill or qualification.")
    gap_severity: str = Field(
        default="medium",
        description="Severity level: 'low', 'medium', or 'high'.",
    )
    is_required: bool = Field(
        default=True,
        description="True if this skill was a hard requirement; False if nice-to-have.",
    )
    why_it_matters: str = Field(
        default="",
        description="1 sentence explaining why this skill matters for the specific role.",
    )
    action_steps: list[str] = Field(
        default_factory=list,
        description="Ordered list of 2-4 concrete steps the candidate should take.",
    )
    resources: list[LearningResource] = Field(
        default_factory=list,
        description="Up to 3 recommended learning resources.",
    )
    estimated_weeks: int = Field(
        default=0,
        description="Rough number of weeks to achieve working proficiency (0 if unknown).",
    )


class CandidateExplanation(BaseModel):
    """Personalised, candidate-facing explanation of the match result.

    Language is empathetic, constructive, and action-oriented.
    Suitable for display on the candidate's job-match detail page.
    """

    headline: str = Field(
        default="",
        description=(
            "One-sentence headline summarising the match result in candidate-friendly language, "
            "e.g. 'You're a strong match for this role!' or 'There are a few gaps to address.'"
        ),
    )
    strength_summary: str = Field(
        default="",
        description=(
            "2-3 sentences highlighting the candidate's key strengths relative to this job. "
            "Be specific – mention actual skills, years, or technologies."
        ),
    )
    improvement_summary: str = Field(
        default="",
        description=(
            "1-2 sentences addressing the most important gaps in a constructive tone. "
            "Focus on what the candidate CAN do, not what they can't."
        ),
    )
    next_steps: list[str] = Field(
        default_factory=list,
        description="2-4 concrete next steps the candidate should take (e.g. apply, learn X, update CV).",
    )
    encouragement: str = Field(
        default="",
        description="One uplifting closing sentence to motivate the candidate regardless of score.",
    )
    match_label: str = Field(
        default="",
        description=(
            "Human-readable match label: 'Excellent Match', 'Good Match', "
            "'Partial Match', 'Weak Match', or 'Not Recommended'."
        ),
    )


class RecruiterBrief(BaseModel):
    """Crisp, data-backed brief for the recruiter or hiring manager.

    Designed for scanning in under 30 seconds during high-volume screening.
    """

    verdict: str = Field(
        default="",
        description=(
            "One-sentence verdict, e.g. 'Strong technical fit – recommend phone screen.' "
            "or 'Significant experience gap – consider for junior track.'"
        ),
    )
    key_strengths: list[str] = Field(
        default_factory=list,
        description="Bullet list of 3-5 specific candidate strengths aligned to the JD.",
    )
    risk_flags: list[str] = Field(
        default_factory=list,
        description=(
            "Bullet list of up to 3 concrete concerns or red flags (e.g. "
            "'Only 1 year of Python vs 3 required', 'No cloud experience mentioned')."
        ),
    )
    screening_questions: list[str] = Field(
        default_factory=list,
        description=(
            "2-4 targeted phone-screen or interview questions designed to probe "
            "the identified risk flags or verify key claims."
        ),
    )
    recommendation: str = Field(
        default="",
        description=(
            "Recommended action: 'proceed_to_interview', 'phone_screen', "
            "'hold_for_later', 'reject'."
        ),
    )
    fast_score: float = Field(
        default=0.0,
        ge=0.0,
        le=1.0,
        description="Vector-based fast match score (0.0-1.0) passed in for reference.",
    )
    deep_score: float = Field(
        default=0.0,
        ge=0.0,
        le=1.0,
        description="LLM-based deep match score (0.0-1.0) passed in for reference.",
    )


# ---------------------------------------------------------------------------
# System prompts (constants, not repeated per call)
# ---------------------------------------------------------------------------

_CANDIDATE_SYSTEM_PROMPT = (
    "You are a supportive and knowledgeable career coach.\n\n"
    "Your job is to explain a job-match analysis result to a job seeker in a way that is:\n"
    "- Encouraging and empathetic – acknowledge effort and potential.\n"
    "- Honest but constructive – do not sugar-coat major gaps, but frame them as growth opportunities.\n"
    "- Specific and actionable – mention actual skill names, technologies, or experience areas.\n"
    "- Concise – candidates skim; every sentence must earn its place.\n\n"
    "Rules:\n"
    "- Do NOT use the word 'unfortunately'.\n"
    "- Do NOT repeat the job title or company name excessively.\n"
    "- next_steps should be imperative verbs (e.g. 'Highlight your FastAPI experience', 'Complete AWS Cloud Practitioner').\n"
    "- Return ONLY the JSON object, no preamble or commentary.\n"
)

_RECRUITER_SYSTEM_PROMPT = (
    "You are an expert technical recruiter producing a concise screening brief.\n\n"
    "Your job is to summarise a candidate-to-job match for a busy hiring manager who has "
    "less than 30 seconds per profile. Be:\n"
    "- Data-driven: reference actual skills, years, and match scores.\n"
    "- Blunt: avoid vague praise. Specific observations only.\n"
    "- Actionable: every risk flag must map to a screening question.\n\n"
    "Recommendation thresholds:\n"
    "  * deep_score >= 0.80 → 'proceed_to_interview'\n"
    "  * deep_score >= 0.60 → 'phone_screen'\n"
    "  * deep_score >= 0.40 → 'hold_for_later'\n"
    "  * deep_score <  0.40 → 'reject'\n\n"
    "Return ONLY the JSON object.\n"
)

_SKILL_GAP_SYSTEM_PROMPT = (
    "You are a senior software engineer and career mentor creating a personalised learning roadmap.\n\n"
    "For each skill gap provided, produce an honest, practical, and opinionated action plan:\n"
    "- action_steps: concrete, ordered steps (not vague like 'learn Python').\n"
    "- resources: real, well-known resources (Coursera, official docs, book titles).\n"
    "  Include a realistic URL when possible (e.g. https://docs.python.org).\n"
    "- estimated_weeks: be realistic – do not say 1 week for a complex skill.\n"
    "- why_it_matters: tie the skill directly to the role's responsibilities.\n\n"
    "Return ONLY the JSON array of SkillGapAction objects.\n"
)


# ---------------------------------------------------------------------------
# Prompt builders
# ---------------------------------------------------------------------------

def _candidate_prompt(
    cv_data: "CVExtractedData",
    jd_data: "JDExtractedData",
    fast: "FastMatchResult",
    deep: "DeepMatchResult",
) -> str:
    skill_gaps_text = (
        "; ".join(
            f"{g.skill} ({g.gap_severity}, {'required' if g.is_required else 'preferred'})"
            for g in deep.skill_gaps[:8]
        )
        or "None identified"
    )
    section_scores_text = "; ".join(
        f"{b.section}={b.score:.2f}" for b in deep.section_breakdown
    ) or "N/A"

    return (
        f"{_CANDIDATE_SYSTEM_PROMPT}\n\n"
        f"MATCH CONTEXT:\n"
        f"- Candidate: {cv_data.full_name or 'Candidate'}\n"
        f"- Role: {jd_data.job_title or 'the position'} at {jd_data.company_name or 'the company'}\n"
        f"- Fast Match Score: {fast.overall_score:.0%}\n"
        f"- Deep Match Score: {deep.overall_score:.0%}\n"
        f"- Recommendation: {deep.recommendation}\n"
        f"- Section scores: {section_scores_text}\n"
        f"- Skill gaps: {skill_gaps_text}\n\n"
        f"CANDIDATE SUMMARY:\n"
        f"- Experience: {cv_data.total_experience_years:.1f} years\n"
        f"- Top skills: {', '.join(cv_data.skills[:20]) or 'Not listed'}\n"
        f"- Education: "
        + (
            f"{cv_data.educations[0].degree} in {cv_data.educations[0].field_of_study}"
            if cv_data.educations
            else "Not specified"
        )
        + f"\n\nJOB REQUIREMENTS SUMMARY:\n"
        f"- Required skills: {', '.join(s.skill_name for s in jd_data.required_skills[:15]) or 'Not listed'}\n"
        f"- Min experience: {jd_data.min_experience_years:.0f} years\n\n"
        "Generate the candidate-facing explanation JSON."
    )


def _recruiter_prompt(
    cv_data: "CVExtractedData",
    jd_data: "JDExtractedData",
    fast: "FastMatchResult",
    deep: "DeepMatchResult",
) -> str:
    section_breakdown_text = "\n".join(
        f"  - {b.section}: {b.score:.2f} — {b.rationale}"
        for b in deep.section_breakdown
    ) or "  N/A"

    skill_gaps_text = "\n".join(
        f"  - [{g.gap_severity.upper()}] {g.skill} "
        f"({'required' if g.is_required else 'preferred'}) — {g.suggestion}"
        for g in deep.skill_gaps[:6]
    ) or "  None identified"

    missing_c = ", ".join(fast.sections_missing_candidate) or "None"
    missing_j = ", ".join(fast.sections_missing_job) or "None"

    return (
        f"{_RECRUITER_SYSTEM_PROMPT}\n\n"
        f"SCORES:\n"
        f"  fast_score={fast.overall_score:.4f}, deep_score={deep.overall_score:.4f}\n\n"
        f"CANDIDATE:\n"
        f"  Name: {cv_data.full_name or 'Unknown'}\n"
        f"  Total experience: {cv_data.total_experience_years:.1f} years\n"
        f"  Skills ({len(cv_data.skills)}): {', '.join(cv_data.skills[:30]) or 'None'}\n"
        f"  Education: "
        + (
            f"{cv_data.educations[0].degree} in {cv_data.educations[0].field_of_study} "
            f"from {cv_data.educations[0].institution}"
            if cv_data.educations
            else "Not specified"
        )
        + f"\n  Certifications: {'; '.join(c.name for c in cv_data.certifications) or 'None'}\n"
        f"  Missing CV sections: {missing_c}\n\n"
        f"JOB:\n"
        f"  Title: {jd_data.job_title} | Level: {jd_data.job_level or 'N/A'}\n"
        f"  Min experience: {jd_data.min_experience_years:.0f} years\n"
        f"  Required skills: {', '.join(s.skill_name for s in jd_data.required_skills[:20]) or 'None'}\n"
        f"  Missing JD sections: {missing_j}\n\n"
        f"SECTION BREAKDOWN:\n{section_breakdown_text}\n\n"
        f"SKILL GAPS:\n{skill_gaps_text}\n\n"
        f"Generate the recruiter brief JSON. "
        f"Set fast_score={fast.overall_score:.4f} and deep_score={deep.overall_score:.4f} in the response."
    )


def _skill_gap_prompt(
    gaps: "list[SkillGap]",
    jd_data: "JDExtractedData",
) -> str:
    gaps_list = "\n".join(
        f"  {i+1}. {g.skill} | required={g.is_required} | severity={g.gap_severity}"
        + (f" | hint: {g.suggestion}" if g.suggestion else "")
        for i, g in enumerate(gaps)
    )

    return (
        f"{_SKILL_GAP_SYSTEM_PROMPT}\n\n"
        f"ROLE CONTEXT:\n"
        f"  Job title: {jd_data.job_title or 'Software Engineer'}\n"
        f"  Level: {jd_data.job_level or 'mid'}\n"
        f"  Role summary: {jd_data.role_summary[:300] or 'Not provided'}\n\n"
        f"SKILL GAPS TO ADDRESS ({len(gaps)}):\n{gaps_list}\n\n"
        f"For each gap, return a SkillGapAction JSON object in an array. "
        f"Prioritise high-severity required gaps first."
    )


# ---------------------------------------------------------------------------
# Pydantic wrapper for gap array (needed for generate_structured)
# ---------------------------------------------------------------------------

class _SkillGapActionList(BaseModel):
    """Wrapper so Gemini structured output can return an array of SkillGapAction."""
    items: list[SkillGapAction] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# ExplanationGenerator
# ---------------------------------------------------------------------------


class ExplanationGenerator:
    """Generate human-readable explanations and skill gap advice from match results.

    Usage::

        gen = ExplanationGenerator(provider=GeminiAIProvider())

        # Candidate-facing explanation
        explanation = await gen.candidate_explanation(cv_data, jd_data, fast, deep)

        # Recruiter brief
        brief = await gen.recruiter_brief(cv_data, jd_data, fast, deep)

        # Skill gap learning plan (only if deep.skill_gaps is non-empty)
        advice = await gen.skill_gap_advice(deep.skill_gaps, jd_data)

        # All three in one call (recommended for API endpoints)
        explanation, brief, advice = await gen.generate_all(cv_data, jd_data, fast, deep)
    """

    def __init__(self, provider: "AIProvider") -> None:
        self._provider = provider

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def candidate_explanation(
        self,
        cv_data: "CVExtractedData",
        jd_data: "JDExtractedData",
        fast: "FastMatchResult",
        deep: "DeepMatchResult",
    ) -> CandidateExplanation:
        """Generate a personalised, encouraging explanation for the candidate.

        Returns a ``CandidateExplanation`` with headline, strength summary,
        improvement hints, and next steps.  Falls back gracefully on LLM errors.
        """
        prompt = _candidate_prompt(cv_data, jd_data, fast, deep)
        try:
            result: CandidateExplanation = await self._provider.generate_structured(  # type: ignore[assignment]
                prompt=prompt,
                schema=CandidateExplanation,
            )
            logger.info(
                "candidate_explanation: generated for '%s' (deep=%.3f, label=%s)",
                cv_data.full_name or "<unknown>",
                deep.overall_score,
                result.match_label,
            )
            return result
        except Exception as exc:
            logger.error("candidate_explanation: LLM failed (%s) – using fallback.", exc)
            return self._candidate_fallback(fast, deep)

    async def recruiter_brief(
        self,
        cv_data: "CVExtractedData",
        jd_data: "JDExtractedData",
        fast: "FastMatchResult",
        deep: "DeepMatchResult",
    ) -> RecruiterBrief:
        """Generate a concise recruiter brief with verdict, flags, and screening questions.

        Falls back to a minimal brief derived from numeric scores if the LLM fails.
        """
        prompt = _recruiter_prompt(cv_data, jd_data, fast, deep)
        try:
            result: RecruiterBrief = await self._provider.generate_structured(  # type: ignore[assignment]
                prompt=prompt,
                schema=RecruiterBrief,
            )
            # Ensure scores are always populated (LLM might not set them)
            result.fast_score = round(fast.overall_score, 4)
            result.deep_score = round(deep.overall_score, 4)
            logger.info(
                "recruiter_brief: generated for '%s' → %s (fast=%.3f, deep=%.3f)",
                cv_data.full_name or "<unknown>",
                result.recommendation,
                fast.overall_score,
                deep.overall_score,
            )
            return result
        except Exception as exc:
            logger.error("recruiter_brief: LLM failed (%s) – using fallback.", exc)
            return self._recruiter_fallback(fast, deep)

    async def skill_gap_advice(
        self,
        gaps: "list[SkillGap]",
        jd_data: "JDExtractedData",
    ) -> list[SkillGapAction]:
        """Generate actionable learning plans for each skill gap.

        Args:
            gaps: List of ``SkillGap`` objects from ``DeepMatchResult.skill_gaps``.
            jd_data: Job description data for role context.

        Returns:
            List of ``SkillGapAction`` objects, one per gap (may be empty if no
            gaps provided).  Falls back to basic gap objects on LLM error.
        """
        if not gaps:
            logger.debug("skill_gap_advice: no gaps provided – returning empty list.")
            return []

        # Limit to top 5 gaps to keep prompt token count manageable
        top_gaps = gaps[:5]
        prompt = _skill_gap_prompt(top_gaps, jd_data)
        try:
            result: _SkillGapActionList = await self._provider.generate_structured(  # type: ignore[assignment]
                prompt=prompt,
                schema=_SkillGapActionList,
            )
            advice = result.items
            logger.info(
                "skill_gap_advice: generated %d action plans for %d gaps.",
                len(advice),
                len(top_gaps),
            )
            return advice
        except Exception as exc:
            logger.error("skill_gap_advice: LLM failed (%s) – using basic fallback.", exc)
            return self._gap_advice_fallback(top_gaps)

    async def generate_all(
        self,
        cv_data: "CVExtractedData",
        jd_data: "JDExtractedData",
        fast: "FastMatchResult",
        deep: "DeepMatchResult",
    ) -> tuple[CandidateExplanation, RecruiterBrief, list[SkillGapAction]]:
        """Run all three generators concurrently and return results.

        This is the recommended entry point for API endpoints that need
        all three outputs at once.  Uses ``asyncio.gather`` to parallelise
        the three LLM calls, minimising total wall-clock time.

        Returns:
            (CandidateExplanation, RecruiterBrief, list[SkillGapAction])
        """
        import asyncio

        explanation, brief, advice = await asyncio.gather(
            self.candidate_explanation(cv_data, jd_data, fast, deep),
            self.recruiter_brief(cv_data, jd_data, fast, deep),
            self.skill_gap_advice(deep.skill_gaps, jd_data),
        )
        logger.info(
            "generate_all: complete – explanation=%s, brief=%s, advice=%d gaps",
            explanation.match_label,
            brief.recommendation,
            len(advice),
        )
        return explanation, brief, advice

    # ------------------------------------------------------------------
    # Private fallback helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _candidate_fallback(
        fast: "FastMatchResult",
        deep: "DeepMatchResult",
    ) -> CandidateExplanation:
        """Minimal candidate explanation derived purely from numeric scores."""
        score = deep.overall_score
        label_map = {
            "strong_match": "Excellent Match",
            "good_match": "Good Match",
            "partial_match": "Partial Match",
            "weak_match": "Weak Match",
            "not_recommended": "Not Recommended",
        }
        label = label_map.get(deep.recommendation, "Match Result")
        headline = (
            "You're a strong match for this role!"
            if score >= 0.70
            else "There are some areas to strengthen for this role."
        )
        return CandidateExplanation(
            headline=headline,
            strength_summary=deep.candidate_explanation or (
                f"Your profile achieved a {score:.0%} match score for this position."
            ),
            improvement_summary=(
                "Detailed personalised advice is temporarily unavailable."
            ),
            next_steps=["Review the job requirements carefully.", "Update your profile with recent projects."],
            encouragement="Every application is a step forward – keep going!",
            match_label=label,
        )

    @staticmethod
    def _recruiter_fallback(
        fast: "FastMatchResult",
        deep: "DeepMatchResult",
    ) -> RecruiterBrief:
        """Minimal recruiter brief derived purely from numeric scores."""
        score = deep.overall_score
        if score >= 0.80:
            recommendation = "proceed_to_interview"
        elif score >= 0.60:
            recommendation = "phone_screen"
        elif score >= 0.40:
            recommendation = "hold_for_later"
        else:
            recommendation = "reject"

        return RecruiterBrief(
            verdict=(
                f"Match score: {score:.0%} (fast={fast.overall_score:.0%}). "
                "Detailed AI brief temporarily unavailable."
            ),
            key_strengths=[],
            risk_flags=[],
            screening_questions=[],
            recommendation=recommendation,
            fast_score=round(fast.overall_score, 4),
            deep_score=round(deep.overall_score, 4),
        )

    @staticmethod
    def _gap_advice_fallback(gaps: "list[SkillGap]") -> list[SkillGapAction]:
        """Minimal gap actions when LLM fails – preserves gap metadata."""
        return [
            SkillGapAction(
                skill=g.skill,
                gap_severity=g.gap_severity,
                is_required=g.is_required,
                why_it_matters=f"This skill is listed as a {'required' if g.is_required else 'preferred'} qualification for the role.",
                action_steps=[g.suggestion] if g.suggestion else ["Research and practise this skill."],
                resources=[],
                estimated_weeks=0,
            )
            for g in gaps
        ]


# ---------------------------------------------------------------------------
# Factory / DI helper
# ---------------------------------------------------------------------------


def make_explanation_generator(provider: "AIProvider") -> ExplanationGenerator:
    """Convenience factory for use with FastAPI Depends."""
    return ExplanationGenerator(provider=provider)
