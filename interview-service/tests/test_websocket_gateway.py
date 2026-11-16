"""Tests for WebSocket Gateway (Phase 3) – interview_ws endpoint.

All tests use in-memory SQLite (no real DB, no real Gemini connection).
Gemini Live is fully mocked via unittest.mock.patch.
"""

from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

import app.db.models  # noqa: F401 – ensures models are registered with Base
from app.db.base import Base
from app.db.models import InterviewSession
from app.db.session import get_db_session
from app.main import app


# ---------------------------------------------------------------------------
# Test database helpers
# ---------------------------------------------------------------------------

async def _make_engine():
    engine = create_async_engine(
        "sqlite+aiosqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        echo=False,
    )
    async with engine.begin() as conn:
        await conn.execute(text("PRAGMA foreign_keys = ON;"))
        await conn.run_sync(Base.metadata.create_all)
    return engine


def _session_factory(engine):
    return async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


async def _override_db(factory):
    async with factory() as session:
        yield session


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture
def ws_client_and_db():
    """Provides a TestClient whose DB is overridden with in-memory SQLite."""
    engine = asyncio.run(_make_engine())
    factory = _session_factory(engine)

    async def _override():
        async with factory() as session:
            yield session

    app.dependency_overrides[get_db_session] = _override
    with patch('app.db.session.SessionLocal', factory), patch('app.ai.turn_manager.SessionLocal', factory), patch('app.ai.evaluator.SessionLocal', factory):
        with TestClient(app, raise_server_exceptions=False) as client:
            yield client, factory
    app.dependency_overrides.clear()
    asyncio.run(engine.dispose())


def _make_session_row(
    factory,
    *,
    status: str = "PENDING",
    token: str = "valid-token-abc123",
    expires_delta: timedelta = timedelta(hours=1),
    cv_id: uuid.UUID | None = None,
) -> InterviewSession:
    """Insert and return a test InterviewSession in the in-memory DB."""

    async def _create():
        async with factory() as db:
            sess = InterviewSession(
                id=uuid.uuid4(),
                candidate_id=uuid.uuid4(),
                job_id=uuid.uuid4(),
                cv_id=cv_id,
                interview_type="PRACTICE",
                status=status,
                current_state="INTRODUCTION",
                turns_in_state=0,
                followups_in_state=0,
                session_token=token,
                token_expires_at=datetime.now(UTC) + expires_delta,
                snapshot_data={"job": {"title": "Backend Engineer", "level": "MID_LEVEL"}, "candidate": {}},
                language="flexible",
                max_questions=5,
            )
            db.add(sess)
            await db.commit()
            await db.refresh(sess)
            return sess

    return asyncio.run(_create())


# ---------------------------------------------------------------------------
# Mock helpers
# ---------------------------------------------------------------------------

def _make_mock_gemini():
    """Return a fully mocked GeminiLiveSession context manager that yields nothing."""
    mock_live = MagicMock()
    mock_live.__aenter__ = AsyncMock(return_value=mock_live)
    mock_live.__aexit__ = AsyncMock(return_value=False)
    mock_live.send_audio = AsyncMock()
    mock_live.send_audio_stream_end = AsyncMock()
    mock_live.send_text = AsyncMock()
    mock_live.send_client_content = AsyncMock()
    mock_live.send_turn_complete = AsyncMock()

    async def _empty_receive():
        return
        yield  # make it an async generator

    mock_live.receive = _empty_receive
    return mock_live


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

class TestWebSocketAuth:
    def test_ws_invalid_session_id_format(self, ws_client_and_db):
        client, _ = ws_client_and_db
        with client.websocket_connect("/ws/interview/not-a-uuid?token=x") as ws:
            data = ws.receive_json()
            assert data["code"] == 404

    def test_ws_session_not_found(self, ws_client_and_db):
        client, _ = ws_client_and_db
        random_id = str(uuid.uuid4())
        with client.websocket_connect(f"/ws/interview/{random_id}?token=x") as ws:
            data = ws.receive_json()
            assert data["code"] == 404

    def test_ws_invalid_token_rejected(self, ws_client_and_db):
        client, factory = ws_client_and_db
        sess = _make_session_row(factory, token="correct-token")
        with client.websocket_connect(f"/ws/interview/{sess.id}?token=wrong-token") as ws:
            data = ws.receive_json()
            assert data["code"] == 401

    def test_ws_expired_token_rejected(self, ws_client_and_db):
        client, factory = ws_client_and_db
        sess = _make_session_row(factory, token="tok", expires_delta=timedelta(hours=-1))
        with client.websocket_connect(f"/ws/interview/{sess.id}?token=tok") as ws:
            data = ws.receive_json()
            assert data["code"] == 401

    def test_ws_completed_session_rejected(self, ws_client_and_db):
        client, factory = ws_client_and_db
        sess = _make_session_row(factory, status="COMPLETED")
        with client.websocket_connect(f"/ws/interview/{sess.id}?token=valid-token-abc123") as ws:
            data = ws.receive_json()
            assert data["code"] == 403

    def test_ws_failed_session_rejected(self, ws_client_and_db):
        client, factory = ws_client_and_db
        sess = _make_session_row(factory, status="FAILED")
        with client.websocket_connect(f"/ws/interview/{sess.id}?token=valid-token-abc123") as ws:
            data = ws.receive_json()
            assert data["code"] == 403


