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
from decimal import Decimal
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.cv_extractor import CVExtractedData
from app.ai.embedding_service import make_embedding_service
from app.ai.jd_extractor import JDExtractedData, SkillRequirement
from app.ai.match_calculator import (
    CandidateInsightResult,
    FastMatchResult,
    RecruiterScreeningResult,
    RiskAnalysis,
    SuggestedInterviewQuestion,
    make_match_calculator,
)
from app.db.models import (
    CandidateEmbedding,
    CandidateJobInsight,
    CandidateProfileEmbedding,
    CvEmbedding,
    JobEmbedding,
    RecruiterApplicationScreening,
)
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


# ---------------------------------------------------------------------------
# Dual-Perspective Deep Match Schemas (B2C & B2B)
# ---------------------------------------------------------------------------


class CandidateDeepMatchRequest(BaseModel):
    """Request body for B2C Candidate Career Coaching Deep Match."""

    model_config = ConfigDict(populate_by_name=True)

    candidate_id: UUID = Field(validation_alias=AliasChoices("candidate_id", "candidateId"))
    cv_id: UUID = Field(validation_alias=AliasChoices("cv_id", "cvId"))
    job_id: UUID = Field(validation_alias=AliasChoices("job_id", "jobId"))
    force_refresh: bool = Field(default=False, validation_alias=AliasChoices("force_refresh", "forceRefresh"))


class CandidateDeepMatchResponse(BaseModel):
    """Result of B2C Candidate Career Coaching Deep Match."""

    model_config = ConfigDict(populate_by_name=True)

    id: UUID | None = None
    candidate_id: UUID
    cv_id: UUID
    job_id: UUID
    jd_version: int = 1
    match_score: float = 0.0
    strengths: list[str] = Field(default_factory=list)
    skill_gaps: list[str] = Field(default_factory=list)
    cv_customization_tips: list[str] = Field(default_factory=list)
    interview_talking_points: list[str] = Field(default_factory=list)
    cached: bool = False


class RecruiterDeepMatchRequest(BaseModel):
    """Request body for B2B Recruiter Vetting & Risk Assessment Deep Match."""

    model_config = ConfigDict(populate_by_name=True)

    recruiter_id: UUID = Field(validation_alias=AliasChoices("recruiter_id", "recruiterId"))
    application_id: UUID = Field(validation_alias=AliasChoices("application_id", "applicationId"))
    job_id: UUID = Field(validation_alias=AliasChoices("job_id", "jobId"))
    cv_id: UUID | None = Field(default=None, validation_alias=AliasChoices("cv_id", "cvId"))
    force_refresh: bool = Field(default=False, validation_alias=AliasChoices("force_refresh", "forceRefresh"))


