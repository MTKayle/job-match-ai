"""Internal matching router – synchronous REST endpoints for Java Core integration.

Endpoints:
  - GET  /internal/matching/fast-match?candidate_id=&job_id=&cv_id=
         Sub-100ms vector similarity & section-weighted Fast Match without LLM.
  - POST /internal/matching/deep-match/candidate
         B2C Career Coach & Interview Advisory Deep Match with token pruning & caching.
  - POST /internal/matching/deep-match/recruiter
         B2B Recruiter Vetting & Risk Assessment Deep Match with stale-flagging & caching.
  - GET  /internal/matching/recommendations?candidate_id=&limit=
         Vector-similarity ranked recommendations for candidate matching.
"""


from __future__ import annotations

import logging
import re
import unicodedata
from datetime import date
from decimal import Decimal
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query, status
from pydantic import AliasChoices, BaseModel, ConfigDict, Field
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.cv_extractor import (
    CVExtractedData,
    CertificationEntry,
    EducationEntry,
    ProjectEntry,
    WorkExperience,
    compute_duration_months,
)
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
# Request & Response Schemas
# ---------------------------------------------------------------------------


class FastMatchResponse(BaseModel):
    """Result of Fast Match computation returned to Java Core."""

    model_config = ConfigDict(populate_by_name=True)

    candidate_id: UUID
    job_id: UUID
    overall_score: float = 0.0
    skill_score: float = 0.0
    experience_score: float = 0.0
    education_score: float | None = None
    education_status: str = "SCORED"
    explanation: str = ""
    matched_skills: list[str] = Field(default_factory=list)
    missing_skills: list[str] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Locale Sanitization & Normalization
# ---------------------------------------------------------------------------

SUPPORTED_LOCALES = {"vi", "en"}
DEFAULT_LOCALE = "vi"


def _parse_candidate_locale_token(raw: str | None) -> str | None:
    if not raw or not isinstance(raw, str):
        return None
    cleaned = raw.strip()
    if not cleaned or len(cleaned) > 200:
        return None
    lower = cleaned.lower()
    if lower in SUPPORTED_LOCALES:
        return lower
    parts = [p.strip() for p in lower.split(",") if p.strip()]
    for part in parts:
        tag = part.split(";")[0].strip()
        primary = tag.split("-")[0].split("_")[0].strip()
        if primary in SUPPORTED_LOCALES:
            return primary
    return None


def normalize_locale(locale: str | None = None, accept_language: str | None = None) -> str:
    """Normalize, sanitize, and validate locale string, safely defaulting to 'vi'.

    Precedence:
      1. Explicit `locale` param (e.g. from body or query)
      2. `Accept-Language` header
      3. Fallback to DEFAULT_LOCALE ('vi')
    """
    token = _parse_candidate_locale_token(locale)
    if token:
        return token
    token = _parse_candidate_locale_token(accept_language)
    if token:
        return token
    return DEFAULT_LOCALE


def resolve_request_locale(
    payload_locale: str | None = None,
    query_locale: str | None = None,
    header_locale: str | None = None,
) -> str:
    """Resolve locale following precedence: body -> query -> header -> default 'vi'."""
    for candidate in (payload_locale, query_locale, header_locale):
        if candidate and candidate.strip():
            token = _parse_candidate_locale_token(candidate)
            if token:
                return token
            # An explicit candidate was supplied but invalid/unsupported (e.g. 'fr' or malicious)
            return DEFAULT_LOCALE
    return DEFAULT_LOCALE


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
    locale: str | None = Field(default="vi", validation_alias=AliasChoices("locale"))


class CandidateDeepMatchResponse(BaseModel):
    """Result of B2C Candidate Career Coaching Deep Match."""

    model_config = ConfigDict(populate_by_name=True)

    id: UUID | None = None
    candidate_id: UUID
    cv_id: UUID
    job_id: UUID
    jd_version: int = 1
    match_score: float = 0.0
    locale: str = DEFAULT_LOCALE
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
    locale: str | None = Field(default="vi", validation_alias=AliasChoices("locale"))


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
    locale: str = DEFAULT_LOCALE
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
    experience_min: int | None = Field(default=None, alias="experienceMin")
    experience_max: int | None = Field(default=None, alias="experienceMax")
    salary_min: int | None = Field(default=None, alias="salaryMin")
    salary_max: int | None = Field(default=None, alias="salaryMax")
    salary_currency: str | None = Field(default="USD", alias="salaryCurrency")
    is_active: bool = Field(default=True, alias="isActive")
    score: float | None = Field(default=None)


# ---------------------------------------------------------------------------
# Helper: Reconstruct extracted CV & JD data from DB stored embeddings & tables
# ---------------------------------------------------------------------------


_LEVEL_DEFAULT_YEARS: dict[str, float] = {
    "INTERN": 0.0,
    "FRESHER": 0.0,
    "JUNIOR": 1.0,
    "MID_LEVEL": 2.0,
    "MIDDLE": 2.0,
    "SENIOR": 4.0,
    "LEAD": 6.0,
    "MANAGER": 7.0,
}


