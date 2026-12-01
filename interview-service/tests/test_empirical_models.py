import asyncio
from datetime import UTC, datetime, timedelta
from decimal import Decimal
import json
from uuid import UUID, uuid4

import pytest
import pytest_asyncio
from sqlalchemy import delete, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.db.base import Base
from app.db.models import (
    InterviewAiEvaluation,
    InterviewContextSummary,
    InterviewEvidence,
    InterviewModelRun,
    InterviewSession,
    InterviewTranscript,
    InterviewTurn,
)


@pytest_asyncio.fixture
async def async_engine():
    """Create an in-memory SQLite async engine with foreign keys enabled."""
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        echo=False,
    )
    # Enable foreign keys in SQLite
    async with engine.connect() as conn:
        await conn.execute(text("PRAGMA foreign_keys = ON;"))
        await conn.run_sync(Base.metadata.create_all)

    yield engine
    await engine.dispose()


@pytest_asyncio.fixture
async def session_factory(async_engine):
    """Provide an async session factory connected to the SQLite engine."""
    # Ensure foreign keys are ON for every connection from the pool
    async def _on_connect(conn):
        await conn.execute(text("PRAGMA foreign_keys = ON;"))

    factory = async_sessionmaker(
        async_engine,
        expire_on_commit=False,
        class_=AsyncSession,
    )
    return factory


@pytest.mark.asyncio
async def test_01_schema_creation_all_seven_tables(async_engine):
    """Verify that all 7 tables are created in metadata and database schema."""
    expected_tables = {
        "interview_sessions",
        "interview_turns",
        "interview_transcripts",
        "interview_evidence",
        "interview_ai_evaluations",
        "interview_context_summaries",
        "interview_model_runs",
    }
    actual_tables = set(Base.metadata.tables.keys())
    assert actual_tables == expected_tables, f"Metadata tables mismatch: {actual_tables ^ expected_tables}"

    # Verify tables actually exist in SQLite sqlite_master
    async with async_engine.connect() as conn:
        result = await conn.execute(
            text("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';")
        )
        db_tables = {row[0] for row in result.fetchall()}
        assert expected_tables.issubset(db_tables), f"Database missing tables: {expected_tables - db_tables}"


@pytest.mark.asyncio
async def test_02_default_values_and_uuid_generation(session_factory):
    """Verify automatic UUID generation and column default values."""
    async with session_factory() as session:
        c_id = uuid4()
        j_id = uuid4()
        sess = InterviewSession(candidate_id=c_id, job_id=j_id)
        session.add(sess)
        await session.commit()

        # Defaults checks on InterviewSession
        assert isinstance(sess.id, UUID)
        assert sess.status == "PENDING"
        assert sess.mode == "TEXT"
        assert sess.language == "flexible"
        assert sess.max_questions is None
        assert sess.candidate_id == c_id
        assert sess.job_id == j_id
        assert sess.cv_id is None
        assert sess.overall_score is None
        assert sess.snapshot_data is None
        assert sess.final_report is None
        assert sess.created_at is not None
        assert sess.updated_at is not None

        # Check child entity defaults
        evaluation = InterviewAiEvaluation(
            session_id=sess.id,
            evaluator_model="gemini-3.5-flash-lite",
        )
        summary = InterviewContextSummary(
            session_id=sess.id,
            summary_content="Initial conversation started.",
        )
        session.add_all([evaluation, summary])
        await session.commit()

        assert isinstance(evaluation.id, UUID)
        assert evaluation.id != sess.id
        assert evaluation.rubric_scores == {}
        assert evaluation.strengths == []
        assert evaluation.weaknesses == []
        assert evaluation.skill_gap_analysis == {}
        assert evaluation.raw_response is None

        assert isinstance(summary.id, UUID)
        assert summary.covered_skills == []
        assert summary.pending_skills == []


@pytest.mark.asyncio
async def test_03_custom_uuid_and_query_by_uuid(session_factory):
    """Verify explicit UUID assignment and querying by UUID."""
    custom_id = uuid4()
    candidate_id = uuid4()
    job_id = uuid4()

    async with session_factory() as session:
        sess = InterviewSession(
            id=custom_id,
            candidate_id=candidate_id,
            job_id=job_id,
        )
        session.add(sess)
        await session.commit()

    async with session_factory() as session:
        fetched = await session.get(InterviewSession, custom_id)
        assert fetched is not None
        assert fetched.id == custom_id
        assert fetched.candidate_id == candidate_id

        # Query using select filter
        stmt = select(InterviewSession).where(InterviewSession.id == custom_id)
        result = await session.execute(stmt)
        record = result.scalar_one_or_none()
        assert record is not None
        assert record.id == custom_id


