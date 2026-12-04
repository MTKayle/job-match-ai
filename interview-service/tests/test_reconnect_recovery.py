"""Regression tests for mid-interview page reload / WebSocket reconnect recovery."""

from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

import app.db.models  # noqa: F401
from app.ai.state_machine import InterviewStage
from app.api.ws.connection_manager import ConnectionManager
from app.db.base import Base
from app.db.models import InterviewSession, InterviewTranscript, InterviewTurn
from app.db.session import get_db_session
from app.main import app
from app.voice.base import SessionContext
from app.voice.context_manager import InterviewContextManager
from app.voice.providers.live_s2s import LiveS2SProvider


async def _make_sqlite_engine():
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


def _make_mock_live_factory(captured_init_calls: list[dict]):
    class _FakeGeminiLive:
        def __init__(
            self,
            session_id: str,
            snapshot_data,
            has_cv: bool,
            language: str = "vi",
            initial_state: str = "INTRODUCTION",
            system_instruction: str | None = None,
        ) -> None:
            captured_init_calls.append({
                "session_id": session_id,
                "initial_state": initial_state,
                "system_instruction": system_instruction,
            })
            self._system_instruction = system_instruction
            self._model = "gemini-3.8-live"
            self.send_text = AsyncMock()
            self.send_tool_response = AsyncMock()
            self.update_system_instruction = AsyncMock()

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc_val, exc_tb):
            return False

        async def receive(self):
            return
            yield

    return _FakeGeminiLive


@pytest.mark.asyncio
async def test_live_s2s_reconnect_restores_stage_skill_and_pending_question():
    """Reconnect mid-TECHNICAL_SKILL_ASSESSMENT must NOT fall back to INTRODUCTION."""
    captured_calls: list[dict] = []
    factory = _make_mock_live_factory(captured_calls)
    provider = LiveS2SProvider(live_session_factory=factory)

    sid = uuid.uuid4()
    snapshot = {
        "job": {
            "title": "Frontend React Fresher",
            "level": "FRESHER",
            "required_skills": ["CSS", "Git", "React"],
        },
        "adaptive_assessment": {
            "objectives": [
                {
                    "name": "CSS",
                    "stage": InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
                    "status": "INSUFFICIENT_EVIDENCE",
                    "completed": True,
                    "followups": 2,
                    "main_question_index": 2,
                    "followups_for_current_q": 0,
                },
                {
                    "name": "Git",
                    "stage": InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
                    "status": "INSUFFICIENT_EVIDENCE",
                    "completed": False,
                    "followups": 1,
                    "main_question_index": 1,
                    "followups_for_current_q": 1,
                },
                {
                    "name": "React",
                    "stage": InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
                    "status": "NOT_ASSESSED",
                    "completed": False,
                    "followups": 0,
                    "main_question_index": 1,
                    "followups_for_current_q": 0,
                },
            ]
        },
    }
    pending_q = "Hãy cho biết sự khác biệt cơ bản giữa git merge và git rebase là gì?"
    ctx = SessionContext(
        session_id=sid,
        snapshot_data=snapshot,
        has_cv=False,
        language="vi",
        current_state=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
        is_initial_start=False,
        is_reconnect=True,
        required_skills=["CSS", "Git", "React"],
        current_question_number=4,
        turns_in_state=2,
        followups_in_state=1,
        history=[{"question": "CSS Box Model là gì?", "answer": "Tôi không biết", "stage": "TECHNICAL_SKILL_ASSESSMENT"}],
        pending_question=pending_q,
    )

    with patch("app.ai.turn_manager.TurnManager.start_or_get_turn", new_callable=AsyncMock) as mock_turn:
        mock_turn.return_value = MagicMock(id=uuid.uuid4())
        await provider.start_session(ctx, on_event=None)

        try:
            assert len(captured_calls) == 1
            init_call = captured_calls[0]
            assert init_call["initial_state"] == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
            si = init_call["system_instruction"] or ""
            assert "TECHNICAL_SKILL_ASSESSMENT" in si
            assert "Git" in si
            assert "CSS" in si  # listed under completed topics not to repeat
            assert pending_q in si
            assert "KHÔNG giới thiệu lại" in si

            assert provider.context_manager is not None
            assert provider.context_manager.current_objective == "Git"
            assert provider.context_manager.turns_in_state == 2
            assert provider.context_manager.followups_in_state == 1
            assert provider.context_manager.turn_index == 4
            assert len(provider.context_manager.history) == 1

            # Verify resume prompt was sent with the pending question
            provider._gemini.send_text.assert_awaited_once()
            sent_prompt = provider._gemini.send_text.call_args.args[0]
            assert pending_q in sent_prompt
            assert "Git" in sent_prompt

            # Verify stray tool call during reconnect greeting does NOT advance/penalize skill
            assert provider._handoff_pending_directive != ""
            stray_call = SimpleNamespace(id="call_stray_1", name="propose_turn_decision", args={"action": "ADVANCE_STAGE"})
            await provider._handle_propose_turn_decision(stray_call)
            provider._gemini.send_tool_response.assert_awaited_once()
            assert provider.context_manager.turn_index == 4
            assert provider.context_manager.current_objective == "Git"
        finally:
            await provider.close_session()


