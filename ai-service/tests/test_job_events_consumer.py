"""Tests for the P4-2 Kafka job-events handler and consumer wiring.

These are unit tests that mock Kafka and the DB session so no live broker or
database is required.  The tests verify:

1. ``_build_raw_jd_text`` correctly assembles text from payload fields.
2. ``handle_job_published`` and ``handle_job_updated`` short-circuit on missing
   ``job_id`` without raising.
3. ``handle_job_published`` calls JDExtractor, EmbeddingService, and the
   recommendation-refresh SQL when all dependencies succeed.
4. The consumer's ``_handle_message`` helper routes event types correctly.
"""

from __future__ import annotations

import asyncio
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.kafka.job_event_handler import (
    _build_raw_jd_text,
    handle_job_published,
    handle_job_updated,
)
from app.kafka.job_events_consumer import _handle_message


# ---------------------------------------------------------------------------
# _build_raw_jd_text
# ---------------------------------------------------------------------------


class TestBuildRawJdText:
    def test_full_payload_produces_all_sections(self) -> None:
        payload = {
            "title": "Senior Python Engineer",
            "location": "Ho Chi Minh City",
            "min_experience_years": 3,
            "description": "Build scalable microservices.",
            "required_skills": ["Python", "Kafka", "PostgreSQL"],
        }
        text = _build_raw_jd_text(payload)
        assert "Senior Python Engineer" in text
        assert "Ho Chi Minh City" in text
        assert "3 year(s)" in text
        assert "Build scalable microservices." in text
        assert "Python, Kafka, PostgreSQL" in text

    def test_empty_payload_returns_empty_string(self) -> None:
        text = _build_raw_jd_text({})
        assert text == ""

    def test_camel_case_aliases_are_resolved(self) -> None:
        payload = {
            "minExperienceYears": 5,
            "requiredSkills": ["Java", "Spring"],
        }
        text = _build_raw_jd_text(payload)
        assert "5 year(s)" in text
        assert "Java, Spring" in text

    def test_missing_optional_fields_are_skipped(self) -> None:
        payload = {"title": "Data Scientist"}
        text = _build_raw_jd_text(payload)
        assert "Data Scientist" in text
        assert "Location" not in text
        assert "Required Skills" not in text


# ---------------------------------------------------------------------------
# handle_job_published / handle_job_updated – missing job_id guard
# ---------------------------------------------------------------------------


class TestHandlerMissingJobId:
    @pytest.mark.asyncio
    async def test_published_skips_when_job_id_missing(self) -> None:
        """Should log an error and return without raising."""
        await handle_job_published({})

    @pytest.mark.asyncio
    async def test_updated_skips_when_job_id_missing(self) -> None:
        await handle_job_updated({})

    @pytest.mark.asyncio
    async def test_published_skips_when_payload_is_empty(self) -> None:
        await handle_job_published({"event_type": "JOB_PUBLISHED"})


# ---------------------------------------------------------------------------
# handle_job_published – happy path (mocked DB + AI)
# ---------------------------------------------------------------------------


class TestHandleJobPublishedHappyPath:
    """Mock out SessionLocal, JDExtractor, EmbeddingService, and the SQL calls."""

    @pytest.mark.asyncio
    async def test_full_pipeline_is_called(self) -> None:
        job_id = "11111111-1111-1111-1111-111111111111"
        payload = {
            "job_id": job_id,
            "event_type": "JOB_PUBLISHED",
            "title": "Backend Engineer",
            "description": "Great role.",
            "required_skills": ["Python"],
        }

        mock_sections = MagicMock()
        mock_jd_data = MagicMock()
        mock_jd_data.job_title = "Backend Engineer"

        mock_embed_result = MagicMock()
        mock_embed_result.sections_processed = ["title", "full"]

        # Async context manager for SessionLocal()
        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(fetchone=MagicMock(return_value=None)))
        mock_db.commit = AsyncMock()
        mock_db.rollback = AsyncMock()

        mock_session_cm = AsyncMock()
        mock_session_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_session_cm.__aexit__ = AsyncMock(return_value=False)

        mock_extractor = AsyncMock()
        mock_extractor.extract_and_build_sections = AsyncMock(
            return_value=(mock_jd_data, mock_sections)
        )

        mock_embedding_svc = AsyncMock()
        mock_embedding_svc.embed_job = AsyncMock(return_value=mock_embed_result)

        with (
            patch("app.kafka.job_event_handler.SessionLocal", return_value=mock_session_cm),
            patch("app.kafka.job_event_handler.GeminiAIProvider", return_value=MagicMock()),
            patch("app.kafka.job_event_handler.JDExtractor", return_value=mock_extractor),
            patch(
                "app.kafka.job_event_handler.EmbeddingService", return_value=mock_embedding_svc
            ),
        ):
            await handle_job_published(payload)

        mock_extractor.extract_and_build_sections.assert_awaited_once()
        mock_embedding_svc.embed_job.assert_awaited_once()


# ---------------------------------------------------------------------------
# _handle_message routing
# ---------------------------------------------------------------------------


class TestConsumerMessageRouting:
    def _make_msg(self, event_type: str, job_id: str = "aaa") -> MagicMock:
        msg = MagicMock()
        msg.value = {"event_type": event_type, "job_id": job_id}
        msg.partition = 0
        msg.offset = 42
        return msg

    @pytest.mark.asyncio
    async def test_routes_job_published(self) -> None:
        consumer = AsyncMock()
        msg = self._make_msg("JOB_PUBLISHED", "11111111-1111-1111-1111-111111111111")

        with patch(
            "app.kafka.job_events_consumer.handle_job_published", new_callable=AsyncMock
        ) as mock_handler:
            await _handle_message(consumer, msg)
            mock_handler.assert_awaited_once_with(msg.value)

        consumer.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_routes_job_updated(self) -> None:
        consumer = AsyncMock()
        msg = self._make_msg("JOB_UPDATED", "22222222-2222-2222-2222-222222222222")

        with patch(
            "app.kafka.job_events_consumer.handle_job_updated", new_callable=AsyncMock
        ) as mock_handler:
            await _handle_message(consumer, msg)
            mock_handler.assert_awaited_once_with(msg.value)

        consumer.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_unknown_event_type_commits_and_skips(self) -> None:
        consumer = AsyncMock()
        msg = self._make_msg("SOME_FUTURE_EVENT")

        # Should not raise, should commit
        await _handle_message(consumer, msg)
        consumer.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_handler_error_commits_anyway(self) -> None:
        """Poison-pill: handler raises, consumer still commits to advance offset."""
        consumer = AsyncMock()
        msg = self._make_msg("JOB_PUBLISHED", "33333333-3333-3333-3333-333333333333")

        with patch(
            "app.kafka.job_events_consumer.handle_job_published",
            new_callable=AsyncMock,
            side_effect=RuntimeError("boom"),
        ):
            await _handle_message(consumer, msg)

        consumer.commit.assert_awaited_once()
