"""JD Extractor – raw job-description text → LLM structured parse → JDExtractedData.

Pipeline:
    1. ``JDExtractor.parse(raw_text)``              – Gemini structured-output parse
    2. ``JDExtractor.build_sections(data)``         – converts to ``JobSections``
    3. ``JDExtractor.extract_and_build_sections()`` – convenience wrapper (1 + 2)

Unlike CV extraction, Job Descriptions arrive as plain text (from Java Core's
``JobPublishedEvent`` Kafka payload or from the ``/internal/jd/process`` fallback
endpoint), so there is no PDF layer here.

Design decisions:
- **Gemini structured output** (``generate_structured``) constrains the model to
  return a valid ``JDExtractedData`` JSON with exactly the defined fields.
- **Graceful fallback on LLM failure**: returns a ``JDExtractedData`` with
  ``raw_text`` set and all other fields at their defaults so downstream
  embedding and matching can still proceed using the full-text vector.
- **No database I/O here** – pure in-memory transformation; persistence belongs
  to the caller (``EmbeddingService``).
"""

from __future__ import annotations

import logging

from pydantic import BaseModel, Field

from app.ai.embedding_service import JobSections

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Output schema (Pydantic → Gemini structured output schema)
# ---------------------------------------------------------------------------


class SalaryInfo(BaseModel):
    """Salary / compensation range from the JD."""

    min_salary: float = Field(default=0.0, description="Minimum salary value (numeric).")
    max_salary: float = Field(default=0.0, description="Maximum salary value (numeric).")
    currency: str = Field(default="", description="Currency code (e.g. USD, VND, EUR).")
    period: str = Field(
        default="",
        description="Payment period: 'monthly', 'yearly', or '' if not specified.",
    )


class SkillRequirement(BaseModel):
    """A single skill requirement mentioned in the JD."""

    skill_name: str = Field(default="", description="Name of the skill (e.g. Python, Kafka).")
    is_required: bool = Field(
        default=True,
        description="True if this is a must-have requirement; False if preferred/nice-to-have.",
    )
    minimum_years: float = Field(
        default=0.0,
        description="Minimum years of experience with this skill (0 if not specified).",
    )
    proficiency_level: str = Field(
        default="",
        description="Proficiency level: 'beginner', 'intermediate', 'advanced', 'expert', or ''.",
    )

    @property
    def name(self) -> str:
        """Alias for skill_name."""
        return self.skill_name


class JDExtractedData(BaseModel):
    """Structured representation of all information parsed from a job description.

    This schema is passed directly to Gemini as the ``response_schema`` so the
    model is constrained to produce exactly these fields.  Empty or missing
    sections are represented as empty strings / zero values / empty lists.
    """

    # Basic identity
    job_title: str = Field(default="", description="Exact job title as written in the JD.")
    company_name: str = Field(
        default="", description="Name of the hiring company (if mentioned)."
    )
    company_description: str = Field(
        default="", description="Brief description of the company, its mission, or culture."
    )
    location: str = Field(
        default="",
        description="Work location (city, country, or 'Remote' / 'Hybrid').",
    )
    job_type: str = Field(
        default="",
        description="Employment type: 'full-time', 'part-time', 'contract', 'internship', or ''.",
    )
    job_level: str = Field(
        default="",
        description="Seniority: 'intern', 'junior', 'mid', 'senior', 'lead', 'manager', or ''.",
    )

    # Narrative sections
    role_summary: str = Field(
        default="",
        description=(
            "2–5 sentence overview of the role, its purpose, and team context. "
            "Synthesise from the JD if not given explicitly."
        ),
    )
    responsibilities: str = Field(
        default="",
        description=(
            "Full list of day-to-day duties and responsibilities, written as a "
            "single coherent paragraph or bullet-joined text."
        ),
    )
    required_qualifications: str = Field(
        default="",
        description="Must-have qualifications: education, certifications, experience, or skills.",
    )
    preferred_qualifications: str = Field(
        default="",
        description="Nice-to-have or preferred qualifications that are not strictly mandatory.",
    )
    benefits: str = Field(
        default="",
        description="Compensation, perks, and benefits described in the JD.",
    )

    # Structured skill lists
    required_skills: list[SkillRequirement] = Field(
        default_factory=list,
        description="Structured list of must-have skills with years and proficiency where available.",
    )
    preferred_skills: list[SkillRequirement] = Field(
        default_factory=list,
        description="Structured list of nice-to-have skills.",
    )
    all_skills_flat: list[str] = Field(
        default_factory=list,
        description="Flat list of ALL skills mentioned (required + preferred) for quick lookup.",
    )
    technologies: list[str] = Field(
        default_factory=list,
        description="Technologies, frameworks, platforms, and tools specifically mentioned.",
    )

    # Numeric / categorical attributes
    min_experience_years: float = Field(
        default=0.0,
        description="Minimum years of total professional experience required (0 if not specified).",
    )
    education_level: str = Field(
        default="",
        description=(
            "Minimum education level required: "
            "'high school', 'associate', 'bachelor', 'master', 'phd', or ''."
        ),
    )
    salary: SalaryInfo = Field(
        default_factory=SalaryInfo,
        description="Salary range information parsed from the JD.",
    )

    # Meta
    raw_text: str = Field(
        default="",
        description="Full raw JD text (populated by the extractor, not by the LLM).",
    )

    # ------------------------------------------------------------------
    # Convenience builder
    # ------------------------------------------------------------------

    def build_sections(self) -> JobSections:
        """Convert parsed JD data into a ``JobSections`` ready for
        ``EmbeddingService.embed_job()``.

        Each section text is built from the most semantically relevant fields
        so that pgvector cosine search on that dimension is accurate.
        """
        # Title section: just the title + level
        title_parts = [p for p in [self.job_title, self.job_level, self.job_type] if p]
        title_text = " | ".join(title_parts)

        # Summary section: company context + role overview
        summary_parts: list[str] = []
        if self.company_description:
            summary_parts.append(self.company_description)
        if self.role_summary:
            summary_parts.append(self.role_summary)
        summary_text = " ".join(summary_parts)

        # Requirements section: required_qualifications + required skills (structured)
        req_skill_lines = [
            f"{s.skill_name}"
            + (f" ({s.minimum_years}y)" if s.minimum_years else "")
            + (f" [{s.proficiency_level}]" if s.proficiency_level else "")
            for s in self.required_skills
        ]
        requirements_parts = []
        if self.required_qualifications:
            requirements_parts.append(self.required_qualifications)
        if req_skill_lines:
            requirements_parts.append("Required skills: " + ", ".join(req_skill_lines))
        if self.min_experience_years:
            requirements_parts.append(f"Minimum experience: {self.min_experience_years} years")
        if self.education_level:
            requirements_parts.append(f"Education: {self.education_level}")
        requirements_text = "\n".join(requirements_parts)

        # Preferred section
        pref_skill_lines = [s.skill_name for s in self.preferred_skills]
        preferred_parts = []
        if self.preferred_qualifications:
            preferred_parts.append(self.preferred_qualifications)
        if pref_skill_lines:
            preferred_parts.append("Preferred skills: " + ", ".join(pref_skill_lines))
        preferred_text = "\n".join(preferred_parts)

        return JobSections(
            title=title_text,
            summary=summary_text,
            responsibilities=self.responsibilities,
            requirements=requirements_text,
            preferred=preferred_text,
            benefits=self.benefits,
            full=self.raw_text,
        )


