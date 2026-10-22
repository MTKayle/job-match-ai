"""Match Calculator - deterministic Fast Match + LLM-powered Deep Match.

Two matching modes are provided:

Fast Match (deterministic, sub-100ms):
    - Loads pre-computed section embeddings from PostgreSQL via EmbeddingService.
    - Computes cosine similarity for each paired section.
    - Applies a fixed, section-specific weight table and returns a deterministic
      FastMatchResult.
    - No LLM involved - suitable for real-time recommendation feeds and ranking.

Deep Match (LLM-powered, approx 1-5 seconds):
    - Fetches the raw extracted data for both candidate and job (from the caller).
    - Builds a rich analysis prompt and asks Gemini to return a DeepMatchResult
      via structured output.
    - Includes overall score, per-section breakdown, skill gaps, explanations.

Design decisions:
- Pure in-memory computation for Fast Match - deterministic, stable for A/B testing.
- Weighted cosine per section - tunable constants.
- Gemini Structured Output for Deep Match - guarantees a valid schema.
- Graceful fallback - if LLM fails, falls back to fast score, never 500.
- No database I/O here - only reads embeddings via EmbeddingService.
"""

from __future__ import annotations

import logging
import math
from dataclasses import dataclass, field
from typing import TYPE_CHECKING
from uuid import UUID

from pydantic import BaseModel, Field

if TYPE_CHECKING:
    from app.ai.cv_extractor import CVExtractedData
    from app.ai.jd_extractor import JDExtractedData
    from app.ai.embedding_service import EmbeddingService
    from app.integrations.providers import AIProvider

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Section weight table for Fast Match
# ---------------------------------------------------------------------------

#: Weights for weighted average cosine. Keys: (candidate_section, job_section).
#: Total = 1.00.
_SECTION_WEIGHTS: dict[tuple[str, str], float] = {
    ("skills", "requirements"):    0.35,  # highest - skill match is the key signal
    ("experience", "requirements"): 0.25,
    ("skills", "preferred"):       0.10,
    ("experience", "preferred"):   0.05,
    ("education", "requirements"):  0.10,
    ("summary", "summary"):         0.05,
    ("projects", "requirements"):   0.05,
    ("full", "full"):               0.05,  # holistic catch-all
}


# ---------------------------------------------------------------------------
# Result data-classes
# ---------------------------------------------------------------------------

@dataclass
class SectionScore:
    """Cosine similarity score for a single section pair."""

    candidate_section: str
    job_section: str
    score: float    # 0.0 - 1.0
    weight: float


@dataclass
class FastMatchResult:
    """Result of the deterministic vector-based match."""

    candidate_id: UUID
    job_id: UUID
    overall_score: float                                     # weighted average 0.0-1.0
    section_scores: list[SectionScore] = field(default_factory=list)
    sections_missing_candidate: list[str] = field(default_factory=list)
    sections_missing_job: list[str] = field(default_factory=list)


# ---------------------------------------------------------------------------
# Deep Match output schema (Pydantic -> Gemini structured output)
# ---------------------------------------------------------------------------

class SkillGap(BaseModel):
    """A single missing skill or qualification gap."""

    skill: str = Field(description="Skill or qualification name.")
    is_required: bool = Field(
        default=True,
        description="True if this was a must-have in the JD; False if preferred.",
    )
    gap_severity: str = Field(
        default="medium",
        description="Severity: low, medium, or high.",
    )
    suggestion: str = Field(
        default="",
        description="Actionable suggestion for the candidate to close this gap.",
    )


class SectionBreakdown(BaseModel):
    """LLM assessment of a single matching dimension."""

    section: str = Field(description="Dimension name (e.g. skills, experience).")
    score: float = Field(
        ge=0.0,
        le=1.0,
        description="LLM-estimated match score for this dimension (0.0-1.0).",
    )
    rationale: str = Field(
        default="",
        description="1-2 sentence explanation of this section score.",
    )