class TestWebSocketConnection:
    def test_ws_pending_session_marked_active_on_connect(self, ws_client_and_db):
        """A PENDING session should become ACTIVE once the WS connects."""
        client, factory = ws_client_and_db
        sess = _make_session_row(factory, status="PENDING")

        mock_live = _make_mock_gemini()
        with patch("app.api.ws.interview_ws.GeminiLiveSession", return_value=mock_live):
            with client.websocket_connect(f"/ws/interview/{sess.id}?token=valid-token-abc123") as ws:
                # Send disconnect immediately
                ws.send_json({"type": "DISCONNECT"})

        # Verify DB status updated
        async def _check():
            async with factory() as db:
                from sqlalchemy import select as _select
                result = await db.execute(
                    _select(InterviewSession).where(InterviewSession.id == sess.id)
                )
                updated = result.scalar_one_or_none()
                return updated

        updated = asyncio.run(_check())
        assert updated is not None
        assert updated.status == "ACTIVE"
        assert updated.started_at is not None

    def test_ws_active_session_connects_without_re_activating(self, ws_client_and_db):
        """Already ACTIVE session should connect successfully."""
        client, factory = ws_client_and_db
        sess = _make_session_row(factory, status="ACTIVE")

        mock_live = _make_mock_gemini()
        with patch("app.api.ws.interview_ws.GeminiLiveSession", return_value=mock_live):
            with client.websocket_connect(f"/ws/interview/{sess.id}?token=valid-token-abc123") as ws:
                ws.send_json({"type": "DISCONNECT"})
        # No assertion needed — just checking it does not reject