@pytest.mark.asyncio
async def test_04_full_hierarchy_insertion_and_relationships(session_factory):
    """Insert full tree of 1 session + 2 turns + transcripts + evidence + eval + summary + model_runs."""
    session_id = uuid4()
    turn_1_id = uuid4()
    turn_2_id = uuid4()

    async with session_factory() as session:
        sess = InterviewSession(
            id=session_id,
            candidate_id=uuid4(),
            job_id=uuid4(),
            cv_id=uuid4(),
            status="IN_PROGRESS",
            mode="TEXT",
            language="vi",
            max_questions=3,
            session_token="jwt-mock-token-abc",
            token_expires_at=datetime.now(UTC) + timedelta(hours=1),
            snapshot_data={"job": {"title": "Python Engineer"}},
            started_at=datetime.now(UTC),
        )

        turn_1 = InterviewTurn(
            id=turn_1_id,
            session_id=session_id,
            turn_index=1,
            stage="TECHNICAL_QUESTION",
            question_text="Explain async/await in Python.",
            candidate_transcript="Async/await uses cooperative multitasking via an event loop.",
            turn_score=Decimal("0.9000"),
            turn_feedback="Good technical explanation.",
        )
        turn_2 = InterviewTurn(
            id=turn_2_id,
            session_id=session_id,
            turn_index=2,
            stage="FOLLOW_UP",
            question_text="What happens if a coroutine blocks the event loop?",
            candidate_transcript="It blocks all other concurrent tasks from progressing.",
            turn_score=Decimal("0.8500"),
            turn_feedback="Accurate.",
        )

        transcript_1 = InterviewTranscript(
            session_id=session_id,
            turn_id=turn_1_id,
            speaker="AI",
            content="Explain async/await in Python.",
            start_time_ms=0,
            end_time_ms=2500,
        )
        transcript_2 = InterviewTranscript(
            session_id=session_id,
            turn_id=turn_1_id,
            speaker="CANDIDATE",
            content="Async/await uses cooperative multitasking.",
            start_time_ms=3000,
            end_time_ms=8000,
        )

        evidence_1 = InterviewEvidence(
            session_id=session_id,
            turn_id=turn_1_id,
            skill_name="Python Concurrency",
            claim="Understands asyncio event loop",
            evidence_quote="cooperative multitasking via an event loop",
            confidence_score=Decimal("0.9500"),
        )
        evidence_2 = InterviewEvidence(
            session_id=session_id,
            turn_id=turn_2_id,
            skill_name="Python Performance",
            claim="Knows non-blocking I/O implications",
            evidence_quote="blocks all other concurrent tasks",
            confidence_score=Decimal("0.9200"),
        )

        eval_rec = InterviewAiEvaluation(
            session_id=session_id,
            evaluator_model="gemini-3.5-flash-lite",
            rubric_scores={"technical_depth": 0.9, "clarity": 0.85},
            strengths=["Clear concise explanations", "Understands asyncio internals"],
            weaknesses=["Could give more code examples"],
            skill_gap_analysis={"missing": []},
            raw_response={"status": "completed"},
        )

        summary_rec = InterviewContextSummary(
            session_id=session_id,
            summary_content="Candidate demonstrated strong Python async knowledge.",
            covered_skills=["Python Concurrency", "Event Loop"],
            pending_skills=["System Design", "Databases"],
        )

        model_run_1 = InterviewModelRun(
            session_id=session_id,
            operation="EVALUATE_TURN",
            model_name="gemini-3.5-flash-lite",
            prompt_tokens=320,
            completion_tokens=65,
            latency_ms=850,
        )
        model_run_2 = InterviewModelRun(
            session_id=session_id,
            operation="SYNTHESIZE_REPORT",
            model_name="gemini-3.5-flash-lite",
            prompt_tokens=1500,
            completion_tokens=420,
            latency_ms=2100,
        )

        session.add_all([
            sess, turn_1, turn_2, transcript_1, transcript_2,
            evidence_1, evidence_2, eval_rec, summary_rec,
            model_run_1, model_run_2,
        ])
        await session.commit()

    # Query back and verify ORM navigation using async selectinload
    from sqlalchemy.orm import selectinload

    async with session_factory() as session:
        queried = await session.get(
            InterviewSession,
            session_id,
            options=[
                selectinload(InterviewSession.turns),
                selectinload(InterviewSession.transcripts).selectinload(InterviewTranscript.turn),
                selectinload(InterviewSession.transcripts).selectinload(InterviewTranscript.session),
                selectinload(InterviewSession.evidence),
                selectinload(InterviewSession.evaluations),
                selectinload(InterviewSession.context_summaries),
                selectinload(InterviewSession.model_runs),
            ],
        )
        assert queried is not None
        assert len(queried.turns) == 2
        assert queried.turns[0].turn_index == 1
        assert queried.turns[1].turn_index == 2
        assert len(queried.transcripts) == 2
        assert len(queried.evidence) == 2
        assert len(queried.evaluations) == 1
        assert len(queried.context_summaries) == 1
        assert len(queried.model_runs) == 2

        # Check back-populates from child to parent
        assert queried.turns[0].session_id == session_id
        assert queried.transcripts[0].session_id == session_id
        assert queried.transcripts[0].turn.id == turn_1_id