class RecruiterDeepMatchResponse(BaseModel):
    """Result of B2B Recruiter Vetting & Risk Assessment Deep Match."""

    model_config = ConfigDict(populate_by_name=True)

    id: UUID | None = None
    recruiter_id: UUID
    application_id: UUID
    job_id: UUID
    cv_id: UUID | None = None
    jd_version: int = 1
    hiring_recommendation: str = "NEUTRAL"
    risk_analysis: dict[str, Any] = Field(default_factory=dict)
    technical_fit_summary: str = ""
    suggested_interview_questions: list[dict[str, Any]] = Field(default_factory=list)
    is_stale: bool = False
    cached: bool = False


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
    candidate_id: UUID | None,
    job_id: UUID,
    cv_id: UUID | None = None,
) -> tuple[CVExtractedData, JDExtractedData]:
    """Reconstruct CVExtractedData and JDExtractedData from stored section texts or fallbacks."""
    c_map: dict[str, str] = {}

    # 1. If cv_id is provided, look up cv_embeddings first
    if cv_id:
        cv_stmt = select(CvEmbedding).where(CvEmbedding.cv_id == cv_id)
        cv_rows = (await db.execute(cv_stmt)).scalars().all()
        if cv_rows:
            c_map = {row.section: row.source_text for row in cv_rows}

    # 2. If not found or no cv_id, fallback to candidate_profile_embeddings
    if not c_map and candidate_id:
        cp_stmt = select(CandidateProfileEmbedding).where(CandidateProfileEmbedding.candidate_id == candidate_id)
        cp_rows = (await db.execute(cp_stmt)).scalars().all()
        if cp_rows:
            c_map = {row.section: row.source_text for row in cp_rows}
        else:
            # Legacy candidate_embeddings table fallback
            c_stmt = select(CandidateEmbedding).where(CandidateEmbedding.candidate_id == candidate_id)
            c_rows = (await db.execute(c_stmt)).scalars().all()
            c_map = {row.section: row.source_text for row in c_rows}

    # 3. Fetch job section texts
    j_stmt = select(JobEmbedding).where(JobEmbedding.job_id == job_id)
    j_rows = (await db.execute(j_stmt)).scalars().all()
    j_map = {row.section: row.source_text for row in j_rows}

    # 4. If job_embeddings is empty, fallback to reading jobs table directly
    if not j_map:
        try:
            job_row = (await db.execute(
                text("SELECT title, description FROM jobs WHERE id = :job_id"),
                {"job_id": job_id}
            )).mappings().first()
            if job_row:
                j_map["title"] = job_row.get("title") or "Position"
                j_map["summary"] = job_row.get("description") or ""
                j_map["full"] = f"{job_row.get('title')}\n{job_row.get('description')}"
        except Exception as exc:
            logger.debug("Fallback to jobs table skipped: %s", exc)

    # Build CVExtractedData
    skills = [s.strip() for s in c_map.get("skills", "").split(",") if s.strip()]
    cv_data = CVExtractedData(
        full_name=c_map.get("name", "Candidate"),
        professional_summary=c_map.get("summary", ""),
        skills=skills,
        raw_text=c_map.get("full", ""),
    )

    # Build JDExtractedData
    req_skills_raw = [s.strip() for s in j_map.get("requirements", "").split(",") if s.strip()]
    pref_skills_raw = [s.strip() for s in j_map.get("preferred", "").split(",") if s.strip()]
    jd_data = JDExtractedData(
        job_title=j_map.get("title", "Position"),
        role_summary=j_map.get("summary", ""),
        required_skills=[SkillRequirement(skill_name=s) for s in req_skills_raw],
        preferred_skills=[SkillRequirement(skill_name=s) for s in pref_skills_raw],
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


# ---------------------------------------------------------------------------
# Dual-Perspective Deep Match Endpoints (B2C & B2B)
# ---------------------------------------------------------------------------


@router.post(
    "/deep-match/candidate",
    response_model=CandidateDeepMatchResponse,
    status_code=status.HTTP_200_OK,
    summary="B2C Deep Match (Senior Career Coach & Interview Advisory)",
)
async def deep_match_candidate_endpoint(
    payload: CandidateDeepMatchRequest,
    db: AsyncSession = Depends(get_db_session),
    provider: AIProvider = Depends(get_ai_provider),
) -> CandidateDeepMatchResponse:
    """Compute or retrieve cached B2C Career Coach Deep Match insights.

    Checks ``candidate_job_insights`` cache for (candidate_id, cv_id, job_id, jd_version).
    Returns in <5ms if cached. Otherwise, prunes tokens using Fast Hint vector calibration,
    computes deep coaching with Gemini, saves to database, and returns.
    """
    logger.info(
        "Candidate deep-match requested: candidate_id=%s, cv_id=%s, job_id=%s",
        payload.candidate_id,
        payload.cv_id,
        payload.job_id,
    )

    # 1. Resolve JD version
    jd_version = 1
    try:
        j_ver_res = (
            await db.execute(text("SELECT version FROM jobs WHERE id = :job_id"), {"job_id": payload.job_id})
        ).mappings().first()
        if j_ver_res and j_ver_res.get("version") is not None:
            jd_version = int(j_ver_res["version"])
    except Exception as exc:
        logger.debug("Failed to resolve job version (defaulting to 1): %s", exc)

    # 2. Check cache (unless force_refresh is requested)
    if not payload.force_refresh:
        try:
            cache_stmt = select(CandidateJobInsight).where(
                CandidateJobInsight.candidate_id == payload.candidate_id,
                CandidateJobInsight.cv_id == payload.cv_id,
                CandidateJobInsight.job_id == payload.job_id,
                CandidateJobInsight.jd_version == jd_version,
            )
            cached_row = (await db.execute(cache_stmt)).scalars().first()
            if cached_row:
                logger.info(
                    "Candidate deep-match CACHE HIT: candidate=%s, cv=%s, job=%s, ver=%d",
                    payload.candidate_id,
                    payload.cv_id,
                    payload.job_id,
                    jd_version,
                )
                return CandidateDeepMatchResponse(
                    id=cached_row.id,
                    candidate_id=cached_row.candidate_id,
                    cv_id=cached_row.cv_id,
                    job_id=cached_row.job_id,
                    jd_version=cached_row.jd_version,
                    match_score=float(cached_row.match_score),
                    strengths=cached_row.strengths,
                    skill_gaps=cached_row.skill_gaps,
                    cv_customization_tips=cached_row.cv_customization_tips,
                    interview_talking_points=cached_row.interview_talking_points,
                    cached=True,
                )
        except Exception as exc:
            logger.warning("Error checking candidate_job_insights cache: %s", exc)

    # 3. Cache miss: Compute Fast Hint + LLM Deep Match
    embedding_svc = make_embedding_service(provider=provider, db=db)
    calculator = make_match_calculator(provider=provider, embedding_svc=embedding_svc)

    fast_hint = await calculator.fast_match_cv(
        cv_id=payload.cv_id,
        job_id=payload.job_id,
        candidate_id=payload.candidate_id,
    )

    cv_data, jd_data = await _reconstruct_cv_and_jd(
        db,
        candidate_id=payload.candidate_id,
        job_id=payload.job_id,
        cv_id=payload.cv_id,
    )

    deep_result = await calculator.deep_match_candidate(
        cv_data=cv_data,
        jd_data=jd_data,
        candidate_id=payload.candidate_id,
        cv_id=payload.cv_id,
        job_id=payload.job_id,
        fast_hint=fast_hint,
    )

    # 4. Upsert to candidate_job_insights
    insight_id = None
    try:
        insight_stmt = select(CandidateJobInsight).where(
            CandidateJobInsight.candidate_id == payload.candidate_id,
            CandidateJobInsight.cv_id == payload.cv_id,
            CandidateJobInsight.job_id == payload.job_id,
            CandidateJobInsight.jd_version == jd_version,
        )
        insight = (await db.execute(insight_stmt)).scalars().first()
        if not insight:
            insight = CandidateJobInsight(
                candidate_id=payload.candidate_id,
                cv_id=payload.cv_id,
                job_id=payload.job_id,
                jd_version=jd_version,
                match_score=Decimal(str(round(deep_result.match_score, 4))),
                strengths=deep_result.strengths,
                skill_gaps=deep_result.skill_gaps,
                cv_customization_tips=deep_result.cv_customization_tips,
                interview_talking_points=deep_result.interview_talking_points,
            )
            db.add(insight)
        else:
            insight.match_score = Decimal(str(round(deep_result.match_score, 4)))
            insight.strengths = deep_result.strengths
            insight.skill_gaps = deep_result.skill_gaps
            insight.cv_customization_tips = deep_result.cv_customization_tips
            insight.interview_talking_points = deep_result.interview_talking_points

        await db.commit()
        await db.refresh(insight)
        insight_id = insight.id
    except Exception as exc:
        logger.warning("Failed to persist CandidateJobInsight to DB: %s", exc)
        await db.rollback()

    return CandidateDeepMatchResponse(
        id=insight_id,
        candidate_id=payload.candidate_id,
        cv_id=payload.cv_id,
        job_id=payload.job_id,
        jd_version=jd_version,
        match_score=round(deep_result.match_score, 4),
        strengths=deep_result.strengths,
        skill_gaps=deep_result.skill_gaps,
        cv_customization_tips=deep_result.cv_customization_tips,
        interview_talking_points=deep_result.interview_talking_points,
        cached=False,
    )


@router.post(
    "/deep-match/recruiter",
    response_model=RecruiterDeepMatchResponse,
    status_code=status.HTTP_200_OK,
    summary="B2B Deep Match (Senior Tech Recruiter & Bar Raiser Vetting)",
)
async def deep_match_recruiter_endpoint(
    payload: RecruiterDeepMatchRequest,
    db: AsyncSession = Depends(get_db_session),
    provider: AIProvider = Depends(get_ai_provider),
) -> RecruiterDeepMatchResponse:
    """Compute or retrieve cached B2B Recruiter Vetting & Risk Assessment.

    Checks ``recruiter_application_screenings`` cache for (application_id, jd_version) with is_stale=False.
    Returns in <5ms if cached. Otherwise, retrieves application and CV context, runs Fast Hint
    token pruning, computes bar-raiser screening, upserts to DB with is_stale=False, and returns.
    """
    logger.info(
        "Recruiter deep-match requested: recruiter_id=%s, app_id=%s, job_id=%s",
        payload.recruiter_id,
        payload.application_id,
        payload.job_id,
    )

    # 1. Resolve JD version
    jd_version = 1
    try:
        j_ver_res = (
            await db.execute(text("SELECT version FROM jobs WHERE id = :job_id"), {"job_id": payload.job_id})
        ).mappings().first()
        if j_ver_res and j_ver_res.get("version") is not None:
            jd_version = int(j_ver_res["version"])
    except Exception as exc:
        logger.debug("Failed to resolve job version (defaulting to 1): %s", exc)

    # 2. Check cache (unless force_refresh is requested)
    if not payload.force_refresh:
        try:
            cache_stmt = select(RecruiterApplicationScreening).where(
                RecruiterApplicationScreening.application_id == payload.application_id,
                RecruiterApplicationScreening.jd_version == jd_version,
                RecruiterApplicationScreening.is_stale.is_(False),
            )
            cached_row = (await db.execute(cache_stmt)).scalars().first()
            if cached_row:
                logger.info(
                    "Recruiter deep-match CACHE HIT: app=%s, ver=%d",
                    payload.application_id,
                    jd_version,
                )
                return RecruiterDeepMatchResponse(
                    id=cached_row.id,
                    recruiter_id=cached_row.recruiter_id,
                    application_id=cached_row.application_id,
                    job_id=cached_row.job_id,
                    cv_id=cached_row.cv_id,
                    jd_version=cached_row.jd_version,
                    hiring_recommendation=cached_row.hiring_recommendation,
                    risk_analysis=cached_row.risk_analysis,
                    technical_fit_summary=cached_row.technical_fit_summary,
                    suggested_interview_questions=cached_row.suggested_interview_questions,
                    is_stale=cached_row.is_stale,
                    cached=True,
                )
        except Exception as exc:
            logger.warning("Error checking recruiter_application_screenings cache: %s", exc)

    # 3. Resolve cv_id and candidate_id from application if not explicitly provided
    cv_id = payload.cv_id
    candidate_id = None
    try:
        app_res = (
            await db.execute(
                text("SELECT candidate_id, cv_id FROM applications WHERE id = :app_id"),
                {"app_id": payload.application_id},
            )
        ).mappings().first()
        if app_res:
            candidate_id = app_res.get("candidate_id")
            if not cv_id:
                cv_id = app_res.get("cv_id")
    except Exception as exc:
        logger.debug("Application lookup skipped: %s", exc)

    if not candidate_id and cv_id:
        try:
            cv_res = (
                await db.execute(
                    text("SELECT candidate_id FROM cv_embeddings WHERE cv_id = :cv_id LIMIT 1"),
                    {"cv_id": cv_id},
                )
            ).mappings().first()
            if cv_res:
                candidate_id = cv_res.get("candidate_id")
        except Exception as exc:
            logger.debug("Candidate lookup from cv_embeddings skipped: %s", exc)

    # 4. Cache miss: Compute Fast Hint + LLM Recruiter Vetting
    embedding_svc = make_embedding_service(provider=provider, db=db)
    calculator = make_match_calculator(provider=provider, embedding_svc=embedding_svc)

    fast_hint = None
    if cv_id:
        fast_hint = await calculator.fast_match_cv(
            cv_id=cv_id,
            job_id=payload.job_id,
            candidate_id=candidate_id,
        )
    elif candidate_id:
        fast_hint = await calculator.fast_match(
            candidate_id=candidate_id,
            job_id=payload.job_id,
        )

    cv_data, jd_data = await _reconstruct_cv_and_jd(
        db,
        candidate_id=candidate_id,
        job_id=payload.job_id,
        cv_id=cv_id,
    )

    screening_result = await calculator.deep_match_recruiter(
        cv_data=cv_data,
        jd_data=jd_data,
        application_id=payload.application_id,
        job_id=payload.job_id,
        recruiter_id=payload.recruiter_id,
        cv_id=cv_id,
        fast_hint=fast_hint,
    )

    # 5. Upsert to recruiter_application_screenings (clearing is_stale)
    screening_id = None
    questions_dump = [q.model_dump() for q in screening_result.suggested_interview_questions]
    risk_dump = screening_result.risk_analysis.model_dump()

    try:
        screening_stmt = select(RecruiterApplicationScreening).where(
            RecruiterApplicationScreening.application_id == payload.application_id,
            RecruiterApplicationScreening.jd_version == jd_version,
        )
        screening = (await db.execute(screening_stmt)).scalars().first()
        if not screening:
            screening = RecruiterApplicationScreening(
                recruiter_id=payload.recruiter_id,
                application_id=payload.application_id,
                job_id=payload.job_id,
                cv_id=cv_id,
                jd_version=jd_version,
                hiring_recommendation=screening_result.hiring_recommendation,
                risk_analysis=risk_dump,
                technical_fit_summary=screening_result.technical_fit_summary,
                suggested_interview_questions=questions_dump,
                is_stale=False,
            )
            db.add(screening)
        else:
            screening.recruiter_id = payload.recruiter_id
            screening.cv_id = cv_id
            screening.hiring_recommendation = screening_result.hiring_recommendation
            screening.risk_analysis = risk_dump
            screening.technical_fit_summary = screening_result.technical_fit_summary
            screening.suggested_interview_questions = questions_dump
            screening.is_stale = False

        await db.commit()
        await db.refresh(screening)
        screening_id = screening.id
    except Exception as exc:
        logger.warning("Failed to persist RecruiterApplicationScreening to DB: %s", exc)
        await db.rollback()

    return RecruiterDeepMatchResponse(
        id=screening_id,
        recruiter_id=payload.recruiter_id,
        application_id=payload.application_id,
        job_id=payload.job_id,
        cv_id=cv_id,
        jd_version=jd_version,
        hiring_recommendation=screening_result.hiring_recommendation,
        risk_analysis=risk_dump,
        technical_fit_summary=screening_result.technical_fit_summary,
        suggested_interview_questions=questions_dump,
        is_stale=False,
        cached=False,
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

