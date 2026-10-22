"""Internal matching router – synchronous REST endpoints for Java Core integration.

Endpoints:
  - GET  /internal/matching/fast-match?candidate_id=&job_id=
         Sub-100ms vector similarity & section-weighted Fast Match without LLM.
  - POST /internal/matching/deep-match
         Comprehensive Gemini LLM Deep Match with skill gaps, strengths & explanation.
  - GET  /internal/matching/recommendations?candidate_id=&limit=
         Vector-similarity ranked recommendations for candidate matching.
"""

from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from pydantic import AliasChoices, BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.cv_extractor import CVExtractedData
from app.ai.embedding_service import make_embedding_service
from app.ai.jd_extractor import JDExtractedData, SkillRequirement
from app.ai.match_calculator import make_match_calculator
from app.db.models import CandidateEmbedding, JobEmbedding
from app.db.session import get_db_session
from app.integrations.gemini import GeminiAIProvider
from app.integrations.providers import AIProvider

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/matching", tags=["matching"])


# ---------------------------------------------------------------------------
# Dependency Helpers
# ---------------------------------------------------------------------------


def get_ai_provider() -> AIProvider:
    """FastAPI dependency for AIProvider (allows easy test override)."""
    return GeminiAIProvider()


# ---------------------------------------------------------------------------
# Request & Response Schemas (Compatible with Java Core DTOs)
# ---------------------------------------------------------------------------


class FastMatchResponse(BaseModel):
    """Result of Fast Match computation returned to Java Core."""

    model_config = ConfigDict(populate_by_name=True)

    candidate_id: UUID
    job_id: UUID
    overall_score: float = 0.0
    skill_score: float = 0.0
    experience_score: float = 0.0
    education_score: float = 0.0


class MatchComputeRequest(BaseModel):
    """Request body for deep match computation."""

    model_config = ConfigDict(populate_by_name=True)

    candidate_id: UUID = Field(validation_alias=AliasChoices("candidate_id", "candidateId"))
    job_id: UUID = Field(validation_alias=AliasChoices("job_id", "jobId"))


class DeepMatchResponse(BaseModel):
    """Result of Deep Match computation returned to Java Core."""

    model_config = ConfigDict(populate_by_name=True)

    candidate_id: UUID
    job_id: UUID
    overall_score: float = 0.0
    skill_score: float = 0.0
    experience_score: float = 0.0
    education_score: float = 0.0
    explanation: str = ""
    skill_gap: list[str] = Field(default_factory=list)
    strengths: list[str] = Field(default_factory=list)


class JobRecommendationItem(BaseModel):
    """Recommended job item returned to Java Core (conforms to JobResponse DTO)."""

    model_config = ConfigDict(populate_by_name=True)

    id: UUID
    company_id: UUID | None = Field(default=None, alias="companyId")
    company_name: str | None = Field(default=None, alias="companyName")
    created_by_id: UUID | None = Field(default=None, alias="createdById")
    title: str = Field(default="")
    description: str | None = Field(default="")
    location: str | None = Field(default="")
    job_status: str = Field(default="PUBLISHED", alias="jobStatus")
    job_type: str | None = Field(default="FULL_TIME", alias="jobType")
    job_level: str | None = Field(default="MID_LEVEL", alias="jobLevel")
    salary_min: int | None = Field(default=None, alias="salaryMin")
    salary_max: int | None = Field(default=None, alias="salaryMax")
    salary_currency: str | None = Field(default="USD", alias="salaryCurrency")
    is_active: bool = Field(default=True, alias="isActive")
    score: float | None = Field(default=None)


# ---------------------------------------------------------------------------
# Helper: Reconstruct extracted CV & JD data from DB stored embeddings
# ---------------------------------------------------------------------------