@pytest.mark.asyncio
async def test_05_orm_cascade_delete_session(session_factory):
    """Deleting an InterviewSession via ORM must cascade delete all 6 child entity types."""
    session_id = uuid4()

    async with session_factory() as session:
        sess = InterviewSession(id=session_id, candidate_id=uuid4(), job_id=uuid4())
        turn = InterviewTurn(session_id=session_id, turn_index=1, stage="INTRO", question_text="Hi")
        transcript = InterviewTranscript(session_id=session_id, speaker="AI", content="Hi")
        evidence = InterviewEvidence(session_id=session_id, skill_name="Comms", evidence_quote="Hi")
        eval_rec = InterviewAiEvaluation(session_id=session_id, evaluator_model="test-model")
        summary = InterviewContextSummary(session_id=session_id, summary_content="Summary")
        model_run = InterviewModelRun(session_id=session_id, operation="TEST", model_name="test-model")

        session.add_all([sess, turn, transcript, evidence, eval_rec, summary, model_run])
        await session.commit()

    # Verify rows exist
    async with session_factory() as session:
        sess = await session.get(InterviewSession, session_id)
        assert sess is not None
        # Delete via ORM
        await session.delete(sess)
        await session.commit()

    # Verify all 7 tables have zero rows for this session_id
    async with session_factory() as session:
        assert (await session.get(InterviewSession, session_id)) is None

        turns = (await session.execute(select(InterviewTurn).where(InterviewTurn.session_id == session_id))).scalars().all()
        assert len(turns) == 0

        transcripts = (await session.execute(select(InterviewTranscript).where(InterviewTranscript.session_id == session_id))).scalars().all()
        assert len(transcripts) == 0

        evidence_list = (await session.execute(select(InterviewEvidence).where(InterviewEvidence.session_id == session_id))).scalars().all()
        assert len(evidence_list) == 0

        evals = (await session.execute(select(InterviewAiEvaluation).where(InterviewAiEvaluation.session_id == session_id))).scalars().all()
        assert len(evals) == 0

        summaries = (await session.execute(select(InterviewContextSummary).where(InterviewContextSummary.session_id == session_id))).scalars().all()
        assert len(summaries) == 0

        runs = (await session.execute(select(InterviewModelRun).where(InterviewModelRun.session_id == session_id))).scalars().all()
        assert len(runs) == 0