def test_context_manager_persists_and_restores_cv_and_ps_counters():
    """Reloading during CV_VERIFICATION or PROBLEM_SOLVING preserves question indices."""
    snap = {
        "job": {"title": "Backend Engineer", "level": "JUNIOR", "required_skills": ["Python"]},
        "cv": {"projects": [{"name": "Shop", "technologies": ["Python"]}, {"name": "Pay", "technologies": ["Go"]}]},
    }
    mgr = InterviewContextManager(
        session_id=str(uuid.uuid4()),
        snapshot_data=snap,
        has_cv=True,
        language="vi",
        required_skills=["Python"],
        initial_state=InterviewStage.CV_VERIFICATION,
    )
    mgr.evaluate_turn_proposal(
        proposal={
            "action": "ASK_NEW_QUESTION",
            "answer_quality": "EXCELLENT",
            "evidence_quote": "Tôi thiết kế microservice thanh toán bằng Python và Kafka trong dự án Shop",
        },
        candidate_answer="Tôi thiết kế microservice thanh toán bằng Python và Kafka trong dự án Shop với thông lượng cao.",
    )
    assert mgr.cv_question_index == 2
    assert mgr.assessment_state["cv_question_index"] == 2

    # Simulate reload hydration from persisted assessment_state
    snap_after = dict(snap)
    snap_after["adaptive_assessment"] = mgr.assessment_state
    restored = InterviewContextManager(
        session_id=mgr.session_id,
        snapshot_data=snap_after,
        has_cv=True,
        language="vi",
        required_skills=["Python"],
        initial_state=InterviewStage.CV_VERIFICATION,
    )
    assert restored.cv_question_index == 2


@pytest.mark.asyncio
async def test_connection_manager_disconnect_ignores_stale_websocket():
    """Fast reload: old WS disconnect must not evict new WS or clear alive key."""
    mgr = ConnectionManager()
    old_ws = MagicMock()
    old_ws.close = AsyncMock()
    new_ws = MagicMock()
    new_ws.close = AsyncMock()
    sid = "session-reload-race"

    await mgr.connect(sid, old_ws)
    await mgr.connect(sid, new_ws)

    with patch("app.services.usage_tracker.schedule_clear_session_alive") as mock_clear:
        # Stale cleanup from old WS finishes after new WS connected
        await mgr.disconnect(sid, websocket=old_ws)
        assert mgr._connections.get(sid) is new_ws
        mock_clear.assert_not_called()

        # Real disconnect from new WS cleans up properly
        await mgr.disconnect(sid, websocket=new_ws)
        assert sid not in mgr._connections
        mock_clear.assert_called_once_with(sid)


