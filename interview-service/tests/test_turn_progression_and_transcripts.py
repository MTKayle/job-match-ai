"""Comprehensive tests for Milestones M1, M2, and M3:
- M1: Interview engine stage consistency, Phase 4 canonical stages, Pure JD practice mode, and RecommendationLevel.
- M2: Candidate transcript persistence across flushes in SessionTurnTracker, complete_turn exception handling, and DB storage.
- M3: GeminiLiveSession send_client_content turn progression, send_audio_stream_end turn unblocking, and WS turn advancement.
"""

from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import app.db.models
import pytest
from app.ai.interview_engine import (
    InterviewEngine,
    InterviewQuestion,
    InterviewSessionContext,
    InterviewStage,
    QuestionType,
    RecommendationLevel,
    fallback_next_question,
    fallback_opening_question,
)
from app.ai.live_client import GeminiLiveSession
from app.ai.turn_manager import (
    SessionTurnTracker,
    TurnManager,
)
from app.db.base import Base
from app.db.models import InterviewSession, InterviewTranscript, InterviewTurn
from app.db.session import get_db_session
from app.integrations.providers import AIProvider
from app.main import app
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

# ---------------------------------------------------------------------------
# Test database fixtures and helpers
# ---------------------------------------------------------------------------

async def _make_test_engine():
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


def _test_session_factory(engine):
    return async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


@pytest.fixture
def ws_test_client():
    """Provides a TestClient with overridden DB session factory."""
    engine = asyncio.run(_make_test_engine())
    factory = _test_session_factory(engine)

    async def _override():
        async with factory() as session:
            yield session

    app.dependency_overrides[get_db_session] = _override
    with (
        patch("app.db.session.SessionLocal", factory),
        patch("app.ai.turn_manager.SessionLocal", factory),
        patch("app.ai.evaluator.SessionLocal", factory),
        TestClient(app, raise_server_exceptions=False) as client,
    ):
        yield client, factory
    app.dependency_overrides.clear()
    asyncio.run(engine.dispose())


def _create_ws_session(factory, *, has_cv: bool = True, max_questions: int = 5) -> InterviewSession:
    async def _create():
        async with factory() as db:
            sess = InterviewSession(
                id=uuid.uuid4(),
                candidate_id=uuid.uuid4(),
                job_id=uuid.uuid4(),
                cv_id=uuid.uuid4() if has_cv else None,
                interview_type="PRACTICE",
                status="ACTIVE",
                current_state="INTRODUCTION",
                turns_in_state=0,
                followups_in_state=0,
                session_token="test-valid-token",
                token_expires_at=datetime.now(UTC) + timedelta(hours=2),
                snapshot_data={
                    "job": {"title": "Senior Backend Architect", "level": "SENIOR"},
                    "candidate": {"name": "Candidate"},
                },
                language="flexible",
                max_questions=max_questions,
            )
            db.add(sess)
            await db.commit()
            await db.refresh(sess)
            return sess

    return asyncio.run(_create())


class StubAIProvider(AIProvider):
    def __init__(self, structured_return=None, should_fail: bool = False):
        self.structured_return = structured_return
        self.should_fail = should_fail
        self.last_prompt = ""

    async def generate(self, prompt: str, *, metadata=None) -> str:
        return "Stub response"

    async def generate_structured(self, prompt: str, schema, *, metadata=None):
        self.last_prompt = prompt
        if self.should_fail:
            raise RuntimeError("Stub LLM failure")
        if self.structured_return is not None:
            return self.structured_return
        return schema.model_validate({})

    async def generate_embedding(self, text: str, *, task_type=None) -> list[float]:
        return [0.0] * 768


# ===========================================================================
# Milestone M1 Tests: Stage Consistency with Phase 4
# ===========================================================================

