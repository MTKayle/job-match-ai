"""Unit tests for EmbeddingService (P3-3).

All DB interactions are mocked via AsyncMock so no real database is required.
The GeminiAIProvider is replaced by a simple fake that returns deterministic vectors.
"""

from __future__ import annotations

import asyncio
from collections.abc import Mapping
from unittest.mock import AsyncMock, MagicMock, call, patch
from uuid import UUID, uuid4

import pytest

from app.ai.embedding_service import (
    CANDIDATE_SECTIONS,
    JOB_SECTIONS,
    CandidateSections,
    EmbeddingResult,
    EmbeddingService,
    JobSections,
    make_embedding_service,
)
from app.integrations.providers import AIProvider


# ---------------------------------------------------------------------------
# Fake provider
# ---------------------------------------------------------------------------

class FakeAIProvider(AIProvider):
    """Deterministic fake – returns a vector whose first element encodes section index."""

    def __init__(self) -> None:
        self.embedding_model = "fake-embed-001"
        self.calls: list[str] = []
        self._fail_sections: set[str] = set()

    def set_fail_sections(self, *sections: str) -> None:
        self._fail_sections = set(sections)

    async def generate(self, prompt: str, *, metadata: Mapping | None = None) -> str:
        return ""

    async def generate_structured(self, prompt: str, schema: type, *, metadata: Mapping | None = None) -> object:
        return schema.model_construct()

    async def generate_embedding(self, text: str, *, task_type: str | None = None) -> list[float]:
        self.calls.append(text)
        # Simulate failure for specific section texts
        if any(section in text for section in self._fail_sections):
            raise RuntimeError(f"Simulated embedding failure for: {text[:30]}")
        # Return deterministic vector seeded by text length
        seed = len(text) % 256
        vec = [float(seed)] + [0.0] * 767
        return vec


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture
def fake_provider() -> FakeAIProvider:
    return FakeAIProvider()


@pytest.fixture
def mock_db() -> AsyncMock:
    db = AsyncMock()
    # execute() is awaited, so its return_value must be a plain MagicMock
    # so that the chained .scalars().all() calls work synchronously.
    execute_result = MagicMock()
    execute_result.scalars.return_value.all.return_value = []
    db.execute.return_value = execute_result
    # add_all is synchronous on AsyncSession – make it a plain MagicMock
    db.add_all = MagicMock()
    return db


@pytest.fixture
def svc(fake_provider: FakeAIProvider, mock_db: AsyncMock) -> EmbeddingService:
    return EmbeddingService(provider=fake_provider, db=mock_db)


# ---------------------------------------------------------------------------
# CandidateSections tests
# ---------------------------------------------------------------------------

class TestCandidateSections:
    def test_to_dict_returns_all_keys(self) -> None:
        cs = CandidateSections(skills="Python", experience="5 years")
        d = cs.to_dict()
        assert set(d.keys()) == set(CANDIDATE_SECTIONS)

    def test_empty_fields_are_empty_strings(self) -> None:
        cs = CandidateSections()
        assert all(v == "" for v in cs.to_dict().values())


class TestJobSections:
    def test_to_dict_returns_all_keys(self) -> None:
        js = JobSections(title="Engineer", requirements="5y exp")
        d = js.to_dict()
        assert set(d.keys()) == set(JOB_SECTIONS)


# ---------------------------------------------------------------------------
# embed_candidate tests
# ---------------------------------------------------------------------------

