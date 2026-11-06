"""CV Extractor – PDF text extraction + LLM structured parse → CVExtractedData.

Pipeline:
    1. ``extract_text_from_pdf(file_bytes)``   – pure pypdf, no network
    2. ``CVExtractor.parse(raw_text)``          – Gemini structured-output parse
    3. ``CVExtractor.extract(file_bytes)``      – convenience wrapper (1 + 2)
    4. ``CVExtractor.extract_and_build_sections(file_bytes)`` – returns a
       ``CandidateSections`` ready to be fed into ``EmbeddingService``.

Design decisions:
- **pypdf only** for PDF → text.  No external OCR service needed for text-based
  CVs.  Scanned/image-only PDFs fall back to an empty string (logged as warning).
- **Gemini structured output** (``generate_structured``) so the model always
  returns a valid ``CVExtractedData`` JSON and never hallucinates extra fields.
- **Fallback on parse failure**: if LLM parsing fails we return a
  ``CVExtractedData`` with ``raw_text`` populated and all other fields empty so
  the calling code can still store & embed the raw text.
- **No database I/O here** – extraction is pure in-memory; persistence is the
  caller's responsibility (e.g. ``EmbeddingService``).
"""

from __future__ import annotations

import io
import logging
from typing import Any

from pydantic import BaseModel, Field

from app.ai.embedding_service import CandidateSections
from app.integrations.providers import AIProvider

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Output schema (Pydantic → Gemini structured output schema)
# ---------------------------------------------------------------------------

class WorkExperience(BaseModel):
    """Single work-history entry parsed from the CV."""
    company: str = Field(default="", description="Name of the employer / company.")
    title: str = Field(default="", description="Job title held.")
    start_date: str = Field(default="", description="Start date (YYYY-MM or YYYY).")
    end_date: str = Field(default="", description="End date or 'Present'.")
    description: str = Field(default="", description="Summary of responsibilities and achievements.")
    skills_used: list[str] = Field(default_factory=list, description="Key skills applied in this role.")


class EducationEntry(BaseModel):
    """Single academic qualification."""
    institution: str = Field(default="", description="School / university name.")
    degree: str = Field(default="", description="Degree type (e.g. Bachelor's, Master's).")
    field_of_study: str = Field(default="", description="Major / specialization.")
    start_date: str = Field(default="", description="Start year or date.")
    end_date: str = Field(default="", description="Graduation year/date or 'Present'.")
    gpa: str = Field(default="", description="GPA or grade if mentioned.")


class CertificationEntry(BaseModel):
    """Professional certification or license."""
    name: str = Field(default="", description="Certification name.")
    issuer: str = Field(default="", description="Issuing organization.")
    issue_date: str = Field(default="", description="Issue date (YYYY-MM or YYYY).")
    expiry_date: str = Field(default="", description="Expiry date or '' if no expiry.")
    credential_id: str = Field(default="", description="Credential ID if present.")


class ProjectEntry(BaseModel):
    """Side-project or open-source contribution."""
    name: str = Field(default="", description="Project name.")
    description: str = Field(default="", description="What the project does.")
    technologies: list[str] = Field(default_factory=list, description="Technologies/tools used.")
    url: str = Field(default="", description="Link to repo/demo if present.")