class TestMilestoneM1StageConsistency:
    def test_recommendation_level_canonical_hiring_verdicts(self):
        """RecommendationLevel includes 5 canonical Phase 4 verdicts and legacy aliases."""
        # 5 canonical verdicts
        assert RecommendationLevel.STRONG_HIRE == "STRONG_HIRE"
        assert RecommendationLevel.HIRE == "HIRE"
        assert RecommendationLevel.LEAN_HIRE == "LEAN_HIRE"
        assert RecommendationLevel.LEAN_NO_HIRE == "LEAN_NO_HIRE"
        assert RecommendationLevel.NO_HIRE == "NO_HIRE"

        # Legacy aliases preserved
        assert RecommendationLevel.STRONGLY_RECOMMEND == "STRONGLY_RECOMMEND"
        assert RecommendationLevel.RECOMMEND == "RECOMMEND"
        assert RecommendationLevel.NEUTRAL == "NEUTRAL"
        assert RecommendationLevel.NOT_RECOMMEND == "NOT_RECOMMEND"

    def test_interview_question_stage_field_phase4(self):
        """InterviewQuestion.stage field documentation covers Phase 4 stages."""
        field_info = InterviewQuestion.model_fields["stage"]
        desc = field_info.description or ""
        assert "CV_VERIFICATION" in desc
        assert "TECHNICAL_DEEP_DIVE" in desc
        assert "PROBLEM_SOLVING" in desc
        assert "BEHAVIORAL" in desc
        assert "CLOSING" in desc

    @pytest.mark.asyncio
    async def test_generate_opening_question_with_cv(self):
        """Opening question with attached CV assigns STAGE_1_VERIFY_CV."""
        provider = StubAIProvider(
            structured_return=InterviewQuestion(
                content="Tell me about your Kafka payment pipeline.",
                type=QuestionType.TECHNICAL,
                stage=InterviewStage.STAGE_1_VERIFY_CV,
                related_skill="Kafka",
            )
        )
        engine = InterviewEngine(provider)
        cv = {"projects": [{"name": "Payments", "technologies": ["Kafka"]}], "skills": ["Kafka"]}
        jd = {"job_title": "Backend Lead", "required_skills": ["Kafka"]}

        q = await engine.generate_opening_question(cv, jd, has_cv=True)
        assert q.stage == InterviewStage.STAGE_1_VERIFY_CV
        assert q.sequence_number == 1
        assert "STAGE 1" in provider.last_prompt

    @pytest.mark.asyncio
    async def test_generate_opening_question_pure_jd_skips_cv(self):
        """Opening question for Pure JD practice (has_cv=False) assigns STAGE_2_DEEP_DIVE."""
        provider = StubAIProvider(
            structured_return=InterviewQuestion(
                content="How do you handle distributed locks in microservices?",
                type=QuestionType.TECHNICAL,
                stage=InterviewStage.STAGE_2_DEEP_DIVE,
                related_skill="Distributed Systems",
            )
        )
        engine = InterviewEngine(provider)
        jd = {"job_title": "Distributed Systems Engineer", "required_skills": ["Go", "Raft"]}

        q = await engine.generate_opening_question(cv_data=None, jd_data=jd, has_cv=False)
        assert q.stage == InterviewStage.STAGE_2_DEEP_DIVE
        assert q.sequence_number == 1
        assert "Technical Practice Interview" in provider.last_prompt

    def test_fallback_opening_question_pure_jd(self):
        """Fallback opening question without CV defaults to STAGE_2_DEEP_DIVE."""
        cv_ctx = {}
        jd_ctx = {"job_title": "Cloud Architect", "required_skills": ["Kubernetes"]}
        q = fallback_opening_question(cv_ctx, jd_ctx, has_cv=False)
        assert q.stage == InterviewStage.STAGE_2_DEEP_DIVE
        assert q.sequence_number == 1
        assert "Kubernetes" in q.content

    @pytest.mark.asyncio
    async def test_generate_next_question_problem_solving_stage(self):
        """generate_next_question respects Phase 4 PROBLEM_SOLVING stage."""
        provider = StubAIProvider(
            structured_return=InterviewQuestion(
                content="How do you mitigate database connection starvation under a 10x traffic surge?",
                type=QuestionType.TECHNICAL,
                stage=InterviewStage.PROBLEM_SOLVING,
                related_skill="Scalability",
            )
        )
        engine = InterviewEngine(provider)
        ctx = InterviewSessionContext(
            current_question_number=3,
            max_questions=5,
            current_state=InterviewStage.PROBLEM_SOLVING,
            has_cv=True,
        )
        jd = {"job_title": "Senior SRE", "required_skills": ["Postgres", "Redis"]}

        q = await engine.generate_next_question(ctx, jd_data=jd)
        assert q.stage == InterviewStage.PROBLEM_SOLVING
        assert "PROBLEM SOLVING & SYSTEM CHALLENGE" in provider.last_prompt

    @pytest.mark.asyncio
    async def test_generate_next_question_behavioral_stage(self):
        """generate_next_question respects Phase 4 BEHAVIORAL stage."""
        provider = StubAIProvider(
            structured_return=InterviewQuestion(
                content="Describe a production incident you took end-to-end ownership to resolve.",
                type=QuestionType.BEHAVIORAL,
                stage=InterviewStage.BEHAVIORAL,
                related_skill="Ownership",
            )
        )
        engine = InterviewEngine(provider)
        ctx = InterviewSessionContext(
            current_question_number=4,
            max_questions=5,
            current_state=InterviewStage.BEHAVIORAL,
            has_cv=True,
        )
        jd = {"job_title": "Backend Lead"}

        q = await engine.generate_next_question(ctx, jd_data=jd)
        assert q.stage == InterviewStage.BEHAVIORAL
        assert "BEHAVIORAL & OWNERSHIP (STAR METHOD)" in provider.last_prompt

    def test_fallback_next_question_phase4_stages(self):
        """Fallback next question generates contextual questions for Phase 4 stages."""
        ctx_ps = InterviewSessionContext(current_question_number=3)
        q_ps = fallback_next_question(ctx_ps, InterviewStage.PROBLEM_SOLVING)
        assert q_ps.stage == InterviewStage.PROBLEM_SOLVING
        assert "traffic spike" in q_ps.content

        ctx_beh = InterviewSessionContext(current_question_number=4)
        q_beh = fallback_next_question(ctx_beh, InterviewStage.BEHAVIORAL)
        assert q_beh.stage == InterviewStage.BEHAVIORAL
        assert q_beh.type == QuestionType.BEHAVIORAL
        assert "disagreed" in q_beh.content

        ctx_close = InterviewSessionContext(current_question_number=5)
        q_close = fallback_next_question(ctx_close, InterviewStage.CLOSING)
        assert q_close.stage == InterviewStage.CLOSING
        assert "questions about the role" in q_close.content