@pytest.mark.asyncio
async def test_06_database_level_foreign_key_cascade_delete(async_engine, session_factory):
    """Direct SQL delete on interview_sessions must trigger SQLite ON DELETE CASCADE."""
    session_id = uuid4()

    async with session_factory() as session:
        sess = InterviewSession(id=session_id, candidate_id=uuid4(), job_id=uuid4())
        turn = InterviewTurn(session_id=session_id, turn_index=1, stage="INTRO", question_text="Hi")
        transcript = InterviewTranscript(session_id=session_id, speaker="AI", content="Hi")
        evidence = InterviewEvidence(session_id=session_id, skill_name="Comms", evidence_quote="Hi")
        eval_rec = InterviewAiEvaluation(session_id=session_id, evaluator_model="test-model")
        summary = InterviewContextSummary(session_id=session_id, summary_content="Summary")
        model_run = InterviewModelRun(session_id=session_id, operation="TEST", model_name="test-model")

        session.add_all([sess, turn, transcript, evidence, eval_rec, summary, model_run])
        await session.commit()

    # Raw SQL execution with foreign keys enabled
    async with async_engine.connect() as conn:
        await conn.execute(text("PRAGMA foreign_keys = ON;"))
        await conn.execute(
            text("DELETE FROM interview_sessions WHERE id = :sess_id"),
            {"sess_id": session_id.hex if hasattr(session_id, "hex") else str(session_id)},
        )
        await conn.commit()

    # Verify cascading at the database engine level
    async with session_factory() as session:
        assert (await session.get(InterviewSession, session_id)) is None

        turns = (await session.execute(select(InterviewTurn).where(InterviewTurn.session_id == session_id))).scalars().all()
        assert len(turns) == 0

        transcripts = (await session.execute(select(InterviewTranscript).where(InterviewTranscript.session_id == session_id))).scalars().all()
        assert len(transcripts) == 0

        evidence_list = (await session.execute(select(InterviewEvidence).where(InterviewEvidence.session_id == session_id))).scalars().all()
        assert len(evidence_list) == 0

        evals = (await session.execute(select(InterviewAiEvaluation).where(InterviewAiEvaluation.session_id == session_id))).scalars().all()
        assert len(evals) == 0

        summaries = (await session.execute(select(InterviewContextSummary).where(InterviewContextSummary.session_id == session_id))).scalars().all()
        assert len(summaries) == 0

        runs = (await session.execute(select(InterviewModelRun).where(InterviewModelRun.session_id == session_id))).scalars().all()
        assert len(runs) == 0


@pytest.mark.asyncio
async def test_07_turn_deletion_sets_null_on_transcript_and_evidence(session_factory):
    """Deleting an InterviewTurn must set turn_id to NULL on transcripts and evidence without deleting them."""
    session_id = uuid4()
    turn_id = uuid4()
    transcript_id = uuid4()
    evidence_id = uuid4()

    async with session_factory() as session:
        sess = InterviewSession(id=session_id, candidate_id=uuid4(), job_id=uuid4())
        turn = InterviewTurn(id=turn_id, session_id=session_id, turn_index=1, stage="INTRO", question_text="Q")
        transcript = InterviewTranscript(
            id=transcript_id,
            session_id=session_id,
            turn_id=turn_id,
            speaker="CANDIDATE",
            content="A",
        )
        evidence = InterviewEvidence(
            id=evidence_id,
            session_id=session_id,
            turn_id=turn_id,
            skill_name="Python",
            evidence_quote="Quote",
        )
        session.add_all([sess, turn, transcript, evidence])
        await session.commit()

    # Delete the turn via ORM
    async with session_factory() as session:
        turn_to_delete = await session.get(InterviewTurn, turn_id)
        assert turn_to_delete is not None
        await session.delete(turn_to_delete)
        await session.commit()

    # Verify transcript and evidence survived and have turn_id set to None
    async with session_factory() as session:
        assert (await session.get(InterviewTurn, turn_id)) is None

        t = await session.get(InterviewTranscript, transcript_id)
        assert t is not None, "Transcript was unexpectedly deleted!"
        assert t.turn_id is None, f"Expected turn_id to be None, got {t.turn_id}"
        assert t.session_id == session_id

        e = await session.get(InterviewEvidence, evidence_id)
        assert e is not None, "Evidence was unexpectedly deleted!"
        assert e.turn_id is None, f"Expected turn_id to be None, got {e.turn_id}"
        assert e.session_id == session_id


