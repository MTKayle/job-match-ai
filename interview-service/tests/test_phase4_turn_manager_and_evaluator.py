"""Unit and integration tests for Phase 4: Turn Management, Evidence Collector & Rubric Evaluation."""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import UUID, uuid4

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.ai.evaluator import (
    RUBRIC_WEIGHTS,
    EvaluatedEvidenceItem,
    EvaluationOutputSchema,
    InterviewEvaluator,
    RubricItemScore,
    map_verdict,
)
from app.ai.state_machine import InterviewStage
from app.ai.turn_manager import (
    SessionTurnTracker,
    TurnManager,
    determine_stage_for_turn,
)
from app.db.models import (
    InterviewAiEvaluation,
    InterviewEvidence,
    InterviewSession,
    InterviewTranscript,
    InterviewTurn,
)
from app.db.session import SessionLocal


def test_determine_stage_with_cv():
    """Verify stage progression with CV: starts at CV_VERIFICATION, then TECHNICAL_SKILL_ASSESSMENT and CLOSING."""
    assert determine_stage_for_turn(has_cv=True, turn_index=1, max_questions=5) == InterviewStage.CV_VERIFICATION
    assert determine_stage_for_turn(has_cv=True, turn_index=2, max_questions=5) == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    assert determine_stage_for_turn(has_cv=True, turn_index=5, max_questions=5) == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    # Beyond budget returns CLOSING
    assert determine_stage_for_turn(has_cv=True, turn_index=6, max_questions=5) == InterviewStage.CLOSING


def test_determine_stage_without_cv_pure_jd():
    """Verify Pure JD practice skips CV verification and begins with technical skill assessment."""
    assert determine_stage_for_turn(has_cv=False, turn_index=1, max_questions=5) == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    assert determine_stage_for_turn(has_cv=False, turn_index=2, max_questions=5) == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    assert determine_stage_for_turn(has_cv=False, turn_index=5, max_questions=5) == InterviewStage.TECHNICAL_SKILL_ASSESSMENT
    assert determine_stage_for_turn(has_cv=False, turn_index=6, max_questions=5) == InterviewStage.CLOSING


def test_rubric_weights_sum_to_one():
    """Verify rubric weights sum up to exactly 1.00."""
    total = sum(RUBRIC_WEIGHTS.values())
    assert abs(total - 1.0) < 1e-6


def test_map_verdict():
    """Verify score to verdict mapping."""
    assert map_verdict(0.92) == "STRONG_HIRE"
    assert map_verdict(0.85) == "STRONG_HIRE"
    assert map_verdict(0.75) == "HIRE"
    assert map_verdict(0.70) == "HIRE"
    assert map_verdict(0.60) == "LEAN_HIRE"
    assert map_verdict(0.55) == "LEAN_HIRE"
    assert map_verdict(0.45) == "LEAN_NO_HIRE"
    assert map_verdict(0.40) == "LEAN_NO_HIRE"
    assert map_verdict(0.35) == "NO_HIRE"


@pytest.mark.asyncio
async def test_record_transcript_chunks(db_session):
    """Verify persistence of transcript chunks in interview_transcripts table."""
    session_id = uuid4()
    session = InterviewSession(
        id=session_id,
        candidate_id=uuid4(),
        job_id=uuid4(),
        interview_type="PRACTICE",
        status="ACTIVE",
        mode="TEXT",
    )
    db_session.add(session)
    await db_session.commit()

    t1 = await TurnManager.record_transcript(
        session_id=session_id,
        speaker="AI",
        content="Hello! Can you introduce a project you worked on?",
        db=db_session,
    )
    assert t1.id is not None
    assert t1.speaker == "AI"
    assert "introduce" in t1.content

    t2 = await TurnManager.record_transcript(
        session_id=session_id,
        speaker="CANDIDATE",
        content="I built an e-commerce platform using Spring Boot and PostgreSQL.",
        db=db_session,
    )
    assert t2.speaker == "CANDIDATE"
    assert "Spring Boot" in t2.content

    # Verify DB query
    stmt = select(InterviewTranscript).where(InterviewTranscript.session_id == session_id)
    res = await db_session.execute(stmt)
    transcripts = list(res.scalars().all())
    assert len(transcripts) == 2


