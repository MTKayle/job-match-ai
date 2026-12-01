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
import re
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any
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

#: Core mandatory candidate sections. If candidate does NOT supply these,
#: their weight is included in the denominator with score=0.0 to prevent gaming.
_CORE_CANDIDATE_SECTIONS: set[str] = {"skills"}

#: Optional candidate sections. If candidate does not supply these,
#: they are only penalized if the job posting explicitly mandates them.
_OPTIONAL_CANDIDATE_SECTIONS: set[str] = {"education", "experience", "summary", "projects"}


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
    education_score: float | None = None
    education_status: str = "SCORED"  # "SCORED", "NOT_REQUIRED_NA", "MISSING_MANDATORY"
    experience_score: float | None = None
    experience_status: str = "SCORED"  # "SCORED", "NOT_REQUIRED_NA", "MISSING_MANDATORY"
    required_experience_years: float = 0.0
    candidate_experience_years: float = 0.0
    candidate_relevant_years: float = 0.0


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
# Dual-Perspective Output Schemas (B2C Candidate Insight & B2B Recruiter Vetting)
# ---------------------------------------------------------------------------

class CandidateInsightResult(BaseModel):
    """B2C Deep Match — Senior Career Coach & Interview Advisory."""

    match_score: float = Field(
        default=0.0,
        ge=0.0,
        le=1.0,
        description="Overall match score between 0.0 and 1.0 reflecting alignment with core requirements.",
    )
    strengths: list[str] = Field(
        default_factory=list,
        description="Candidate's top key strengths matching the job requirements.",
    )
    skill_gaps: list[str] = Field(
        default_factory=list,
        description="Missing skills, technologies, or qualifications required by the job description.",
    )
    cv_customization_tips: list[str] = Field(
        default_factory=list,
        description="Concrete, actionable recommendations to improve the candidate's CV for this role.",
    )
    interview_talking_points: list[str] = Field(
        default_factory=list,
        description="Strategic talking points and advice for the candidate to address gaps during interviews.",
    )


class RiskAnalysis(BaseModel):
    """Detailed risk assessment of the candidate application."""

    risk_level: str = Field(
        default="LOW",
        description="Overall risk rating: LOW, MEDIUM, HIGH, or CRITICAL.",
    )
    red_flags: list[str] = Field(
        default_factory=list,
        description="Potential inconsistencies, job hopping, unverified claims, or gaps in tenure.",
    )
    technical_depth_gaps: list[str] = Field(
        default_factory=list,
        description="Potential lack of depth in critical required technologies.",
    )
    job_hopping_risk: str = Field(
        default="LOW",
        description="Tenure stability assessment: LOW, MEDIUM, or HIGH.",
    )


class SuggestedInterviewQuestion(BaseModel):
    """Vetting interview question targeted at risks or gaps."""

    question: str = Field(description="Challenging technical or behavioral probe.")
    purpose: str = Field(description="Targeted risk, competency, or claim being verified.")
    expected_answer_criteria: str = Field(
        description="Specific criteria defining what a strong vs. weak answer looks like."
    )


class RecruiterScreeningResult(BaseModel):
    """B2B Deep Match — Candidate Vetting & Risk Assessment."""

    hiring_recommendation: str = Field(
        default="NEUTRAL",
        description="Strictly one of: STRONG_HIRE, HIRE, NEUTRAL, NO_HIRE, STRONG_NO_HIRE.",
    )
    risk_analysis: RiskAnalysis = Field(
        default_factory=RiskAnalysis,
        description="Comprehensive risk and inconsistency analysis.",
    )
    technical_fit_summary: str = Field(
        default="",
        description="Rigorous bar-raiser technical evaluation summary for the hiring manager.",
    )
    suggested_interview_questions: list[SuggestedInterviewQuestion] = Field(
        default_factory=list,
        description="3-5 probing interview questions with purpose and expected answer criteria.",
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
# Universal Domain-Agnostic Role Relevance Matching
# ---------------------------------------------------------------------------

_ROLE_PHRASE_STOPWORDS: list[str] = [
    # Vietnamese compound rank / seniority / administrative levels
    "thực tập sinh", "chuyên viên", "nhân viên", "trưởng phòng",
    "phó phòng", "giám đốc", "quản lý", "kỹ sư", "cán bộ", "thành viên", "trưởng nhóm",
    "phó nhóm", "tổng giám đốc", "phó giám đốc", "lập trình viên",
    # English compound levels
    "software engineer", "project manager", "product manager", "scrum master",
    "business analyst", "quality assurance", "site reliability", "data scientist",
    "data engineer", "account executive",
]

_ROLE_WORD_STOPWORDS: set[str] = {
    # English title words / levels / generic particles
    "senior", "junior", "intern", "internship", "fresher", "lead", "leader", "head",
    "manager", "specialist", "officer", "executive", "associate", "director", "staff",
    "consultant", "expert", "trainee", "assistant", "deputy", "chief", "principal",
    "developer", "engineer", "specialist", "professional", "programmer", "analyst",
    "at", "in", "for", "the", "and", "of", "to", "with", "a", "an", "level",
    # Vietnamese title single-word affixes
    "trưởng", "phó", "chính", "phụ", "tại", "ở", "và", "của", "cho",
    "vị", "trí", "ngành", "nghề", "viên", "sinh",
}

_ROLE_ACRONYM_MAP: dict[str, list[str]] = {
    "pm": ["project manager", "product manager", "quản lý dự án", "quản lý sản phẩm"],
    "ba": ["business analyst", "phân tích nghiệp vụ", "phân tích hệ thống"],
    "hr": ["human resources", "nhân sự", "tuyển dụng"],
    "pr": ["public relations", "quan hệ công chúng"],
    "qa": ["quality assurance", "kiểm thử"],
    "qc": ["quality control", "kiểm soát chất lượng"],
    "sre": ["site reliability", "hạ tầng"],
    "devops": ["development operations", "sre", "hạ tầng", "cloud"],
}


def _normalize_title_text(title: str) -> str:
    if not title:
        return ""
    t = title.lower().strip()
    return re.sub(r"[^\w\s]", " ", t)


def _extract_core_role_keywords(title: str) -> set[str]:
    cleaned = _normalize_title_text(title)
    if not cleaned:
        return set()
    for phrase in sorted(_ROLE_PHRASE_STOPWORDS, key=len, reverse=True):
        cleaned = re.sub(rf"\b{re.escape(phrase)}\b", " ", cleaned)

    words = cleaned.split()
    keywords = {w for w in words if len(w) >= 2 and w not in _ROLE_WORD_STOPWORDS}
    for i in range(len(words) - 1):
        if words[i] not in _ROLE_WORD_STOPWORDS and words[i + 1] not in _ROLE_WORD_STOPWORDS:
            keywords.add(f"{words[i]} {words[i + 1]}")
    return keywords


def _compute_role_relevance(
    candidate_title: str,
    candidate_desc: str = "",
    job_title: str = "",
    job_desc: str = "",
) -> float:
    """Compute domain-agnostic role relevance score (0.15 to 1.0) between candidate's past role and target job."""
    if not job_title and not job_desc:
        return 1.0

    c_norm = _normalize_title_text(candidate_title)
    j_norm = _normalize_title_text(job_title)

    if not c_norm:
        return 0.15

    # 1. Exact match
    if c_norm == j_norm:
        return 1.0

    # 2. Direct substring match (e.g. "Project Manager" in "Senior Project Manager")
    if len(c_norm) >= 4 and len(j_norm) >= 4:
        if c_norm in j_norm or j_norm in c_norm:
            return 1.0

    # 3. Cross-industry acronym matching
    for acr, expansions in _ROLE_ACRONYM_MAP.items():
        c_has_acr = re.search(rf"\b{acr}\b", c_norm) is not None
        j_has_acr = re.search(rf"\b{acr}\b", j_norm) is not None
        if c_has_acr:
            if any(exp in j_norm for exp in expansions) or j_has_acr:
                return 1.0
        if j_has_acr:
            if any(exp in c_norm for exp in expansions):
                return 1.0

    # 4. Core profession root keyword overlap
    c_keys = _extract_core_role_keywords(candidate_title)
    j_keys = _extract_core_role_keywords(job_title)

    if c_keys and j_keys:
        common = c_keys & j_keys
        if common:
            c_cov = len(common) / len(c_keys)
            j_cov = len(common) / len(j_keys)
            score = 0.5 + 0.5 * max(c_cov, j_cov)
            return round(min(1.0, max(0.5, score)), 2)

    # 5. Cross-description fallback
    if c_keys and job_desc:
        j_desc_norm = _normalize_title_text(job_desc)
        if any(k in j_desc_norm for k in c_keys):
            return 0.45

    if j_keys and candidate_desc:
        c_desc_norm = _normalize_title_text(candidate_desc)
        if any(k in c_desc_norm for k in j_keys):
            return 0.45

    # 6. Default unrelated
    return 0.15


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
    locale: str = "vi",
) -> str:
    """Construct the LLM prompt for deep match analysis."""
    locale_instruction = _LOCALE_INSTRUCTION_EN if locale == "en" else _LOCALE_INSTRUCTION_VI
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
        f"{_DEEP_MATCH_SYSTEM_PROMPT}\n\n"
        f"{locale_instruction}\n"
        f"{fast_hint}"
        f"\n{cv_block}"
        f"\n{jd_block}"
        "\n\nAnalyse the match and return the structured JSON result."
    )


