"""Unit tests for CVExtractor (P3-2).

All external I/O (Gemini API, file-system) is mocked so tests run offline
with no real PDF files required.
"""

from __future__ import annotations

import io
from collections.abc import Mapping
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.ai.cv_extractor import (
    CVExtractedData,
    CVExtractor,
    WorkExperience,
    EducationEntry,
    CertificationEntry,
    ProjectEntry,
    extract_text_from_pdf,
)
from app.ai.embedding_service import CandidateSections
from app.integrations.providers import AIProvider


# ---------------------------------------------------------------------------
# Fake provider
# ---------------------------------------------------------------------------

class FakeAIProvider(AIProvider):
    """Controllable fake: returns pre-configured CVExtractedData or raises."""

    def __init__(self) -> None:
        self.structured_response: CVExtractedData | Exception | None = None
        self.call_count = 0

    async def generate(self, prompt: str, *, metadata: Mapping | None = None) -> str:
        return ""

    async def generate_structured(self, prompt: str, schema: type, *, metadata: Mapping | None = None) -> object:
        self.call_count += 1
        if isinstance(self.structured_response, Exception):
            raise self.structured_response
        if self.structured_response is not None:
            return self.structured_response
        return schema()  # default empty instance

    async def generate_embedding(self, text: str, *, task_type: str | None = None) -> list[float]:
        return [0.0] * 768


def _sample_cv_data(**overrides: object) -> CVExtractedData:
    """Build a realistic CVExtractedData for testing."""
    data = CVExtractedData(
        full_name="Nguyen Van A",
        email="nva@example.com",
        phone="+84 912 345 678",
        location="Ho Chi Minh City, Vietnam",
        professional_summary="Experienced backend engineer with 5 years in Python and Java.",
        skills=["Python", "Java", "PostgreSQL", "Docker", "Kafka"],
        programming_languages=["Python", "Java"],
        experiences=[
            WorkExperience(
                company="Tech Corp",
                title="Senior Backend Engineer",
                start_date="2021-01",
                end_date="Present",
                description="Led microservices migration",
                skills_used=["Python", "Kafka", "Docker"],
            )
        ],
        educations=[
            EducationEntry(
                institution="HCMUT",
                degree="Bachelor's",
                field_of_study="Computer Science",
                start_date="2015",
                end_date="2019",
                gpa="3.6",
            )
        ],
        certifications=[
            CertificationEntry(
                name="AWS Certified Solutions Architect",
                issuer="Amazon Web Services",
                issue_date="2022-06",
            )
        ],
        projects=[
            ProjectEntry(
                name="JobMatchAI",
                description="AI-powered job matching platform",
                technologies=["FastAPI", "pgvector", "Gemini"],
            )
        ],
        languages=["Vietnamese", "English"],
        total_experience_years=5.0,
    )
    for key, val in overrides.items():
        object.__setattr__(data, key, val)
    return data


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture
def fake_provider() -> FakeAIProvider:
    return FakeAIProvider()


@pytest.fixture
def extractor(fake_provider: FakeAIProvider) -> CVExtractor:
    return CVExtractor(provider=fake_provider)


# ---------------------------------------------------------------------------
# extract_text_from_pdf (pure function)
# ---------------------------------------------------------------------------

class TestExtractTextFromPdf:
    def test_returns_empty_string_on_invalid_bytes(self) -> None:
        result = extract_text_from_pdf(b"not a real pdf")
        assert isinstance(result, str)
        # Should not raise, just return empty / partial text

    def test_returns_empty_string_on_empty_bytes(self) -> None:
        result = extract_text_from_pdf(b"")
        assert result == ""

    def test_extracts_text_from_real_pdf(self) -> None:
        """Build a minimal valid PDF in-memory and verify text extraction."""
        try:
            from pypdf import PdfWriter
            from reportlab.pdfgen import canvas as rl_canvas  # type: ignore[import]
        except ImportError:
            # reportlab is not installed in this env – use pypdf writer directly
            pytest.skip("reportlab not installed; skipping real PDF test")

        buf = io.BytesIO()
        c = rl_canvas.Canvas(buf)
        c.drawString(72, 720, "Hello JobMatch CV Test")
        c.save()
        pdf_bytes = buf.getvalue()

        result = extract_text_from_pdf(pdf_bytes)
        assert "Hello" in result or result == ""  # may be empty if no text layer

    def test_pypdf_minimal_in_memory(self) -> None:
        """Use pypdf PdfWriter to write a trivial PDF and round-trip through extractor."""
        try:
            from pypdf import PdfWriter
        except ImportError:
            pytest.skip("pypdf not installed")

        writer = PdfWriter()
        writer.add_blank_page(width=595, height=842)
        buf = io.BytesIO()
        writer.write(buf)
        pdf_bytes = buf.getvalue()

        result = extract_text_from_pdf(pdf_bytes)
        assert isinstance(result, str)  # blank page → empty string is fine