# ---------------------------------------------------------------------------
# LLM-powered parser
# ---------------------------------------------------------------------------

_PARSE_SYSTEM_PROMPT = """\
You are an expert job-description parser. Your task is to extract all information \
from the provided job description text and return it as a structured JSON object.

Rules:
- Extract information EXACTLY as written – do not invent or infer information that \
  is not in the JD.
- If a field is absent from the JD, return an empty string ("") or empty list ([]).
- For `min_experience_years`, use the minimum value stated (e.g. "3-5 years" → 3.0).
- Classify each skill into `required_skills` OR `preferred_skills` based on context \
  (words like "must", "required", "essential" → required; "preferred", "nice-to-have", \
  "plus" → preferred).
- `all_skills_flat` must be the union of all skill names from both required and preferred.
- `responsibilities` should preserve bullet-point semantics but joined as one block.
- Do NOT include any commentary or explanation; return only the JSON object.
"""


class JDExtractor:
    """Parse raw job description text into structured ``JDExtractedData`` using Gemini.

    Usage::

        extractor = JDExtractor(provider=GeminiAIProvider())

        # From raw string (e.g. from Kafka event):
        data = await extractor.parse(raw_jd_text)

        # Ready for EmbeddingService:
        data, sections = await extractor.extract_and_build_sections(raw_jd_text)
    """

    def __init__(self, provider) -> None:  # type: ignore[no-untyped-def]
        self._provider = provider

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def parse(self, raw_text: str) -> JDExtractedData:
        """Parse raw JD text into structured ``JDExtractedData``.

        Args:
            raw_text: Plain text of the job description.

        Returns:
            ``JDExtractedData``.  On LLM failure, falls back to a minimal
            object with ``raw_text`` set so downstream matching can still
            proceed using the full-text vector.
        """
        if not raw_text.strip():
            logger.warning(
                "JDExtractor.parse() received empty text – returning empty JDExtractedData."
            )
            return JDExtractedData(raw_text=raw_text)

        prompt = (
            f"{_PARSE_SYSTEM_PROMPT}\n\n"
            f"---JD TEXT START---\n{raw_text}\n---JD TEXT END---"
        )

        try:
            parsed: JDExtractedData = await self._provider.generate_structured(  # type: ignore[assignment]
                prompt=prompt,
                schema=JDExtractedData,
            )
            parsed.raw_text = raw_text
            logger.info(
                "JDExtractor: parsed JD '%s' – %d req skills, %d pref skills, %.1fy exp.",
                parsed.job_title or "<unknown>",
                len(parsed.required_skills),
                len(parsed.preferred_skills),
                parsed.min_experience_years,
            )
            return parsed
        except Exception as exc:
            logger.error(
                "JDExtractor.parse() LLM call failed: %s. Returning fallback.", exc
            )
            return JDExtractedData(raw_text=raw_text)

    async def extract_and_build_sections(
        self, raw_text: str
    ) -> tuple[JDExtractedData, JobSections]:
        """Parse JD text and return both the structured data and embedding-ready sections.

        Args:
            raw_text: Plain text of the job description (e.g. from Kafka event payload).

        Returns:
            A tuple of ``(JDExtractedData, JobSections)``.
            The ``JobSections`` is ready to be passed directly to
            ``EmbeddingService.embed_job()``.
        """
        data = await self.parse(raw_text)
        sections = data.build_sections()
        return data, sections