class TestEmbedCandidate:
    @pytest.mark.asyncio
    async def test_happy_path_processes_all_non_empty_sections(
        self, svc: EmbeddingService, mock_db: AsyncMock, fake_provider: FakeAIProvider
    ) -> None:
        cid = uuid4()
        sections = CandidateSections(
            summary="Experienced developer",
            skills="Python, SQL",
            full="Full CV text",
        )
        result = await svc.embed_candidate(cid, sections)

        assert isinstance(result, EmbeddingResult)
        assert result.entity_id == cid
        assert result.entity_type == "candidate"
        assert set(result.sections_processed) == {"summary", "skills", "full"}
        assert "experience" in result.sections_skipped
        assert result.model_name == "fake-embed-001"
        # 3 embeddings generated (one per non-empty section)
        assert len(fake_provider.calls) == 3
        # Rows added to session
        mock_db.add_all.assert_called_once()
        mock_db.flush.assert_called_once()

    @pytest.mark.asyncio
    async def test_replace_true_deletes_existing_rows(
        self, svc: EmbeddingService, mock_db: AsyncMock
    ) -> None:
        cid = uuid4()
        sections = CandidateSections(skills="Go")
        await svc.embed_candidate(cid, sections, replace=True)
        # delete statement should have been executed
        mock_db.execute.assert_called()

    @pytest.mark.asyncio
    async def test_replace_false_skips_delete(
        self, svc: EmbeddingService, mock_db: AsyncMock
    ) -> None:
        cid = uuid4()
        sections = CandidateSections(skills="Go")
        # reset call count before calling
        mock_db.execute.reset_mock()
        await svc.embed_candidate(cid, sections, replace=False)
        # No DELETE executed when replace=False
        mock_db.execute.assert_not_called()

    @pytest.mark.asyncio
    async def test_all_empty_sections_returns_early(
        self, svc: EmbeddingService, mock_db: AsyncMock, fake_provider: FakeAIProvider
    ) -> None:
        cid = uuid4()
        result = await svc.embed_candidate(cid, CandidateSections())
        assert result.sections_processed == []
        assert len(fake_provider.calls) == 0
        mock_db.add_all.assert_not_called()

    @pytest.mark.asyncio
    async def test_failed_section_is_skipped_not_raised(
        self, svc: EmbeddingService, fake_provider: FakeAIProvider
    ) -> None:
        fake_provider.set_fail_sections("Python")
        cid = uuid4()
        sections = CandidateSections(skills="Python", full="Full CV text here")
        # Should not raise; "skills" silently skipped
        result = await svc.embed_candidate(cid, sections)
        assert "full" in result.sections_processed
        assert "skills" not in result.sections_processed


# ---------------------------------------------------------------------------
# embed_job tests
# ---------------------------------------------------------------------------

class TestEmbedJob:
    @pytest.mark.asyncio
    async def test_happy_path_processes_all_non_empty_sections(
        self, svc: EmbeddingService, mock_db: AsyncMock, fake_provider: FakeAIProvider
    ) -> None:
        jid = uuid4()
        sections = JobSections(
            title="Senior Engineer",
            requirements="5+ years Python",
            full="Full JD text here",
        )
        result = await svc.embed_job(jid, sections)

        assert result.entity_type == "job"
        assert set(result.sections_processed) == {"title", "requirements", "full"}
        assert len(fake_provider.calls) == 3
        mock_db.add_all.assert_called_once()

    @pytest.mark.asyncio
    async def test_all_empty_sections_returns_early(
        self, svc: EmbeddingService, mock_db: AsyncMock
    ) -> None:
        jid = uuid4()
        result = await svc.embed_job(jid, JobSections())
        assert result.sections_processed == []


# ---------------------------------------------------------------------------
# get_candidate_embeddings / get_job_embeddings
# ---------------------------------------------------------------------------

class TestGetEmbeddings:
    @pytest.mark.asyncio
    async def test_get_candidate_embeddings_calls_db(
        self, svc: EmbeddingService, mock_db: AsyncMock
    ) -> None:
        cid = uuid4()
        result = await svc.get_candidate_embeddings(cid)
        mock_db.execute.assert_called_once()
        assert isinstance(result, dict)

    @pytest.mark.asyncio
    async def test_get_job_embeddings_with_section_filter(
        self, svc: EmbeddingService, mock_db: AsyncMock
    ) -> None:
        jid = uuid4()
        result = await svc.get_job_embeddings(jid, sections=["requirements", "full"])
        mock_db.execute.assert_called_once()
        assert isinstance(result, dict)


# ---------------------------------------------------------------------------
# make_embedding_service factory
# ---------------------------------------------------------------------------

class TestFactory:
    def test_make_embedding_service_returns_instance(self) -> None:
        provider = FakeAIProvider()
        db = AsyncMock()
        svc = make_embedding_service(provider=provider, db=db)
        assert isinstance(svc, EmbeddingService)