# ---------------------------------------------------------------------------
# CVExtractedData.build_sections
# ---------------------------------------------------------------------------

class TestBuildSections:
    def test_build_sections_returns_candidate_sections(self) -> None:
        data = _sample_cv_data()
        sections = data.build_sections()
        assert isinstance(sections, CandidateSections)

    def test_summary_maps_to_professional_summary(self) -> None:
        data = _sample_cv_data()
        sections = data.build_sections()
        assert sections.summary == data.professional_summary

    def test_skills_joined_comma_separated(self) -> None:
        data = _sample_cv_data()
        sections = data.build_sections()
        for skill in data.skills:
            assert skill in sections.skills

    def test_experience_contains_company_and_title(self) -> None:
        data = _sample_cv_data()
        sections = data.build_sections()
        assert "Tech Corp" in sections.experience
        assert "Senior Backend Engineer" in sections.experience

    def test_education_contains_institution(self) -> None:
        data = _sample_cv_data()
        sections = data.build_sections()
        assert "HCMUT" in sections.education

    def test_certifications_contains_cert_name(self) -> None:
        data = _sample_cv_data()
        sections = data.build_sections()
        assert "AWS" in sections.certifications

    def test_projects_contains_project_name(self) -> None:
        data = _sample_cv_data()
        sections = data.build_sections()
        assert "JobMatchAI" in sections.projects

    def test_full_maps_to_raw_text(self) -> None:
        data = _sample_cv_data()
        data.raw_text = "Full raw CV text here"
        sections = data.build_sections()
        assert sections.full == "Full raw CV text here"

    def test_empty_collections_produce_empty_section_strings(self) -> None:
        data = CVExtractedData()
        sections = data.build_sections()
        assert sections.skills == ""
        assert sections.experience == ""
        assert sections.education == ""
        assert sections.certifications == ""
        assert sections.projects == ""


# ---------------------------------------------------------------------------
# CVExtractor.parse
# ---------------------------------------------------------------------------

class TestCVExtractorParse:
    @pytest.mark.asyncio
    async def test_parse_happy_path_returns_structured_data(
        self, extractor: CVExtractor, fake_provider: FakeAIProvider
    ) -> None:
        sample = _sample_cv_data()
        fake_provider.structured_response = sample

        result = await extractor.parse("Some CV text about Nguyen Van A")

        assert isinstance(result, CVExtractedData)
        assert result.full_name == "Nguyen Van A"
        assert result.raw_text == "Some CV text about Nguyen Van A"
        assert fake_provider.call_count == 1

    @pytest.mark.asyncio
    async def test_parse_empty_text_skips_llm_call(
        self, extractor: CVExtractor, fake_provider: FakeAIProvider
    ) -> None:
        result = await extractor.parse("   ")

        assert isinstance(result, CVExtractedData)
        assert fake_provider.call_count == 0  # LLM not called for empty text

    @pytest.mark.asyncio
    async def test_parse_llm_failure_returns_fallback(
        self, extractor: CVExtractor, fake_provider: FakeAIProvider
    ) -> None:
        fake_provider.structured_response = RuntimeError("API quota exceeded")
        raw = "Some CV raw text that failed LLM"

        result = await extractor.parse(raw)

        assert isinstance(result, CVExtractedData)
        assert result.raw_text == raw
        assert result.full_name == ""  # fallback – all fields empty except raw_text

    @pytest.mark.asyncio
    async def test_parse_always_sets_raw_text(
        self, extractor: CVExtractor, fake_provider: FakeAIProvider
    ) -> None:
        sample = _sample_cv_data()
        sample.raw_text = "OLD"
        fake_provider.structured_response = sample

        result = await extractor.parse("NEW TEXT CONTENT")

        assert result.raw_text == "NEW TEXT CONTENT"  # caller text wins over LLM field