# ===========================================================================
# Milestone M2 Tests: Candidate Streaming & Transcript Persistence
# ===========================================================================

class TestMilestoneM2TranscriptPersistence:
    @pytest.mark.asyncio
    async def test_session_turn_tracker_retains_candidate_text_across_flushes(self, db_session):
        """SessionTurnTracker preserves candidate answer across intermediate flushes."""
        session_id = uuid.uuid4()
        session_row = InterviewSession(
            id=session_id,
            candidate_id=uuid.uuid4(),
            job_id=uuid.uuid4(),
            interview_type="PRACTICE",
            status="ACTIVE",
            mode="TEXT",
        )
        db_session.add(session_row)
        await db_session.commit()

        tracker = SessionTurnTracker(
            session_id=session_id,
            has_cv=True,
            max_questions=3,
            required_skills=["Python", "FastAPI"],
            db=db_session,
        )
        await tracker.init_turn("Question 1: Explain your experience with FastAPI.")

        # Candidate speaks chunk 1
        await tracker.on_candidate_transcript("I built asynchronous REST APIs using FastAPI and Pydantic.")
        # Immediate flush to DB (persisting row to interview_transcripts table)
        t1 = await tracker.flush_candidate_transcript()
        assert t1 is not None
        assert t1.speaker == "CANDIDATE"
        assert "FastAPI" in t1.content

        # Candidate continues speaking chunk 2
        await tracker.on_candidate_transcript("We also used SQLAlchemy async sessions with PostgreSQL.")
        # Intermediate flush to DB
        t2 = await tracker.flush_candidate_transcript()
        assert t2 is not None
        assert "SQLAlchemy" in t2.content

        # Finalize turn
        turn = await tracker.finalize_current_turn(turn_score=0.88, feedback="Strong practical experience.")
        assert turn is not None

        # Verify the candidate transcript in the completed turn is NOT empty
        expected_full = (
            "I built asynchronous REST APIs using FastAPI and Pydantic. "
            "We also used SQLAlchemy async sessions with PostgreSQL."
        )
        assert turn.candidate_transcript == expected_full
        assert tracker.completed_turns[0]["answer"] == expected_full

        # Verify DB interview_turns row
        stmt = select(InterviewTurn).where(InterviewTurn.session_id == session_id)
        res = await db_session.execute(stmt)
        saved_turn = res.scalar_one_or_none()
        assert saved_turn is not None
        assert saved_turn.candidate_transcript == expected_full

    @pytest.mark.asyncio
    async def test_complete_turn_exception_handling_no_name_error(self, monkeypatch):
        """TurnManager.complete_turn exception fallback does not raise NameError for undefined variables."""
        sid = uuid.uuid4()
        # Mock SessionLocal to raise an exception simulating DB failure
        mock_session_local = MagicMock(side_effect=RuntimeError("Simulated database failure"))
        monkeypatch.setattr("app.ai.turn_manager.SessionLocal", mock_session_local)

        # Calling complete_turn when DB throws must not crash with NameError
        turn = await TurnManager.complete_turn(
            session_id=sid,
            turn_index=1,
            candidate_transcript="My tested answer transcript.",
            turn_score=0.8,
            turn_feedback="Good",
        )
        assert turn is not None
        assert turn.session_id == sid
        assert turn.turn_index == 1
        assert turn.candidate_transcript == "My tested answer transcript."

    def test_ws_candidate_transcript_persisted_to_db(self, ws_test_client):
        """Input transcription received over WS is flushed to interview_transcripts table."""
        client, factory = ws_test_client
        sess = _create_ws_session(factory)

        mock_live = MagicMock()
        mock_live.__aenter__ = AsyncMock(return_value=mock_live)
        mock_live.__aexit__ = AsyncMock(return_value=False)
        mock_live.send_audio = AsyncMock()
        mock_live.send_audio_stream_end = AsyncMock()
        mock_live.send_text = AsyncMock()
        mock_live.send_client_content = AsyncMock()
        mock_live.send_turn_complete = AsyncMock()

        # Emit input transcription from Gemini
        async def _mock_receive():
            content = MagicMock()
            content.model_turn = None
            content.output_transcription = None
            content.interim_input_transcription = None
            content.input_transcription = MagicMock()
            content.input_transcription.text = "Tôi đã thiết kế hệ thống Microservices xử lý 5000 RPS."
            content.interrupted = False
            content.turn_complete = False
            resp = MagicMock()
            resp.server_content = content
            yield resp

        mock_live.receive = _mock_receive

        with (
            patch("app.api.ws.interview_ws.GeminiLiveSession", return_value=mock_live),
            client.websocket_connect(f"/ws/interview/{sess.id}?token=test-valid-token") as ws,
        ):
            msg = ws.receive_json()
            assert msg["type"] == "CANDIDATE_TRANSCRIPT"
            assert "5000 RPS" in msg["text"]
            ws.send_json({"type": "DISCONNECT"})


