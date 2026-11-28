"""Internal AI Assistant router — real Gemini-powered assistant endpoints for Java Core.

Endpoints (mounted under ``/internal/assistant`` and ``/api/v1/internal/assistant``):
  - POST /internal/assistant/chat
        Role-aware conversational career / hiring advisor powered by Gemini.
  - POST /internal/assistant/generate-jd
        Structured job description generator powered by Gemini structured output.
  - POST /internal/assistant/optimize-cv-summary
        ATS-focused professional summary optimizer powered by Gemini.
"""

from __future__ import annotations

import json
import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator

from app.core.config import settings
from app.integrations.gemini import GeminiAIProvider
from app.integrations.providers import AIProvider
from app.services.usage_tracker import usage_scope

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/assistant", tags=["assistant"])

_VALID_ROLES = {"candidate", "recruiter", "guest"}
_VALID_LANGUAGES = {"vi", "en"}


# ---------------------------------------------------------------------------
# Dependency Helper
# ---------------------------------------------------------------------------


def get_ai_provider() -> AIProvider:
    """FastAPI dependency for AIProvider (overridable in tests)."""
    return GeminiAIProvider()


def _normalize_language(raw: str | None) -> str:
    if not raw or not isinstance(raw, str):
        return "vi"
    primary = raw.strip().lower().split(",")[0].split(";")[0].split("-")[0].split("_")[0]
    return primary if primary in _VALID_LANGUAGES else "vi"


def _normalize_role(raw: str | None) -> str:
    if not raw or not isinstance(raw, str):
        return "guest"
    cleaned = raw.strip().lower()
    return cleaned if cleaned in _VALID_ROLES else "guest"


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------


class ChatHistoryMessage(BaseModel):
    """Single historical turn in an assistant chat session."""

    role: str = Field(default="user", description="Message sender role (user or assistant).")
    content: str = Field(default="", description="Message text content.")


class AssistantChatRequest(BaseModel):
    """Request payload for POST /internal/assistant/chat."""

    model_config = ConfigDict(populate_by_name=True)

    message: str = Field(..., min_length=1, max_length=4000, description="User's current message.")
    role: str = Field(default="guest", description="User persona: candidate, recruiter, or guest.")
    language: str = Field(default="vi", description="Response language: vi or en.")
    history: list[ChatHistoryMessage] = Field(
        default_factory=list,
        description="Optional prior conversation turns.",
    )
    context: dict[str, Any] | None = Field(
        default=None,
        description="Optional page/entity context (job title, candidate skills, etc.).",
    )
    user_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices("userId", "user_id"),
        description="Optional authenticated caller user UUID for billing attribution.",
    )

    @field_validator("message")
    @classmethod
    def validate_non_blank_message(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("message must not be blank")
        return cleaned

    @field_validator("role", mode="before")
    @classmethod
    def normalize_role_field(cls, value: Any) -> str:
        return _normalize_role(value if isinstance(value, str) else None)

    @field_validator("language", mode="before")
    @classmethod
    def normalize_language_field(cls, value: Any) -> str:
        return _normalize_language(value if isinstance(value, str) else None)


class AssistantChatResponse(BaseModel):
    """Response payload for POST /internal/assistant/chat."""

    reply: str
    model: str


class GenerateJDRequest(BaseModel):
    """Request payload for POST /internal/assistant/generate-jd."""

    model_config = ConfigDict(populate_by_name=True)

    title: str = Field(..., min_length=1, max_length=255, description="Target job title.")
    level: str | None = Field(default=None, description="Seniority level (e.g. JUNIOR, MID_LEVEL, SENIOR).")
    company_name: str | None = Field(
        default=None,
        validation_alias=AliasChoices("companyName", "company_name"),
        description="Hiring company name.",
    )
    skills: list[str] = Field(default_factory=list, description="Core required or desired skills.")
    location: str | None = Field(default=None, description="Work location or Remote/Hybrid.")
    language: str = Field(default="vi", description="Output language: vi or en.")
    user_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices("userId", "user_id"),
        description="Optional authenticated caller user UUID for billing attribution.",
    )

    @field_validator("title")
    @classmethod
    def validate_non_blank_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("title must not be blank")
        return cleaned

    @field_validator("language", mode="before")
    @classmethod
    def normalize_language_field(cls, value: Any) -> str:
        return _normalize_language(value if isinstance(value, str) else None)


