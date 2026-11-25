"""Unit tests for P4-3 Kafka application-events consumer and handler.

Tests:
1. handle_application_created:
   - Missing ID guards.
   - Computes single-pair Fast Match using CV snapshot and inserts into application_matches.
   - Graceful error handling on DB/AI exceptions.
2. handle_application_cv_updated:
   - Recomputes Fast Match for new CV and updates application_matches.
   - Invalidates stale Deep Match screening cache.
3. handle_application_status_changed:
   - When entering REVIEWING or other locked stages, sets is_locked = TRUE on applications.
4. Consumer message routing:
   - Routes APPLICATION_CREATED, APPLICATION_CV_UPDATED, and APPLICATION_STATUS_CHANGED.
   - Handles poison pills and unknown events with manual offset commit.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest

from app.ai.match_calculator import FastMatchResult, SectionScore
from app.kafka.application_event_handler import (
    handle_application_created,
    handle_application_cv_updated,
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
    async def test_computes_and_stores_application_matches(self) -> None:
        """Computes Fast Match using CV snapshot and inserts into application_matches."""
        cid = uuid4()
        jid = uuid4()
        app_id = uuid4()
        cv_id = uuid4()
        payload = {
            "application_id": str(app_id),
            "candidate_id": str(cid),
            "job_id": str(jid),
            "cv_id": str(cv_id),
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
        mock_calculator.fast_match_cv = AsyncMock(return_value=fast_result)

        with (
            patch("app.kafka.application_event_handler.SessionLocal", return_value=mock_session_cm),
            patch("app.kafka.application_event_handler.GeminiAIProvider", return_value=MagicMock()),
            patch("app.kafka.application_event_handler.make_embedding_service", return_value=MagicMock()),
            patch(
                "app.kafka.application_event_handler.make_match_calculator",
                return_value=mock_calculator,
            ),
        ):
            await handle_application_created(payload)

            mock_calculator.fast_match_cv.assert_awaited_once_with(
                cv_id=cv_id, job_id=jid, candidate_id=cid
            )
            assert mock_db.execute.call_count >= 1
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
# Test handle_application_cv_updated
# ---------------------------------------------------------------------------


class TestHandleApplicationCvUpdated:
    @pytest.mark.asyncio
    async def test_missing_fields_skips(self) -> None:
        await handle_application_cv_updated({})
        await handle_application_cv_updated({"application_id": str(uuid4())})

    @pytest.mark.asyncio
    async def test_recomputes_and_invalidates_stale_screening(self) -> None:
        app_id = uuid4()
        cid = uuid4()
        jid = uuid4()
        new_cv_id = uuid4()
        payload = {
            "application_id": str(app_id),
            "candidate_id": str(cid),
            "job_id": str(jid),
            "cv_id": str(new_cv_id),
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
            overall_score=0.88,
            section_scores=[
                SectionScore("skills", "requirements", 0.90, 0.35),
            ],
        )

        mock_calculator = AsyncMock()
        mock_calculator.fast_match_cv = AsyncMock(return_value=fast_result)

        with (
            patch("app.kafka.application_event_handler.SessionLocal", return_value=mock_session_cm),
            patch("app.kafka.application_event_handler.GeminiAIProvider", return_value=MagicMock()),
            patch("app.kafka.application_event_handler.make_embedding_service", return_value=MagicMock()),
            patch(
                "app.kafka.application_event_handler.make_match_calculator",
                return_value=mock_calculator,
            ),
        ):
            await handle_application_cv_updated(payload)

            mock_calculator.fast_match_cv.assert_awaited_once_with(
                cv_id=new_cv_id, job_id=jid, candidate_id=cid
            )
            # Checked update to application_matches and delete from recruiter_application_screenings
            assert mock_db.execute.call_count >= 2
            mock_db.commit.assert_awaited_once()


# ---------------------------------------------------------------------------
# Test handle_application_status_changed
# ---------------------------------------------------------------------------


class TestHandleApplicationStatusChanged:
    @pytest.mark.asyncio
    async def test_screening_status_locks_application(self) -> None:
        app_id = uuid4()
        payload = {
            "application_id": str(app_id),
            "old_status": "APPLIED",
            "new_status": "SCREENING",
        }

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock()
        mock_db.commit = AsyncMock()

        mock_session_cm = AsyncMock()
        mock_session_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_session_cm.__aexit__ = AsyncMock(return_value=False)

        with patch("app.kafka.application_event_handler.SessionLocal", return_value=mock_session_cm):
            await handle_application_status_changed(payload)

            mock_db.execute.assert_awaited_once()
            mock_db.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_reviewing_status_locks_application(self) -> None:
        app_id = uuid4()
        payload = {
            "application_id": str(app_id),
            "old_status": "APPLIED",
            "new_status": "REVIEWING",
        }

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock()
        mock_db.commit = AsyncMock()

        mock_session_cm = AsyncMock()
        mock_session_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_session_cm.__aexit__ = AsyncMock(return_value=False)

        with patch("app.kafka.application_event_handler.SessionLocal", return_value=mock_session_cm):
            await handle_application_status_changed(payload)

            mock_db.execute.assert_awaited_once()
            mock_db.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_non_locking_status_skips_db_update(self) -> None:
        payload = {
            "application_id": str(uuid4()),
            "old_status": "NONE",
            "new_status": "APPLIED",
        }
        mock_db = AsyncMock()
        mock_session_cm = AsyncMock()
        mock_session_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_session_cm.__aexit__ = AsyncMock(return_value=False)

        with patch("app.kafka.application_event_handler.SessionLocal", return_value=mock_session_cm):
            await handle_application_status_changed(payload)
            mock_db.execute.assert_not_called()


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
    async def test_routes_application_cv_updated(self) -> None:
        consumer = AsyncMock()
        msg = self._make_msg("APPLICATION_CV_UPDATED")

        with patch(
            "app.kafka.application_events_consumer.handle_application_cv_updated",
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