@pytest.mark.asyncio
async def test_start_and_complete_turn(db_session):
    """Verify creating a turn and completing it with candidate transcript and score."""
    session_id = uuid4()
    session = InterviewSession(
        id=session_id,
        candidate_id=uuid4(),
        job_id=uuid4(),
        interview_type="PRACTICE",
        status="ACTIVE",
        mode="TEXT",
        current_state="INTRODUCTION",
    )
    db_session.add(session)
    await db_session.commit()

    turn = await TurnManager.start_or_get_turn(
        session_id=session_id,
        turn_index=1,
        stage=InterviewStage.CV_VERIFICATION,
        question_text="Tell me about your Kafka experience.",
        db=db_session,
    )
    assert turn.turn_index == 1
    assert turn.stage == InterviewStage.CV_VERIFICATION
    assert turn.question_text == "Tell me about your Kafka experience."

    completed_turn = await TurnManager.complete_turn(
        session_id=session_id,
        turn_index=1,
        candidate_transcript="We used Kafka for asynchronous payment event streaming.",
        turn_score=0.85,
        turn_feedback="Good concise explanation.",
        db=db_session,
    )
    assert completed_turn is not None
    assert completed_turn.candidate_transcript == "We used Kafka for asynchronous payment event streaming."
    assert completed_turn.turn_score == Decimal("0.8500")
    assert completed_turn.turn_feedback == "Good concise explanation."


@pytest.mark.asyncio
async def test_extract_and_record_evidence(db_session):
    """Verify evidence quotes are extracted from candidate responses matching target skills."""
    session_id = uuid4()
    session = InterviewSession(
        id=session_id,
        candidate_id=uuid4(),
        job_id=uuid4(),
        interview_type="PRACTICE",
        status="ACTIVE",
        mode="TEXT",
    )
    db_session.add(session)
    await db_session.commit()

    turn = await TurnManager.start_or_get_turn(
        session_id=session_id,
        turn_index=1,
        stage="TECHNICAL_DEEP_DIVE",
        question_text="Tell me about your tech stack.",
        db=db_session,
    )

    answer = (
        "In my previous project, we adopted Spring Boot to build microservices. "
        "We optimized database queries using PostgreSQL indexes and partition tables. "
        "I also wrote unit tests with JUnit 5."
    )
    target_skills = ["Spring Boot", "PostgreSQL", "Docker"]

    evidence_list = await TurnManager.extract_and_record_evidence(
        session_id=session_id,
        turn_id=turn.id,
        answer_text=answer,
        target_skills=target_skills,
        db=db_session,
    )

    assert len(evidence_list) == 2  # Spring Boot and PostgreSQL found, Docker not mentioned
    skills_found = {ev.skill_name for ev in evidence_list}
    assert "Spring Boot" in skills_found
    assert "PostgreSQL" in skills_found
    assert "Docker" not in skills_found