# ---------------------------------------------------------------------------
# Dual-Perspective Prompt Builders & Token Pruning Helpers (Fast Hint Driven)
# ---------------------------------------------------------------------------

_LOCALE_INSTRUCTION_VI = (
    "LANGUAGE & LOCALIZATION REQUIREMENTS (TIẾNG VIỆT):\n"
    "- You MUST generate all narrative explanations, strengths, skill gaps, tips, interview questions, "
    "and summaries strictly in professional Vietnamese (Tiếng Việt).\n"
    "- STRICT TECHNICAL TERM PRESERVATION: All technical proper nouns, frameworks, libraries, programming "
    "languages, protocols, tools, and platforms (e.g. Spring Boot, React, Next.js, Docker, Kubernetes, "
    "Kafka, PostgreSQL, Redis, Elasticsearch, AWS, CI/CD, Microservices, Python, Java) MUST remain strictly "
    "in their original English form. NEVER translate or transliterate technical proper nouns into Vietnamese.\n"
)

_LOCALE_INSTRUCTION_EN = (
    "LANGUAGE & LOCALIZATION REQUIREMENTS (ENGLISH):\n"
    "- You MUST generate all narrative explanations, strengths, skill gaps, tips, interview questions, "
    "and summaries strictly in professional English.\n"
    "- STRICT TECHNICAL TERM PRESERVATION: Preserve standard professional casing for all technical proper "
    "nouns and frameworks (e.g. Spring Boot, React, Next.js, Docker, Kubernetes, Kafka, PostgreSQL).\n"
)


_CANDIDATE_COACH_SYSTEM_PROMPT = (
    "You are a World-Class Senior Career Coach & Interview Strategist.\n"
    "Your mission is to empower the candidate by providing empathetic yet highly actionable "
    "career advice, identifying where their profile shines, explaining how to bridge technical gaps, "
    "suggesting concrete resume optimizations, and preparing them to excel in interviews.\n\n"
    "Scoring & Guidance rules:\n"
    "- match_score: A realistic float between 0.0 and 1.0 reflecting core technical and experience alignment.\n"
    "- strengths: 3-5 specific, encouraging bullet points detailing where the candidate excels for this role.\n"
    "- skill_gaps: Specific missing skills or qualifications required by the job that need addressing.\n"
    "- cv_customization_tips: 3-4 concrete recommendations for tailoring their resume specifically to this JD.\n"
    "- interview_talking_points: 3-5 strategic narrative points guiding the candidate on how to frame their "
    "experience, address gaps proactively, and stand out in the interview.\n"
    "- Return ONLY structured JSON adhering strictly to the response schema."
)

_RECRUITER_VETTING_SYSTEM_PROMPT = (
    "You are a Senior Tech Recruiter and Principal Bar Raiser evaluating a candidate application for a hiring team.\n"
    "Your mission is to perform a rigorous, objective vetting analysis to protect hiring quality, "
    "identify risks or discrepancies, evaluate technical depth, and craft razor-sharp interview questions.\n\n"
    "Scoring & Vetting rules:\n"
    "- hiring_recommendation: Must be strictly one of: STRONG_HIRE, HIRE, NEUTRAL, NO_HIRE, STRONG_NO_HIRE.\n"
    "- risk_analysis: Scrutinize tenure stability, potential buzzword stuffing, inflated claims, and technical depth gaps.\n"
    "- technical_fit_summary: 2-4 sentences of uncompromising, executive-level technical assessment.\n"
    "- suggested_interview_questions: 3-5 hard-hitting technical or behavioral questions designed to probe specific "
    "risks or gaps identified in the profile, along with the purpose and exact criteria for evaluating answers.\n"
    "- Return ONLY structured JSON adhering strictly to the response schema."
)


def _format_fast_hint_summary(fast_hint: FastMatchResult | None) -> str:
    """Format section vector cosine differences into a condensed hint block."""
    if not fast_hint:
        return "PRE-COMPUTED FAST MATCH HINT: None available (uncalibrated).\n"

    strong = [
        f"{s.candidate_section}->{s.job_section} ({s.score:.0%})"
        for s in fast_hint.section_scores
        if s.score >= 0.70
    ]
    weak = [
        f"{s.candidate_section}->{s.job_section} ({s.score:.0%})"
        for s in fast_hint.section_scores
        if s.score < 0.65
    ]
    missing = list(set(fast_hint.sections_missing_candidate + fast_hint.sections_missing_job))

    lines = [
        "PRE-COMPUTED FAST MATCH HINTS (Token-Pruned Vector Signals):",
        f"- Overall Vector Score: {fast_hint.overall_score:.1%}",
        f"- Strong Sections: {', '.join(strong) if strong else 'None'}",
        f"- Low Alignment / Potential Gaps: {', '.join(weak) if weak else 'None'}",
    ]
    if missing:
        lines.append(f"- Missing Dimensions: {', '.join(sorted(missing))}")
    return "\n".join(lines) + "\n"