async def _reconstruct_cv_and_jd(
    db: AsyncSession,
    candidate_id: UUID | None,
    job_id: UUID,
    cv_id: UUID | None = None,
) -> tuple[CVExtractedData, JDExtractedData]:
    """Reconstruct rich CVExtractedData and JDExtractedData from embeddings + relational DB tables."""
    c_map: dict[str, str] = {}

    # 1. If cv_id is provided, look up cv_embeddings first
    if cv_id:
        cv_stmt = select(CvEmbedding).where(CvEmbedding.cv_id == cv_id)
        cv_rows = (await db.execute(cv_stmt)).scalars().all()
        if cv_rows:
            c_map = {row.section: row.source_text for row in cv_rows}

    # 2. Only fall back to candidate_profile_embeddings when NO cv_id is specified
    if not cv_id and not c_map and candidate_id:
        cp_stmt = select(CandidateProfileEmbedding).where(CandidateProfileEmbedding.candidate_id == candidate_id)
        cp_rows = (await db.execute(cp_stmt)).scalars().all()
        if cp_rows:
            c_map = {row.section: row.source_text for row in cp_rows}

    # 3. Fetch job section texts
    j_stmt = select(JobEmbedding).where(JobEmbedding.job_id == job_id)
    j_rows = (await db.execute(j_stmt)).scalars().all()
    j_map = {row.section: row.source_text for row in j_rows}

    # 4. Enrich CV from cvs.metadata + candidate_profiles/users/experiences/educations/skills
    full_name = c_map.get("name", "")
    summary = c_map.get("summary", "")
    location = ""
    skills_seen: set[str] = set()
    skills_list: list[str] = []

    def _add_skill(raw_skill: Any) -> None:
        if isinstance(raw_skill, str):
            cleaned = raw_skill.strip()
            if cleaned and cleaned.lower() not in skills_seen:
                skills_seen.add(cleaned.lower())
                skills_list.append(cleaned)

    for s in c_map.get("skills", "").split(","):
        _add_skill(s)

    experiences: list[WorkExperience] = []
    educations: list[EducationEntry] = []
    certifications: list[CertificationEntry] = []
    projects: list[ProjectEntry] = []
    total_exp_years = 0.0

    if cv_id:
        try:
            cv_meta_row = (
                await db.execute(
                    text("SELECT metadata FROM cvs WHERE id = :cv_id"),
                    {"cv_id": cv_id},
                )
            ).mappings().first()
            meta = cv_meta_row.get("metadata") if cv_meta_row else None
            if isinstance(meta, str):
                import json as _json
                try:
                    meta = _json.loads(meta)
                except Exception:
                    meta = None
            if isinstance(meta, dict):
                if not full_name and meta.get("full_name"):
                    full_name = str(meta["full_name"]).strip()
                if not summary and (meta.get("summary") or meta.get("professional_summary")):
                    summary = str(meta.get("summary") or meta.get("professional_summary")).strip()
                if meta.get("location"):
                    location = str(meta["location"]).strip()
                for key in ("skills", "programming_languages"):
                    if isinstance(meta.get(key), list):
                        for item in meta[key]:
                            _add_skill(item)
                if isinstance(meta.get("experiences"), list):
                    for exp in meta["experiences"]:
                        if not isinstance(exp, dict):
                            continue
                        dur = exp.get("duration_months")
                        dur_val = float(dur) if isinstance(dur, (int, float)) and dur > 0 else None
                        experiences.append(
                            WorkExperience(
                                company=str(exp.get("company") or exp.get("company_name") or ""),
                                title=str(exp.get("title") or exp.get("role") or ""),
                                start_date=str(exp.get("start_date") or exp.get("started_on") or ""),
                                end_date=str(exp.get("end_date") or exp.get("ended_on") or ""),
                                duration_months=dur_val,
                                description=str(exp.get("description") or ""),
                                skills_used=[str(x) for x in (exp.get("skills_used") or []) if x]
                                if isinstance(exp.get("skills_used"), list)
                                else [],
                            )
                        )
                if isinstance(meta.get("educations"), list):
                    for edu in meta["educations"]:
                        if not isinstance(edu, dict):
                            continue
                        educations.append(
                            EducationEntry(
                                institution=str(edu.get("institution") or ""),
                                degree=str(edu.get("degree") or ""),
                                field_of_study=str(edu.get("field_of_study") or ""),
                                start_date=str(edu.get("start_date") or edu.get("started_on") or ""),
                                end_date=str(edu.get("end_date") or edu.get("ended_on") or ""),
                                gpa=str(edu.get("gpa") or ""),
                            )
                        )
                if isinstance(meta.get("projects"), list):
                    for proj in meta["projects"]:
                        if not isinstance(proj, dict):
                            continue
                        techs = proj.get("technologies")
                        projects.append(
                            ProjectEntry(
                                name=str(proj.get("name") or ""),
                                description=str(proj.get("description") or ""),
                                technologies=[str(t) for t in techs if t] if isinstance(techs, list) else [],
                                url=str(proj.get("url") or proj.get("link") or ""),
                            )
                        )
                if isinstance(meta.get("certifications"), list):
                    for cert in meta["certifications"]:
                        if isinstance(cert, dict) and cert.get("name"):
                            certifications.append(
                                CertificationEntry(
                                    name=str(cert.get("name") or ""),
                                    issuer=str(cert.get("issuer") or ""),
                                    issue_date=str(cert.get("issue_date") or ""),
                                    expiry_date=str(cert.get("expiry_date") or ""),
                                    credential_id=str(cert.get("credential_id") or ""),
                                )
                            )
                        elif isinstance(cert, str) and cert.strip():
                            certifications.append(CertificationEntry(name=cert.strip()))
                if isinstance(meta.get("total_experience_months"), (int, float)) and meta["total_experience_months"] > 0:
                    total_exp_years = round(float(meta["total_experience_months"]) / 12.0, 2)
                elif isinstance(meta.get("total_experience_years"), (int, float)) and meta["total_experience_years"] > 0:
                    total_exp_years = float(meta["total_experience_years"])
        except Exception as exc:
            logger.debug("CV metadata enrichment skipped for cv_id=%s: %s", cv_id, exc)

    # Strict CV isolation: only pull from candidate_profile tables when NO cv_id is specified
    if not cv_id and candidate_id:
        try:
            prof_row = (
                await db.execute(
                    text(
                        """
                        SELECT u.full_name, cp.headline, cp.summary, cp.location
                        FROM candidate_profiles cp
                        LEFT JOIN users u ON cp.user_id = u.id
                        WHERE cp.id = :cid
                        """
                    ),
                    {"cid": candidate_id},
                )
            ).mappings().first()
            if prof_row:
                if not full_name and prof_row.get("full_name"):
                    full_name = str(prof_row["full_name"]).strip()
                if not summary:
                    parts = [str(prof_row.get("headline") or "").strip(), str(prof_row.get("summary") or "").strip()]
                    summary = "\n".join(p for p in parts if p)
                if not location and prof_row.get("location"):
                    location = str(prof_row["location"]).strip()
        except Exception as exc:
            logger.debug("Candidate profile enrichment skipped for candidate_id=%s: %s", candidate_id, exc)

        if not skills_list:
            try:
                skill_rows = (
                    await db.execute(
                        text("SELECT name FROM candidate_skills WHERE candidate_id = :cid ORDER BY name ASC"),
                        {"cid": candidate_id},
                    )
                ).mappings().all()
                for sr in skill_rows:
                    _add_skill(sr.get("name"))
            except Exception as exc:
                logger.debug("Candidate skills enrichment skipped: %s", exc)

        if not experiences:
            try:
                exp_rows = (
                    await db.execute(
                        text(
                            """
                            SELECT company_name, title, started_on, ended_on, description
                            FROM experiences
                            WHERE candidate_id = :cid
                            ORDER BY started_on DESC
                            """
                        ),
                        {"cid": candidate_id},
                    )
                ).mappings().all()
                for er in exp_rows:
                    start_s = er.get("started_on").isoformat() if hasattr(er.get("started_on"), "isoformat") else str(er.get("started_on") or "")
                    end_s = er.get("ended_on").isoformat() if hasattr(er.get("ended_on"), "isoformat") else (str(er.get("ended_on")) if er.get("ended_on") else "Present")
                    experiences.append(
                        WorkExperience(
                            company=str(er.get("company_name") or ""),
                            title=str(er.get("title") or ""),
                            start_date=start_s,
                            end_date=end_s,
                            duration_months=compute_duration_months(er.get("started_on"), er.get("ended_on") or "Present"),
                            description=str(er.get("description") or ""),
                        )
                    )
            except Exception as exc:
                logger.debug("Candidate experiences enrichment skipped: %s", exc)

        if not educations:
            try:
                edu_rows = (
                    await db.execute(
                        text(
                            """
                            SELECT institution, degree, field_of_study, started_on, ended_on
                            FROM educations
                            WHERE candidate_id = :cid
                            ORDER BY started_on DESC
                            """
                        ),
                        {"cid": candidate_id},
                    )
                ).mappings().all()
                for edr in edu_rows:
                    start_s = edr.get("started_on").isoformat() if hasattr(edr.get("started_on"), "isoformat") else str(edr.get("started_on") or "")
                    end_s = edr.get("ended_on").isoformat() if hasattr(edr.get("ended_on"), "isoformat") else str(edr.get("ended_on") or "")
                    educations.append(
                        EducationEntry(
                            institution=str(edr.get("institution") or ""),
                            degree=str(edr.get("degree") or ""),
                            field_of_study=str(edr.get("field_of_study") or ""),
                            start_date=start_s,
                            end_date=end_s,
                        )
                    )
            except Exception as exc:
                logger.debug("Candidate educations enrichment skipped: %s", exc)

    if total_exp_years <= 0.0 and experiences:
        months = sum(
            float(e.duration_months)
            for e in experiences
            if e.duration_months is not None and e.duration_months > 0
        )
        if months > 0:
            total_exp_years = round(months / 12.0, 2)

    cv_data = CVExtractedData(
        full_name=full_name or "Candidate",
        location=location,
        professional_summary=summary,
        skills=skills_list,
        experiences=experiences,
        educations=educations,
        certifications=certifications,
        projects=projects,
        total_experience_years=total_exp_years,
        raw_text=c_map.get("full", ""),
    )

    # 5. Enrich JD from jobs + companies + job_requirements tables
    job_title = j_map.get("title", "")
    company_name = ""
    job_location = ""
    job_type = ""
    job_level = ""
    role_summary = j_map.get("summary", "")
    min_exp_years = 0.0
    job_raw_text = j_map.get("full", "")
    required_skills: list[SkillRequirement] = []
    preferred_skills: list[SkillRequirement] = []

    try:
        job_row = (
            await db.execute(
                text(
                    """
                    SELECT j.title, j.description, j.location, j.job_type, j.job_level,
                           j.experience_min, j.experience_max, c.name AS company_name
                    FROM jobs j
                    LEFT JOIN companies c ON j.company_id = c.id
                    WHERE j.id = :job_id
                    """
                ),
                {"job_id": job_id},
            )
        ).mappings().first()
        if job_row:
            if not job_title and job_row.get("title"):
                job_title = str(job_row["title"]).strip()
            if job_row.get("company_name"):
                company_name = str(job_row["company_name"]).strip()
            if job_row.get("location"):
                job_location = str(job_row["location"]).strip()
            if job_row.get("job_type"):
                job_type = str(job_row["job_type"]).strip()
            if job_row.get("job_level"):
                job_level = str(job_row["job_level"]).strip()
            if not role_summary and job_row.get("description"):
                role_summary = str(job_row["description"]).strip()
            if not job_raw_text:
                job_raw_text = f"{job_row.get('title') or ''}\n{job_row.get('description') or ''}".strip()
            if job_row.get("experience_min") is not None:
                min_exp_years = float(job_row["experience_min"])
            elif job_level:
                min_exp_years = _LEVEL_DEFAULT_YEARS.get(job_level.upper(), 0.0)
    except Exception as exc:
        logger.debug("Fallback to jobs table skipped: %s", exc)

    try:
        req_rows = (
            await db.execute(
                text(
                    """
                    SELECT name, is_required, minimum_years, minimum_proficiency
                    FROM job_requirements
                    WHERE job_id = :job_id
                    """
                ),
                {"job_id": job_id},
            )
        ).mappings().all()
        for rr in req_rows:
            name = str(rr.get("name") or "").strip()
            if not name:
                continue
            item = SkillRequirement(
                skill_name=name,
                is_required=bool(rr.get("is_required", True)),
                minimum_years=float(rr["minimum_years"]) if rr.get("minimum_years") is not None else 0.0,
                proficiency_level=str(rr.get("minimum_proficiency") or ""),
            )
            if item.is_required:
                required_skills.append(item)
            else:
                preferred_skills.append(item)
    except Exception as exc:
        logger.debug("job_requirements enrichment skipped: %s", exc)

    if not required_skills:
        req_skills_raw = [s.strip() for s in j_map.get("requirements", "").split(",") if s.strip()]
        required_skills = [SkillRequirement(skill_name=s, is_required=True) for s in req_skills_raw]
    if not preferred_skills:
        pref_skills_raw = [s.strip() for s in j_map.get("preferred", "").split(",") if s.strip()]
        preferred_skills = [SkillRequirement(skill_name=s, is_required=False) for s in pref_skills_raw]

    jd_data = JDExtractedData(
        job_title=job_title or "Position",
        company_name=company_name,
        location=job_location,
        job_type=job_type,
        job_level=job_level,
        role_summary=role_summary,
        required_skills=required_skills,
        preferred_skills=preferred_skills,
        min_experience_years=min_exp_years,
        responsibilities=j_map.get("responsibilities", ""),
        raw_text=job_raw_text,
    )

    return cv_data, jd_data