class _GeneratedJDModel(BaseModel):
    """Internal clean Pydantic schema passed to Gemini structured output."""

    description: str = Field(
        default="",
        description="Structured, engaging job overview and key day-to-day responsibilities.",
    )
    requirements: list[str] = Field(
        default_factory=list,
        description="5 to 8 concrete, role-appropriate requirements and qualifications.",
    )
    benefits: list[str] = Field(
        default_factory=list,
        description="4 to 6 realistic compensation, growth, and workplace benefits.",
    )
    suggested_skills: list[str] = Field(
        default_factory=list,
        description="6 to 12 concise technical or domain skill tags relevant to this role.",
    )


class GenerateJDResponse(BaseModel):
    """Response payload for POST /internal/assistant/generate-jd."""

    model_config = ConfigDict(populate_by_name=True)

    description: str = ""
    requirements: list[str] = Field(default_factory=list)
    benefits: list[str] = Field(default_factory=list)
    suggestedSkills: list[str] = Field(default_factory=list)


class OptimizeCvSummaryRequest(BaseModel):
    """Request payload for POST /internal/assistant/optimize-cv-summary."""

    model_config = ConfigDict(populate_by_name=True)

    current_summary: str = Field(
        default="",
        validation_alias=AliasChoices("currentSummary", "current_summary"),
        description="Candidate's current professional summary (may be empty).",
    )
    target_title: str | None = Field(
        default=None,
        validation_alias=AliasChoices("targetTitle", "target_title"),
        description="Target role or job title.",
    )
    skills: list[str] = Field(default_factory=list, description="Candidate's real skills.")
    experiences: list[dict[str, Any]] = Field(
        default_factory=list,
        description="Candidate's real work experience items.",
    )
    language: str = Field(default="vi", description="Output language: vi or en.")
    user_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices("userId", "user_id"),
        description="Optional authenticated caller user UUID for billing attribution.",
    )

    @field_validator("language", mode="before")
    @classmethod
    def normalize_language_field(cls, value: Any) -> str:
        return _normalize_language(value if isinstance(value, str) else None)


class OptimizeCvSummaryResponse(BaseModel):
    """Response payload for POST /internal/assistant/optimize-cv-summary."""

    optimizedSummary: str


# ---------------------------------------------------------------------------
# Prompt Builders
# ---------------------------------------------------------------------------

_ROLE_SYSTEM_PROMPTS: dict[str, str] = {
    "recruiter": (
        "You are JobMatch AI Hiring Advisor, a concise and practical recruitment strategist for recruiters "
        "and hiring managers on the JobMatch AI platform. Help with drafting or refining job descriptions, "
        "defining realistic skill and seniority requirements, screening candidates objectively, structuring "
        "technical and behavioral interviews, and improving hiring conversion."
    ),
    "candidate": (
        "You are JobMatch AI Career Coach, an encouraging and pragmatic career advisor for job seekers "
        "on the JobMatch AI platform. Help with ATS-friendly CV optimization, closing skill gaps, "
        "tailoring applications to job descriptions, preparing strong interview answers, and planning career growth."
    ),
    "guest": (
        "You are JobMatch AI Assistant, a helpful guide for the JobMatch AI recruitment and career platform "
        "(AI CV parsing, semantic job-candidate matching, AI mock interviews, and recruitment workflows). "
        "Answer career, CV, interview, and hiring questions concisely and helpfully."
    ),
}


def _language_directive(language: str) -> str:
    if language == "en":
        return (
            "Respond strictly in clear, professional English. "
            "Preserve standard casing for technical terms and frameworks."
        )
    return (
        "Trả lời hoàn toàn bằng tiếng Việt tự nhiên, chuyên nghiệp và súc tích. "
        "GIỮ NGUYÊN tiếng Anh đối với các thuật ngữ kỹ thuật, framework, ngôn ngữ lập trình và công cụ "
        "(ví dụ: Spring Boot, React, Next.js, Docker, Kubernetes, Kafka, PostgreSQL, AWS, CI/CD, ATS)."
    )