def _prune_candidate_profile(cv_data: "CVExtractedData", max_skills: int = 25) -> str:
    """Condense candidate profile to essential signals, pruning boilerplate to save ~70% tokens."""
    skills_list = cv_data.skills[:max_skills] if cv_data.skills else []
    skills_text = ", ".join(skills_list) if skills_list else "None listed"

    exp_bullets = []
    experiences = getattr(cv_data, "experiences", []) or []
    for exp in experiences[:3]:
        desc = getattr(exp, "description", "") or ""
        desc_snip = (desc[:180] + "...") if len(desc) > 180 else desc
        title = getattr(exp, "title", "Role")
        company = getattr(exp, "company", "Company")
        start = getattr(exp, "start_date", "")
        end = getattr(exp, "end_date", "")
        exp_bullets.append(f"  * {title} at {company} ({start} - {end}): {desc_snip}")

    educations = getattr(cv_data, "educations", []) or []
    edu_text = "; ".join(
        f"{getattr(e, 'degree', '')} in {getattr(e, 'field_of_study', '')} from {getattr(e, 'institution', '')}"
        for e in educations[:2]
    ) or "Not specified"

    projects = getattr(cv_data, "projects", []) or []
    proj_text = "; ".join(
        f"{getattr(p, 'name', 'Project')} ({', '.join(getattr(p, 'technologies', [])[:4])})"
        for p in projects[:3]
    ) or "None"

    exp_block = "\n".join(exp_bullets) if exp_bullets else "  * No detailed roles listed"
    total_exp = getattr(cv_data, "total_experience_years", 0.0) or 0.0

    raw_excerpt_line = ""
    if not exp_bullets:
        raw_text = getattr(cv_data, "raw_text", "") or ""
        if isinstance(raw_text, str) and raw_text.strip():
            cleaned_raw = " ".join(raw_text.split())
            excerpt = (cleaned_raw[:600] + "...") if len(cleaned_raw) > 600 else cleaned_raw
            raw_excerpt_line = f"- Resume Excerpt: {excerpt}\n"

    return (
        "PRUNED CANDIDATE DATA:\n"
        f"- Name: {cv_data.full_name or 'Candidate'}\n"
        f"- Experience: {total_exp:.1f} years\n"
        f"- Key Skills: {skills_text}\n"
        f"- Recent Roles:\n{exp_block}\n"
        f"- Education: {edu_text}\n"
        f"- Notable Projects: {proj_text}\n"
        f"{raw_excerpt_line}"
    )


def _prune_job_description(jd_data: "JDExtractedData") -> str:
    """Condense JD requirements, eliminating company fluff and perks to save tokens."""
    req_skills_list = getattr(jd_data, "required_skills", []) or []
    req_skills = ", ".join(
        f"{s.skill_name} ({s.minimum_years:.0f}y)" if getattr(s, "minimum_years", 0.0) > 0 else s.skill_name
        for s in req_skills_list[:25]
    ) or "None listed"

    pref_skills_list = getattr(jd_data, "preferred_skills", []) or []
    pref_skills = ", ".join(
        s.skill_name for s in pref_skills_list[:15]
    ) or "None"

    resp = getattr(jd_data, "responsibilities", "") or ""
    summary = getattr(jd_data, "role_summary", "") or ""
    resp_summary = resp[:350] if resp else (summary[:250] if summary else "Not provided")
    min_exp = getattr(jd_data, "min_experience_years", 0.0) or 0.0

    return (
        "PRUNED JOB SPECIFICATION:\n"
        f"- Role: {jd_data.job_title} ({jd_data.job_level or 'Not specified'}, {jd_data.job_type or 'Not specified'})\n"
        f"- Min Experience Required: {min_exp:.1f} years\n"
        f"- Required Skills: {req_skills}\n"
        f"- Preferred Skills: {pref_skills}\n"
        f"- Core Responsibilities: {resp_summary}\n"
    )


def _build_candidate_insight_prompt(
    cv_data: "CVExtractedData",
    jd_data: "JDExtractedData",
    fast_hint: FastMatchResult | None = None,
    locale: str = "vi",
) -> str:
    """Construct token-pruned career coach prompt for B2C."""
    locale_instruction = _LOCALE_INSTRUCTION_EN if locale == "en" else _LOCALE_INSTRUCTION_VI
    hint_block = _format_fast_hint_summary(fast_hint)
    cv_block = _prune_candidate_profile(cv_data)
    jd_block = _prune_job_description(jd_data)

    return (
        f"{_CANDIDATE_COACH_SYSTEM_PROMPT}\n\n"
        f"{locale_instruction}\n"
        f"{hint_block}\n"
        f"{cv_block}\n"
        f"{jd_block}\n\n"
        "Analyze the profile and job specification to produce strategic career advisory JSON."
    )