class TestWebSocketAudioForwarding:
    def test_ws_audio_chunk_forwarded_to_gemini(self, ws_client_and_db):
        """Binary audio frames must be forwarded to GeminiLiveSession.send_audio."""
        client, factory = ws_client_and_db
        sess = _make_session_row(factory, status="ACTIVE")

        mock_live = _make_mock_gemini()
        with patch("app.api.ws.interview_ws.GeminiLiveSession", return_value=mock_live):
            with client.websocket_connect(f"/ws/interview/{sess.id}?token=valid-token-abc123") as ws:
                ws.send_bytes(b"\x00\x01\x02\x03")  # fake PCM chunk
                ws.send_json({"type": "DISCONNECT"})

        mock_live.send_audio.assert_called()

    def test_ws_audio_stream_end_forwarded(self, ws_client_and_db):
        """AUDIO_STREAM_END control message must trigger send_audio_stream_end on Gemini."""
        client, factory = ws_client_and_db
        sess = _make_session_row(factory, status="ACTIVE")

        mock_live = _make_mock_gemini()
        with patch("app.api.ws.interview_ws.GeminiLiveSession", return_value=mock_live):
            with client.websocket_connect(f"/ws/interview/{sess.id}?token=valid-token-abc123") as ws:
                ws.send_json({"type": "AUDIO_STREAM_END"})
                ws.send_json({"type": "DISCONNECT"})

        mock_live.send_audio_stream_end.assert_called()

    def test_ws_plain_text_forwarded_to_gemini(self, ws_client_and_db):
        """Plain text typed directly in CLI (e.g. wscat) must be forwarded as text to Gemini."""
        client, factory = ws_client_and_db
        sess = _make_session_row(factory, status="ACTIVE")

        mock_live = _make_mock_gemini()
        with patch("app.api.ws.interview_ws.GeminiLiveSession", return_value=mock_live):
            with client.websocket_connect(f"/ws/interview/{sess.id}?token=valid-token-abc123") as ws:
                ws.send_text("Chào bạn, tôi có kinh nghiệm Spring Boot")
                ws.send_json({"type": "DISCONNECT"})

        # send_text called for kickoff AND for the candidate's plain text input
        calls = [c.args[0] for c in mock_live.send_text.call_args_list if c.args]
        assert any("Spring Boot" in arg for arg in calls)

    def test_ws_json_text_forwarded_to_gemini(self, ws_client_and_db):
        """JSON TEXT frame must be forwarded as text to Gemini."""
        client, factory = ws_client_and_db
        sess = _make_session_row(factory, status="ACTIVE")

        mock_live = _make_mock_gemini()
        with patch("app.api.ws.interview_ws.GeminiLiveSession", return_value=mock_live):
            with client.websocket_connect(f"/ws/interview/{sess.id}?token=valid-token-abc123") as ws:
                ws.send_json({"type": "TEXT", "text": "Tôi là ứng viên Backend"})
                ws.send_json({"type": "DISCONNECT"})

        calls = [c.args[0] for c in mock_live.send_text.call_args_list if c.args]
        assert any("Tôi là ứng viên Backend" in arg for arg in calls)

    def test_ws_gemini_audio_forwarded_as_binary(self, ws_client_and_db):
        """PCM audio from Gemini must be forwarded as binary frames to the client."""
        client, factory = ws_client_and_db
        sess = _make_session_row(factory, status="ACTIVE")

        fake_audio = b"\xff\xfe" * 100  # 200 bytes of fake 24kHz PCM

        mock_live = _make_mock_gemini()

        # Override receive to yield one audio event then stop
        async def _mock_receive():
            part = MagicMock()
            part.inline_data = MagicMock()
            part.inline_data.data = fake_audio
            model_turn = MagicMock()
            model_turn.parts = [part]
            content = MagicMock()
            content.model_turn = model_turn
            content.output_transcription = None
            content.input_transcription = None
            content.interrupted = False
            resp = MagicMock()
            resp.server_content = content
            yield resp

        mock_live.receive = _mock_receive

        received_audio = []
        with patch("app.api.ws.interview_ws.GeminiLiveSession", return_value=mock_live):
            with client.websocket_connect(f"/ws/interview/{sess.id}?token=valid-token-abc123") as ws:
                # Receive binary frame from server
                frame = ws.receive_bytes()
                received_audio.append(frame)
                ws.send_json({"type": "DISCONNECT"})

        assert len(received_audio) == 1
        assert received_audio[0] == fake_audio

    def test_ws_gemini_transcript_forwarded_as_json(self, ws_client_and_db):
        """AI_TRANSCRIPT JSON messages must be relayed from Gemini to the client."""
        client, factory = ws_client_and_db
        sess = _make_session_row(factory, status="ACTIVE")

        mock_live = _make_mock_gemini()

        async def _mock_receive():
            content = MagicMock()
            content.model_turn = None
            content.output_transcription = MagicMock()
            content.output_transcription.text = "Tell me about your microservices experience."
            content.input_transcription = None
            content.interrupted = False
            resp = MagicMock()
            resp.server_content = content
            yield resp

        mock_live.receive = _mock_receive

        with patch("app.api.ws.interview_ws.GeminiLiveSession", return_value=mock_live):
            with client.websocket_connect(f"/ws/interview/{sess.id}?token=valid-token-abc123") as ws:
                msg = ws.receive_json()
                assert msg["type"] == "AI_TRANSCRIPT"
                assert "microservices" in msg["text"]
                ws.send_json({"type": "DISCONNECT"})

    def test_ws_interrupt_signal_forwarded_to_client(self, ws_client_and_db):
        """Gemini interrupted=True must be forwarded as {"type": "INTERRUPT"} JSON."""
        client, factory = ws_client_and_db
        sess = _make_session_row(factory, status="ACTIVE")

        mock_live = _make_mock_gemini()

        async def _mock_receive():
            content = MagicMock()
            content.model_turn = None
            content.output_transcription = None
            content.input_transcription = None
            content.interrupted = True
            resp = MagicMock()
            resp.server_content = content
            yield resp

        mock_live.receive = _mock_receive

        with patch("app.api.ws.interview_ws.GeminiLiveSession", return_value=mock_live):
            with client.websocket_connect(f"/ws/interview/{sess.id}?token=valid-token-abc123") as ws:
                msg = ws.receive_json()
                assert msg["type"] == "INTERRUPT"
                ws.send_json({"type": "DISCONNECT"})

    def test_ws_candidate_transcript_forwarded(self, ws_client_and_db):
        """Input transcription from Gemini must become CANDIDATE_TRANSCRIPT JSON frame."""
        client, factory = ws_client_and_db
        sess = _make_session_row(factory, status="ACTIVE")

        mock_live = _make_mock_gemini()

        async def _mock_receive():
            content = MagicMock()
            content.model_turn = None
            content.output_transcription = None
            content.input_transcription = MagicMock()
            content.input_transcription.text = "I used Docker and Kubernetes in production."
            content.interrupted = False
            resp = MagicMock()
            resp.server_content = content
            yield resp

        mock_live.receive = _mock_receive

        with patch("app.api.ws.interview_ws.GeminiLiveSession", return_value=mock_live):
            with client.websocket_connect(f"/ws/interview/{sess.id}?token=valid-token-abc123") as ws:
                msg = ws.receive_json()
                assert msg["type"] == "CANDIDATE_TRANSCRIPT"
                assert "Docker" in msg["text"]
                ws.send_json({"type": "DISCONNECT"})