class CVExtractedData(BaseModel):
    """Structured representation of all information parsed from a candidate CV.

    This schema is passed directly to Gemini as the ``response_schema`` so the
    model is constrained to produce exactly these fields.  Empty or missing
    sections are represented as empty strings / empty lists rather than null.
    """

    # Identity
    full_name: str = Field(default="", description="Candidate full name.")
    email: str = Field(default="", description="Primary email address.")
    phone: str = Field(default="", description="Phone number.")
    location: str = Field(default="", description="City, country or address.")
    linkedin_url: str = Field(default="", description="LinkedIn profile URL.")
    github_url: str = Field(default="", description="GitHub profile URL.")
    website_url: str = Field(default="", description="Personal website or portfolio URL.")

    # Narrative sections
    professional_summary: str = Field(
        default="",
        description="1–4 sentence professional summary or objective statement.",
    )

    # Collections
    skills: list[str] = Field(
        default_factory=list,
        description="Flat list of technical and soft skills extracted from the CV.",
    )
    programming_languages: list[str] = Field(
        default_factory=list,
        description="Programming/scripting languages only (subset of skills).",
    )
    experiences: list[WorkExperience] = Field(
        default_factory=list,
        description="Work history entries in reverse-chronological order.",
    )
    educations: list[EducationEntry] = Field(
        default_factory=list,
        description="Academic qualifications in reverse-chronological order.",
    )
    certifications: list[CertificationEntry] = Field(
        default_factory=list,
        description="Professional certifications or licenses.",
    )
    projects: list[ProjectEntry] = Field(
        default_factory=list,
        description="Notable personal or open-source projects.",
    )
    languages: list[str] = Field(
        default_factory=list,
        description="Human languages spoken (e.g. English, Vietnamese).",
    )

    # Meta
    total_experience_years: float = Field(
        default=0.0,
        description="Estimated total years of professional experience (float).",
    )
    raw_text: str = Field(
        default="",
        description="Full raw text extracted from the PDF (populated after extraction).",
    )

    @property
    def candidate_name(self) -> str:
        """Alias for full_name for backward compatibility."""
        return self.full_name

    @property
    def summary(self) -> str:
        """Alias for professional_summary for backward compatibility."""
        return self.professional_summary

    def build_sections(self) -> CandidateSections:
        """Convert the parsed CV data into a ``CandidateSections`` ready for
        ``EmbeddingService.embed_candidate()``.

        Each section text is constructed by concatenating the most relevant
        fields so that the resulting vector captures the semantics of that
        dimension of the candidate's profile.
        """
        skills_items = list(self.skills) if self.skills else []
        if self.languages:
            skills_items.extend(f"Language: {l}" for l in self.languages if l and l.strip())
        skills_text = ", ".join(skills_items)

        experience_parts: list[str] = []
        for exp in self.experiences:
            part = f"{exp.title} at {exp.company} ({exp.start_date}–{exp.end_date}): {exp.description}"
            if exp.skills_used:
                part += f" Skills: {', '.join(exp.skills_used)}."
            experience_parts.append(part)
        experience_text = "\n".join(experience_parts)

        education_parts: list[str] = []
        for edu in self.educations:
            parts = [edu.degree, edu.field_of_study, edu.institution]
            if edu.start_date or edu.end_date:
                parts.append(f"({edu.start_date}–{edu.end_date})")
            if edu.gpa:
                parts.append(f"GPA: {edu.gpa}")
            education_parts.append(" ".join(p for p in parts if p))
        education_text = "\n".join(education_parts)

        cert_parts = [
            f"{c.name} from {c.issuer}" + (f" ({c.issue_date})" if c.issue_date else "")
            for c in self.certifications
        ]
        certifications_text = "\n".join(cert_parts)

        project_parts: list[str] = []
        for p in self.projects:
            part = f"{p.name}: {p.description}"
            if p.technologies:
                part += f" Technologies: {', '.join(p.technologies)}."
            project_parts.append(part)
        projects_text = "\n".join(project_parts)

        return CandidateSections(
            summary=(self.professional_summary or "").replace("\x00", ""),
            skills=skills_text.replace("\x00", ""),
            experience=experience_text.replace("\x00", ""),
            education=education_text.replace("\x00", ""),
            certifications=certifications_text.replace("\x00", ""),
            projects=projects_text.replace("\x00", ""),
            full=(self.raw_text or "").replace("\x00", ""),
        )


# ---------------------------------------------------------------------------
# Pure-function PDF extraction (no LLM, no DB)
# ---------------------------------------------------------------------------

def extract_text_from_pdf(file_bytes: bytes) -> str:
    """Extract plain text from a PDF byte string using pypdf.

    Returns:
        Concatenated text of all pages.  Returns an empty string (with a
        warning log) if the PDF is image-only or extraction fails entirely.

    Raises:
        Does not raise – all errors are logged and an empty string returned so
        the caller can decide how to handle a non-parseable PDF.
    """
    try:
        from pypdf import PdfReader  # local import keeps startup fast
    except ImportError:
        logger.error("pypdf is not installed. Run: pip install 'pypdf>=4.0'")
        return ""

    try:
        clean_bytes = file_bytes.lstrip() if isinstance(file_bytes, (bytes, bytearray)) else file_bytes
        reader = PdfReader(io.BytesIO(clean_bytes))
        pages: list[str] = []
        for page in reader.pages:
            page_text = page.extract_text() or ""
            pages.append(page_text.replace("\x00", ""))

        full_text = "\n".join(pages).replace("\x00", "").strip()

        if not full_text:
            logger.warning(
                "PDF text extraction returned empty content – file may be image-only "
                "or use unsupported encoding (%d pages).",
                len(reader.pages),
            )
        else:
            logger.debug(
                "PDF extracted: %d pages, %d characters.",
                len(reader.pages),
                len(full_text),
            )

        return full_text

    except Exception as exc:
        logger.error("Failed to extract text from PDF: %s", exc)
        return ""