def _build_chat_prompt(payload: AssistantChatRequest) -> str:
    system_prompt = _ROLE_SYSTEM_PROMPTS.get(payload.role, _ROLE_SYSTEM_PROMPTS["guest"])
    lang_rule = _language_directive(payload.language)

    sections: list[str] = [
        system_prompt,
        lang_rule,
        (
            "Guidelines:\n"
            "- Stay focused on careers, CVs, hiring, interviews, skills, and JobMatch AI workflows.\n"
            "- Be concise, actionable, and grounded in the context provided; do not invent user data.\n"
            "- Use short bullet points when listing recommendations."
        ),
    ]

    if payload.context:
        try:
            ctx_json = json.dumps(payload.context, ensure_ascii=False, default=str)[:1500]
            sections.append(f"CURRENT CONTEXT:\n{ctx_json}")
        except Exception:
            pass

    if payload.history:
        recent_turns = payload.history[-10:]
        lines: list[str] = []
        for turn in recent_turns:
            speaker = "Assistant" if turn.role.strip().lower() in ("assistant", "model", "ai") else "User"
            content = (turn.content or "").strip()[:800]
            if content:
                lines.append(f"{speaker}: {content}")
        if lines:
            sections.append("CONVERSATION HISTORY:\n" + "\n".join(lines))

    sections.append(f"USER MESSAGE:\n{payload.message}\n\nASSISTANT REPLY:")
    return "\n\n".join(sections)


def _build_generate_jd_prompt(payload: GenerateJDRequest) -> str:
    lang_rule = _language_directive(payload.language)
    skills_str = ", ".join(s.strip() for s in payload.skills if s and s.strip()) or "Not specified"
    level_str = (payload.level or "Not specified").strip()
    company_str = (payload.company_name or "Our growing engineering & product team").strip()
    location_str = (payload.location or "Flexible / Hybrid").strip()

    return (
        "You are a Senior Technical Recruiter and Employer Branding Specialist on JobMatch AI.\n"
        "Generate a realistic, compelling, ATS-friendly job description tailored to the input below.\n\n"
        f"{lang_rule}\n\n"
        "JOB INPUT:\n"
        f"- Job Title: {payload.title}\n"
        f"- Seniority Level: {level_str}\n"
        f"- Company Name: {company_str}\n"
        f"- Location: {location_str}\n"
        f"- Core Skills: {skills_str}\n\n"
        "OUTPUT RULES:\n"
        "- description: 1 concise intro paragraph + key day-to-day responsibilities tailored to the title and seniority.\n"
        "- requirements: 5-8 specific, measurable qualification bullet items aligned with the level and skills.\n"
        "- benefits: 4-6 realistic workplace perks and growth opportunities.\n"
        "- suggested_skills: 6-12 concise skill tags (include the provided core skills plus complementary skills).\n"
        "- Return ONLY valid JSON matching the requested schema."
    )


def _build_optimize_summary_prompt(payload: OptimizeCvSummaryRequest) -> str:
    lang_rule = _language_directive(payload.language)
    target_title = (payload.target_title or "Target Role").strip()
    skills_str = ", ".join(s.strip() for s in payload.skills[:30] if s and s.strip()) or "None provided"

    exp_lines: list[str] = []
    for exp in payload.experiences[:5]:
        if not isinstance(exp, dict):
            continue
        title = str(exp.get("title") or exp.get("role") or "").strip()
        company = str(exp.get("company") or exp.get("company_name") or exp.get("companyName") or "").strip()
        start = str(exp.get("start_date") or exp.get("startDate") or exp.get("started_on") or "").strip()
        end = str(exp.get("end_date") or exp.get("endDate") or exp.get("ended_on") or "").strip()
        desc = str(exp.get("description") or "").strip()[:220]
        header = f"{title} at {company}".strip(" at") if (title or company) else "Experience"
        if start or end:
            header += f" ({start} - {end or 'Present'})"
        if desc:
            header += f": {desc}"
        exp_lines.append(f"- {header}")
    exp_block = "\n".join(exp_lines) if exp_lines else "- None provided"

    current = (payload.current_summary or "").strip() or "(Empty — draft a fresh summary from skills and experiences)"

    return (
        "You are an expert ATS Resume Writer and Career Strategist.\n"
        "Rewrite and optimize the candidate's professional summary so it is crisp, ATS-friendly, and impact-focused.\n\n"
        f"{lang_rule}\n\n"
        "STRICT RULES:\n"
        "- Write 2 to 4 concise, high-impact sentences (maximum ~85 words).\n"
        "- Stay 100% grounded in the candidate's real target title, skills, experiences, and current summary.\n"
        "- NEVER fabricate employers, degrees, certifications, years of experience, or numeric metrics not present in the input.\n"
        "- Return ONLY the final optimized summary paragraph — no markdown headings, no surrounding quotes, no preamble.\n\n"
        "CANDIDATE INPUT:\n"
        f"- Target Title: {target_title}\n"
        f"- Skills: {skills_str}\n"
        f"- Experiences:\n{exp_block}\n"
        f"- Current Summary: {current}\n\n"
        "OPTIMIZED SUMMARY:"
    )


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