class DeepMatchResult(BaseModel):
    """LLM-generated comprehensive match analysis.

    This schema is fed directly to Gemini as the response_schema.
    """

    overall_score: float = Field(
        default=0.0,
        ge=0.0,
        le=1.0,
        description="Overall match score as a float between 0.0 and 1.0.",
    )
    section_breakdown: list[SectionBreakdown] = Field(
        default_factory=list,
        description=(
            "Per-dimension scores covering: skills, experience, education, "
            "responsibilities, culture_fit."
        ),
    )
    skill_gaps: list[SkillGap] = Field(
        default_factory=list,
        description="List of skills or qualifications the candidate is missing.",
    )
    candidate_explanation: str = Field(
        default="",
        description=(
            "2-4 sentence candidate-facing explanation of the match result, "
            "highlighting strengths and areas to improve."
        ),
    )
    recruiter_summary: str = Field(
        default="",
        description=(
            "2-3 sentence recruiter-facing summary of why this candidate is/is not "
            "a good fit, and any notable strengths or red flags."
        ),
    )
    recommendation: str = Field(
        default="",
        description=(
            "One of: strong_match, good_match, partial_match, weak_match, "
            "not_recommended."
        ),
    )


# ---------------------------------------------------------------------------
# Cosine similarity helper
# ---------------------------------------------------------------------------

def _cosine_similarity(a: list[float], b: list[float]) -> float:
    """Compute cosine similarity between two dense float vectors.

    Returns a value in [-1.0, 1.0].  Clamped to [0.0, 1.0] for matching.

    Args:
        a: First vector.
        b: Second vector.

    Returns:
        Cosine similarity score in [0.0, 1.0].
    """
    if not a or not b or len(a) != len(b):
        return 0.0

    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(x * x for x in b))

    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0

    similarity = dot / (norm_a * norm_b)
    return max(0.0, min(1.0, similarity))


# ---------------------------------------------------------------------------
# Deep Match prompt builder
# ---------------------------------------------------------------------------

_DEEP_MATCH_SYSTEM_PROMPT = (
    "You are an expert AI recruiter performing a comprehensive candidate-to-job match analysis.\n\n"
    "Given a structured candidate profile (CV data) and a structured job description (JD data),\n"
    "analyse how well the candidate matches the job requirements and return a JSON response.\n\n"
    "Scoring rules:\n"
    "- overall_score: 0.0 = no match, 1.0 = perfect match. Be realistic and precise.\n"
    "- Score each section dimension independently before computing the overall.\n"
    "- skill_gaps: only list genuine gaps - skills/qualifications in JD but absent in candidate.\n"
    "- If a field is missing from the CV or JD, treat it as unknown (not a gap).\n"
    "- recommendation thresholds:\n"
    "    * 0.85+ -> strong_match\n"
    "    * 0.70+ -> good_match\n"
    "    * 0.50+ -> partial_match\n"
    "    * 0.30+ -> weak_match\n"
    "    * <0.30 -> not_recommended\n"
    "- Be concise but informative in all text fields.\n"
    "- Return ONLY the JSON object, no commentary.\n"
)