# ---------------------------------------------------------------------------
# LLM-powered parser
# ---------------------------------------------------------------------------

_PARSE_SYSTEM_PROMPT = """\
You are an expert CV/Resume parser. Your task is to extract all information from \
the provided CV text and return it as a structured JSON object.

Rules:
- Extract information EXACTLY as written – do not invent or infer information \
  that is not in the CV.
- If a field is absent from the CV, return an empty string ("") or empty list ([]).
- For `total_experience_years`, calculate based on work history dates. \
  If dates are missing, estimate conservatively from context.
- For `skills`, include ALL mentioned skills: programming languages, frameworks, \
  tools, databases, methodologies, and soft skills.
- Dates should be in the format YYYY-MM if the month is known, otherwise YYYY.
- Do NOT include any commentary or explanation; return only the JSON object.
"""


class CVExtractor:
    """Extract structured data from raw CV text using the Gemini LLM.

    Usage::

        extractor = CVExtractor(provider=GeminiAIProvider())

        # From bytes (full pipeline):
        data = await extractor.extract(pdf_bytes)

        # From already-extracted text:
        data = await extractor.parse(raw_text)

        # Ready for EmbeddingService:
        sections = await extractor.extract_and_build_sections(pdf_bytes)
    """

    def __init__(self, provider: AIProvider) -> None:
        self._provider = provider

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def extract(self, file_bytes: bytes) -> CVExtractedData:
        """Full pipeline: PDF bytes → text extraction → LLM parse.

        Args:
            file_bytes: Raw bytes of the uploaded PDF file.

        Returns:
            ``CVExtractedData`` with all fields populated as available.
            If the PDF is empty/unreadable, returns a minimal object with
            ``raw_text=""`` and all other fields at their defaults.
        """
        raw_text = extract_text_from_pdf(file_bytes)
        result = await self.parse(raw_text)
        result.raw_text = raw_text  # always preserve the verbatim text
        return result

    async def parse(self, raw_text: str) -> CVExtractedData:
        """Parse already-extracted CV text into structured ``CVExtractedData``.

        Args:
            raw_text: Plain text of the CV (from PDF extraction or other source).

        Returns:
            ``CVExtractedData``.  On LLM failure, falls back to a minimal
            object with ``raw_text`` set so downstream can still proceed.
        """
        if not raw_text.strip():
            logger.warning("CVExtractor.parse() received empty text – returning empty CVExtractedData.")
            return CVExtractedData(raw_text=raw_text)

        prompt = (
            f"{_PARSE_SYSTEM_PROMPT}\n\n"
            f"---CV TEXT START---\n{raw_text}\n---CV TEXT END---"
        )

        try:
            parsed: CVExtractedData = await self._provider.generate_structured(  # type: ignore[assignment]
                prompt=prompt,
                schema=CVExtractedData,
            )
            parsed.raw_text = raw_text
            logger.info(
                "CVExtractor: parsed CV for '%s' – %d skills, %d exp entries, %d edu entries.",
                parsed.full_name or "<unknown>",
                len(parsed.skills),
                len(parsed.experiences),
                len(parsed.educations),
            )
            return parsed
        except Exception as exc:
            logger.error("CVExtractor.parse() LLM call failed: %s. Returning fallback.", exc)
            return CVExtractedData(raw_text=raw_text)

    async def extract_and_build_sections(self, file_bytes: bytes) -> tuple[CVExtractedData, CandidateSections]:
        """Full pipeline returning both the structured data and embedding-ready sections.

        Args:
            file_bytes: Raw bytes of the uploaded PDF file.

        Returns:
            A tuple of ``(CVExtractedData, CandidateSections)``.
            The ``CandidateSections`` is ready to be passed directly to
            ``EmbeddingService.embed_candidate()``.
        """
        data = await self.extract(file_bytes)
        sections = data.build_sections()
        return data, sections