async def _reconstruct_cv_and_jd(
    db: AsyncSession,
    candidate_id: UUID,
    job_id: UUID,
) -> tuple[CVExtractedData, JDExtractedData]:
    """Reconstruct CVExtractedData and JDExtractedData from stored section texts."""
    from sqlalchemy import select

    # Fetch candidate section texts
    c_stmt = select(CandidateEmbedding).where(CandidateEmbedding.candidate_id == candidate_id)
    c_rows = (await db.execute(c_stmt)).scalars().all()
    c_map = {row.section: row.source_text for row in c_rows}

    # Fetch job section texts
    j_stmt = select(JobEmbedding).where(JobEmbedding.job_id == job_id)
    j_rows = (await db.execute(j_stmt)).scalars().all()
    j_map = {row.section: row.source_text for row in j_rows}

    # Build CVExtractedData
    skills = [s.strip() for s in c_map.get("skills", "").split(",") if s.strip()]
    cv_data = CVExtractedData(
        summary=c_map.get("summary", ""),
        skills=skills,
        raw_text=c_map.get("full", ""),
    )

    # Build JDExtractedData
    req_skills_raw = [s.strip() for s in j_map.get("requirements", "").split(",") if s.strip()]
    pref_skills_raw = [s.strip() for s in j_map.get("preferred", "").split(",") if s.strip()]
    jd_data = JDExtractedData(
        job_title=j_map.get("title", "Position"),
        role_summary=j_map.get("summary", ""),
        required_skills=[SkillRequirement(name=s) for s in req_skills_raw],
        preferred_skills=[SkillRequirement(name=s) for s in pref_skills_raw],
        responsibilities=j_map.get("responsibilities", ""),
        raw_text=j_map.get("full", ""),
    )

    return cv_data, jd_data


# ---------------------------------------------------------------------------
# Router Endpoints
# ---------------------------------------------------------------------------


@router.get(
    "/fast-match",
    response_model=FastMatchResponse,
    status_code=status.HTTP_200_OK,
    summary="Compute deterministic Fast Match (<100ms)",
)
async def get_fast_match(
    candidate_id: UUID = Query(..., alias="candidate_id", description="Candidate UUID"),
    job_id: UUID = Query(..., alias="job_id", description="Job UUID"),
    db: AsyncSession = Depends(get_db_session),
    provider: AIProvider = Depends(get_ai_provider),
) -> FastMatchResponse:
    """Rapid deterministic match using pgvector section embeddings and cosine similarity."""
    logger.info("Computing fast-match: candidate_id=%s, job_id=%s", candidate_id, job_id)

    embedding_svc = make_embedding_service(provider=provider, db=db)
    calculator = make_match_calculator(provider=provider, embedding_svc=embedding_svc)

    fast_result = await calculator.fast_match(candidate_id, job_id)

    # Extract dimension scores
    skill_scores = [
        s.score for s in fast_result.section_scores if s.candidate_section == "skills"
    ]
    exp_scores = [
        s.score for s in fast_result.section_scores if s.candidate_section == "experience"
    ]
    edu_scores = [
        s.score for s in fast_result.section_scores if s.candidate_section == "education"
    ]

    skill_score = (
        round(sum(skill_scores) / len(skill_scores), 4)
        if skill_scores
        else round(fast_result.overall_score, 4)
    )
    exp_score = (
        round(sum(exp_scores) / len(exp_scores), 4)
        if exp_scores
        else round(fast_result.overall_score, 4)
    )
    edu_score = (
        round(sum(edu_scores) / len(edu_scores), 4)
        if edu_scores
        else round(fast_result.overall_score, 4)
    )

    return FastMatchResponse(
        candidate_id=candidate_id,
        job_id=job_id,
        overall_score=round(fast_result.overall_score, 4),
        skill_score=skill_score,
        experience_score=exp_score,
        education_score=edu_score,
    )