def _build_deep_match_prompt(
    cv_data: "CVExtractedData",
    jd_data: "JDExtractedData",
    fast_score: float | None = None,
) -> str:
    """Construct the LLM prompt for deep match analysis."""
    fast_hint = (
        f"\nFAST MATCH (vector cosine) preliminary score: {fast_score:.3f}\n"
        if fast_score is not None
        else ""
    )

    education_text = "; ".join(
        f"{e.degree} in {e.field_of_study} from {e.institution}"
        for e in cv_data.educations
    ) or "Not specified"

    projects_text = "; ".join(
        f"{p.name} ({', '.join(p.technologies[:5])})"
        for p in cv_data.projects[:5]
    ) or "None"

    req_skills_text = ", ".join(
        f"{s.skill_name}({'req' if s.is_required else 'pref'},"
        f"{s.minimum_years:.0f}y,{s.proficiency_level})"
        for s in jd_data.required_skills[:30]
    ) or "None listed"

    pref_skills_text = ", ".join(s.skill_name for s in jd_data.preferred_skills[:20]) or "None"

    cv_block = (
        "CANDIDATE PROFILE:\n"
        f"- Name: {cv_data.full_name or 'Unknown'}\n"
        f"- Experience: {cv_data.total_experience_years:.1f} years\n"
        f"- Skills: {', '.join(cv_data.skills[:40]) if cv_data.skills else 'None listed'}\n"
        f"- Programming languages: {', '.join(cv_data.programming_languages) if cv_data.programming_languages else 'None'}\n"
        f"- Education: {education_text}\n"
        f"- Certifications: {'; '.join(c.name for c in cv_data.certifications) or 'None'}\n"
        f"- Summary: {cv_data.professional_summary or 'Not provided'}\n"
        f"- Notable projects: {projects_text}\n"
    )

    jd_block = (
        "JOB DESCRIPTION:\n"
        f"- Title: {jd_data.job_title or 'Unknown'}\n"
        f"- Level: {jd_data.job_level or 'Not specified'}\n"
        f"- Type: {jd_data.job_type or 'Not specified'}\n"
        f"- Location: {jd_data.location or 'Not specified'}\n"
        f"- Min experience required: {jd_data.min_experience_years:.1f} years\n"
        f"- Education required: {jd_data.education_level or 'Not specified'}\n"
        f"- Required skills: {req_skills_text}\n"
        f"- Preferred skills: {pref_skills_text}\n"
        f"- Role summary: {jd_data.role_summary or 'Not provided'}\n"
        f"- Responsibilities: {jd_data.responsibilities[:600] or 'Not provided'}\n"
        f"- Required qualifications: {jd_data.required_qualifications[:400] or 'Not provided'}\n"
    )

    return (
        f"{_DEEP_MATCH_SYSTEM_PROMPT}"
        f"{fast_hint}"
        f"\n{cv_block}"
        f"\n{jd_block}"
        "\n\nAnalyse the match and return the structured JSON result."
    )


# ---------------------------------------------------------------------------
# MatchCalculator
# ---------------------------------------------------------------------------

