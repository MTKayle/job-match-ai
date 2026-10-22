"""Unit tests for P4-3 Kafka application-events consumer and handler.

Tests:
1. handle_application_created:
   - Missing ID guards.
   - Already existing match score -> skips compute (idempotent / zero-waste).
   - Missing match score -> computes single-pair Fast Match and inserts into match_results.
   - Graceful error handling on DB/AI exceptions.
2. handle_application_status_changed:
   - Logs status transitions cleanly.
3. Consumer message routing:
   - Routes APPLICATION_CREATED and APPLICATION_STATUS_CHANGED.
   - Handles poison pills and unknown events with manual offset commit.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest

from app.ai.match_calculator import FastMatchResult, SectionScore
from app.kafka.application_event_handler import (
    handle_application_created,
    handle_application_status_changed,
)
from app.kafka.application_events_consumer import _handle_message


# ---------------------------------------------------------------------------
# Test handle_application_created
# ---------------------------------------------------------------------------


class TestHandleApplicationCreated:
    @pytest.mark.asyncio
    async def test_missing_ids_skips(self) -> None:
        """Missing candidate_id or job_id logs error and returns cleanly."""
        await handle_application_created({})
        await handle_application_created({"candidate_id": str(uuid4())})
        await handle_application_created({"job_id": str(uuid4())})

    @pytest.mark.asyncio
    async def test_skips_when_score_already_exists(self) -> None:
        """If match_results already has a score, computation is completely skipped."""
        cid = uuid4()
        jid = uuid4()
        payload = {
            "candidate_id": str(cid),
            "job_id": str(jid),
            "application_id": str(uuid4()),
        }

        mock_db = AsyncMock()
        mock_session_cm = AsyncMock()
        mock_session_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_session_cm.__aexit__ = AsyncMock(return_value=False)

        with (
            patch("app.kafka.application_event_handler.SessionLocal", return_value=mock_session_cm),
            patch(
                "app.kafka.application_event_handler._get_existing_match_result",
                new_callable=AsyncMock,
                return_value={"id": uuid4(), "overall_score": 0.82},
            ) as mock_get_existing,
            patch("app.kafka.application_event_handler.make_match_calculator") as mock_calc_maker,
        ):
            await handle_application_created(payload)

            mock_get_existing.assert_awaited_once_with(mock_db, candidate_id=cid, job_id=jid)
            mock_calc_maker.assert_not_called()
            mock_db.commit.assert_not_awaited()

    @pytest.mark.asyncio
    async def test_computes_and_stores_when_score_missing(self) -> None:
        """When no match score exists, computes Fast Match and inserts into match_results."""
        cid = uuid4()
        jid = uuid4()
        payload = {
            "candidate_id": str(cid),
            "job_id": str(jid),
            "application_id": str(uuid4()),
        }

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock()
        mock_db.commit = AsyncMock()

        mock_session_cm = AsyncMock()
        mock_session_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_session_cm.__aexit__ = AsyncMock(return_value=False)

        fast_result = FastMatchResult(
            candidate_id=cid,
            job_id=jid,
            overall_score=0.775,
            section_scores=[
                SectionScore("skills", "requirements", 0.85, 0.35),
                SectionScore("experience", "requirements", 0.70, 0.25),
                SectionScore("education", "requirements", 0.80, 0.10),
            ],
        )

        mock_calculator = AsyncMock()
        mock_calculator.fast_match = AsyncMock(return_value=fast_result)

        with (
            patch("app.kafka.application_event_handler.SessionLocal", return_value=mock_session_cm),
            patch(
                "app.kafka.application_event_handler._get_existing_match_result",
                new_callable=AsyncMock,
                return_value=None,
            ),
            patch("app.kafka.application_event_handler.GeminiAIProvider", return_value=MagicMock()),
            patch("app.kafka.application_event_handler.make_embedding_service", return_value=MagicMock()),
            patch(
                "app.kafka.application_event_handler.make_match_calculator",
                return_value=mock_calculator,
            ),
        ):
            await handle_application_created(payload)

            mock_calculator.fast_match.assert_awaited_once_with(cid, jid)
            mock_db.execute.assert_awaited_once()
            mock_db.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_fast_match_failure_rolls_back_safely(self) -> None:
        """If fast_match raises an exception, transaction is rolled back safely."""
        cid = uuid4()
        jid = uuid4()
        payload = {
            "candidate_id": str(cid),
            "job_id": str(jid),
            "application_id": str(uuid4()),
        }

        mock_db = AsyncMock()
        mock_db.rollback = AsyncMock()

        mock_session_cm = AsyncMock()
        mock_session_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_session_cm.__aexit__ = AsyncMock(return_value=False)

        with (
            patch("app.kafka.application_event_handler.SessionLocal", return_value=mock_session_cm),
            patch(
                "app.kafka.application_event_handler._get_existing_match_result",
                new_callable=AsyncMock,
                return_value=None,
            ),
            patch("app.kafka.application_event_handler.GeminiAIProvider", return_value=MagicMock()),
            patch("app.kafka.application_event_handler.make_embedding_service", return_value=MagicMock()),
            patch(
                "app.kafka.application_event_handler.make_match_calculator",
                side_effect=RuntimeError("pgvector connection lost"),
            ),
        ):
            await handle_application_created(payload)
            mock_db.rollback.assert_awaited_once()


# ---------------------------------------------------------------------------
# Test handle_application_status_changed
# ---------------------------------------------------------------------------


class TestHandleApplicationStatusChanged:
    @pytest.mark.asyncio
    async def test_logs_status_change(self) -> None:
        payload = {
            "application_id": str(uuid4()),
            "candidate_id": str(uuid4()),
            "job_id": str(uuid4()),
            "old_status": "APPLIED",
            "new_status": "SHORTLISTED",
        }
        # Should execute cleanly without errors or db interactions
        await handle_application_status_changed(payload)


# ---------------------------------------------------------------------------
# Test consumer message routing
# ---------------------------------------------------------------------------


class TestApplicationConsumerRouting:
    def _make_msg(self, event_type: str, app_id: str = "app-1") -> MagicMock:
        msg = MagicMock()
        msg.value = {"event_type": event_type, "application_id": app_id}
        msg.partition = 0
        msg.offset = 5
        return msg

    @pytest.mark.asyncio
    async def test_routes_application_created(self) -> None:
        consumer = AsyncMock()
        msg = self._make_msg("APPLICATION_CREATED")

        with patch(
            "app.kafka.application_events_consumer.handle_application_created",
            new_callable=AsyncMock,
        ) as mock_handler:
            await _handle_message(consumer, msg)
            mock_handler.assert_awaited_once_with(msg.value)

        consumer.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_routes_application_status_changed(self) -> None:
        consumer = AsyncMock()
        msg = self._make_msg("APPLICATION_STATUS_CHANGED")

        with patch(
            "app.kafka.application_events_consumer.handle_application_status_changed",
            new_callable=AsyncMock,
        ) as mock_handler:
            await _handle_message(consumer, msg)
            mock_handler.assert_awaited_once_with(msg.value)

        consumer.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_unknown_event_commits_and_skips(self) -> None:
        consumer = AsyncMock()
        msg = self._make_msg("UNKNOWN_APP_EVENT")

        await _handle_message(consumer, msg)
        consumer.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_handler_error_commits_anyway(self) -> None:
        consumer = AsyncMock()
        msg = self._make_msg("APPLICATION_CREATED")

        with patch(
            "app.kafka.application_events_consumer.handle_application_created",
            new_callable=AsyncMock,
            side_effect=ValueError("bad payload"),
        ):
            await _handle_message(consumer, msg)

        consumer.commit.assert_awaited_once()