@pytest.mark.asyncio
async def test_session_turn_tracker_progression(db_session):
    """Verify in-memory SessionTurnTracker coordinates turn buffers and stage transitions."""
    session_id = uuid4()
    session = InterviewSession(
        id=session_id,
        candidate_id=uuid4(),
        job_id=uuid4(),
        interview_type="PRACTICE",
        status="ACTIVE",
        mode="TEXT",
    )
    db_session.add(session)
    await db_session.commit()

    tracker = SessionTurnTracker(
        session_id=session_id,
        has_cv=True,
        max_questions=3,
        language="vi",
        required_skills=["Java", "Spring Boot"],
        db=db_session,
    )

    await tracker.init_turn("Question 1: Explain your Java experience.")
    assert tracker.current_turn_index == 1
    assert tracker.current_stage == InterviewStage.CV_VERIFICATION

    await tracker.on_ai_transcript("Question 1:")
    await tracker.on_ai_transcript(" Explain your Java experience.")

    await tracker.on_candidate_transcript("I have 2 years of Java experience")
    await tracker.on_candidate_transcript(" building high throughput APIs.")

    turn1 = await tracker.finalize_current_turn(turn_score=0.8)
    assert turn1 is not None
    assert tracker.current_turn_index == 2
    assert tracker.current_stage == InterviewStage.TECHNICAL_DEEP_DIVE
    assert len(tracker.completed_turns) == 1
    assert not tracker.is_finished

    # Finalize Turn 2 and Turn 3 to test budget completion
    await tracker.init_turn("Question 2")
    await tracker.on_candidate_transcript("My answer 2")
    await tracker.finalize_current_turn(turn_score=0.75)

    await tracker.init_turn("Question 3")
    await tracker.on_candidate_transcript("My answer 3")
    await tracker.finalize_current_turn(turn_score=0.85)

    assert tracker.current_turn_index == 4
    assert tracker.is_finished