# ===========================================================================
# Milestone M3 Tests: Gemini Live Turn Progression (Voice & Text)
# ===========================================================================

class TestMilestoneM3GeminiLiveTurnProgression:
    @pytest.mark.asyncio
    async def test_live_client_send_text_uses_send_client_content(self):
        """send_text sends client_content with role='user' and turn_complete."""
        session = GeminiLiveSession(
            session_id=str(uuid.uuid4()),
            snapshot_data=None,
            has_cv=True,
            language="en",
        )
        mock_raw_session = MagicMock()
        mock_raw_session.send_client_content = AsyncMock()
        session._session = mock_raw_session

        await session.send_text("Hello interviewer, I am ready.", end_of_turn=True)

        mock_raw_session.send_client_content.assert_awaited_once()
        call_kwargs = mock_raw_session.send_client_content.call_args.kwargs
        assert call_kwargs.get("turn_complete") is True
        turns = call_kwargs.get("turns")
        assert turns.role == "user"
        assert turns.parts[0].text == "Hello interviewer, I am ready."

    @pytest.mark.asyncio
    async def test_live_client_send_audio_stream_end_signals_turn_complete(self):
        """send_audio_stream_end sends realtime audio_stream_end followed by send_client_content(turn_complete=True)."""
        session = GeminiLiveSession(
            session_id=str(uuid.uuid4()),
            snapshot_data=None,
            has_cv=True,
            language="vi",
        )
        mock_raw_session = MagicMock()
        mock_raw_session.send_realtime_input = AsyncMock()
        mock_raw_session.send_client_content = AsyncMock()
        session._session = mock_raw_session

        await session.send_audio_stream_end()

        mock_raw_session.send_realtime_input.assert_awaited_once_with(audio_stream_end=True)
        mock_raw_session.send_client_content.assert_awaited_once_with(turn_complete=True)

    @pytest.mark.asyncio
    async def test_live_client_send_turn_complete_helper(self):
        """send_turn_complete helper explicitly signals turn completion."""
        session = GeminiLiveSession(
            session_id=str(uuid.uuid4()),
            snapshot_data=None,
            has_cv=True,
            language="vi",
        )
        mock_raw_session = MagicMock()
        mock_raw_session.send_client_content = AsyncMock()
        session._session = mock_raw_session

        await session.send_turn_complete()
        mock_raw_session.send_client_content.assert_awaited_once_with(turn_complete=True)

    def test_ws_audio_stream_end_decoupled_from_premature_finalization(self, ws_test_client):
        """AUDIO_STREAM_END control message invokes send_audio_stream_end without premature turn finalization."""
        client, factory = ws_test_client
        sess = _create_ws_session(factory)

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
            yield

        mock_live.receive = _empty_receive

        with (
            patch("app.api.ws.interview_ws.GeminiLiveSession", return_value=mock_live),
            client.websocket_connect(f"/ws/interview/{sess.id}?token=test-valid-token") as ws,
        ):
            ws.send_json({"type": "AUDIO_STREAM_END"})
            ws.send_json({"type": "DISCONNECT"})

        # send_audio_stream_end must have been called
        mock_live.send_audio_stream_end.assert_called_once()

    def test_ws_turn_advancement_on_ai_response_after_candidate_answered(self, ws_test_client):
        """When AI begins streaming response after candidate transcript, gateway streams AI_TRANSCRIPT cleanly."""
        client, factory = ws_test_client
        sess = _create_ws_session(factory)

        mock_live = MagicMock()
        mock_live.__aenter__ = AsyncMock(return_value=mock_live)
        mock_live.__aexit__ = AsyncMock(return_value=False)
        mock_live.send_audio = AsyncMock()
        mock_live.send_audio_stream_end = AsyncMock()
        mock_live.send_text = AsyncMock()
        mock_live.send_client_content = AsyncMock()
        mock_live.send_turn_complete = AsyncMock()

        # Simulate sequence: Candidate speaks -> AI responds with next question
        async def _multi_event_receive():
            # Event 1: Candidate input transcription arrives
            cand_event = MagicMock()
            cand_event.server_content = MagicMock()
            cand_event.server_content.model_turn = None
            cand_event.server_content.output_transcription = None
            cand_event.server_content.interim_input_transcription = None
            cand_event.server_content.input_transcription = MagicMock()
            cand_event.server_content.input_transcription.text = "Tôi sử dụng Redis Sentinel để đảm bảo tính sẵn sàng cao."
            cand_event.server_content.interrupted = False
            cand_event.server_content.turn_complete = False
            yield cand_event

            # Event 2: AI starts responding with Question 2
            ai_event = MagicMock()
            ai_event.server_content = MagicMock()
            ai_event.server_content.model_turn = None
            ai_event.server_content.output_transcription = MagicMock()
            ai_event.server_content.output_transcription.text = "Rất tốt. Hãy giải thích cơ chế failover của Redis Sentinel."
            ai_event.server_content.interim_input_transcription = None
            ai_event.server_content.input_transcription = None
            ai_event.server_content.interrupted = False
            ai_event.server_content.turn_complete = False
            yield ai_event

        mock_live.receive = _multi_event_receive

        with (
            patch("app.api.ws.interview_ws.GeminiLiveSession", return_value=mock_live),
            client.websocket_connect(f"/ws/interview/{sess.id}?token=test-valid-token") as ws,
        ):
            msg1 = ws.receive_json()
            assert msg1["type"] == "CANDIDATE_TRANSCRIPT"
            assert "Redis Sentinel" in msg1["text"]

            msg2 = ws.receive_json()
            assert msg2["type"] == "AI_TRANSCRIPT"
            assert "failover" in msg2["text"]

            ws.send_json({"type": "DISCONNECT"})

    @pytest.mark.asyncio
    async def test_turn_advancement_on_ai_response_flow(self, db_session):
        """Simulate WebSocket gateway event flow: candidate answer -> AI response advances turn with full DB persistence."""
        session_id = uuid.uuid4()
        session_row = InterviewSession(
            id=session_id,
            candidate_id=uuid.uuid4(),
            job_id=uuid.uuid4(),
            interview_type="PRACTICE",
            status="ACTIVE",
            mode="AUDIO",
        )
        db_session.add(session_row)
        await db_session.commit()

        tracker = SessionTurnTracker(
            session_id=session_id,
            has_cv=True,
            max_questions=3,
            db=db_session,
        )
        await tracker.init_turn("Question 1: Hello candidate.")

        # 1. Candidate speaks audio -> STT returns input_transcription
        cand_text = "I used Redis Sentinel for high availability."
        await tracker.on_candidate_transcript(cand_text)
        await tracker.flush_candidate_transcript()
        assert tracker.has_candidate_answer is True

        # 2. AI begins next response -> gateway detects tracker.has_candidate_answer and advances turn
        if tracker.has_candidate_answer:
            await tracker.finalize_current_turn()
            await tracker.init_turn()

        assert tracker.has_candidate_answer is False
        assert tracker.current_turn_index == 2

        # 3. AI outputs new question
        ai_next = "How does failover work in Redis Sentinel?"
        await tracker.on_ai_transcript(ai_next)
        await tracker.flush_ai_transcript()

        # 4. Verify DB records
        # Turn 1 is completed with candidate transcript
        stmt1 = select(InterviewTurn).where(
            InterviewTurn.session_id == session_id,
            InterviewTurn.turn_index == 1,
        )
        res1 = await db_session.execute(stmt1)
        turn1 = res1.scalar_one_or_none()
        assert turn1 is not None
        assert turn1.candidate_transcript == cand_text

        # Turn 2 has the new question
        stmt2 = select(InterviewTurn).where(
            InterviewTurn.session_id == session_id,
            InterviewTurn.turn_index == 2,
        )
        res2 = await db_session.execute(stmt2)
        turn2 = res2.scalar_one_or_none()
        assert turn2 is not None
        assert turn2.question_text == ai_next

        # Transcripts table has both CANDIDATE and AI rows
        stmt_trans = select(InterviewTranscript).where(InterviewTranscript.session_id == session_id)
        res_trans = await db_session.execute(stmt_trans)
        all_trans = res_trans.scalars().all()
        speakers = [t.speaker for t in all_trans]
        assert "CANDIDATE" in speakers
        assert "AI" in speakers