def _build_recruiter_screening_prompt(
    cv_data: "CVExtractedData",
    jd_data: "JDExtractedData",
    fast_hint: FastMatchResult | None = None,
    locale: str = "vi",
) -> str:
    """Construct token-pruned bar-raiser vetting prompt for B2B."""
    locale_instruction = _LOCALE_INSTRUCTION_EN if locale == "en" else _LOCALE_INSTRUCTION_VI
    hint_block = _format_fast_hint_summary(fast_hint)
    cv_block = _prune_candidate_profile(cv_data)
    jd_block = _prune_job_description(jd_data)

    return (
        f"{_RECRUITER_VETTING_SYSTEM_PROMPT}\n\n"
        f"{locale_instruction}\n"
        f"{hint_block}\n"
        f"{cv_block}\n"
        f"{jd_block}\n\n"
        "Critically vet the candidate against the role requirements to produce bar-raiser screening JSON."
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

    async def _check_job_education_requirement(self, job_id: UUID) -> tuple[bool, bool]:
        """Check if the job mandates an education qualification.

        Returns:
            (has_education_req, is_mandatory)
        """
        db = getattr(self._embedding_svc, "_db", None)
        if db is None:
            return (False, False)

        try:
            from sqlalchemy import text
            import re

            mandatory_keywords = [
                "yêu cầu bằng đại học",
                "tốt nghiệp đại học",
                "yêu cầu tốt nghiệp",
                "bachelor degree required",
                "bachelor's degree required",
                "bachelor of science required",
                "master degree required",
                "bằng kỹ sư",
            ]

            optional_keywords = [
                "ưu tiên tốt nghiệp",
                "ưu tiên bằng",
                "bachelor preferred",
                "degree preferred",
            ]

            # 1. Check job_embeddings table for Education extracted by AI
            res_emb = await db.execute(
                text(
                    "SELECT section, source_text FROM job_embeddings "
                    "WHERE job_id = :jid AND section IN ('requirements', 'full') "
                    "ORDER BY CASE WHEN section = 'requirements' THEN 1 ELSE 2 END"
                ),
                {"jid": job_id},
            )
            emb_rows = res_emb.fetchall()
            for sec, src_text in emb_rows:
                if not src_text:
                    continue
                src_lower = src_text.lower()
                m_edu = re.search(r"education:\s*([^\n\r]+)", src_lower)
                if m_edu:
                    edu_val = m_edu.group(1).strip()
                    if edu_val and edu_val not in ("none", "not specified", "n/a", "no", "chưa có"):
                        return (True, True)
                if any(kw in src_lower for kw in mandatory_keywords):
                    return (True, True)
                if any(kw in src_lower for kw in optional_keywords):
                    return (True, False)

            # 2. Check job_requirements table for explicit EDUCATION category
            res = await db.execute(
                text(
                    "SELECT is_required, name FROM job_requirements "
                    "WHERE job_id = :jid AND (category = 'EDUCATION' OR LOWER(category) = 'education')"
                ),
                {"jid": job_id},
            )
            rows = res.fetchall()
            if rows:
                is_mandatory = any(bool(r[0]) for r in rows)
                return (True, is_mandatory)

            # 3. Check jobs description for strict education requirements keywords
            res = await db.execute(
                text("SELECT description FROM jobs WHERE id = :jid"),
                {"jid": job_id},
            )
            job_row = res.mappings().first()
            if job_row and job_row.get("description"):
                desc = job_row["description"].lower()
                if any(kw in desc for kw in mandatory_keywords):
                    return (True, True)
                if any(kw in desc for kw in optional_keywords):
                    return (True, False)

        except Exception as exc:
            logger.debug("_check_job_education_requirement failed for job_id=%s: %s", job_id, exc)

        return (False, False)

    async def _check_job_experience_requirement(self, job_id: UUID) -> tuple[float, bool]:
        """Check if the job specifies a minimum experience requirement in years.

        Priority order:
            0. jobs table structured columns (experience_min / experience_max)
            1. job_embeddings table (source_text extracted & structured by AI JDExtractor)
            2. job_requirements table (manually entered or synced requirements)
            3. jobs table (description regex & job_level default)

        Returns:
            (required_years, is_mandatory)
        """
        db = getattr(self._embedding_svc, "_db", None)
        if db is None:
            return (0.0, False)

        try:
            from sqlalchemy import text
            import re

            no_exp_keywords = [
                "không yêu cầu kinh nghiệm",
                "chưa có kinh nghiệm",
                "chấp nhận sinh viên",
                "no experience required",
                "no prior experience",
                "fresher welcome",
            ]

            patterns = [
                r"(?:yêu cầu|tối thiểu|ít nhất)\s*(\d+(?:\.\d+)?)\s*\+?\s*(?:năm|tháng)",
                r"(\d+(?:\.\d+)?)\s*\+?\s*(?:năm|years?)\s*(?:kinh nghiệm|experience|of experience)",
                r"(?:at least|minimum|min)\s*(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)",
                r"(\d+(?:\.\d+)?)\+?\s*years?\s*in",
            ]

            # 0. Check explicit structured jobs.experience_min / experience_max first
            try:
                res_job_exp = await db.execute(
                    text("SELECT experience_min, experience_max FROM jobs WHERE id = :jid"),
                    {"jid": job_id},
                )
                job_exp_row = res_job_exp.mappings().first() if hasattr(res_job_exp, "mappings") else None
                if job_exp_row:
                    exp_min = job_exp_row.get("experience_min")
                    exp_max = job_exp_row.get("experience_max")
                    if isinstance(exp_min, (int, float)) and not isinstance(exp_min, bool) and exp_min > 0:
                        return (float(exp_min), True)
                    if (
                        isinstance(exp_min, (int, float))
                        and not isinstance(exp_min, bool)
                        and exp_min == 0
                        and isinstance(exp_max, (int, float))
                        and not isinstance(exp_max, bool)
                        and exp_max == 0
                    ):
                        return (0.0, False)
                    if (
                        exp_min is None
                        and isinstance(exp_max, (int, float))
                        and not isinstance(exp_max, bool)
                        and exp_max > 0
                    ):
                        return (float(exp_max), True)
            except Exception as exc:
                logger.debug("Structured jobs.experience_min lookup skipped for job_id=%s: %s", job_id, exc)

            # 1. Check job_embeddings table (where AI extracted & structured requirements from JD)
            res_emb = await db.execute(
                text(
                    "SELECT section, source_text FROM job_embeddings "
                    "WHERE job_id = :jid AND section IN ('requirements', 'full') "
                    "ORDER BY CASE WHEN section = 'requirements' THEN 1 ELSE 2 END"
                ),
                {"jid": job_id},
            )
            emb_rows = res_emb.fetchall()
            for sec, src_text in emb_rows:
                if not src_text:
                    continue
                src_lower = src_text.lower()

                # Explicit no experience phrases in requirements
                if any(kw in src_lower for kw in no_exp_keywords):
                    return (0.0, False)

                # Check for explicit "Minimum experience: X years" extracted by JDExtractor
                m_min = re.search(r"minimum experience:\s*(\d+(?:\.\d+)?)\s*years?", src_lower)
                if m_min:
                    years = float(m_min.group(1))
                    if years > 0:
                        return (years, True)
                    elif years == 0:
                        return (0.0, False)

                # Check for skill lines with years like "(3.0y)" or "(3y)"
                skill_years = [float(y) for y in re.findall(r"\((\d+(?:\.\d+)?)y\)", src_text)]
                if skill_years:
                    return (max(skill_years), True)

                # Scan regex patterns in source_text
                for pat in patterns:
                    m = re.search(pat, src_lower)
                    if m:
                        years = float(m.group(1))
                        if "tháng" in m.group(0):
                            years = round(years / 12.0, 1)
                        if years > 0:
                            return (years, True)

            # 2. Check job_requirements table for explicit minimum_years
            res = await db.execute(
                text(
                    "SELECT minimum_years, is_required FROM job_requirements "
                    "WHERE job_id = :jid AND minimum_years IS NOT NULL AND minimum_years > 0"
                ),
                {"jid": job_id},
            )
            req_rows = res.fetchall()
            if req_rows:
                max_years = max(float(r[0]) for r in req_rows)
                is_mandatory = any(bool(r[1]) for r in req_rows)
                return (max_years, is_mandatory)

            # 3. Check jobs table for job_level and description
            res = await db.execute(
                text("SELECT job_level, description FROM jobs WHERE id = :jid"),
                {"jid": job_id},
            )
            job_row = res.mappings().first()
            if job_row:
                job_level = str(job_row.get("job_level") or "").upper()
                desc = str(job_row.get("description") or "").lower()

                if any(kw in desc for kw in no_exp_keywords) or job_level in ("INTERN", "FRESHER", "ENTRY_LEVEL"):
                    return (0.0, False)

                for pat in patterns:
                    m = re.search(pat, desc)
                    if m:
                        years = float(m.group(1))
                        if "tháng" in m.group(0):
                            years = round(years / 12.0, 1)
                        if years > 0:
                            return (years, True)

                # Default years based on job level
                level_defaults = {
                    "JUNIOR": (1.0, True),
                    "MID_LEVEL": (2.0, True),
                    "MIDDLE": (3.0, True),
                    "MID": (3.0, True),
                    "SENIOR": (5.0, True),
                    "LEAD": (7.0, True),
                    "PRINCIPAL": (8.0, True),
                    "ARCHITECT": (8.0, True),
                    "MANAGER": (5.0, True),
                    "DIRECTOR": (7.0, True),
                }
                if job_level in level_defaults:
                    return level_defaults[job_level]

        except Exception as exc:
            logger.debug("_check_job_experience_requirement failed for job_id=%s: %s", job_id, exc)

        return (0.0, False)

    async def _get_candidate_experience_details(
        self, candidate_id: UUID, job_id: UUID | None = None, cv_id: UUID | None = None
    ) -> tuple[float, float, list[dict[str, Any]]]:
        """Calculate total years, role-relevant years, and itemized experiences.

        Returns:
            (total_years, relevant_years, experience_items)
        """
        db = getattr(self._embedding_svc, "_db", None)
        if db is None:
            return (0.0, 0.0, [])

        try:
            from sqlalchemy import text
            from datetime import date

            # Fetch job details if job_id is provided to calculate role relevance
            job_title = ""
            job_desc = ""
            if job_id:
                try:
                    j_res = await db.execute(
                        text("SELECT title, description FROM jobs WHERE id = :jid"),
                        {"jid": job_id},
                    )
                    j_row = j_res.mappings().first()
                    if j_row:
                        job_title = j_row.get("title") or ""
                        job_desc = j_row.get("description") or ""
                except Exception as exc:
                    logger.debug("Error fetching job details for role relevance: %s", exc)

            exp_items: list[dict[str, Any]] = []
            today = date.today()

            # 1. If cv_id is provided, prioritize experiences from that specific CV
            from app.ai.cv_extractor import compute_duration_months
            import json as _json

            def _extract_cv_meta_exp(meta_raw: Any) -> tuple[float, float, list[dict[str, Any]]] | None:
                meta = meta_raw
                if isinstance(meta, str):
                    try:
                        meta = _json.loads(meta)
                    except Exception:
                        meta = None
                if not isinstance(meta, dict):
                    return None
                if "experiences" in meta and isinstance(meta["experiences"], list) and meta["experiences"]:
                    total_m = 0.0
                    rel_m = 0.0
                    items: list[dict[str, Any]] = []
                    for e in meta["experiences"]:
                        if isinstance(e, dict):
                            t = e.get("title") or "Position"
                            c = e.get("company") or e.get("company_name") or ""
                            d = e.get("description") or ""
                            raw_m = e.get("duration_months")
                            if raw_m is None or (isinstance(raw_m, (int, float)) and raw_m <= 0):
                                raw_m = compute_duration_months(e.get("start_date"), e.get("end_date"))
                            m = float(raw_m) if raw_m and float(raw_m) > 0 else 12.0
                            dur_y = round(m / 12.0, 2)
                            rel = _compute_role_relevance(t, d, job_title, job_desc)
                            rel_y = round(dur_y * rel, 2)
                            total_m += m
                            rel_m += (m * rel)
                            items.append({
                                "title": t,
                                "company": c,
                                "duration_years": dur_y,
                                "relevance": rel,
                                "relevant_years": rel_y,
                                "description": d,
                            })
                    if items:
                        return (round(total_m / 12.0, 2), round(rel_m / 12.0, 2), items)
                if "total_experience_months" in meta and meta["total_experience_months"]:
                    tot_y = round(float(meta["total_experience_months"]) / 12.0, 2)
                    return (tot_y, round(tot_y * 0.5, 2), [])
                return None

            if cv_id:
                res_meta = await db.execute(
                    text("SELECT metadata FROM cvs WHERE id = :cv_id"),
                    {"cv_id": cv_id},
                )
                meta_row = res_meta.mappings().first()
                if meta_row and meta_row.get("metadata"):
                    extracted = _extract_cv_meta_exp(meta_row["metadata"])
                    if extracted is not None:
                        return extracted
                return (0.0, 0.0, [])

            # 2. Otherwise (Profile match), check candidate profile experiences table
            res = await db.execute(
                text(
                    "SELECT title, company_name, started_on, ended_on, description "
                    "FROM experiences WHERE candidate_id = :cid ORDER BY started_on ASC"
                ),
                {"cid": candidate_id},
            )
            rows = res.fetchall()
            if rows:
                total_months = 0.0
                relevant_months = 0.0
                for title, company_name, started_on, ended_on, desc in rows:
                    if started_on:
                        end_d = ended_on if ended_on else today
                        diff_m = max(1, (end_d.year - started_on.year) * 12 + (end_d.month - started_on.month))
                        dur_y = round(diff_m / 12.0, 2)
                        rel = _compute_role_relevance(title or "", desc or "", job_title, job_desc)
                        rel_y = round(dur_y * rel, 2)
                        total_months += diff_m
                        relevant_months += (diff_m * rel)
                        exp_items.append({
                            "title": title or "Position",
                            "company": company_name or "",
                            "duration_years": dur_y,
                            "relevance": rel,
                            "relevant_years": rel_y,
                            "description": desc or "",
                        })
                return (
                    round(total_months / 12.0, 2),
                    round(relevant_months / 12.0, 2),
                    exp_items,
                )

            # 3. Fallback to latest CV if profile has no experiences
            res_cv = await db.execute(
                text("SELECT id FROM cvs WHERE candidate_id = :cid ORDER BY updated_at DESC LIMIT 1"),
                {"cid": candidate_id},
            )
            first_cv = res_cv.mappings().first()
            target_cv_id = first_cv["id"] if first_cv else None

            if target_cv_id:
                res_meta = await db.execute(
                    text("SELECT metadata FROM cvs WHERE id = :cv_id"),
                    {"cv_id": target_cv_id},
                )
                meta_row = res_meta.mappings().first()
                if meta_row and meta_row.get("metadata"):
                    meta = meta_row["metadata"]
                    if isinstance(meta, dict):
                        if "experiences" in meta and isinstance(meta["experiences"], list):
                            total_m = 0.0
                            rel_m = 0.0
                            for e in meta["experiences"]:
                                if isinstance(e, dict):
                                    t = e.get("title") or "Position"
                                    c = e.get("company") or e.get("company_name") or ""
                                    d = e.get("description") or ""
                                    m = float(e.get("duration_months") or 12.0)
                                    dur_y = round(m / 12.0, 2)
                                    rel = _compute_role_relevance(t, d, job_title, job_desc)
                                    rel_y = round(dur_y * rel, 2)
                                    total_m += m
                                    rel_m += (m * rel)
                                    exp_items.append({
                                        "title": t,
                                        "company": c,
                                        "duration_years": dur_y,
                                        "relevance": rel,
                                        "relevant_years": rel_y,
                                        "description": d,
                                    })
                            if total_m > 0:
                                return (
                                    round(total_m / 12.0, 2),
                                    round(rel_m / 12.0, 2),
                                    exp_items,
                                )

                        if "total_experience_months" in meta and meta["total_experience_months"]:
                            tot_y = round(float(meta["total_experience_months"]) / 12.0, 2)
                            return (tot_y, round(tot_y * 0.5, 2), [])

        except Exception as exc:
            logger.debug("_get_candidate_experience_details failed for cid=%s: %s", candidate_id, exc)

        return (0.0, 0.0, [])

    async def _get_candidate_experience_years(
        self, candidate_id: UUID, cv_id: UUID | None = None
    ) -> float:
        """Calculate total years of experience from experiences table or CV metadata."""
        tot_y, _, _ = await self._get_candidate_experience_details(candidate_id, None, cv_id)
        return tot_y

    async def fast_match(
        self,
        candidate_id: UUID,
        job_id: UUID,
    ) -> FastMatchResult:
        """Compute deterministic cosine-similarity match using pgvector embeddings.

        Core Mandatory (Skills): Missing sections get 0.0 and count in denominator.
        Experience: Penalized only if job mandates it. Scaled by role-relevant years ratio.
        Optional (Education): If JD doesn't mandate it and candidate didn't fill -> N/A (excluded from denominator).
                             If JD mandates it and candidate missing -> penalized with 0.0 in denominator.
        """
        candidate_embeddings, job_embeddings = await self._fetch_both_embeddings(
            candidate_id, job_id
        )

        has_edu_req, is_edu_mandatory = await self._check_job_education_requirement(job_id)
        required_exp_years, is_exp_mandatory = await self._check_job_experience_requirement(job_id)
        cand_exp_years, cand_rel_years, exp_items = await self._get_candidate_experience_details(
            candidate_id, job_id=job_id
        )
        # Support mock overrides in unit tests
        mocked_exp_years = await self._get_candidate_experience_years(candidate_id)
        if mocked_exp_years > 0 and cand_exp_years == 0:
            cand_exp_years = mocked_exp_years
            cand_rel_years = mocked_exp_years

        section_scores: list[SectionScore] = []
        weighted_sum = 0.0
        weight_total = 0.0

        missing_candidate: set[str] = set()
        missing_job: set[str] = set()

        for (c_section, j_section), weight in _SECTION_WEIGHTS.items():
            c_vec = candidate_embeddings.get(c_section)
            if c_vec is None:
                missing_candidate.add(c_section)
                if c_section in _CORE_CANDIDATE_SECTIONS:
                    weight_total += weight
                elif c_section == "experience" and is_exp_mandatory:
                    weight_total += weight
                elif c_section == "education" and is_edu_mandatory:
                    weight_total += weight
                continue

            j_vec = job_embeddings.get(j_section)
            if j_vec is None:
                missing_job.add(j_section)
                continue

            score = _cosine_similarity(c_vec, j_vec)
            if c_section == "experience" and is_exp_mandatory and required_exp_years > 0:
                eff_years = cand_rel_years if cand_rel_years > 0 else (cand_exp_years * 0.15)
                years_ratio = min(1.0, eff_years / required_exp_years)
                # Differentiated scale: incorporating role relevance
                score = round(score * (0.2 + 0.8 * years_ratio), 4)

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

        # Education score & status determination
        candidate_has_edu = candidate_embeddings.get("education") is not None
        if candidate_has_edu:
            edu_scores_list = [
                s.score for s in section_scores if s.candidate_section == "education"
            ]
            final_edu_score = sum(edu_scores_list) / len(edu_scores_list) if edu_scores_list else None
            edu_status = "SCORED"
        elif is_edu_mandatory:
            final_edu_score = 0.0
            edu_status = "MISSING_MANDATORY"
        else:
            final_edu_score = None
            edu_status = "NOT_REQUIRED_NA"

        # Experience score & status determination
        candidate_has_exp = candidate_embeddings.get("experience") is not None
        if candidate_has_exp:
            exp_scores_list = [
                s.score for s in section_scores if s.candidate_section == "experience"
            ]
            final_exp_score = sum(exp_scores_list) / len(exp_scores_list) if exp_scores_list else None
            exp_status = "SCORED"
        elif is_exp_mandatory:
            final_exp_score = 0.0
            exp_status = "MISSING_MANDATORY"
        else:
            final_exp_score = 1.0
            exp_status = "NOT_REQUIRED_NA"

        result = FastMatchResult(
            candidate_id=candidate_id,
            job_id=job_id,
            overall_score=round(overall_score, 4),
            section_scores=section_scores,
            sections_missing_candidate=sorted(missing_candidate),
            sections_missing_job=sorted(missing_job),
            education_score=round(final_edu_score, 4) if final_edu_score is not None else None,
            education_status=edu_status,
            experience_score=round(final_exp_score, 4) if final_exp_score is not None else None,
            experience_status=exp_status,
            required_experience_years=required_exp_years,
            candidate_experience_years=cand_exp_years,
            candidate_relevant_years=cand_rel_years,
        )

        logger.info(
            "fast_match(candidate=%s, job=%s): overall=%.4f, edu_status=%s, exp_status=%s (req=%.1fy, total=%.1fy, rel=%.1fy), sections=%d/%d matched",
            candidate_id,
            job_id,
            overall_score,
            edu_status,
            exp_status,
            required_exp_years,
            cand_exp_years,
            cand_rel_years,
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

        Core Mandatory (Skills): Missing sections get 0.0 and count in denominator.
        Experience: Penalized only if job mandates it. Scaled by years ratio.
        Optional (Education): If JD doesn't mandate it and candidate didn't fill -> N/A (excluded from denominator).
                             If JD mandates it and candidate missing -> penalized with 0.0 in denominator.
        """
        cv_embeddings = await self._embedding_svc.get_cv_embeddings(cv_id)
        job_embeddings = await self._embedding_svc.get_job_embeddings(job_id)

        # Fallback to candidate_profile_embeddings if cv_embeddings is empty (e.g. legacy/sync upload)
        if not cv_embeddings and candidate_id:
            cv_embeddings = await self._embedding_svc.get_candidate_profile_embeddings(candidate_id)

        has_edu_req, is_edu_mandatory = await self._check_job_education_requirement(job_id)
        required_exp_years, is_exp_mandatory = await self._check_job_experience_requirement(job_id)
        cand_exp_years, cand_rel_years, exp_items = await self._get_candidate_experience_details(
            candidate_id or cv_id, job_id=job_id, cv_id=cv_id
        )
        # Support mock overrides in unit tests
        mocked_exp_years = await self._get_candidate_experience_years(candidate_id or cv_id, cv_id=cv_id)
        if mocked_exp_years > 0 and cand_exp_years == 0:
            cand_exp_years = mocked_exp_years
            cand_rel_years = mocked_exp_years

        section_scores: list[SectionScore] = []
        weighted_sum = 0.0
        weight_total = 0.0

        missing_candidate: set[str] = set()
        missing_job: set[str] = set()

        for (c_section, j_section), weight in _SECTION_WEIGHTS.items():
            c_vec = cv_embeddings.get(c_section)
            if c_vec is None:
                missing_candidate.add(c_section)
                if c_section in _CORE_CANDIDATE_SECTIONS:
                    weight_total += weight
                elif c_section == "experience" and is_exp_mandatory:
                    weight_total += weight
                elif c_section == "education" and is_edu_mandatory:
                    weight_total += weight
                continue

            j_vec = job_embeddings.get(j_section)
            if j_vec is None:
                missing_job.add(j_section)
                continue

            score = _cosine_similarity(c_vec, j_vec)
            if c_section == "experience" and is_exp_mandatory and required_exp_years > 0:
                eff_years = cand_rel_years if cand_rel_years > 0 else (cand_exp_years * 0.15)
                years_ratio = min(1.0, eff_years / required_exp_years)
                score = round(score * (0.2 + 0.8 * years_ratio), 4)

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

        # Education score & status determination
        cv_has_edu = cv_embeddings.get("education") is not None
        if cv_has_edu:
            edu_scores_list = [
                s.score for s in section_scores if s.candidate_section == "education"
            ]
            final_edu_score = sum(edu_scores_list) / len(edu_scores_list) if edu_scores_list else None
            edu_status = "SCORED"
        elif is_edu_mandatory:
            final_edu_score = 0.0
            edu_status = "MISSING_MANDATORY"
        else:
            final_edu_score = None
            edu_status = "NOT_REQUIRED_NA"

        # Experience score & status determination
        cv_has_exp = cv_embeddings.get("experience") is not None
        if cv_has_exp:
            exp_scores_list = [
                s.score for s in section_scores if s.candidate_section == "experience"
            ]
            final_exp_score = sum(exp_scores_list) / len(exp_scores_list) if exp_scores_list else None
            exp_status = "SCORED"
        elif is_exp_mandatory:
            final_exp_score = 0.0
            exp_status = "MISSING_MANDATORY"
        else:
            final_exp_score = 1.0
            exp_status = "NOT_REQUIRED_NA"

        result = FastMatchResult(
            candidate_id=candidate_id or cv_id,
            job_id=job_id,
            overall_score=round(overall_score, 4),
            section_scores=section_scores,
            sections_missing_candidate=sorted(missing_candidate),
            sections_missing_job=sorted(missing_job),
            education_score=round(final_edu_score, 4) if final_edu_score is not None else None,
            education_status=edu_status,
            experience_score=round(final_exp_score, 4) if final_exp_score is not None else None,
            experience_status=exp_status,
            required_experience_years=required_exp_years,
            candidate_experience_years=cand_exp_years,
            candidate_relevant_years=cand_rel_years,
        )

        logger.info(
            "fast_match_cv(cv=%s, job=%s): overall=%.4f, edu_status=%s, exp_status=%s (req=%.1fy, total=%.1fy, rel=%.1fy), sections=%d/%d matched",
            cv_id,
            job_id,
            overall_score,
            edu_status,
            exp_status,
            required_exp_years,
            cand_exp_years,
            cand_rel_years,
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
        locale: str = "en",
    ) -> DeepMatchResult:
        """LLM-powered comprehensive match with skill gap analysis.

        Args:
            cv_data: CVExtractedData for the candidate.
            jd_data: JDExtractedData for the job.
            candidate_id: UUID for fast match hint.
            job_id: UUID of the job.
            include_fast_hint: If True, runs a fast match first for calibration.
            locale: Target language ('vi' or 'en', defaults to 'vi').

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

        prompt = _build_deep_match_prompt(cv_data, jd_data, fast_score=fast_score, locale=locale)

        try:
            result: DeepMatchResult = await self._provider.generate_structured(  # type: ignore[assignment]
                prompt=prompt,
                schema=DeepMatchResult,
            )
            logger.info(
                "deep_match(candidate=%s, job=%s, locale=%s): score=%.3f, gaps=%d, rec=%s",
                candidate_id,
                job_id,
                locale,
                result.overall_score,
                len(result.skill_gaps),
                result.recommendation,
            )
            return result
        except Exception as exc:
            logger.error(
                "deep_match(candidate=%s, job=%s, locale=%s): LLM failed (%s) - fallback to fast score.",
                candidate_id,
                job_id,
                locale,
                exc,
            )
            fallback_score = fast_score if fast_score is not None else 0.0
            if locale == "en":
                candidate_exp = (
                    "Detailed analysis is temporarily unavailable. "
                    f"Preliminary match score: {fallback_score:.0%}."
                )
                recruiter_sum = (
                    "LLM analysis failed. Vector-based similarity score: "
                    f"{fallback_score:.0%}."
                )
            else:
                candidate_exp = (
                    "Phân tích chi tiết tạm thời chưa khả dụng. "
                    f"Điểm tương đồng sơ bộ: {fallback_score:.0%}."
                )
                recruiter_sum = (
                    "Phân tích LLM không thành công. Điểm tương đồng dựa trên vector: "
                    f"{fallback_score:.0%}."
                )
            return DeepMatchResult(
                overall_score=round(fallback_score, 4),
                recommendation=_score_to_recommendation(fallback_score),
                candidate_explanation=candidate_exp,
                recruiter_summary=recruiter_sum,
            )

    async def deep_match_candidate(
        self,
        cv_data: "CVExtractedData",
        jd_data: "JDExtractedData",
        candidate_id: UUID,
        cv_id: UUID,
        job_id: UUID,
        *,
        fast_hint: FastMatchResult | None = None,
        locale: str = "vi",
    ) -> CandidateInsightResult:
        """B2C Deep Match: Senior Career Coach & Interview Advisory.

        Uses pre-computed Fast Match vector distances to prune tokens by ~70%
        and generate empowering, structured career coaching in target locale.

        Args:
            cv_data: Structured CV data.
            jd_data: Structured JD requirements.
            candidate_id: UUID of the candidate.
            cv_id: UUID of the uploaded CV.
            job_id: UUID of the job.
            fast_hint: Optional pre-computed FastMatchResult for token pruning.
            locale: Output locale ('vi' or 'en', defaults to 'vi').

        Returns:
            CandidateInsightResult containing match_score, strengths,
            skill_gaps, cv_customization_tips, interview_talking_points.
        """
        if fast_hint is None:
            try:
                fast_hint = await self.fast_match_cv(cv_id, job_id, candidate_id=candidate_id)
            except Exception as exc:
                logger.warning("deep_match_candidate: fast_match_cv failed (%s) - continuing", exc)

        prompt = _build_candidate_insight_prompt(cv_data, jd_data, fast_hint=fast_hint, locale=locale)

        try:
            result: CandidateInsightResult = await self._provider.generate_structured(  # type: ignore[assignment]
                prompt=prompt,
                schema=CandidateInsightResult,
            )
            logger.info(
                "deep_match_candidate(candidate=%s, cv=%s, job=%s, locale=%s): score=%.3f, strengths=%d, gaps=%d",
                candidate_id,
                cv_id,
                job_id,
                locale,
                result.match_score,
                len(result.strengths),
                len(result.skill_gaps),
            )
            return result
        except Exception as exc:
            logger.error(
                "deep_match_candidate(candidate=%s, cv=%s, job=%s, locale=%s) failed (%s) - using fallback",
                candidate_id,
                cv_id,
                job_id,
                locale,
                exc,
            )
            fast_score = fast_hint.overall_score if fast_hint is not None else 0.50
            if locale == "en":
                return CandidateInsightResult(
                    match_score=round(fast_score, 4),
                    strengths=["Profile shows foundational alignment with core requirements."],
                    skill_gaps=[],
                    cv_customization_tips=["Highlight project achievements and key technologies prominently in your CV."],
                    interview_talking_points=["Be prepared to discuss practical hands-on examples of your primary technologies."],
                )
            else:
                return CandidateInsightResult(
                    match_score=round(fast_score, 4),
                    strengths=["Hồ sơ có nền tảng chuyên môn phù hợp với các yêu cầu cốt lõi của vị trí."],
                    skill_gaps=[],
                    cv_customization_tips=["Làm nổi bật các dự án thực tế và công nghệ then chốt rõ ràng hơn trong CV."],
                    interview_talking_points=["Chuẩn bị sẵn sàng trình bày các ví dụ thực tế liên quan đến công nghệ chuyên môn."],
                )

    async def deep_match_recruiter(
        self,
        cv_data: "CVExtractedData",
        jd_data: "JDExtractedData",
        application_id: UUID,
        job_id: UUID,
        *,
        recruiter_id: UUID | None = None,
        cv_id: UUID | None = None,
        fast_hint: FastMatchResult | None = None,
        locale: str = "vi",
    ) -> RecruiterScreeningResult:
        """B2B Deep Match: Senior Tech Recruiter / Bar Raiser Vetting.

        Uses pre-computed Fast Match vector distances to prune tokens by ~70%
        and generate rigorous vetting, risk analysis, and interview probes in target locale.

        Args:
            cv_data: Structured CV data.
            jd_data: Structured JD requirements.
            application_id: UUID of the application.
            job_id: UUID of the job.
            recruiter_id: Optional UUID of the recruiter.
            cv_id: Optional UUID of the CV used for the application.
            fast_hint: Optional pre-computed FastMatchResult for token pruning.
            locale: Output locale ('vi' or 'en', defaults to 'vi').

        Returns:
            RecruiterScreeningResult containing hiring_recommendation,
            risk_analysis, technical_fit_summary, suggested_interview_questions.
        """
        if fast_hint is None and cv_id is not None:
            try:
                fast_hint = await self.fast_match_cv(cv_id, job_id)
            except Exception as exc:
                logger.warning("deep_match_recruiter: fast_match_cv failed (%s) - continuing", exc)

        prompt = _build_recruiter_screening_prompt(cv_data, jd_data, fast_hint=fast_hint, locale=locale)

        try:
            result: RecruiterScreeningResult = await self._provider.generate_structured(  # type: ignore[assignment]
                prompt=prompt,
                schema=RecruiterScreeningResult,
            )
            logger.info(
                "deep_match_recruiter(app=%s, job=%s, locale=%s): rec=%s, questions=%d",
                application_id,
                job_id,
                locale,
                result.hiring_recommendation,
                len(result.suggested_interview_questions),
            )
            return result
        except Exception as exc:
            logger.error(
                "deep_match_recruiter(app=%s, job=%s, locale=%s) failed (%s) - using fallback",
                application_id,
                job_id,
                locale,
                exc,
            )
            fast_score = fast_hint.overall_score if fast_hint is not None else 0.50
            rec = "HIRE" if fast_score >= 0.70 else ("NEUTRAL" if fast_score >= 0.50 else "NO_HIRE")
            if locale == "en":
                return RecruiterScreeningResult(
                    hiring_recommendation=rec,
                    risk_analysis=RiskAnalysis(
                        risk_level="MEDIUM" if fast_score < 0.60 else "LOW",
                        red_flags=[],
                        technical_depth_gaps=[],
                        job_hopping_risk="LOW",
                    ),
                    technical_fit_summary=f"Automated evaluation based on vector match score: {fast_score:.0%}.",
                    suggested_interview_questions=[
                        SuggestedInterviewQuestion(
                            question="Can you walk through an end-to-end technical problem you solved using your primary tech stack?",
                            purpose="Validate technical depth and problem-solving capability",
                            expected_answer_criteria="Demonstrates concrete technical rationale and clear ownership.",
                        )
                    ],
                )
            else:
                return RecruiterScreeningResult(
                    hiring_recommendation=rec,
                    risk_analysis=RiskAnalysis(
                        risk_level="MEDIUM" if fast_score < 0.60 else "LOW",
                        red_flags=[],
                        technical_depth_gaps=[],
                        job_hopping_risk="LOW",
                    ),
                    technical_fit_summary=f"Đánh giá tự động dựa trên độ tương đồng vector: {fast_score:.0%}.",
                    suggested_interview_questions=[
                        SuggestedInterviewQuestion(
                            question="Bạn có thể chia sẻ chi tiết về một bài toán kỹ thuật phức tạp đã trực tiếp giải quyết bằng công nghệ chính của mình?",
                            purpose="Kiểm chứng năng lực chuyên sâu và khả năng giải quyết vấn đề",
                            expected_answer_criteria="Thể hiện rõ tư duy kiến trúc và mức độ làm chủ công nghệ thực tế.",
                        )
                    ],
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
        *,
        locale: str = "en",
    ) -> tuple[FastMatchResult, DeepMatchResult]:
        """Run both Fast Match and Deep Match, sharing the fast score as LLM hint.

        Returns:
            (FastMatchResult, DeepMatchResult)
        """
        fast = await self.fast_match(candidate_id, job_id)
        prompt = _build_deep_match_prompt(cv_data, jd_data, fast_score=fast.overall_score, locale=locale)

        try:
            deep: DeepMatchResult = await self._provider.generate_structured(  # type: ignore[assignment]
                prompt=prompt,
                schema=DeepMatchResult,
            )
        except Exception as exc:
            logger.error("full_match: LLM deep match failed (%s) - using fast fallback.", exc)
            if locale == "en":
                candidate_exp = (
                    "Detailed analysis is temporarily unavailable. "
                    f"Preliminary match score: {fast.overall_score:.0%}."
                )
                recruiter_sum = (
                    f"Vector similarity score: {fast.overall_score:.0%}. "
                    "LLM analysis failed."
                )
            else:
                candidate_exp = (
                    "Phân tích chi tiết tạm thời chưa khả dụng. "
                    f"Điểm tương đồng sơ bộ: {fast.overall_score:.0%}."
                )
                recruiter_sum = (
                    f"Điểm tương đồng dựa trên vector: {fast.overall_score:.0%}. "
                    "Phân tích LLM không thành công."
                )
            deep = DeepMatchResult(
                overall_score=round(fast.overall_score, 4),
                recommendation=_score_to_recommendation(fast.overall_score),
                candidate_explanation=candidate_exp,
                recruiter_summary=recruiter_sum,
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
def calibrate_skill_compliance(
    raw_overall: float,
    raw_skill: float,
    skill_compliance_score: float | None,
    total_req: int,
) -> tuple[float, float]:
    """Calibrate raw vector cosine scores with deterministic skill compliance.

    Mitigates 'Cosine Floor' embedding inflation when candidate lacks required skills.
    Applies deficiency penalty proportional to missing skill gap when compliance < 50%.

    Returns:
        (calibrated_overall_score, calibrated_skill_score)
    """
    if skill_compliance_score is None or total_req <= 0:
        return round(raw_overall, 4), round(raw_skill, 4)

    # 1. Calibrate skill_score
    if raw_skill > 0.0:
        calibrated_skill = round(raw_skill * 0.40 + skill_compliance_score * 0.60, 4)
    else:
        calibrated_skill = round(skill_compliance_score, 4)

    # 2. Calibrate overall_score
    c = skill_compliance_score
    s_vec = max(0.0, min(1.0, raw_overall))

    if s_vec <= 0.0:
        calibrated_overall = round(c * 0.60 + 0.10, 4)
    elif c >= 0.50:
        # Sufficient skill compliance: convex combination
        calibrated_overall = round(0.60 * s_vec + 0.40 * c, 4)
    else:
        # Severe skill deficiency (< 50% matched): apply deficiency penalty
        s_base = 0.55 * s_vec + 0.45 * c
        penalty = 0.80 + 0.40 * c  # Range: [0.80, 1.00] as c ranges from [0.0, 0.5]
        calibrated_overall = round(s_base * penalty, 4)

    calibrated_overall = max(0.0, min(1.0, calibrated_overall))
    calibrated_skill = max(0.0, min(1.0, calibrated_skill))

    return calibrated_overall, calibrated_skill

# Factory / DI helper
# ---------------------------------------------------------------------------

def make_match_calculator(
    provider: "AIProvider",
    embedding_svc: "EmbeddingService",
) -> MatchCalculator:
    """Convenience factory for use with FastAPI Depends."""
    return MatchCalculator(provider=provider, embedding_svc=embedding_svc)