class TestWebSocketReconnect:
    def test_ws_reconnect_to_active_session_succeeds(self, ws_client_and_db):
        """Reconnecting to an already ACTIVE session should work without error."""
        client, factory = ws_client_and_db
        sess = _make_session_row(factory, status="ACTIVE")

        mock_live = _make_mock_gemini()
        with patch("app.api.ws.interview_ws.GeminiLiveSession", return_value=mock_live):
            # First connection
            with client.websocket_connect(f"/ws/interview/{sess.id}?token=valid-token-abc123") as ws:
                ws.send_json({"type": "DISCONNECT"})
            # Second connection (reconnect)
            with client.websocket_connect(f"/ws/interview/{sess.id}?token=valid-token-abc123") as ws:
                ws.send_json({"type": "DISCONNECT"})
        # No assertion — just ensure no crash on reconnect


class TestWebSocketCascadedProvider:
    def test_ws_cascaded_session_connection_and_audio_streaming(self, ws_client_and_db):
        """Verifies WebSocket gateway routes CASCADED provider sessions correctly."""
        client, factory = ws_client_and_db

        async def _create_cascaded():
            async with factory() as db:
                sess = InterviewSession(
                    id=uuid.uuid4(),
                    candidate_id=uuid.uuid4(),
                    job_id=uuid.uuid4(),
                    interview_type="PRACTICE",
                    status="ACTIVE",
                    current_state="INTRODUCTION",
                    turns_in_state=0,
                    followups_in_state=0,
                    session_token="cascaded-token-123",
                    token_expires_at=datetime.now(UTC) + timedelta(hours=1),
                    snapshot_data={"job": {"title": "Fullstack Dev"}},
                    voice_provider="CASCADED",
                    provider_config={"stt_model": "gemini-3.5-transcribe-live"},
                )
                db.add(sess)
                await db.commit()
                await db.refresh(sess)
                return sess

        sess = asyncio.run(_create_cascaded())
        mock_stt = AsyncMock()
        mock_stt.start_stream = AsyncMock()
        mock_stt.send_audio = AsyncMock()
        mock_stt.close = AsyncMock()
        mock_stt.signal_speech_started = AsyncMock()
        mock_stt.signal_speech_ended = AsyncMock()

        async def _empty_receive():
            if False:
                yield

        mock_stt.receive_transcripts = MagicMock(side_effect=_empty_receive)

        with patch("app.voice.providers.cascaded.create_stt", return_value=mock_stt), \
             patch("app.voice.providers.cascaded.InterviewOrchestrator.start_interview", new_callable=AsyncMock):
            with client.websocket_connect(f"/ws/interview/{sess.id}?token=cascaded-token-123") as ws:
                import time
                ws.send_bytes(b"\x01\x02\x03\x04")
                ws.send_json({"type": "VAD_SPEECH_STARTED"})
                ws.send_json({"type": "VAD_SPEECH_ENDED"})
                time.sleep(0.05)
                ws.send_json({"type": "DISCONNECT"})

        mock_stt.start_stream.assert_called_once()
        mock_stt.send_audio.assert_called_once_with(b"\x01\x02\x03\x04")
        mock_stt.signal_speech_started.assert_called_once()
        mock_stt.signal_speech_ended.assert_called_once()
        mock_stt.close.assert_called_once()