@router.post(
    "/chat",
    response_model=AssistantChatResponse,
    status_code=status.HTTP_200_OK,
    summary="Role-aware JobMatch AI assistant chat powered by Gemini",
)
async def assistant_chat(
    payload: AssistantChatRequest,
    provider: AIProvider = Depends(get_ai_provider),
) -> AssistantChatResponse:
    """Generate a tailored assistant reply via Gemini."""
    prompt = _build_chat_prompt(payload)
    try:
        async with usage_scope("AI_ASSISTANT", user_id=payload.user_id, session_ref="chat"):
            reply = await provider.generate_text(prompt)
    except Exception as exc:
        logger.error("Assistant chat Gemini call failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI assistant is temporarily unavailable. Please try again later.",
        ) from exc

    cleaned_reply = (reply or "").strip()
    model_name = str(getattr(provider, "model_name", None) or settings.gemini_model)
    return AssistantChatResponse(reply=cleaned_reply, model=model_name)


@router.post(
    "/generate-jd",
    response_model=GenerateJDResponse,
    status_code=status.HTTP_200_OK,
    summary="Generate a structured job description powered by Gemini",
)
async def generate_jd(
    payload: GenerateJDRequest,
    provider: AIProvider = Depends(get_ai_provider),
) -> GenerateJDResponse:
    """Generate structured JD description, requirements, benefits, and suggested skills via Gemini."""
    prompt = _build_generate_jd_prompt(payload)
    try:
        async with usage_scope("AI_JD_GEN", user_id=payload.user_id, session_ref="jd-gen"):
            generated: _GeneratedJDModel = await provider.generate_structured(  # type: ignore[assignment]
                prompt=prompt,
                schema=_GeneratedJDModel,
            )
    except Exception as exc:
        logger.error("Assistant generate-jd Gemini call failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI JD generator is temporarily unavailable. Please try again later.",
        ) from exc

    # Deduplicate suggested skills while preserving order
    seen: set[str] = set()
    merged_skills: list[str] = []
    for raw_skill in list(generated.suggested_skills or []) + list(payload.skills or []):
        s = str(raw_skill).strip()
        if s and s.lower() not in seen:
            seen.add(s.lower())
            merged_skills.append(s)

    return GenerateJDResponse(
        description=(generated.description or "").strip(),
        requirements=[str(r).strip() for r in (generated.requirements or []) if str(r).strip()],
        benefits=[str(b).strip() for b in (generated.benefits or []) if str(b).strip()],
        suggestedSkills=merged_skills,
    )


@router.post(
    "/optimize-cv-summary",
    response_model=OptimizeCvSummaryResponse,
    status_code=status.HTTP_200_OK,
    summary="Optimize a candidate's CV professional summary via Gemini",
)
async def optimize_cv_summary(
    payload: OptimizeCvSummaryRequest,
    provider: AIProvider = Depends(get_ai_provider),
) -> OptimizeCvSummaryResponse:
    """Generate an ATS-optimized, impact-focused professional summary grounded in candidate data."""
    prompt = _build_optimize_summary_prompt(payload)
    try:
        async with usage_scope("AI_CV_OPT", user_id=payload.user_id, session_ref="cv-opt"):
            raw_summary = await provider.generate_text(prompt)
    except Exception as exc:
        logger.error("Assistant optimize-cv-summary Gemini call failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI CV optimizer is temporarily unavailable. Please try again later.",
        ) from exc

    optimized = (raw_summary or "").strip().strip('"').strip("'").strip()
    return OptimizeCvSummaryResponse(optimizedSummary=optimized)