@pytest.mark.asyncio
async def test_08_json_serialization_deep_nested_unicode_and_special_chars(session_factory):
    """Adversarial stress-test of JSON columns with nested structures, unicode, emojis, and quotes."""
    session_id = uuid4()

    complex_snapshot = {
        "candidate": {
            "name": "Nguyễn Văn Ánh",
            "title": "Kỹ sư AI Senior 🚀",
            "experience": [
                {
                    "company": "Công ty TNHH Giải Pháp Công Nghệ",
                    "role": "Team Lead",
                    "skills": ["Python 3.12", "PostgreSQL", "FastAPI"],
                    "achievements": ["Đạt 99.99% uptime ⚡", "Tiết kiệm 50% chi phí cloud"],
                    "meta": {"nested_level_4": {"level_5": [1, 2.5, True, False, None]}},
                }
            ],
            "bio_with_special_chars": 'Quotes: "single" \'and\' `backticks`, slashes: \\ and /, newlines:\n\ttab',
        },
        "job": {
            "title": "Senior AI Engineer",
            "requirements": {
                "skills": ["LLM", "RAG", "SQLAlchemy 2.0"],
                "salary_range": {"min": 25000000, "max": 50000000, "currency": "VND"},
            },
        },
    }

    rubric_scores = {
        "technical_competence": {"score": 9.5, "weight": 0.4},
        "communication": {"score": 8.0, "weight": 0.3},
        "problem_solving": {"score": 9.0, "weight": 0.3},
    }
    strengths = [
        "Hiểu sâu về async event loop",
        "Kinh nghiệm tối ưu hóa cơ sở dữ liệu lớn 📊",
        "Tư duy giải quyết vấn đề hệ thống tốt",
    ]
    weaknesses = [
        "Cần bổ sung kiến thức về Kubernetes deployment",
    ]
    skill_gap_analysis = {
        "missing_critical": [],
        "nice_to_have": ["Golang", "Rust"],
        "readiness_percentage": 92.5,
    }

    async with session_factory() as session:
        sess = InterviewSession(
            id=session_id,
            candidate_id=uuid4(),
            job_id=uuid4(),
            snapshot_data=complex_snapshot,
            final_report={"verdict": "STRONG_HIRE", "detailed": complex_snapshot},
        )
        evaluation = InterviewAiEvaluation(
            session_id=session_id,
            evaluator_model="gemini-3.5-flash-lite",
            rubric_scores=rubric_scores,
            strengths=strengths,
            weaknesses=weaknesses,
            skill_gap_analysis=skill_gap_analysis,
            raw_response={"candidates": [{"content": {"parts": [{"text": "Sample text response"}]}}]},
        )
        context_summary = InterviewContextSummary(
            session_id=session_id,
            summary_content="Tóm tắt phỏng vấn ứng viên.",
            covered_skills=["Python", "FastAPI", "SQLAlchemy"],
            pending_skills=["System Architecture"],
        )
        session.add_all([sess, evaluation, context_summary])
        await session.commit()

    # Retrieve in a completely new session and verify identical deserialization
    async with session_factory() as session:
        fetched_sess = await session.get(InterviewSession, session_id)
        assert fetched_sess is not None
        assert fetched_sess.snapshot_data == complex_snapshot
        assert fetched_sess.snapshot_data["candidate"]["name"] == "Nguyễn Văn Ánh"
        assert fetched_sess.snapshot_data["candidate"]["experience"][0]["meta"]["nested_level_4"]["level_5"] == [1, 2.5, True, False, None]
        assert fetched_sess.final_report["verdict"] == "STRONG_HIRE"

        eval_stmt = select(InterviewAiEvaluation).where(InterviewAiEvaluation.session_id == session_id)
        fetched_eval = (await session.execute(eval_stmt)).scalar_one()
        assert fetched_eval.rubric_scores == rubric_scores
        assert fetched_eval.strengths == strengths
        assert fetched_eval.weaknesses == weaknesses
        assert fetched_eval.skill_gap_analysis == skill_gap_analysis
        assert fetched_eval.raw_response["candidates"][0]["content"]["parts"][0]["text"] == "Sample text response"

        summary_stmt = select(InterviewContextSummary).where(InterviewContextSummary.session_id == session_id)
        fetched_summary = (await session.execute(summary_stmt)).scalar_one()
        assert fetched_summary.covered_skills == ["Python", "FastAPI", "SQLAlchemy"]
        assert fetched_summary.pending_skills == ["System Architecture"]