class MatchCalculator:
    """Compute Fast Match and Deep Match scores between a candidate and a job.

    Usage::

        calc = MatchCalculator(provider=GeminiAIProvider(), embedding_svc=svc)
        fast = await calc.fast_match(candidate_id, job_id)
        deep = await calc.deep_match(cv_data, jd_data, candidate_id, job_id)
        fast, deep = await calc.full_match(cv_data, jd_data, candidate_id, job_id)
    """

    def __init__(
        self,
        provider: "AIProvider",
        embedding_svc: "EmbeddingService",
    ) -> None:
        self._provider = provider
        self._embedding_svc = embedding_svc

    # ------------------------------------------------------------------
    # Fast Match
    # ------------------------------------------------------------------

    async def fast_match(
        self,
        candidate_id: UUID,
        job_id: UUID,
    ) -> FastMatchResult:
        """Compute deterministic cosine-similarity match using pgvector embeddings.

        Args:
            candidate_id: UUID of the candidate profile.
            job_id: UUID of the job posting.

        Returns:
            FastMatchResult with overall_score in [0.0, 1.0] and per-section
            breakdown.  If no embedding pairs can be matched, overall_score is 0.0.
        """
        candidate_embeddings, job_embeddings = await self._fetch_both_embeddings(
            candidate_id, job_id
        )

        section_scores: list[SectionScore] = []
        weighted_sum = 0.0
        weight_total = 0.0

        missing_candidate: set[str] = set()
        missing_job: set[str] = set()

        for (c_section, j_section), weight in _SECTION_WEIGHTS.items():
            c_vec = candidate_embeddings.get(c_section)
            j_vec = job_embeddings.get(j_section)

            if c_vec is None:
                missing_candidate.add(c_section)
                continue
            if j_vec is None:
                missing_job.add(j_section)
                continue

            score = _cosine_similarity(c_vec, j_vec)
            section_scores.append(
                SectionScore(
                    candidate_section=c_section,
                    job_section=j_section,
                    score=score,
                    weight=weight,
                )
            )
            weighted_sum += score * weight
            weight_total += weight

        overall_score = weighted_sum / weight_total if weight_total > 0 else 0.0

        result = FastMatchResult(
            candidate_id=candidate_id,
            job_id=job_id,
            overall_score=round(overall_score, 4),
            section_scores=section_scores,
            sections_missing_candidate=sorted(missing_candidate),
            sections_missing_job=sorted(missing_job),
        )

        logger.info(
            "fast_match(candidate=%s, job=%s): overall=%.4f, sections=%d/%d matched",
            candidate_id,
            job_id,
            overall_score,
            len(section_scores),
            len(_SECTION_WEIGHTS),
        )
        return result

    async def fast_match_cv(
        self,
        cv_id: UUID,
        job_id: UUID,
        candidate_id: UUID | None = None,
    ) -> FastMatchResult:
        """Compute deterministic cosine similarity using cv_embeddings and job_embeddings.

        Args:
            cv_id: UUID of the uploaded CV record.
            job_id: UUID of the job posting.
            candidate_id: Optional UUID of candidate for reporting / fallback.

        Returns:
            FastMatchResult with overall_score and per-section breakdown.
        """
        cv_embeddings = await self._embedding_svc.get_cv_embeddings(cv_id)
        job_embeddings = await self._embedding_svc.get_job_embeddings(job_id)

        # Fallback to candidate_profile_embeddings if cv_embeddings is empty (e.g. legacy/sync upload)
        if not cv_embeddings and candidate_id:
            cv_embeddings = await self._embedding_svc.get_candidate_profile_embeddings(candidate_id)

        section_scores: list[SectionScore] = []
        weighted_sum = 0.0
        weight_total = 0.0

        missing_candidate: set[str] = set()
        missing_job: set[str] = set()

        for (c_section, j_section), weight in _SECTION_WEIGHTS.items():
            c_vec = cv_embeddings.get(c_section)
            j_vec = job_embeddings.get(j_section)

            if c_vec is None:
                missing_candidate.add(c_section)
                continue
            if j_vec is None:
                missing_job.add(j_section)
                continue

            score = _cosine_similarity(c_vec, j_vec)
            section_scores.append(
                SectionScore(
                    candidate_section=c_section,
                    job_section=j_section,
                    score=score,
                    weight=weight,
                )
            )
            weighted_sum += score * weight
            weight_total += weight

        overall_score = weighted_sum / weight_total if weight_total > 0 else 0.0

        result = FastMatchResult(
            candidate_id=candidate_id or cv_id,
            job_id=job_id,
            overall_score=round(overall_score, 4),
            section_scores=section_scores,
            sections_missing_candidate=sorted(missing_candidate),
            sections_missing_job=sorted(missing_job),
        )

        logger.info(
            "fast_match_cv(cv=%s, job=%s): overall=%.4f, sections=%d/%d matched",
            cv_id,
            job_id,
            overall_score,
            len(section_scores),
            len(_SECTION_WEIGHTS),
        )
        return result

    # ------------------------------------------------------------------
    # Deep Match
    # ------------------------------------------------------------------

    async def deep_match(
        self,
        cv_data: "CVExtractedData",
        jd_data: "JDExtractedData",
        candidate_id: UUID,
        job_id: UUID,
        *,
        include_fast_hint: bool = True,
    ) -> DeepMatchResult:
        """LLM-powered comprehensive match with skill gap analysis.

        Args:
            cv_data: CVExtractedData for the candidate.
            jd_data: JDExtractedData for the job.
            candidate_id: UUID for fast match hint.
            job_id: UUID of the job.
            include_fast_hint: If True, runs a fast match first for calibration.

        Returns:
            DeepMatchResult. On LLM failure, returns a minimal fallback.
        """
        fast_score: float | None = None
        if include_fast_hint:
            try:
                fast_result = await self.fast_match(candidate_id, job_id)
                fast_score = fast_result.overall_score
            except Exception as exc:
                logger.warning("deep_match: fast hint failed (%s) - continuing without.", exc)

        prompt = _build_deep_match_prompt(cv_data, jd_data, fast_score=fast_score)

        try:
            result: DeepMatchResult = await self._provider.generate_structured(  # type: ignore[assignment]
                prompt=prompt,
                schema=DeepMatchResult,
            )
            logger.info(
                "deep_match(candidate=%s, job=%s): score=%.3f, gaps=%d, rec=%s",
                candidate_id,
                job_id,
                result.overall_score,
                len(result.skill_gaps),
                result.recommendation,
            )
            return result
        except Exception as exc:
            logger.error(
                "deep_match(candidate=%s, job=%s): LLM failed (%s) - fallback to fast score.",
                candidate_id,
                job_id,
                exc,
            )
            fallback_score = fast_score if fast_score is not None else 0.0
            return DeepMatchResult(
                overall_score=round(fallback_score, 4),
                recommendation=_score_to_recommendation(fallback_score),
                candidate_explanation=(
                    "Detailed analysis is temporarily unavailable. "
                    f"Preliminary match score: {fallback_score:.0%}."
                ),
                recruiter_summary=(
                    "LLM analysis failed. Vector-based similarity score: "
                    f"{fallback_score:.0%}."
                ),
            )

    # ------------------------------------------------------------------
    # Convenience: fast + deep in one call (no duplicate DB fetch)
    # ------------------------------------------------------------------

    async def full_match(
        self,
        cv_data: "CVExtractedData",
        jd_data: "JDExtractedData",
        candidate_id: UUID,
        job_id: UUID,
    ) -> tuple[FastMatchResult, DeepMatchResult]:
        """Run both Fast Match and Deep Match, sharing the fast score as LLM hint.

        Returns:
            (FastMatchResult, DeepMatchResult)
        """
        fast = await self.fast_match(candidate_id, job_id)
        prompt = _build_deep_match_prompt(cv_data, jd_data, fast_score=fast.overall_score)

        try:
            deep: DeepMatchResult = await self._provider.generate_structured(  # type: ignore[assignment]
                prompt=prompt,
                schema=DeepMatchResult,
            )
        except Exception as exc:
            logger.error("full_match: LLM deep match failed (%s) - using fast fallback.", exc)
            deep = DeepMatchResult(
                overall_score=round(fast.overall_score, 4),
                recommendation=_score_to_recommendation(fast.overall_score),
                candidate_explanation=(
                    "Detailed analysis is temporarily unavailable. "
                    f"Preliminary match score: {fast.overall_score:.0%}."
                ),
                recruiter_summary=(
                    f"Vector similarity score: {fast.overall_score:.0%}. "
                    "LLM analysis failed."
                ),
            )

        logger.info(
            "full_match(candidate=%s, job=%s): fast=%.4f, deep=%.4f, rec=%s",
            candidate_id,
            job_id,
            fast.overall_score,
            deep.overall_score,
            deep.recommendation,
        )
        return fast, deep

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    async def _fetch_both_embeddings(
        self,
        candidate_id: UUID,
        job_id: UUID,
    ) -> tuple[dict[str, list[float]], dict[str, list[float]]]:
        """Fetch candidate and job embeddings concurrently."""
        import asyncio

        candidate_sections_needed = list({c for c, _ in _SECTION_WEIGHTS} | {"full"})
        job_sections_needed = list({j for _, j in _SECTION_WEIGHTS} | {"full"})

        c_emb = await self._embedding_svc.get_candidate_embeddings(
            candidate_id, sections=candidate_sections_needed
        )
        j_emb = await self._embedding_svc.get_job_embeddings(
            job_id, sections=job_sections_needed
        )
        return c_emb, j_emb


# ---------------------------------------------------------------------------
# Utilities
# ---------------------------------------------------------------------------

def _score_to_recommendation(score: float) -> str:
    """Map a numeric match score to a recommendation label."""
    if score >= 0.85:
        return "strong_match"
    if score >= 0.70:
        return "good_match"
    if score >= 0.50:
        return "partial_match"
    if score >= 0.30:
        return "weak_match"
    return "not_recommended"


# ---------------------------------------------------------------------------
# Factory / DI helper
# ---------------------------------------------------------------------------

def make_match_calculator(
    provider: "AIProvider",
    embedding_svc: "EmbeddingService",
) -> MatchCalculator:
    """Convenience factory for use with FastAPI Depends."""
    return MatchCalculator(provider=provider, embedding_svc=embedding_svc)