@router.post(
    "/deep-match",
    response_model=DeepMatchResponse,
    status_code=status.HTTP_200_OK,
    summary="Compute comprehensive LLM Deep Match",
)
async def compute_deep_match(
    payload: MatchComputeRequest,
    db: AsyncSession = Depends(get_db_session),
    provider: AIProvider = Depends(get_ai_provider),
) -> DeepMatchResponse:
    """Comprehensive Gemini LLM matching with skill gap analysis and explanation."""
    logger.info("Computing deep-match: candidate_id=%s, job_id=%s", payload.candidate_id, payload.job_id)

    embedding_svc = make_embedding_service(provider=provider, db=db)
    calculator = make_match_calculator(provider=provider, embedding_svc=embedding_svc)

    cv_data, jd_data = await _reconstruct_cv_and_jd(db, payload.candidate_id, payload.job_id)

    fast_result, deep_result = await calculator.full_match(
        cv_data=cv_data,
        jd_data=jd_data,
        candidate_id=payload.candidate_id,
        job_id=payload.job_id,
    )

    # Derive dimensional scores
    skill_score = fast_result.overall_score
    exp_score = fast_result.overall_score
    edu_score = fast_result.overall_score

    for b in deep_result.section_breakdown:
        b_name = b.section.lower()
        if "skill" in b_name:
            skill_score = b.score
        elif "experience" in b_name or "work" in b_name:
            exp_score = b.score
        elif "education" in b_name or "degree" in b_name:
            edu_score = b.score

    skill_gaps = [g.skill for g in deep_result.skill_gaps]
    strengths = [
        b.rationale for b in deep_result.section_breakdown if b.score >= 0.70 and b.rationale
    ]
    if not strengths and deep_result.candidate_explanation:
        strengths = [deep_result.candidate_explanation]

    explanation = (
        deep_result.candidate_explanation
        or deep_result.recruiter_summary
        or "Match analysis completed successfully."
    )

    return DeepMatchResponse(
        candidate_id=payload.candidate_id,
        job_id=payload.job_id,
        overall_score=round(deep_result.overall_score, 4),
        skill_score=round(skill_score, 4),
        experience_score=round(exp_score, 4),
        education_score=round(edu_score, 4),
        explanation=explanation,
        skill_gap=skill_gaps,
        strengths=strengths,
    )


@router.get(
    "/recommendations",
    response_model=list[JobRecommendationItem],
    status_code=status.HTTP_200_OK,
    summary="Get recommended jobs for candidate",
)
async def get_recommendations(
    candidate_id: UUID = Query(..., alias="candidate_id", description="Candidate UUID"),
    limit: int = Query(default=10, ge=1, le=50, description="Max recommendations to return"),
    db: AsyncSession = Depends(get_db_session),
) -> list[JobRecommendationItem]:
    """Retrieve top recommended jobs for candidate using precomputed results or vector search."""
    logger.info("Fetching recommendations for candidate_id=%s, limit=%d", candidate_id, limit)

    recommendations: list[JobRecommendationItem] = []

    # 1. First, check precomputed recommendation_results table
    try:
        sql_precomputed = text(
            """
            SELECT j.id, j.company_id, c.name as company_name, j.created_by as created_by_id,
                   j.title, j.description, j.location, j.job_status, j.job_type, j.job_level,
                   j.salary_min, j.salary_max, j.salary_currency, j.is_active, r.score
            FROM recommendation_results r
            JOIN jobs j ON r.job_id = j.id
            LEFT JOIN companies c ON j.company_id = c.id
            WHERE r.candidate_id = :candidate_id AND j.is_active = true
            ORDER BY r.score DESC
            LIMIT :limit
            """
        )
        res = await db.execute(sql_precomputed, {"candidate_id": candidate_id, "limit": limit})
        rows = res.mappings().all()

        for r in rows:
            recommendations.append(
                JobRecommendationItem(
                    id=r["id"],
                    company_id=r.get("company_id"),
                    company_name=r.get("company_name"),
                    created_by_id=r.get("created_by_id"),
                    title=r.get("title") or "Software Engineer",
                    description=r.get("description"),
                    location=r.get("location"),
                    job_status=str(r.get("job_status") or "PUBLISHED"),
                    job_type=str(r.get("job_type") or "FULL_TIME"),
                    job_level=str(r.get("job_level") or "MID_LEVEL"),
                    salary_min=r.get("salary_min"),
                    salary_max=r.get("salary_max"),
                    salary_currency=r.get("salary_currency"),
                    is_active=bool(r.get("is_active", True)),
                    score=float(r["score"]) if r.get("score") is not None else None,
                )
            )

        if recommendations:
            return recommendations
    except Exception as exc:
        logger.debug("Precomputed recommendation query skipped or empty: %s", exc)

    # 2. Vector search using pgvector cosine distance on full sections
    try:
        sql_vector = text(
            """
            SELECT j.id, j.company_id, c.name as company_name, j.created_by as created_by_id,
                   j.title, j.description, j.location, j.job_status, j.job_type, j.job_level,
                   j.salary_min, j.salary_max, j.salary_currency, j.is_active,
                   (1 - (je.embedding <=> ce.embedding)) as score
            FROM candidate_embeddings ce
            CROSS JOIN job_embeddings je
            JOIN jobs j ON je.job_id = j.id
            LEFT JOIN companies c ON j.company_id = c.id
            WHERE ce.candidate_id = :candidate_id
              AND ce.section = 'full'
              AND je.section = 'full'
              AND j.is_active = true
            ORDER BY ce.embedding <=> je.embedding ASC
            LIMIT :limit
            """
        )
        res = await db.execute(sql_vector, {"candidate_id": candidate_id, "limit": limit})
        rows = res.mappings().all()

        for r in rows:
            recommendations.append(
                JobRecommendationItem(
                    id=r["id"],
                    company_id=r.get("company_id"),
                    company_name=r.get("company_name"),
                    created_by_id=r.get("created_by_id"),
                    title=r.get("title") or "Software Engineer",
                    description=r.get("description"),
                    location=r.get("location"),
                    job_status=str(r.get("job_status") or "PUBLISHED"),
                    job_type=str(r.get("job_type") or "FULL_TIME"),
                    job_level=str(r.get("job_level") or "MID_LEVEL"),
                    salary_min=r.get("salary_min"),
                    salary_max=r.get("salary_max"),
                    salary_currency=r.get("salary_currency"),
                    is_active=bool(r.get("is_active", True)),
                    score=float(r["score"]) if r.get("score") is not None else None,
                )
            )

        if recommendations:
            return recommendations
    except Exception as exc:
        logger.debug("Vector recommendation search skipped or empty: %s", exc)

    # 3. Fallback: Return recently published active jobs
    try:
        sql_fallback = text(
            """
            SELECT j.id, j.company_id, c.name as company_name, j.created_by as created_by_id,
                   j.title, j.description, j.location, j.job_status, j.job_type, j.job_level,
                   j.salary_min, j.salary_max, j.salary_currency, j.is_active, 0.50 as score
            FROM jobs j
            LEFT JOIN companies c ON j.company_id = c.id
            WHERE j.is_active = true
            ORDER BY j.created_at DESC
            LIMIT :limit
            """
        )
        res = await db.execute(sql_fallback, {"limit": limit})
        rows = res.mappings().all()

        for r in rows:
            recommendations.append(
                JobRecommendationItem(
                    id=r["id"],
                    company_id=r.get("company_id"),
                    company_name=r.get("company_name"),
                    created_by_id=r.get("created_by_id"),
                    title=r.get("title") or "Software Engineer",
                    description=r.get("description"),
                    location=r.get("location"),
                    job_status=str(r.get("job_status") or "PUBLISHED"),
                    job_type=str(r.get("job_type") or "FULL_TIME"),
                    job_level=str(r.get("job_level") or "MID_LEVEL"),
                    salary_min=r.get("salary_min"),
                    salary_max=r.get("salary_max"),
                    salary_currency=r.get("salary_currency"),
                    is_active=bool(r.get("is_active", True)),
                    score=float(r["score"]) if r.get("score") is not None else 0.50,
                )
            )
    except Exception as exc:
        logger.warning("Fallback jobs query failed: %s", exc)

    return recommendations