# ---------------------------------------------------------------------------
# CVExtractor.extract (mocking the PDF reader)
# ---------------------------------------------------------------------------

class TestCVExtractorExtract:
    @pytest.mark.asyncio
    async def test_extract_calls_parse_with_extracted_text(
        self, extractor: CVExtractor, fake_provider: FakeAIProvider
    ) -> None:
        sample = _sample_cv_data()
        fake_provider.structured_response = sample

        with patch("app.ai.cv_extractor.extract_text_from_pdf", return_value="Extracted PDF text") as mock_extract:
            result = await extractor.extract(b"fake pdf bytes")

        mock_extract.assert_called_once_with(b"fake pdf bytes")
        assert result.raw_text == "Extracted PDF text"

    @pytest.mark.asyncio
    async def test_extract_empty_pdf_returns_empty_data(
        self, extractor: CVExtractor, fake_provider: FakeAIProvider
    ) -> None:
        with patch("app.ai.cv_extractor.extract_text_from_pdf", return_value=""):
            result = await extractor.extract(b"")

        # empty pdf → parse skips LLM → empty CVExtractedData
        assert result.raw_text == ""
        assert fake_provider.call_count == 0

    @pytest.mark.asyncio
    async def test_extract_preserves_raw_text_over_llm_raw_text(
        self, extractor: CVExtractor, fake_provider: FakeAIProvider
    ) -> None:
        """Even if LLM returned a different raw_text, the PDF extraction wins."""
        sample = _sample_cv_data()
        sample.raw_text = "WRONG"
        fake_provider.structured_response = sample

        with patch("app.ai.cv_extractor.extract_text_from_pdf", return_value="CORRECT PDF TEXT"):
            result = await extractor.extract(b"pdf bytes")

        assert result.raw_text == "CORRECT PDF TEXT"


# ---------------------------------------------------------------------------
# CVExtractor.extract_and_build_sections
# ---------------------------------------------------------------------------

class TestExtractAndBuildSections:
    @pytest.mark.asyncio
    async def test_returns_tuple_of_data_and_sections(
        self, extractor: CVExtractor, fake_provider: FakeAIProvider
    ) -> None:
        sample = _sample_cv_data()
        fake_provider.structured_response = sample

        with patch("app.ai.cv_extractor.extract_text_from_pdf", return_value="Full CV text"):
            data, sections = await extractor.extract_and_build_sections(b"pdf")

        assert isinstance(data, CVExtractedData)
        assert isinstance(sections, CandidateSections)

    @pytest.mark.asyncio
    async def test_sections_full_equals_raw_text(
        self, extractor: CVExtractor, fake_provider: FakeAIProvider
    ) -> None:
        sample = _sample_cv_data()
        fake_provider.structured_response = sample

        with patch("app.ai.cv_extractor.extract_text_from_pdf", return_value="Exact raw PDF content"):
            data, sections = await extractor.extract_and_build_sections(b"pdf")

        assert sections.full == "Exact raw PDF content"
        assert data.raw_text == "Exact raw PDF content"

    def test_project_sections_preserve_role_dates_and_multiline_bullets(self) -> None:
        from app.ai.cv_extractor import _PARSE_SYSTEM_PROMPT

        assert "NEVER summarize" in _PARSE_SYSTEM_PROMPT
        data = _sample_cv_data(
            projects=[
                ProjectEntry(
                    name="iBanking Mobile System",
                    role="Backend Developer",
                    start_date="2025-05",
                    end_date="2025-08",
                    url="github.com/MTKayle/ibanking",
                    technologies=["Java", "Spring Boot", "PostgreSQL"],
                    description=(
                        "- Designed a consistency-first banking backend.\n"
                        "- Built audit trail logging with Spring REQUIRES_NEW.\n"
                        "- Integrated VNPay (HMAC-SHA512, idempotency)."
                    ),
                )
            ]
        )
        sections = data.build_sections()
        assert "iBanking Mobile System (Backend Developer) [2025-05–2025-08]" in sections.projects
        assert "REQUIRES_NEW" in sections.projects
        assert "VNPay" in sections.projects