@pytest.mark.asyncio
async def test_interview_evaluator_full_flow(db_session):
    """Verify InterviewEvaluator generates rubric scores, updates session COMPLETED, and saves ai_evaluations."""
    session_id = uuid4()
    candidate_id = uuid4()
    job_id = uuid4()

    session = InterviewSession(
        id=session_id,
        candidate_id=candidate_id,
        job_id=job_id,
        interview_type="PRACTICE",
        status="ACTIVE",
        mode="TEXT",
        snapshot_data={
            "candidate": {"name": "Trần Thị B", "skills": ["React", "TypeScript"]},
            "job": {
                "title": "Frontend Engineer",
                "level": "JUNIOR",
                "requirements": [{"name": "React", "isRequired": True}, {"name": "TypeScript", "isRequired": True}],
            },
        },
    )
    db_session.add(session)
    await db_session.commit()

    # Add 2 turns
    t1 = InterviewTurn(
        id=uuid4(),
        session_id=session_id,
        turn_index=1,
        stage=InterviewStage.CV_VERIFICATION,
        question_text="How do you manage state in React applications?",
        candidate_transcript="I use Redux Toolkit and Zustand for global state, and useState/useReducer for local state.",
        turn_score=Decimal("0.8500"),
        created_at=datetime.now(UTC),
    )
    t2 = InterviewTurn(
        id=uuid4(),
        session_id=session_id,
        turn_index=2,
        stage=InterviewStage.TECHNICAL_DEEP_DIVE,
        question_text="What are TypeScript generics and when do you use them?",
        candidate_transcript="Generics allow building reusable components and functions while maintaining strict type safety.",
        turn_score=Decimal("0.8000"),
        created_at=datetime.now(UTC),
    )
    db_session.add_all([t1, t2])
    await db_session.commit()

    # Mock Gemini provider structured evaluation
    mock_provider = MagicMock()
    mock_output = EvaluationOutputSchema(
        technical_competence=RubricItemScore(score=0.85, feedback="Vững kiến thức React và TypeScript."),
        problem_solving=RubricItemScore(score=0.80, feedback="Biết lựa chọn công cụ quản lý state phù hợp."),
        practical_evidence=RubricItemScore(score=0.75, feedback="Nêu được kinh nghiệm thực tế với Redux/Zustand."),
        communication=RubricItemScore(score=0.90, feedback="Trình bày tự tin, rõ ràng."),
        skill_match=RubricItemScore(score=0.85, feedback="Rất phù hợp với yêu cầu Frontend Junior."),
        summary="Ứng viên thể hiện năng lực tốt cho vị trí Frontend Engineer.",
        strengths=["Khả năng giải thích cấu trúc code mạch lạc", "Thành thạo React modern hooks"],
        improvements=["Nên tìm hiểu sâu hơn về Web Vitals và Bundle Optimization"],
        met_skills=["React", "TypeScript"],
        missing_skills=[],
        evidences=[
            EvaluatedEvidenceItem(
                skill_name="React",
                claim="Ứng viên giải thích rõ ràng việc lựa chọn Redux Toolkit và Zustand cho global state.",
                evidence_quote="I use Redux Toolkit and Zustand for global state, and useState/useReducer for local state.",
                turn_index=1,
                confidence_score=0.85,
            ),
            EvaluatedEvidenceItem(
                skill_name="TypeScript",
                claim="Nắm được mục đích của generics trong việc tái sử dụng component an toàn kiểu dữ liệu.",
                evidence_quote="Generics allow building reusable components and functions while maintaining strict type safety.",
                turn_index=2,
                confidence_score=0.80,
            ),
        ],
    )
    mock_provider.generate_structured = AsyncMock(return_value=mock_output)
    mock_provider.model_name = "gemini-3.5-flash-lite"

    evaluator = InterviewEvaluator(provider=mock_provider)

    # Patch Java callback to avoid real HTTP call in unit test
    with patch.object(evaluator, "_send_java_callback", new_callable=AsyncMock) as mock_callback:
        report = await evaluator.evaluate_session(session_id, db=db_session)

        assert report["overall_score"] > 0.8
        assert report["verdict"] == "HIRE" or report["verdict"] == "STRONG_HIRE"
        assert "technical_competence" in report["rubric_scores"]
        assert len(report["strengths"]) >= 1
        assert report["evidence_count"] == 2
        assert len(report["evidences"]) == 2
        assert report["evidences"][0]["skill_name"] == "React"

        mock_callback.assert_awaited_once()

    # Verify Database state
    sess = (await db_session.execute(select(InterviewSession).where(InterviewSession.id == session_id))).scalar_one()
    assert sess.status == "COMPLETED"
    assert sess.completed_at is not None
    assert sess.overall_score is not None
    assert sess.final_report is not None

    # Verify interview_evidence persisted in DB from structured evaluation
    ev_stmt = select(InterviewEvidence).where(InterviewEvidence.session_id == session_id).order_by(InterviewEvidence.created_at.asc())
    ev_rows = list((await db_session.execute(ev_stmt)).scalars().all())
    assert len(ev_rows) == 2
    assert ev_rows[0].skill_name == "React"
    assert ev_rows[0].turn_id == t1.id
    assert "Redux Toolkit" in ev_rows[0].evidence_quote
    assert ev_rows[1].skill_name == "TypeScript"
    assert ev_rows[1].turn_id == t2.id

    ai_eval = (await db_session.execute(select(InterviewAiEvaluation).where(InterviewAiEvaluation.session_id == session_id))).scalar_one()
    assert ai_eval.evaluator_model == "gemini-3.5-flash-lite"
    assert "technical_competence" in ai_eval.rubric_scores


@pytest.mark.asyncio
async def test_start_or_get_turn_syncs_stage_for_existing_turn(db_session):
    """Verify start_or_get_turn updates stage on an existing turn if adaptive state transitioned."""
    session_id = uuid4()
    session = InterviewSession(
        id=session_id,
        candidate_id=uuid4(),
        job_id=uuid4(),
        interview_type="PRACTICE",
        status="ACTIVE",
        mode="TEXT",
        current_state=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
    )
    db_session.add(session)
    await db_session.commit()

    first = await TurnManager.start_or_get_turn(
        session_id=session_id,
        turn_index=28,
        stage=InterviewStage.TECHNICAL_SKILL_ASSESSMENT,
        db=db_session,
    )
    assert first.stage == InterviewStage.TECHNICAL_SKILL_ASSESSMENT

    synced = await TurnManager.start_or_get_turn(
        session_id=session_id,
        turn_index=28,
        stage=InterviewStage.PROBLEM_SOLVING,
        db=db_session,
    )
    assert synced.id == first.id
    assert synced.stage == InterviewStage.PROBLEM_SOLVING