class BatchRefreshRequest(BaseModel):
    """Parameters for offline batch recommendation refresh."""

    days_active: int | None = Field(default=30, description="Process candidates active within last N days")
    top_k: int | None = Field(default=50, description="Top K recommendations to save per candidate")
    batch_size: int | None = Field(default=200, description="Candidate chunk size per transaction commit")


class BatchRefreshResponse(BaseModel):
    """Metrics returned by batch recommendation run."""

    status: str
    candidates_scanned: int
    recommendations_upserted: int
    duration_seconds: float


@router.post(
    "/batch-refresh",
    response_model=BatchRefreshResponse,
    status_code=status.HTTP_200_OK,
    summary="Trigger offline batch recommendation refresh for active candidates (Cron / Scheduled)",
)
async def trigger_batch_refresh(
    req: BatchRefreshRequest = BatchRefreshRequest(),
    db: AsyncSession = Depends(get_db_session),
) -> BatchRefreshResponse:
    """Run offline batch recommendation refresh.

    Pre-computes top-K job recommendations for all active candidates and persists
    them into ``recommendation_results`` for email digests, push notifications,
    and fast initial dashboard loads.
    """
    from app.services.recommendation_batch_service import run_batch_recommendation_refresh

    result = await run_batch_recommendation_refresh(
        db=db,
        days_active=req.days_active,
        top_k=req.top_k,
        batch_size=req.batch_size,
    )
    return BatchRefreshResponse(**result)

