"""Unit tests for JDExtractor (P3-4)."""

from __future__ import annotations

from collections.abc import Mapping

import pytest

from app.ai.jd_extractor import (
    JDExtractedData,
    JDExtractor,
    SalaryInfo,
    SkillRequirement,
)
from app.ai.embedding_service import JobSections
from app.integrations.providers import AIProvider


# ---------------------------------------------------------------------------
# Fake provider
# ---------------------------------------------------------------------------


class FakeAIProvider(AIProvider):
    """Returns pre-configured responses or raises."""

    def __init__(self) -> None:
        self.structured_response: JDExtractedData | Exception | None = None
        self.call_count = 0

    async def generate(self, prompt: str, *, metadata: Mapping | None = None) -> str:
        return ""

    async def generate_structured(
        self, prompt: str, schema: type, *, metadata: Mapping | None = None
    ) -> object:
        self.call_count += 1
        if isinstance(self.structured_response, Exception):
            raise self.structured_response
        if self.structured_response is not None:
            return self.structured_response
        return schema()

    async def generate_embedding(
        self, text: str, *, task_type: str | None = None
    ) -> list[float]:
        return [0.0] * 768


def _sample_jd(**overrides: object) -> JDExtractedData:
    """Build a realistic JDExtractedData for testing."""
    data = JDExtractedData(
        job_title="Senior Backend Engineer",
        company_name="Tech Corp Vietnam",
        company_description="A fast-growing fintech startup.",
        location="Ho Chi Minh City, Vietnam",
        job_type="full-time",
        job_level="senior",
        role_summary="We are looking for a Senior Backend Engineer to own our microservices platform.",
        responsibilities=(
            "Design and implement scalable REST APIs.\n"
            "Lead code reviews and mentor junior engineers.\n"
            "Collaborate with product and DevOps teams."
        ),
        required_qualifications=(
            "5+ years of professional backend engineering experience.\n"
            "Bachelor's degree in Computer Science or equivalent."
        ),
        preferred_qualifications="Experience with event-driven architectures preferred.",
        benefits="Competitive salary, 15 days PTO, health insurance.",
        required_skills=[
            SkillRequirement(
                skill_name="Python", is_required=True, minimum_years=3.0, proficiency_level="advanced"
            ),
            SkillRequirement(
                skill_name="PostgreSQL", is_required=True, minimum_years=2.0
            ),
            SkillRequirement(
                skill_name="Docker", is_required=True, minimum_years=1.0
            ),
        ],
        preferred_skills=[
            SkillRequirement(
                skill_name="Kafka", is_required=False, minimum_years=0.0
            ),
            SkillRequirement(
                skill_name="Kubernetes", is_required=False, minimum_years=0.0
            ),
        ],
        all_skills_flat=["Python", "PostgreSQL", "Docker", "Kafka", "Kubernetes"],
        technologies=["FastAPI", "PostgreSQL", "Docker", "Kafka"],
        min_experience_years=5.0,
        education_level="bachelor",
        salary=SalaryInfo(
            min_salary=2000.0, max_salary=4000.0, currency="USD", period="monthly"
        ),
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
def extractor(fake_provider: FakeAIProvider) -> JDExtractor:
    return JDExtractor(provider=fake_provider)


# ---------------------------------------------------------------------------
# JDExtractedData schema tests
# ---------------------------------------------------------------------------


class TestJDExtractedDataSchema:
    def test_default_instantiation_is_valid(self) -> None:
        data = JDExtractedData()
        assert data.job_title == ""
        assert data.required_skills == []
        assert data.min_experience_years == 0.0
        assert isinstance(data.salary, SalaryInfo)

    def test_skill_requirement_defaults(self) -> None:
        s = SkillRequirement()
        assert s.skill_name == ""
        assert s.is_required is True
        assert s.minimum_years == 0.0

    def test_salary_info_defaults(self) -> None:
        s = SalaryInfo()
        assert s.min_salary == 0.0
        assert s.currency == ""


# ---------------------------------------------------------------------------
# JDExtractedData.build_sections
# ---------------------------------------------------------------------------


class TestBuildSections:
    def test_returns_job_sections(self) -> None:
        data = _sample_jd()
        sections = data.build_sections()
        assert isinstance(sections, JobSections)

    def test_title_contains_job_title(self) -> None:
        data = _sample_jd()
        sections = data.build_sections()
        assert "Senior Backend Engineer" in sections.title

    def test_title_contains_level_and_type(self) -> None:
        data = _sample_jd()
        sections = data.build_sections()
        assert "senior" in sections.title
        assert "full-time" in sections.title

    def test_summary_contains_company_and_role(self) -> None:
        data = _sample_jd()
        sections = data.build_sections()
        assert "fintech" in sections.summary.lower()
        assert "microservices" in sections.summary.lower()

    def test_responsibilities_preserved(self) -> None:
        data = _sample_jd()
        sections = data.build_sections()
        assert "REST APIs" in sections.responsibilities
        assert "code reviews" in sections.responsibilities

    def test_requirements_contains_required_skills(self) -> None:
        data = _sample_jd()
        sections = data.build_sections()
        assert "Python" in sections.requirements
        assert "PostgreSQL" in sections.requirements

    def test_requirements_contains_experience_years(self) -> None:
        data = _sample_jd()
        sections = data.build_sections()
        assert "5.0" in sections.requirements or "5" in sections.requirements

    def test_requirements_contains_education_level(self) -> None:
        data = _sample_jd()
        sections = data.build_sections()
        assert "bachelor" in sections.requirements.lower()

    def test_preferred_contains_preferred_skills(self) -> None:
        data = _sample_jd()
        sections = data.build_sections()
        assert "Kafka" in sections.preferred

    def test_benefits_preserved(self) -> None:
        data = _sample_jd()
        sections = data.build_sections()
        assert "health insurance" in sections.benefits

    def test_full_maps_to_raw_text(self) -> None:
        data = _sample_jd()
        data.raw_text = "Full raw JD text"
        sections = data.build_sections()
        assert sections.full == "Full raw JD text"

    def test_empty_skills_omit_skills_line(self) -> None:
        data = JDExtractedData(
            job_title="Dev",
            required_qualifications="5+ years experience",
        )
        sections = data.build_sections()
        assert "Required skills:" not in sections.requirements

    def test_empty_jd_produces_empty_sections(self) -> None:
        data = JDExtractedData()
        sections = data.build_sections()
        assert sections.title == ""
        assert sections.summary == ""
        assert sections.responsibilities == ""
        assert sections.requirements == ""
        assert sections.preferred == ""
        assert sections.benefits == ""
        assert sections.full == ""


# ---------------------------------------------------------------------------
# JDExtractor.parse
# ---------------------------------------------------------------------------


class TestJDExtractorParse:
    @pytest.mark.asyncio
    async def test_parse_happy_path(
        self, extractor: JDExtractor, fake_provider: FakeAIProvider
    ) -> None:
        sample = _sample_jd()
        fake_provider.structured_response = sample

        result = await extractor.parse("Senior Backend Engineer at Tech Corp")

        assert isinstance(result, JDExtractedData)
        assert result.job_title == "Senior Backend Engineer"
        assert result.raw_text == "Senior Backend Engineer at Tech Corp"
        assert fake_provider.call_count == 1

    @pytest.mark.asyncio
    async def test_parse_empty_text_skips_llm(
        self, extractor: JDExtractor, fake_provider: FakeAIProvider
    ) -> None:
        result = await extractor.parse("  ")
        assert isinstance(result, JDExtractedData)
        assert fake_provider.call_count == 0

    @pytest.mark.asyncio
    async def test_parse_llm_failure_returns_fallback(
        self, extractor: JDExtractor, fake_provider: FakeAIProvider
    ) -> None:
        fake_provider.structured_response = RuntimeError("Quota exceeded")
        raw = "JD text that triggers LLM failure"

        result = await extractor.parse(raw)

        assert isinstance(result, JDExtractedData)
        assert result.raw_text == raw
        assert result.job_title == ""  # all fields default on fallback

    @pytest.mark.asyncio
    async def test_parse_always_overwrites_raw_text(
        self, extractor: JDExtractor, fake_provider: FakeAIProvider
    ) -> None:
        """raw_text from caller must override whatever the LLM returns."""
        sample = _sample_jd()
        sample.raw_text = "OLD"
        fake_provider.structured_response = sample

        result = await extractor.parse("AUTHORITATIVE RAW TEXT")

        assert result.raw_text == "AUTHORITATIVE RAW TEXT"


# ---------------------------------------------------------------------------
# JDExtractor.extract_and_build_sections
# ---------------------------------------------------------------------------


class TestExtractAndBuildSections:
    @pytest.mark.asyncio
    async def test_returns_data_and_sections_tuple(
        self, extractor: JDExtractor, fake_provider: FakeAIProvider
    ) -> None:
        fake_provider.structured_response = _sample_jd()

        data, sections = await extractor.extract_and_build_sections(
            "Looking for a Senior Backend Engineer"
        )

        assert isinstance(data, JDExtractedData)
        assert isinstance(sections, JobSections)

    @pytest.mark.asyncio
    async def test_sections_full_matches_raw_text(
        self, extractor: JDExtractor, fake_provider: FakeAIProvider
    ) -> None:
        fake_provider.structured_response = _sample_jd()

        data, sections = await extractor.extract_and_build_sections("Exact JD content here")

        assert sections.full == "Exact JD content here"
        assert data.raw_text == "Exact JD content here"

    @pytest.mark.asyncio
    async def test_sections_title_matches_job_title(
        self, extractor: JDExtractor, fake_provider: FakeAIProvider
    ) -> None:
        fake_provider.structured_response = _sample_jd()

        data, sections = await extractor.extract_and_build_sections("JD text")

        assert "Senior Backend Engineer" in sections.title