def test_gateway_session_ready_hydrates_transcripts_and_pending_question():
    """WS reconnect sends DB transcripts + active objective in SESSION_READY and reuses unanswered turn."""
    engine = asyncio.run(_make_sqlite_engine())
    factory = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)
    sid = uuid.uuid4()
    tok = "reconnect-token-123"

    async def _seed():
        async with factory() as db:
            sess = InterviewSession(
                id=sid,
                candidate_id=uuid.uuid4(),
                job_id=uuid.uuid4(),
                cv_id=None,
                interview_type="PRACTICE",
                status="ACTIVE",
                current_state=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
                turns_in_state=1,
                followups_in_state=0,
                session_token=tok,
                token_expires_at=datetime.now(UTC) + timedelta(hours=1),
                snapshot_data={
                    "job": {"title": "Frontend React Fresher", "level": "FRESHER", "required_skills": ["CSS", "Git"]},
                    "adaptive_assessment": {
                        "objectives": [
                            {"name": "CSS", "stage": "TECHNICAL_SKILL_ASSESSMENT", "status": "INSUFFICIENT_EVIDENCE", "completed": True},
                            {"name": "Git", "stage": "TECHNICAL_SKILL_ASSESSMENT", "status": "NOT_ASSESSED", "completed": False},
                        ]
                    },
                },
                language="vi",
                voice_provider="LIVE_S2S",
            )
            db.add(sess)
            t1 = InterviewTurn(
                id=uuid.uuid4(),
                session_id=sid,
                turn_index=1,
                stage=InterviewStage.INTRODUCTION,
                question_text="Bạn đã sẵn sàng chưa?",
                candidate_transcript="Sẵn sàng.",
            )
            t2 = InterviewTurn(
                id=uuid.uuid4(),
                session_id=sid,
                turn_index=2,
                stage=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
                question_text="Git merge và git rebase khác nhau thế nào?",
                candidate_transcript=None,
            )
            db.add_all([t1, t2])
            now = datetime.now(UTC)
            db.add_all([
                InterviewTranscript(id=uuid.uuid4(), session_id=sid, turn_id=t1.id, speaker="AI", content="Bạn đã sẵn sàng chưa?", created_at=now),
                InterviewTranscript(id=uuid.uuid4(), session_id=sid, turn_id=t1.id, speaker="CANDIDATE", content="Sẵn sàng.", created_at=now + timedelta(seconds=1)),
                InterviewTranscript(id=uuid.uuid4(), session_id=sid, turn_id=t2.id, speaker="AI", content="Git merge và git rebase khác nhau thế nào?", created_at=now + timedelta(seconds=2)),
            ])
            await db.commit()

    asyncio.run(_seed())

    captured_calls: list[dict] = []
    fake_live_cls = _make_mock_live_factory(captured_calls)

    async def _override():
        async with factory() as session:
            yield session

    app.dependency_overrides[get_db_session] = _override
    try:
        with (
            patch("app.db.session.SessionLocal", factory),
            patch("app.ai.turn_manager.SessionLocal", factory),
            patch("app.api.ws.interview_ws.GeminiLiveSession", fake_live_cls),
        ):
            with TestClient(app, raise_server_exceptions=False) as client:
                with client.websocket_connect(f"/ws/interview/{sid}?token={tok}") as ws:
                    ready = ws.receive_json()
                    assert ready["type"] == "SESSION_READY"
                    assert ready["isReconnect"] is True
                    assert ready["state"] == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
                    assert ready["objective"] == "Git"
                    # Unanswered turn 2 is reused rather than skipping to turn 3
                    assert ready["turn"] == 2
                    assert len(ready["transcripts"]) == 3
                    assert [t["speaker"] for t in ready["transcripts"]] == ["AI", "CANDIDATE", "AI"]
                    assert ready["transcripts"][2]["content"] == "Git merge và git rebase khác nhau thế nào?"
                    ws.send_json({"type": "DISCONNECT"})
    finally:
        app.dependency_overrides.clear()
        asyncio.run(engine.dispose())