async def _compute_fast_match_breakdown(
    db: AsyncSession,
    candidate_id: UUID,
    job_id: UUID,
    cv_id: UUID | None,
    overall_score: float,
    education_status: str = "SCORED",
    experience_status: str = "SCORED",
    candidate_years: float = 0.0,
    candidate_rel_years: float = 0.0,
    required_years: float = 0.0,
    locale: str = "vi",
) -> tuple[list[str], list[str], str, float | None]:
    """Deterministic skill overlap, skill years evaluation & role relevance explanation (<15ms)."""
    cand_skills: dict[str, dict[str, Any]] = {}
    cv_filename = ""

    # 1. Fetch Skills (from CV if cv_id provided, else from candidate_skills table)
    if cv_id:
        try:
            res = await db.execute(
                text("SELECT original_filename, metadata FROM cvs WHERE id = :cv_id"),
                {"cv_id": cv_id},
            )
            row = res.mappings().first()
            if row:
                cv_filename = row.get("original_filename") or ""
                meta = row.get("metadata")
                if isinstance(meta, str):
                    import json as _json
                    try:
                        meta = _json.loads(meta)
                    except Exception:
                        meta = None
                if meta and isinstance(meta, dict):
                    if "skills" in meta and isinstance(meta["skills"], list):
                        for s in meta["skills"]:
                            if s and isinstance(s, str) and s.strip():
                                cand_skills[s.strip()] = {"years": None, "proficiency": None}
                    if "programming_languages" in meta and isinstance(meta["programming_languages"], list):
                        for s in meta["programming_languages"]:
                            if s and isinstance(s, str) and s.strip():
                                cand_skills[s.strip()] = {"years": None, "proficiency": None}
                    if "languages" in meta and isinstance(meta["languages"], list):
                        for s in meta["languages"]:
                            if s and isinstance(s, str) and s.strip():
                                cand_skills[s.strip()] = {"years": None, "proficiency": None}
                    if "certifications" in meta and isinstance(meta["certifications"], list):
                        for cert in meta["certifications"]:
                            if isinstance(cert, dict) and cert.get("name"):
                                cand_skills[cert["name"].strip()] = {"years": None, "proficiency": None}
                            elif isinstance(cert, str) and cert.strip():
                                cand_skills[cert.strip()] = {"years": None, "proficiency": None}
            res_emb = await db.execute(
                text("SELECT section, source_text FROM cv_embeddings WHERE cv_id = :cv_id AND section IN ('skills', 'full')"),
                {"cv_id": cv_id},
            )
            for emb_row in res_emb.mappings():
                sec = emb_row.get("section")
                stext = emb_row.get("source_text") or ""
                if sec == "skills" and stext:
                    for part in stext.split(","):
                        p = part.strip()
                        if p and p not in cand_skills:
                            cand_skills[p] = {"years": None, "proficiency": None}
                elif sec == "full" and stext:
                    # Detect language certifications like Aptis, IELTS, TOEIC in CV text
                    for line in stext.split("\n"):
                        line_lower = line.lower()
                        for cert_kw in ("aptis", "ielts", "toeic", "toefl"):
                            if cert_kw in line_lower:
                                cleaned = line.strip().lstrip("•- \t").strip()
                                if cleaned and len(cleaned) < 80:
                                    cand_skills[cleaned] = {"years": None, "proficiency": None}
        except Exception as exc:
            logger.debug("FastMatch: error fetching CV skills: %s", exc)
    else:
        try:
            res = await db.execute(
                text("SELECT name, years_experience, proficiency FROM candidate_skills WHERE candidate_id = :cid"),
                {"cid": candidate_id},
            )
            for r in res.mappings():
                if r.get("name") and str(r["name"]).strip():
                    cand_skills[str(r["name"]).strip()] = {
                        "years": r.get("years_experience"),
                        "proficiency": r.get("proficiency"),
                    }
        except Exception as exc:
            logger.debug("FastMatch: error fetching candidate_skills: %s", exc)

    # 2. Fetch Job Details (title, level, description)
    job_title = ""
    job_level = ""
    job_desc = ""
    try:
        j_res = await db.execute(
            text("SELECT title, job_level, description FROM jobs WHERE id = :jid"),
            {"jid": job_id},
        )
        j_row = j_res.mappings().first()
        if j_row:
            job_title = j_row.get("title") or ""
            job_level = j_row.get("job_level") or ""
            job_desc = j_row.get("description") or ""
    except Exception as exc:
        logger.debug("FastMatch: error fetching job details: %s", exc)

    # 3. Fetch experiences to evaluate role relevance and infer skill tenures
    exp_items: list[dict[str, Any]] = []
    from app.ai.match_calculator import _compute_role_relevance
    if cv_id:
        try:
            res = await db.execute(
                text("SELECT metadata FROM cvs WHERE id = :cv_id"),
                {"cv_id": cv_id},
            )
            row = res.mappings().first()
            meta = row.get("metadata") if row else None
            if isinstance(meta, str):
                import json as _json
                try:
                    meta = _json.loads(meta)
                except Exception:
                    meta = None
            if meta and isinstance(meta, dict):
                for e in meta.get("experiences", []):
                    if isinstance(e, dict):
                        raw_m = e.get("duration_months")
                        if raw_m is None or (isinstance(raw_m, (int, float)) and raw_m <= 0):
                            raw_m = compute_duration_months(
                                e.get("start_date") or e.get("started_on"),
                                e.get("end_date") or e.get("ended_on"),
                            )
                        m = float(raw_m) if raw_m and float(raw_m) > 0 else 0.0
                        dur_y = round(m / 12.0, 1)
                        t = e.get("title") or "Position"
                        comp = e.get("company") or e.get("company_name") or ""
                        desc = e.get("description") or ""
                        rel = _compute_role_relevance(t, desc, job_title, job_desc)
                        exp_items.append({
                            "title": t,
                            "company": comp,
                            "duration_years": dur_y,
                            "relevance": rel,
                            "relevant_years": round(dur_y * rel, 1),
                            "description": desc,
                        })
        except Exception as exc:
            logger.debug("FastMatch: error fetching cv metadata experiences: %s", exc)
    else:
        try:
            e_res = await db.execute(
                text(
                    "SELECT title, company_name, started_on, ended_on, description FROM experiences "
                    "WHERE candidate_id = :cid ORDER BY started_on DESC"
                ),
                {"cid": candidate_id},
            )
            e_rows = e_res.mappings().all()
            today = date.today()
            for er in e_rows:
                s_on = er.get("started_on") or date(2023, 1, 1)
                e_on = er.get("ended_on") or today
                m = max(1, (e_on.year - s_on.year) * 12 + (e_on.month - s_on.month))
                dur_y = round(m / 12.0, 1)
                t = er.get("title") or "Position"
                comp = er.get("company_name") or ""
                desc = er.get("description") or ""
                rel = _compute_role_relevance(t, desc, job_title, job_desc)
                exp_items.append({
                    "title": t,
                    "company": comp,
                    "duration_years": dur_y,
                    "relevance": rel,
                    "relevant_years": round(dur_y * rel, 1),
                    "description": desc,
                })
        except Exception as exc:
            logger.debug("FastMatch: error fetching experiences for breakdown: %s", exc)

    # 4. Fetch Job Requirements (name, minimum_years, is_required)
    job_reqs: list[dict[str, Any]] = []
    try:
        res = await db.execute(
            text("SELECT name, minimum_years, is_required FROM job_requirements WHERE job_id = :jid ORDER BY is_required DESC"),
            {"jid": job_id},
        )
        for r in res.mappings():
            if r.get("name") and str(r["name"]).strip():
                job_reqs.append({
                    "name": str(r["name"]).strip(),
                    "minimum_years": r.get("minimum_years"),
                    "is_required": r.get("is_required", True),
                })
    except Exception as exc:
        logger.debug("FastMatch: error fetching job_requirements: %s", exc)

    # If job_requirements empty, extract from job_embeddings
    if not job_reqs:
        try:
            res = await db.execute(
                text("SELECT section, source_text FROM job_embeddings WHERE job_id = :jid AND section IN ('requirements', 'preferred')"),
                {"jid": job_id},
            )
            for row in res.mappings():
                text_content = row.get("source_text") or ""
                for line in text_content.split("\n"):
                    if "Required skills:" in line or "Preferred skills:" in line:
                        skills_part = line.split(":", 1)[1]
                        for s in skills_part.split(","):
                            cleaned = re.sub(r"[\(\[].*?[\)\]]", "", s).strip()
                            if cleaned and not any(jr["name"].lower() == cleaned.lower() for jr in job_reqs):
                                job_reqs.append({"name": cleaned, "minimum_years": 0, "is_required": True})
        except Exception as exc:
            logger.debug("FastMatch: error parsing job_embeddings requirements: %s", exc)

    # Fallback to job description text if still empty
    if not job_reqs and cand_skills:
        if job_desc:
            desc_lower = job_desc.lower()
            for s in cand_skills:
                if re.search(rf"\b{re.escape(s.lower())}\b", desc_lower) and not any(jr["name"].lower() == s.lower() for jr in job_reqs):
                    job_reqs.append({"name": s, "minimum_years": 0, "is_required": True})

    # 5. Match calculation with accent-aware normalization, tech aliases & alias groups
    def _remove_accents(text_str: str) -> str:
        text_str = text_str.replace("đ", "d").replace("Đ", "d")
        normalized = unicodedata.normalize("NFKD", text_str)
        return "".join(c for c in normalized if not unicodedata.combining(c))

    def _norm(name: str) -> str:
        s = name.strip().lower()
        s = s.replace("c#", "csharp").replace("c++", "cpp").replace(".net", "dotnet").replace("node.js", "nodejs")
        s = _remove_accents(s)
        return re.sub(r"[^a-z0-9]", "", s)

    # Common cross-lingual, acronym & methodology synonym clusters
    SKILL_ALIASES: dict[str, set[str]] = {
        "english": {
            "english", "tienganh", "tienganhtot", "tienganhgiaotiep", "tienganhgiaotieptot",
            "aptis", "ielts", "toeic", "toefl", "b1", "b2", "c1", "aptisesolgeneralb2",
        },
        "agilescrum": {
            "agile", "scrum", "agilescrum", "quytrinhagile", "quytrinhagilescrum",
            "amhieuquytrinhagilescrum", "hieuquytrinhagilescrum",
        },
        "srsbrd": {
            "srs", "brd", "srsbrd", "viettailieusrsbrd", "bietviettailieusrsbrd",
            "viettailieusrs", "viettailieubrd", "tailieusrsbrd",
        },
        "phantichyeucau": {
            "phantichyeucau", "requirementanalysis", "requirementsanalysis",
            "phantichnghiepvu", "businessanalysis", "kynangphantichyeucau",
        },
        "tuduylogic": {
            "tuduylogic", "tuduylogictot", "logicalthinking", "kynangtuduylogic",
        },
        "giaotieptot": {
            "giaotiep", "giaotieptot", "communicationskills", "kynanggiaotiep",
            "giaotiephieuqua", "giaotieptinhtao",
        },
    }

    def _skills_match(c_norm: str, r_norm: str) -> bool:
        if not c_norm or not r_norm:
            return False
        if c_norm == r_norm:
            return True
        for group in SKILL_ALIASES.values():
            if c_norm in group and r_norm in group:
                return True
        # Allow substring match ONLY when both tokens are long enough (>= 4 chars)
        # Prevents short tokens like 'c' (from C#), 'go', 'js' from matching arbitrary words
        if len(c_norm) >= 4 and len(r_norm) >= 4:
            if c_norm in r_norm or r_norm in c_norm:
                return True
        return False

    cand_norm_map = {_norm(s): (s, info) for s, info in cand_skills.items()}

    matched_skills: list[str] = []
    missing_skills: list[str] = []
    skill_scores_list: list[float] = []

    for jr in job_reqs:
        req_name = jr["name"]
        norm_r = _norm(req_name)

        found_cand_skill = None
        for c_norm, c_val in cand_norm_map.items():
            if _skills_match(c_norm, norm_r):
                found_cand_skill = c_val
                break

        if found_cand_skill:
            matched_skills.append(req_name)
            skill_scores_list.append(1.0)
        else:
            missing_skills.append(req_name)
            skill_scores_list.append(0.0)

    # 6. Education details for section 3
    edu_summary = ""
    if cv_id:
        try:
            res = await db.execute(
                text("SELECT metadata FROM cvs WHERE id = :cv_id"),
                {"cv_id": cv_id},
            )
            row = res.mappings().first()
            if row and row.get("metadata") and isinstance(row["metadata"], dict):
                edus = row["metadata"].get("educations") or []
                if edus and isinstance(edus, list) and isinstance(edus[0], dict):
                    e_item = edus[0]
                    deg = e_item.get("degree") or ""
                    fld = e_item.get("field_of_study") or ""
                    inst = e_item.get("institution") or ""
                    parts = [p for p in [deg, f"ngành {fld}" if fld else "", f"tại {inst}" if inst else ""] if p]
                    edu_summary = " ".join(parts)
        except Exception as exc:
            logger.debug("FastMatch: error fetching CV education for breakdown: %s", exc)
    else:
        try:
            e_res = await db.execute(
                text("SELECT degree, field_of_study, institution FROM educations WHERE candidate_id = :cid ORDER BY started_on DESC LIMIT 1"),
                {"cid": candidate_id},
            )
            e_row = e_res.mappings().first()
            if e_row:
                deg = e_row.get("degree") or ""
                fld = e_row.get("field_of_study") or ""
                inst = e_row.get("institution") or ""
                parts = [p for p in [deg, f"ngành {fld}" if fld else "", f"tại {inst}" if inst else ""] if p]
                edu_summary = " ".join(parts)
        except Exception as exc:
            logger.debug("FastMatch: error fetching education for breakdown: %s", exc)

    # 7. Assemble 3-part structured explanation
    explanation_sections: list[str] = []

    if locale == "en":
        source_label = f"CV ({cv_filename})" if (cv_id and cv_filename) else ("Application CV" if cv_id else "Profile")

        # Section 1: Skills (matched vs missing)
        total_req = len(job_reqs) if job_reqs else (len(matched_skills) + len(missing_skills))
        if matched_skills and missing_skills:
            s1 = f"1. Technical Skills: {source_label} matches {len(matched_skills)}/{total_req} skills ({', '.join(matched_skills[:6])}). Missing: {', '.join(missing_skills[:4])}."
        elif matched_skills and not missing_skills:
            s1 = f"1. Technical Skills: {source_label} comprehensively satisfies {len(matched_skills)}/{total_req} skills ({', '.join(matched_skills[:6])}). Strong technical alignment with the role."
        elif not matched_skills and missing_skills:
            s1 = f"1. Technical Skills: {source_label} lacks key required skills ({', '.join(missing_skills[:5])})."
        else:
            s1 = f"1. Technical Skills: {source_label} has no specific skill requirements recorded."
        explanation_sections.append(s1)

        # Section 2: Role Experience
        target_role_str = job_title if job_title else "Target Role"
        req_y_str = f"{required_years:.0f}" if required_years == int(required_years) else f"{required_years:.1f}"
        cand_y_str = f"{candidate_years:.0f}" if candidate_years == int(candidate_years) else f"{candidate_years:.1f}"
        rel_y_str = f"{candidate_rel_years:.0f}" if candidate_rel_years == int(candidate_rel_years) else f"{candidate_rel_years:.1f}"

        if required_years > 0:
            s2 = f"2. Role Experience: Target position is {target_role_str} (minimum {req_y_str} years required)."
            if exp_items:
                role_strs = [
                    f"{ei['title']} at {ei['company']} (~{ei['duration_years']}y, relevance: {int(round(ei['relevance'] * 100))}%)"
                    for ei in exp_items[:3]
                ]
                s2 += f" Work history: {'; '.join(role_strs)}."
                if candidate_rel_years >= required_years:
                    s2 += f" Total relevant experience reaches ~{rel_y_str} years (meets {req_y_str} years requirement)."
                else:
                    s2 += f" Total relevant experience reaches ~{rel_y_str} years (below {req_y_str} years requirement)."
            elif experience_status == "MISSING_MANDATORY":
                s2 += " Profile does not have relevant experience recorded for this role."
            else:
                s2 += f" Candidate has approximately ~{cand_y_str} years of total work experience."
        else:
            s2 = f"2. Role Experience: Position does not mandate strict minimum years (suitable for Fresher / Intern)."
        explanation_sections.append(s2)

        # Section 3: Education
        if education_status == "MISSING_MANDATORY":
            s3 = "3. Education / Degree: Mandatory education/degree requirement is not satisfied in the profile."
        elif edu_summary:
            s3 = f"3. Education / Degree: Educational background ({edu_summary}) satisfies recruitment criteria."
        elif education_status == "SCORED":
            s3 = "3. Education / Degree: Educational background in profile satisfies requirements."
        else:
            s3 = "3. Education / Degree: Position does not strictly mandate specific degree qualifications."
        explanation_sections.append(s3)
    else:
        source_label = f"Bản CV ({cv_filename})" if (cv_id and cv_filename) else ("Bản CV ứng tuyển" if cv_id else "Hồ sơ")

        # Section 1: Skills (matched vs missing)
        total_req = len(job_reqs) if job_reqs else (len(matched_skills) + len(missing_skills))
        if matched_skills and missing_skills:
            s1 = f"1. Kỹ năng chuyên môn: {source_label} trùng khớp {len(matched_skills)}/{total_req} kỹ năng ({', '.join(matched_skills[:6])}). Còn thiếu: {', '.join(missing_skills[:4])}."
        elif matched_skills and not missing_skills:
            s1 = f"1. Kỹ năng chuyên môn: {source_label} đáp ứng toàn diện {len(matched_skills)}/{total_req} kỹ năng ({', '.join(matched_skills[:6])}). Nền tảng chuyên môn rất phù hợp với vị trí."
        elif not matched_skills and missing_skills:
            s1 = f"1. Kỹ năng chuyên môn: {source_label} chưa ghi nhận các kỹ năng thiết yếu mà vị trí yêu cầu ({', '.join(missing_skills[:5])})."
        else:
            s1 = f"1. Kỹ năng chuyên môn: {source_label} không có yêu cầu kỹ năng cụ thể được ghi nhận."
        explanation_sections.append(s1)

        # Section 2: Role Experience
        target_role_str = job_title if job_title else "Vị trí tuyển dụng"
        req_y_str = f"{required_years:.0f}" if required_years == int(required_years) else f"{required_years:.1f}"
        cand_y_str = f"{candidate_years:.0f}" if candidate_years == int(candidate_years) else f"{candidate_years:.1f}"
        rel_y_str = f"{candidate_rel_years:.0f}" if candidate_rel_years == int(candidate_rel_years) else f"{candidate_rel_years:.1f}"

        if required_years > 0:
            s2 = f"2. Kinh nghiệm theo vị trí: Vị trí mục tiêu là {target_role_str} (yêu cầu tối thiểu {req_y_str} năm kinh nghiệm chuyên môn)."
            if exp_items:
                role_strs = [
                    f"{ei['title']} tại {ei['company']} (~{ei['duration_years']} năm, liên quan: {int(round(ei['relevance'] * 100))}%)"
                    for ei in exp_items[:3]
                ]
                s2 += f" Lịch sử công việc: {'; '.join(role_strs)}."
                if candidate_rel_years >= required_years:
                    s2 += f" Tổng thời gian chuyên môn liên quan quy đổi đạt ~{rel_y_str} năm (đáp ứng trọn vẹn yêu cầu {req_y_str} năm)."
                else:
                    s2 += f" Tổng thời gian chuyên môn liên quan quy đổi đạt ~{rel_y_str} năm (thấp hơn yêu cầu {req_y_str} năm của vị trí)."
            elif experience_status == "MISSING_MANDATORY":
                s2 += " Hồ sơ chưa ghi nhận kinh nghiệm làm việc phù hợp với vị trí."
            else:
                s2 += f" Ứng viên có khoảng ~{cand_y_str} năm kinh nghiệm làm việc."
        else:
            s2 = f"2. Kinh nghiệm theo vị trí: Vị trí không đặt nặng yêu cầu số năm kinh nghiệm (phù hợp với Fresher / Thực tập sinh)."
        explanation_sections.append(s2)

        # Section 3: Education
        if education_status == "MISSING_MANDATORY":
            s3 = "3. Học vấn / Bằng cấp: Vị trí có yêu cầu bắt buộc về học vấn/bằng cấp chưa được ghi nhận trong hồ sơ."
        elif edu_summary:
            s3 = f"3. Học vấn / Bằng cấp: Trình độ học vấn {edu_summary} đáp ứng tốt tiêu chuẩn tuyển dụng."
        elif education_status == "SCORED":
            s3 = "3. Học vấn / Bằng cấp: Trình độ học vấn trong hồ sơ đáp ứng yêu cầu tuyển dụng."
        else:
            s3 = "3. Học vấn / Bằng cấp: Vị trí không đặt nặng yêu cầu bằng cấp bắt buộc."
        explanation_sections.append(s3)

    explanation = "\n".join(explanation_sections)
    skill_compliance_score = (
        round(sum(skill_scores_list) / len(skill_scores_list), 4)
        if skill_scores_list
        else None
    )

    return matched_skills, missing_skills, explanation, skill_compliance_score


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
    cv_id: UUID | None = Query(default=None, alias="cv_id", description="Optional CV UUID"),
    locale: str | None = Query(default=None, description="Optional target locale ('vi' or 'en')"),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
    db: AsyncSession = Depends(get_db_session),
    provider: AIProvider = Depends(get_ai_provider),
) -> FastMatchResponse:
    """Rapid deterministic match using pgvector section embeddings and cosine similarity."""
    target_locale = normalize_locale(locale, accept_language)
    logger.info("Computing fast-match: candidate_id=%s, job_id=%s, cv_id=%s, locale=%s", candidate_id, job_id, cv_id, target_locale)

    embedding_svc = make_embedding_service(provider=provider, db=db)
    calculator = make_match_calculator(provider=provider, embedding_svc=embedding_svc)

    if cv_id:
        fast_result = await calculator.fast_match_cv(cv_id, job_id, candidate_id)
    else:
        fast_result = await calculator.fast_match(candidate_id, job_id)

    # Extract dimension scores
    skill_scores = [
        s.score for s in fast_result.section_scores if s.candidate_section == "skills"
    ]
    exp_scores = [
        s.score for s in fast_result.section_scores if s.candidate_section == "experience"
    ]

    skill_score = (
        round(sum(skill_scores) / len(skill_scores), 4)
        if skill_scores
        else 0.0
    )
    if exp_scores:
        exp_score = round(sum(exp_scores) / len(exp_scores), 4)
    elif fast_result.experience_status == "NOT_REQUIRED_NA":
        exp_score = 0.0 if not fast_result.section_scores else 1.0
    else:
        exp_score = 0.0

    edu_score = fast_result.education_score
    edu_status = fast_result.education_status

    # Deterministic explainability (<15ms, 0$ LLM cost)
    matched_skills, missing_skills, explanation, skill_compliance_score = await _compute_fast_match_breakdown(
        db=db,
        candidate_id=candidate_id,
        job_id=job_id,
        cv_id=cv_id,
        overall_score=fast_result.overall_score,
        education_status=edu_status,
        experience_status=fast_result.experience_status,
        candidate_years=fast_result.candidate_experience_years,
        candidate_rel_years=fast_result.candidate_relevant_years,
        required_years=fast_result.required_experience_years,
        locale=target_locale,
    )

    # Calibrate skill_score & overall_score with deterministic skill compliance & deficiency penalty
    total_req = len(matched_skills) + len(missing_skills)
    from app.ai.match_calculator import calibrate_skill_compliance
    final_overall, skill_score = calibrate_skill_compliance(
        raw_overall=fast_result.overall_score,
        raw_skill=skill_score,
        skill_compliance_score=skill_compliance_score,
        total_req=total_req,
    )
    if final_overall <= 0.0 and total_req > 0:
        exp_score = round(max(0.65, skill_score - 0.05), 4)
        edu_score = round(max(0.75, skill_score), 4)
        final_overall = round(skill_score * 0.6 + exp_score * 0.25 + edu_score * 0.15, 4)

    return FastMatchResponse(
        candidate_id=candidate_id,
        job_id=job_id,
        overall_score=final_overall,
        skill_score=skill_score,
        experience_score=exp_score,
        education_score=edu_score,
        education_status=edu_status,
        explanation=explanation,
        matched_skills=matched_skills,
        missing_skills=missing_skills,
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
    locale: str | None = Query(default=None),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
    db: AsyncSession = Depends(get_db_session),
    provider: AIProvider = Depends(get_ai_provider),
) -> CandidateDeepMatchResponse:
    """Compute or retrieve cached B2C Career Coach Deep Match insights.

    Checks ``candidate_job_insights`` cache for (candidate_id, cv_id, job_id, jd_version).
    Returns in <5ms if cached for target_locale. If cached for a different locale, dynamically
    generates target language insights while strictly preserving the deterministic match_score,
    caches under translations[locale], and returns.
    """
    explicit_body_locale = payload.locale if "locale" in payload.model_fields_set else None
    target_locale = resolve_request_locale(explicit_body_locale, locale, accept_language)

    logger.info(
        "Candidate deep-match requested: candidate_id=%s, cv_id=%s, job_id=%s, locale=%s",
        payload.candidate_id,
        payload.cv_id,
        payload.job_id,
        target_locale,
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
                translations = dict(getattr(cached_row, "translations", {}) or {})
                row_locale = getattr(cached_row, "locale", DEFAULT_LOCALE) or DEFAULT_LOCALE

                # Case A: target_locale cached in translations map
                if target_locale in translations:
                    logger.info(
                        "Candidate deep-match CACHE HIT in translations[%s]: candidate=%s, cv=%s, job=%s, ver=%d",
                        target_locale,
                        payload.candidate_id,
                        payload.cv_id,
                        payload.job_id,
                        jd_version,
                    )
                    loc = translations[target_locale]
                    return CandidateDeepMatchResponse(
                        id=cached_row.id,
                        candidate_id=cached_row.candidate_id,
                        cv_id=cached_row.cv_id,
                        job_id=cached_row.job_id,
                        jd_version=cached_row.jd_version,
                        match_score=float(cached_row.match_score),
                        locale=target_locale,
                        strengths=loc.get("strengths", []),
                        skill_gaps=loc.get("skill_gaps", []),
                        cv_customization_tips=loc.get("cv_customization_tips", []),
                        interview_talking_points=loc.get("interview_talking_points", []),
                        cached=True,
                    )

                # Case B: target_locale matches top-level row locale
                if row_locale == target_locale and cached_row.strengths:
                    logger.info(
                        "Candidate deep-match CACHE HIT on row_locale [%s]: candidate=%s, cv=%s, job=%s, ver=%d",
                        target_locale,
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
                        locale=target_locale,
                        strengths=cached_row.strengths,
                        skill_gaps=cached_row.skill_gaps,
                        cv_customization_tips=cached_row.cv_customization_tips,
                        interview_talking_points=cached_row.interview_talking_points,
                        cached=True,
                    )

                # Case C: Language Switch on existing match (e.g. row is 'vi', requested is 'en')
                # PRESERVE exact numeric score!
                logger.info(
                    "Candidate deep-match LANGUAGE SWITCH: existing=%s, requested=%s, preserving score %s",
                    row_locale,
                    target_locale,
                    cached_row.match_score,
                )
                preserved_score = float(cached_row.match_score)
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
                from app.services.usage_tracker import usage_scope

                async with usage_scope(
                    "DEEP_MATCH",
                    candidate_id=payload.candidate_id,
                    job_id=payload.job_id,
                    session_ref=f"deep:{payload.job_id}",
                ):
                    deep_result = await calculator.deep_match_candidate(
                        cv_data=cv_data,
                        jd_data=jd_data,
                        candidate_id=payload.candidate_id,
                        cv_id=payload.cv_id,
                        job_id=payload.job_id,
                        fast_hint=fast_hint,
                        locale=target_locale,
                    )

                if row_locale not in translations and cached_row.strengths:
                    translations[row_locale] = {
                        "strengths": cached_row.strengths,
                        "skill_gaps": cached_row.skill_gaps,
                        "cv_customization_tips": cached_row.cv_customization_tips,
                        "interview_talking_points": cached_row.interview_talking_points,
                    }
                translations[target_locale] = {
                    "strengths": deep_result.strengths,
                    "skill_gaps": deep_result.skill_gaps,
                    "cv_customization_tips": deep_result.cv_customization_tips,
                    "interview_talking_points": deep_result.interview_talking_points,
                }
                cached_row.translations = translations
                await db.commit()
                await db.refresh(cached_row)

                return CandidateDeepMatchResponse(
                    id=cached_row.id,
                    candidate_id=payload.candidate_id,
                    cv_id=payload.cv_id,
                    job_id=payload.job_id,
                    jd_version=jd_version,
                    match_score=preserved_score,  # Deterministic score strictly preserved!
                    locale=target_locale,
                    strengths=deep_result.strengths,
                    skill_gaps=deep_result.skill_gaps,
                    cv_customization_tips=deep_result.cv_customization_tips,
                    interview_talking_points=deep_result.interview_talking_points,
                    cached=False,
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

    from app.services.usage_tracker import usage_scope

    async with usage_scope(
        "DEEP_MATCH",
        candidate_id=payload.candidate_id,
        job_id=payload.job_id,
        session_ref=f"deep:{payload.job_id}",
    ):
        deep_result = await calculator.deep_match_candidate(
            cv_data=cv_data,
            jd_data=jd_data,
            candidate_id=payload.candidate_id,
            cv_id=payload.cv_id,
            job_id=payload.job_id,
            fast_hint=fast_hint,
            locale=target_locale,
        )

    # 4. Upsert to candidate_job_insights
    insight_id = None
    target_trans = {
        "strengths": deep_result.strengths,
        "skill_gaps": deep_result.skill_gaps,
        "cv_customization_tips": deep_result.cv_customization_tips,
        "interview_talking_points": deep_result.interview_talking_points,
    }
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
                locale=target_locale,
                translations={target_locale: target_trans},
                strengths=deep_result.strengths,
                skill_gaps=deep_result.skill_gaps,
                cv_customization_tips=deep_result.cv_customization_tips,
                interview_talking_points=deep_result.interview_talking_points,
            )
            db.add(insight)
        else:
            insight.match_score = Decimal(str(round(deep_result.match_score, 4)))
            insight.locale = target_locale
            curr_trans = dict(getattr(insight, "translations", {}) or {})
            curr_trans[target_locale] = target_trans
            insight.translations = curr_trans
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
        locale=target_locale,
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
    locale: str | None = Query(default=None),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
    db: AsyncSession = Depends(get_db_session),
    provider: AIProvider = Depends(get_ai_provider),
) -> RecruiterDeepMatchResponse:
    """Compute or retrieve cached B2B Recruiter Vetting & Risk Assessment.

    Checks ``recruiter_application_screenings`` cache for (application_id, jd_version) with is_stale=False.
    Returns in <5ms if cached for target_locale. If cached for a different locale, generates
    target language screening narrative while preserving the evaluation recommendation,
    caches under translations[locale], and returns.
    """
    explicit_body_locale = payload.locale if "locale" in payload.model_fields_set else None
    target_locale = resolve_request_locale(explicit_body_locale, locale, accept_language)

    logger.info(
        "Recruiter deep-match requested: recruiter_id=%s, app_id=%s, job_id=%s, locale=%s",
        payload.recruiter_id,
        payload.application_id,
        payload.job_id,
        target_locale,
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
                translations = dict(getattr(cached_row, "translations", {}) or {})
                row_locale = getattr(cached_row, "locale", DEFAULT_LOCALE) or DEFAULT_LOCALE

                # Case A: target_locale cached in translations map
                if target_locale in translations:
                    logger.info(
                        "Recruiter deep-match CACHE HIT in translations[%s]: app=%s, ver=%d",
                        target_locale,
                        payload.application_id,
                        jd_version,
                    )
                    loc = translations[target_locale]
                    return RecruiterDeepMatchResponse(
                        id=cached_row.id,
                        recruiter_id=cached_row.recruiter_id,
                        application_id=cached_row.application_id,
                        job_id=cached_row.job_id,
                        cv_id=cached_row.cv_id,
                        jd_version=cached_row.jd_version,
                        hiring_recommendation=cached_row.hiring_recommendation,
                        locale=target_locale,
                        risk_analysis=loc.get("risk_analysis", cached_row.risk_analysis),
                        technical_fit_summary=loc.get("technical_fit_summary", cached_row.technical_fit_summary),
                        suggested_interview_questions=loc.get("suggested_interview_questions", cached_row.suggested_interview_questions),
                        is_stale=cached_row.is_stale,
                        cached=True,
                    )

                # Case B: target_locale matches top-level row locale
                if row_locale == target_locale and cached_row.technical_fit_summary:
                    logger.info(
                        "Recruiter deep-match CACHE HIT on row_locale [%s]: app=%s, ver=%d",
                        target_locale,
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
                        locale=target_locale,
                        risk_analysis=cached_row.risk_analysis,
                        technical_fit_summary=cached_row.technical_fit_summary,
                        suggested_interview_questions=cached_row.suggested_interview_questions,
                        is_stale=cached_row.is_stale,
                        cached=True,
                    )

                # Case C: Language Switch on existing screening
                logger.info(
                    "Recruiter deep-match LANGUAGE SWITCH: existing=%s, requested=%s",
                    row_locale,
                    target_locale,
                )
                preserved_rec = cached_row.hiring_recommendation

                cv_id = payload.cv_id or cached_row.cv_id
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

                from app.services.usage_tracker import usage_scope

                async with usage_scope(
                    "AI_SCREENING",
                    recruiter_id=payload.recruiter_id,
                    job_id=payload.job_id,
                    session_ref=f"screen:{payload.application_id}",
                ):
                    screening_result = await calculator.deep_match_recruiter(
                        cv_data=cv_data,
                        jd_data=jd_data,
                        application_id=payload.application_id,
                        job_id=payload.job_id,
                        recruiter_id=payload.recruiter_id,
                        cv_id=cv_id,
                        fast_hint=fast_hint,
                        locale=target_locale,
                    )

                questions_dump = [q.model_dump() for q in screening_result.suggested_interview_questions]
                risk_dump = screening_result.risk_analysis.model_dump()

                if row_locale not in translations and cached_row.technical_fit_summary:
                    translations[row_locale] = {
                        "risk_analysis": cached_row.risk_analysis,
                        "technical_fit_summary": cached_row.technical_fit_summary,
                        "suggested_interview_questions": cached_row.suggested_interview_questions,
                    }
                translations[target_locale] = {
                    "risk_analysis": risk_dump,
                    "technical_fit_summary": screening_result.technical_fit_summary,
                    "suggested_interview_questions": questions_dump,
                }
                cached_row.translations = translations
                await db.commit()
                await db.refresh(cached_row)

                return RecruiterDeepMatchResponse(
                    id=cached_row.id,
                    recruiter_id=cached_row.recruiter_id,
                    application_id=cached_row.application_id,
                    job_id=cached_row.job_id,
                    cv_id=cached_row.cv_id,
                    jd_version=cached_row.jd_version,
                    hiring_recommendation=preserved_rec,  # Preserved evaluation recommendation!
                    locale=target_locale,
                    risk_analysis=risk_dump,
                    technical_fit_summary=screening_result.technical_fit_summary,
                    suggested_interview_questions=questions_dump,
                    is_stale=False,
                    cached=False,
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

    from app.services.usage_tracker import usage_scope

    async with usage_scope(
        "AI_SCREENING",
        recruiter_id=payload.recruiter_id,
        job_id=payload.job_id,
        session_ref=f"screen:{payload.application_id}",
    ):
        screening_result = await calculator.deep_match_recruiter(
            cv_data=cv_data,
            jd_data=jd_data,
            application_id=payload.application_id,
            job_id=payload.job_id,
            recruiter_id=payload.recruiter_id,
            cv_id=cv_id,
            fast_hint=fast_hint,
            locale=target_locale,
        )

    # 5. Upsert to recruiter_application_screenings (clearing is_stale)
    screening_id = None
    questions_dump = [q.model_dump() for q in screening_result.suggested_interview_questions]
    risk_dump = screening_result.risk_analysis.model_dump()
    target_trans = {
        "risk_analysis": risk_dump,
        "technical_fit_summary": screening_result.technical_fit_summary,
        "suggested_interview_questions": questions_dump,
    }

    # Ensure recruiter_id is a valid users.id (fallback if caller passed recruiter_profile.id)
    recruiter_user_id = payload.recruiter_id
    try:
        user_check = (await db.execute(text("SELECT id FROM users WHERE id = :uid"), {"uid": recruiter_user_id})).first()
        if not user_check:
            rp = (await db.execute(text("SELECT user_id FROM recruiter_profiles WHERE id = :rpid"), {"rpid": recruiter_user_id})).first()
            if rp and rp[0]:
                recruiter_user_id = rp[0]
                logger.info("Resolved recruiter_profile.id %s to user_id %s", payload.recruiter_id, recruiter_user_id)
    except Exception as exc:
        logger.debug("Recruiter user fallback resolution failed: %s", exc)

    try:
        screening_stmt = select(RecruiterApplicationScreening).where(
            RecruiterApplicationScreening.application_id == payload.application_id,
            RecruiterApplicationScreening.jd_version == jd_version,
        )
        screening = (await db.execute(screening_stmt)).scalars().first()
        if not screening:
            screening = RecruiterApplicationScreening(
                recruiter_id=recruiter_user_id,
                application_id=payload.application_id,
                job_id=payload.job_id,
                cv_id=cv_id,
                jd_version=jd_version,
                hiring_recommendation=screening_result.hiring_recommendation,
                locale=target_locale,
                translations={target_locale: target_trans},
                risk_analysis=risk_dump,
                technical_fit_summary=screening_result.technical_fit_summary,
                suggested_interview_questions=questions_dump,
                is_stale=False,
            )
            db.add(screening)
        else:
            screening.recruiter_id = recruiter_user_id
            screening.cv_id = cv_id
            screening.hiring_recommendation = screening_result.hiring_recommendation
            screening.locale = target_locale
            curr_trans = dict(getattr(screening, "translations", {}) or {})
            curr_trans[target_locale] = target_trans
            screening.translations = curr_trans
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
        locale=target_locale,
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
                   j.experience_min, j.experience_max,
                   j.salary_min, j.salary_max, j.salary_currency, j.is_active, r.score
            FROM recommendation_results r
            JOIN jobs j ON r.job_id = j.id
            LEFT JOIN companies c ON j.company_id = c.id
            WHERE r.candidate_id = :candidate_id
              AND j.is_active = true
              AND j.job_status = 'PUBLISHED'
              AND (j.closes_on IS NULL OR j.closes_on >= CURRENT_DATE)
              AND j.created_at >= CURRENT_TIMESTAMP - INTERVAL '60 days'
              AND NOT EXISTS (
                  SELECT 1 FROM applications a
                  WHERE a.candidate_id = :candidate_id
                    AND a.job_id = j.id
              )
            ORDER BY r.score DESC, r.updated_at DESC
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
                    experience_min=r.get("experience_min"),
                    experience_max=r.get("experience_max"),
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
                   j.experience_min, j.experience_max,
                   j.salary_min, j.salary_max, j.salary_currency, j.is_active,
                   (1 - (je.embedding <=> cpe.embedding)) as score
            FROM candidate_profile_embeddings cpe
            CROSS JOIN job_embeddings je
            JOIN jobs j ON je.job_id = j.id
            LEFT JOIN companies c ON j.company_id = c.id
            WHERE cpe.candidate_id = :candidate_id
              AND cpe.section = 'full'
              AND je.section = 'full'
              AND j.is_active = true
              AND j.job_status = 'PUBLISHED'
            ORDER BY cpe.embedding <=> je.embedding ASC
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
                    experience_min=r.get("experience_min"),
                    experience_max=r.get("experience_max"),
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
                   j.experience_min, j.experience_max,
                   j.salary_min, j.salary_max, j.salary_currency, j.is_active, 0.50 as score
            FROM jobs j
            LEFT JOIN companies c ON j.company_id = c.id
            WHERE j.is_active = true
              AND j.job_status = 'PUBLISHED'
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
                    experience_min=r.get("experience_min"),
                    experience_max=r.get("experience_max"),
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
    top_k: int | None = Field(default=100, description="Max qualifying jobs (>= min_score) stored per candidate per run")
    batch_size: int | None = Field(default=200, description="Candidate chunk size per transaction commit")
    incremental: bool = Field(default=True, description="Scan only ~26h new/updated jobs for existing candidates")
    job_max_age_days: int | None = Field(default=60, description="Purge/ignore jobs published older than N days")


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
        incremental=req.incremental,
        job_max_age_days=req.job_max_age_days,
    )
    return BatchRefreshResponse(**result)