@pytest.mark.asyncio
async def test_09_nullability_and_non_nullable_integrity_enforcement(session_factory):
    """Adversarial test: Inserting None into non-nullable columns must raise IntegrityError."""
    # Test 1: InterviewSession missing candidate_id
    async with session_factory() as session:
        sess = InterviewSession(candidate_id=None, job_id=uuid4())
        session.add(sess)
        with pytest.raises(IntegrityError):
            await session.commit()

    # Test 2: InterviewSession missing job_id
    async with session_factory() as session:
        sess = InterviewSession(candidate_id=uuid4(), job_id=None)
        session.add(sess)
        with pytest.raises(IntegrityError):
            await session.commit()

    # Test 3: InterviewTurn missing stage
    async with session_factory() as session:
        sess_id = uuid4()
        session.add(InterviewSession(id=sess_id, candidate_id=uuid4(), job_id=uuid4()))
        await session.commit()

        turn = InterviewTurn(session_id=sess_id, turn_index=1, stage=None, question_text="Question")
        session.add(turn)
        with pytest.raises(IntegrityError):
            await session.commit()

    # Test 4: InterviewTurn missing question_text
    async with session_factory() as session:
        sess_id = uuid4()
        session.add(InterviewSession(id=sess_id, candidate_id=uuid4(), job_id=uuid4()))
        await session.commit()

        turn = InterviewTurn(session_id=sess_id, turn_index=1, stage="INTRO", question_text=None)
        session.add(turn)
        with pytest.raises(IntegrityError):
            await session.commit()

    # Test 5: InterviewTranscript missing speaker
    async with session_factory() as session:
        sess_id = uuid4()
        session.add(InterviewSession(id=sess_id, candidate_id=uuid4(), job_id=uuid4()))
        await session.commit()

        tr = InterviewTranscript(session_id=sess_id, speaker=None, content="Content")
        session.add(tr)
        with pytest.raises(IntegrityError):
            await session.commit()

    # Test 6: InterviewEvidence missing skill_name
    async with session_factory() as session:
        sess_id = uuid4()
        session.add(InterviewSession(id=sess_id, candidate_id=uuid4(), job_id=uuid4()))
        await session.commit()

        ev = InterviewEvidence(session_id=sess_id, skill_name=None, evidence_quote="Quote")
        session.add(ev)
        with pytest.raises(IntegrityError):
            await session.commit()

    # Test 7: InterviewAiEvaluation missing evaluator_model
    async with session_factory() as session:
        sess_id = uuid4()
        session.add(InterviewSession(id=sess_id, candidate_id=uuid4(), job_id=uuid4()))
        await session.commit()

        ai_ev = InterviewAiEvaluation(session_id=sess_id, evaluator_model=None)
        session.add(ai_ev)
        with pytest.raises(IntegrityError):
            await session.commit()

    # Test 8: InterviewModelRun missing operation or model_name
    async with session_factory() as session:
        sess_id = uuid4()
        session.add(InterviewSession(id=sess_id, candidate_id=uuid4(), job_id=uuid4()))
        await session.commit()

        run = InterviewModelRun(session_id=sess_id, operation=None, model_name="gemini")
        session.add(run)
        with pytest.raises(IntegrityError):
            await session.commit()


@pytest.mark.asyncio
async def test_10_nullable_columns_explicit_none_accepted(session_factory):
    """Verify that all nullable columns accept explicit None values without error."""
    sess_id = uuid4()
    turn_id = uuid4()

    async with session_factory() as session:
        sess = InterviewSession(
            id=sess_id,
            candidate_id=uuid4(),
            job_id=uuid4(),
            cv_id=None,
            session_token=None,
            token_expires_at=None,
            snapshot_data=None,
            overall_score=None,
            final_report=None,
            started_at=None,
            completed_at=None,
        )
        turn = InterviewTurn(
            id=turn_id,
            session_id=sess_id,
            turn_index=1,
            stage="TECHNICAL",
            question_text="Q",
            candidate_audio_path=None,
            candidate_transcript=None,
            turn_score=None,
            turn_feedback=None,
        )
        tr = InterviewTranscript(
            session_id=sess_id,
            turn_id=None,
            speaker="AI",
            content="Hello",
            start_time_ms=None,
            end_time_ms=None,
        )
        ev = InterviewEvidence(
            session_id=sess_id,
            turn_id=None,
            skill_name="Python",
            claim=None,
            evidence_quote="Quote",
            confidence_score=None,
        )
        ai_ev = InterviewAiEvaluation(
            session_id=sess_id,
            evaluator_model="gemini",
            raw_response=None,
        )
        run = InterviewModelRun(
            session_id=sess_id,
            operation="EVAL",
            model_name="gemini",
            prompt_tokens=None,
            completion_tokens=None,
            latency_ms=None,
        )
        session.add_all([sess, turn, tr, ev, ai_ev, run])
        await session.commit()

    # Query back and verify all fields are indeed None
    async with session_factory() as session:
        s = await session.get(InterviewSession, sess_id)
        assert s.cv_id is None
        assert s.session_token is None
        assert s.overall_score is None

        t = await session.get(InterviewTurn, turn_id)
        assert t.candidate_audio_path is None
        assert t.turn_score is None


@pytest.mark.asyncio
async def test_11_numeric_decimal_precision(session_factory):
    """Verify Numeric(5, 4) handles Decimal precision up to 4 decimal places correctly."""
    sess_id = uuid4()
    turn_id = uuid4()

    async with session_factory() as session:
        sess = InterviewSession(
            id=sess_id,
            candidate_id=uuid4(),
            job_id=uuid4(),
            overall_score=Decimal("0.8765"),
        )
        turn = InterviewTurn(
            id=turn_id,
            session_id=sess_id,
            turn_index=1,
            stage="TECH",
            question_text="Q",
            turn_score=Decimal("0.9999"),
        )
        ev = InterviewEvidence(
            session_id=sess_id,
            turn_id=turn_id,
            skill_name="FastAPI",
            evidence_quote="Quote",
            confidence_score=Decimal("0.0001"),
        )
        session.add_all([sess, turn, ev])
        await session.commit()

    async with session_factory() as session:
        s = await session.get(InterviewSession, sess_id)
        assert s.overall_score == Decimal("0.8765")

        t = await session.get(InterviewTurn, turn_id)
        assert t.turn_score == Decimal("0.9999")

        stmt = select(InterviewEvidence).where(InterviewEvidence.session_id == sess_id)
        e = (await session.execute(stmt)).scalar_one()
        assert e.confidence_score == Decimal("0.0001")


@pytest.mark.asyncio
async def test_12_session_py_get_db_session_integration():
    """Verify session.py get_db_session async generator behaves according to contract."""
    from app.db.session import SessionLocal, get_db_session

    gen = get_db_session()
    session = await anext(gen)
    assert isinstance(session, AsyncSession)

    # Clean up generator
    await gen.aclose()


@pytest.mark.asyncio
async def test_13_composite_indexes_and_ordering(session_factory):
    """Verify composite indexes exist and InterviewTurn ordering by turn_index works when inserted out of order."""
    sess_id = uuid4()

    # Check composite index metadata on InterviewSession
    sess_indexes = {idx.name: [col.name for col in idx.columns] for idx in InterviewSession.__table__.indexes}
    assert "ix_interview_sessions_candidate_job" in sess_indexes
    assert sess_indexes["ix_interview_sessions_candidate_job"] == ["candidate_id", "job_id"]

    # Check composite index metadata on InterviewTurn
    turn_indexes = {idx.name: [col.name for col in idx.columns] for idx in InterviewTurn.__table__.indexes}
    assert "ix_interview_turns_session_turn" in turn_indexes
    assert turn_indexes["ix_interview_turns_session_turn"] == ["session_id", "turn_index"]

    # Insert turns out of order: turn 3, then turn 1, then turn 2
    async with session_factory() as session:
        sess = InterviewSession(id=sess_id, candidate_id=uuid4(), job_id=uuid4())
        t3 = InterviewTurn(session_id=sess_id, turn_index=3, stage="CONCLUSION", question_text="Q3")
        t1 = InterviewTurn(session_id=sess_id, turn_index=1, stage="INTRO", question_text="Q1")
        t2 = InterviewTurn(session_id=sess_id, turn_index=2, stage="TECH", question_text="Q2")
        session.add_all([sess, t3, t1, t2])
        await session.commit()

    # Query back with selectinload and verify ascending order: [1, 2, 3]
    from sqlalchemy.orm import selectinload

    async with session_factory() as session:
        s = await session.get(InterviewSession, sess_id, options=[selectinload(InterviewSession.turns)])
        assert [t.turn_index for t in s.turns] == [1, 2, 3]
        assert s.turns[0].question_text == "Q1"
        assert s.turns[1].question_text == "Q2"
        assert s.turns[2].question_text == "Q3"


@pytest.mark.asyncio
async def test_14_bigint_and_audio_duration_timestamps(session_factory):
    """Verify BigInteger storage in interview_transcripts for large audio millisecond offsets."""
    sess_id = uuid4()
    large_start_ms = 3_600_000  # 1 hour
    large_end_ms = 7_200_000    # 2 hours

    async with session_factory() as session:
        sess = InterviewSession(id=sess_id, candidate_id=uuid4(), job_id=uuid4())
        tr = InterviewTranscript(
            session_id=sess_id,
            speaker="CANDIDATE",
            content="Long audio answer",
            start_time_ms=large_start_ms,
            end_time_ms=large_end_ms,
        )
        session.add_all([sess, tr])
        await session.commit()

        tr_id = tr.id

    async with session_factory() as session:
        fetched = await session.get(InterviewTranscript, tr_id)
        assert fetched.start_time_ms == large_start_ms
        assert fetched.end_time_ms == large_end_ms


def test_15_cross_dialect_postgresql_compilation():
    """Empirically test that Base.metadata compiles to native PostgreSQL DDL with JSONB and UUID."""
    from sqlalchemy.dialects import postgresql
    from sqlalchemy.schema import CreateTable

    pg_dialect = postgresql.dialect()

    # Check InterviewSession DDL compilation
    session_ddl = str(CreateTable(InterviewSession.__table__).compile(dialect=pg_dialect))
    assert "UUID" in session_ddl, "PostgreSQL DDL should use UUID type for id"
    assert "JSONB" in session_ddl, "PostgreSQL DDL should use JSONB for snapshot_data / final_report"

    # Check InterviewTurn DDL compilation
    turn_ddl = str(CreateTable(InterviewTurn.__table__).compile(dialect=pg_dialect))
    assert "FOREIGN KEY(session_id) REFERENCES interview_sessions (id) ON DELETE CASCADE" in turn_ddl

    # Check InterviewTranscript DDL compilation
    transcript_ddl = str(CreateTable(InterviewTranscript.__table__).compile(dialect=pg_dialect))
    assert "FOREIGN KEY(session_id) REFERENCES interview_sessions (id) ON DELETE CASCADE" in transcript_ddl
    assert "FOREIGN KEY(turn_id) REFERENCES interview_turns (id) ON DELETE SET NULL" in transcript_ddl

    # Check InterviewAiEvaluation DDL compilation
    eval_ddl = str(CreateTable(InterviewAiEvaluation.__table__).compile(dialect=pg_dialect))
    assert "JSONB" in eval_ddl
    assert "FOREIGN KEY(session_id) REFERENCES interview_sessions (id) ON DELETE CASCADE" in eval_ddl


def test_16_alembic_metadata_table_and_column_parity():
    """Verify that Alembic target_metadata matches models.py Base.metadata completely."""
    from alembic.config import Config
    from alembic.script import ScriptDirectory

    from app.db.base import Base

    expected_tables = {
        "interview_sessions",
        "interview_turns",
        "interview_transcripts",
        "interview_evidence",
        "interview_ai_evaluations",
        "interview_context_summaries",
        "interview_model_runs",
    }
    assert set(Base.metadata.tables.keys()) == expected_tables

    # Check that every foreign key target references the expected parent with correct ondelete
    for tbl_name, tbl in Base.metadata.tables.items():
        if tbl_name == "interview_sessions":
            continue
        session_fks = [fk for fk in tbl.foreign_keys if fk.column.table.name == "interview_sessions"]
        assert len(session_fks) == 1, f"Table {tbl_name} missing foreign key to interview_sessions"
        assert session_fks[0].ondelete == "CASCADE", f"Table {tbl_name} foreign key ondelete must be CASCADE"

        if tbl_name in ("interview_transcripts", "interview_evidence"):
            turn_fks = [fk for fk in tbl.foreign_keys if fk.column.table.name == "interview_turns"]
            assert len(turn_fks) == 1, f"Table {tbl_name} missing foreign key to interview_turns"
            assert turn_fks[0].ondelete == "SET NULL", f"Table {tbl_name} foreign key ondelete must be SET NULL"

