"""Turn Management, Progression Tracking & DB Persistence for AI Mock Interviews.

Handles:
- Real-time transcript chunk recording (AI & Candidate speech).
- Turn creation, progression, and completion.
- Dynamic stage mapping (honoring CV presence vs Pure JD).
- Evidence quote extraction and storage.
- Session state tracking (current_state, turns_in_state).
"""

from __future__ import annotations

import logging
import re
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.state_machine import InterviewStage
from app.db.models import (
    InterviewEvidence,
    InterviewSession,
    InterviewTranscript,
    InterviewTurn,
)
from app.db.session import SessionLocal

logger = logging.getLogger(__name__)


def determine_stage_for_turn(has_cv: bool, turn_index: int, max_questions: int | None = None) -> str:
    """Deprecated fallback mapping for old callers without competency state.

    The cascaded orchestrator supplies its validated evidence-driven stage directly.
    This helper therefore only returns one of the permitted canonical stages.
    """
    if max_questions is not None and max_questions > 0 and turn_index > max_questions:
        return InterviewStage.CLOSING
    if turn_index == 1 and has_cv:
        return InterviewStage.CV_VERIFICATION
    return InterviewStage.TECHNICAL_SKILL_ASSESSMENT


class TurnManager:
    """Handles database persistence for turns, transcripts, and evidence extraction."""

    @staticmethod
    async def record_transcript(
        session_id: UUID,
        speaker: str,
        content: str,
        turn_id: UUID | None = None,
        start_time_ms: int | None = None,
        end_time_ms: int | None = None,
        db: AsyncSession | None = None,
    ) -> InterviewTranscript:
        """Persist a single transcript segment (AI or CANDIDATE) to interview_transcripts."""
        transcript = InterviewTranscript(
            id=uuid4(),
            session_id=session_id,
            turn_id=turn_id,
            speaker=speaker.upper(),
            content=content.strip(),
            start_time_ms=start_time_ms,
            end_time_ms=end_time_ms,
            created_at=datetime.now(UTC),
        )

        try:
            if db:
                db.add(transcript)
                await db.commit()
                await db.refresh(transcript)
                return transcript

            async with SessionLocal() as local_db:
                local_db.add(transcript)
                await local_db.commit()
                await local_db.refresh(transcript)
                return transcript
        except Exception as exc:
            logger.warning("TurnManager.record_transcript DB warning: %s", exc)
            return transcript

    @staticmethod
    async def start_or_get_turn(
        session_id: UUID,
        turn_index: int,
        stage: str,
        question_text: str = "",
        db: AsyncSession | None = None,
    ) -> InterviewTurn:
        """Create or retrieve a turn row and synchronize session state."""

        async def _execute(session: AsyncSession) -> InterviewTurn:
            stmt = select(InterviewTurn).where(
                InterviewTurn.session_id == session_id,
                InterviewTurn.turn_index == turn_index,
            )
            res = await session.execute(stmt)
            existing = res.scalar_one_or_none()

            if existing:
                changed = False
                if stage and existing.stage != stage:
                    existing.stage = stage
                    changed = True
                if question_text and not existing.question_text:
                    existing.question_text = question_text
                    changed = True
                if changed:
                    await session.commit()
                    await session.refresh(existing)
                return existing

            turn = InterviewTurn(
                id=uuid4(),
                session_id=session_id,
                turn_index=turn_index,
                stage=stage,
                question_text=question_text,
                created_at=datetime.now(UTC),
            )
            session.add(turn)

            # Synchronize session current_state & turns_in_state
            sess_stmt = select(InterviewSession).where(InterviewSession.id == session_id)
            sess_res = await session.execute(sess_stmt)
            sess = sess_res.scalar_one_or_none()
            if sess:
                if sess.current_state != stage:
                    sess.current_state = stage
                    sess.turns_in_state = 1
                    sess.followups_in_state = 0
                else:
                    sess.turns_in_state += 1

            await session.commit()
            await session.refresh(turn)
            return turn

        try:
            if db:
                return await _execute(db)
            async with SessionLocal() as local_db:
                return await _execute(local_db)
        except Exception as exc:
            logger.warning("TurnManager.start_or_get_turn DB warning: %s", exc)
            return InterviewTurn(
                id=uuid4(),
                session_id=session_id,
                turn_index=turn_index,
                stage=stage,
                question_text=question_text,
                created_at=datetime.now(UTC),
            )

    @staticmethod
    async def update_turn_question(
        turn_id: UUID,
        question_text: str,
        db: AsyncSession | None = None,
    ) -> None:
        """Update question_text for an active turn once AI speech completes."""
        clean_q = question_text.strip()
        if not clean_q:
            return

        async def _execute(session: AsyncSession) -> None:
            stmt = select(InterviewTurn).where(InterviewTurn.id == turn_id)
            res = await session.execute(stmt)
            turn = res.scalar_one_or_none()
            if turn and (not turn.question_text or turn.question_text != clean_q):
                turn.question_text = clean_q
                await session.commit()

        try:
            if db:
                await _execute(db)
            else:
                async with SessionLocal() as local_db:
                    await _execute(local_db)
        except Exception as exc:
            logger.warning("TurnManager.update_turn_question DB warning: %s", exc)

    @staticmethod
    async def complete_turn(
        session_id: UUID,
        turn_index: int,
        candidate_transcript: str,
        turn_score: float | None = None,
        turn_feedback: str | None = None,
        db: AsyncSession | None = None,
    ) -> InterviewTurn | None:
        """Update a turn with candidate's final response transcript, score, and feedback."""

        async def _execute(session: AsyncSession) -> InterviewTurn | None:
            stmt = select(InterviewTurn).where(
                InterviewTurn.session_id == session_id,
                InterviewTurn.turn_index == turn_index,
            )
            res = await session.execute(stmt)
            turn = res.scalar_one_or_none()
            if not turn:
                logger.warning("Turn %d not found for session %s to complete.", turn_index, session_id)
                return None

            turn.candidate_transcript = candidate_transcript.strip()
            if turn_score is not None:
                turn.turn_score = Decimal(str(round(max(0.0, min(1.0, turn_score)), 4)))
            if turn_feedback:
                turn.turn_feedback = turn_feedback.strip()

            await session.commit()
            await session.refresh(turn)
            return turn

        try:
            if db:
                return await _execute(db)
            async with SessionLocal() as local_db:
                return await _execute(local_db)
        except Exception as exc:
            logger.warning("TurnManager.complete_turn DB warning: %s", exc)
            return InterviewTurn(
                id=uuid4(),
                session_id=session_id,
                turn_index=turn_index,
                candidate_transcript=candidate_transcript.strip(),
                created_at=datetime.now(UTC),
            )

    @staticmethod
    async def record_evidence(
        session_id: UUID,
        turn_id: UUID | None,
        skill_name: str,
        evidence_quote: str,
        claim: str | None = None,
        confidence_score: float = 0.85,
        db: AsyncSession | None = None,
    ) -> InterviewEvidence:
        """Record concrete evidence extracted from candidate answers mapped to skills."""
        evidence = InterviewEvidence(
            id=uuid4(),
            session_id=session_id,
            turn_id=turn_id,
            skill_name=skill_name.strip(),
            claim=claim.strip() if claim else None,
            evidence_quote=evidence_quote.strip(),
            confidence_score=Decimal(str(round(max(0.0, min(1.0, confidence_score)), 4))),
            created_at=datetime.now(UTC),
        )

        try:
            if db:
                db.add(evidence)
                await db.commit()
                await db.refresh(evidence)
                return evidence

            async with SessionLocal() as local_db:
                local_db.add(evidence)
                await local_db.commit()
                await local_db.refresh(evidence)
                return evidence
        except Exception as exc:
            logger.warning("TurnManager.record_evidence DB warning: %s", exc)
            return evidence

    @staticmethod
    async def extract_and_record_evidence(
        session_id: UUID,
        turn_id: UUID | None,
        answer_text: str,
        target_skills: list[str],
        db: AsyncSession | None = None,
    ) -> list[InterviewEvidence]:
        """Extract candidate quotes relevant to target skills and persist them."""
        if not answer_text or not target_skills:
            return []

        recorded: list[InterviewEvidence] = []
        sentences = re.split(r"[.!?\n]+", answer_text)

        for skill in target_skills:
            if not skill or len(skill.strip()) < 2:
                continue
            skill_pattern = re.compile(rf"\b{re.escape(skill.strip())}\b", re.IGNORECASE)
            matching_sentences = [s.strip() for s in sentences if skill_pattern.search(s)]

            if matching_sentences:
                quote = " ".join(matching_sentences[:2]).strip()
                if quote:
                    ev = await TurnManager.record_evidence(
                        session_id=session_id,
                        turn_id=turn_id,
                        skill_name=skill,
                        evidence_quote=quote,
                        claim=f"Demonstrated practical experience with {skill}",
                        confidence_score=0.85,
                        db=db,
                    )
                    recorded.append(ev)

        return recorded

    @staticmethod
    async def persist_adaptive_assessment(
        session_id: UUID,
        assessment_state: dict[str, Any],
        current_state: str,
        turns_in_state: int,
        followups_in_state: int,
        db: AsyncSession | None = None,
    ) -> None:
        """Persist the compact competency ledger alongside the existing session snapshot.

        The JD snapshot is already the durable source of competency objectives. Keeping
        the derived ledger with it avoids a parallel interview engine or a new session
        table while making reconnects and backend validation deterministic.
        """
        async def _execute(session: AsyncSession) -> None:
            result = await session.execute(
                select(InterviewSession).where(InterviewSession.id == session_id)
            )
            interview_session = result.scalar_one_or_none()
            if not interview_session:
                return
            snapshot = dict(interview_session.snapshot_data or {})
            snapshot["adaptive_assessment"] = assessment_state
            interview_session.snapshot_data = snapshot
            interview_session.current_state = current_state
            interview_session.turns_in_state = turns_in_state
            interview_session.followups_in_state = followups_in_state
            await session.commit()

        try:
            if db:
                await _execute(db)
            else:
                async with SessionLocal() as local_db:
                    await _execute(local_db)
        except Exception as exc:
            logger.warning("TurnManager.persist_adaptive_assessment DB warning: %s", exc)


class SessionTurnTracker:
    """In-memory stateful coordinator for live WebSocket Q&A streaming."""

    def __init__(
        self,
        session_id: UUID,
        has_cv: bool = True,
        max_questions: int | None = None,
        language: str = "flexible",
        required_skills: list[str] | None = None,
        db: AsyncSession | None = None,
        initial_turn_index: int = 1,
    ) -> None:
        self.session_id = session_id
        self.has_cv = has_cv
        self.max_questions = max_questions
        self.language = language
        self.required_skills = required_skills or []
        self.db = db

        self.current_turn_index: int = initial_turn_index
        self.current_turn_id: UUID | None = None
        self.current_stage: str = determine_stage_for_turn(has_cv, initial_turn_index, max_questions)

        self._ai_buffer: list[str] = []
        self._candidate_buffer: list[str] = []
        self._current_turn_ai_text: list[str] = []
        self._current_turn_candidate_text: list[str] = []
        self.completed_turns: list[dict[str, Any]] = []

    async def _ensure_turn_initialized(self, db: AsyncSession | None = None) -> None:
        if self.current_turn_id is None:
            await self.init_turn(db=db)

    async def init_turn(
        self,
        question_text: str = "",
        stage: str | None = None,
        db: AsyncSession | None = None,
    ) -> InterviewTurn:
        """Initialize the active turn in DB and memory."""
        active_db = db or self.db
        active_stage = stage or self.current_stage or determine_stage_for_turn(
            self.has_cv, self.current_turn_index, self.max_questions
        )
        self.current_stage = active_stage
        turn = await TurnManager.start_or_get_turn(
            session_id=self.session_id,
            turn_index=self.current_turn_index,
            stage=active_stage,
            question_text=question_text,
            db=active_db,
        )
        self.current_turn_id = turn.id
        return turn

    async def on_ai_transcript(self, text: str, db: AsyncSession | None = None) -> None:
        """Handle incoming AI speech transcript segment (buffers in-memory)."""
        active_db = db or self.db
        clean = text.strip()
        if clean:
            await self._ensure_turn_initialized(active_db)
            if self._candidate_buffer:
                await self.flush_candidate_transcript(active_db)
            self._ai_buffer.append(clean)
            self._current_turn_ai_text.append(clean)

    async def on_candidate_transcript(self, text: str, db: AsyncSession | None = None) -> None:
        """Handle incoming Candidate speech transcript segment (buffers in-memory)."""
        active_db = db or self.db
        clean = text.strip()
        if clean:
            await self._ensure_turn_initialized(active_db)
            if self._ai_buffer:
                await self.flush_ai_transcript(active_db)
            self._candidate_buffer.append(clean)
            self._current_turn_candidate_text.append(clean)

    async def flush_ai_transcript(self, db: AsyncSession | None = None) -> InterviewTranscript | None:
        """Commit buffered AI speech as a single complete utterance row in DB."""
        if not self._ai_buffer:
            return None
        active_db = db or self.db
        full_text = re.sub(r"\s{2,}", " ", " ".join(self._ai_buffer)).strip()
        full_text = re.sub(r"\s+([,.;:!?])", r"\1", full_text)
        self._ai_buffer.clear()
        if not full_text:
            return None

        await self._ensure_turn_initialized(active_db)
        transcript = await TurnManager.record_transcript(
            session_id=self.session_id,
            speaker="AI",
            content=full_text,
            turn_id=self.current_turn_id,
            db=active_db,
        )
        if self.current_turn_id:
            await TurnManager.update_turn_question(
                turn_id=self.current_turn_id,
                question_text=full_text,
                db=active_db,
            )
        return transcript

    async def flush_candidate_transcript(self, db: AsyncSession | None = None) -> InterviewTranscript | None:
        """Commit buffered Candidate speech as a single complete utterance row in DB."""
        if not self._candidate_buffer:
            return None
        active_db = db or self.db
        full_text = " ".join(self._candidate_buffer).strip()
        self._candidate_buffer.clear()
        if not full_text:
            return None

        await self._ensure_turn_initialized(active_db)
        return await TurnManager.record_transcript(
            session_id=self.session_id,
            speaker="CANDIDATE",
            content=full_text,
            turn_id=self.current_turn_id,
            db=active_db,
        )

    async def finalize_current_turn(
        self,
        turn_score: float | None = None,
        feedback: str | None = None,
        db: AsyncSession | None = None,
    ) -> InterviewTurn | None:
        """Commit candidate's answer and AI's question for the active turn, then prepare next."""
        active_db = db or self.db
        await self._ensure_turn_initialized(active_db)

        # Flush any uncommitted utterance rows to DB
        if self._ai_buffer:
            await self.flush_ai_transcript(active_db)
        if self._candidate_buffer:
            await self.flush_candidate_transcript(active_db)

        # Retrieve full text from turn accumulators (retained across flushes)
        ai_question = re.sub(r"\s{2,}", " ", " ".join(self._current_turn_ai_text)).strip()
        ai_question = re.sub(r"\s+([,.;:!?])", r"\1", ai_question)
        candidate_answer = re.sub(r"\s{2,}", " ", " ".join(self._current_turn_candidate_text)).strip()

        turn = await TurnManager.complete_turn(
            session_id=self.session_id,
            turn_index=self.current_turn_index,
            candidate_transcript=candidate_answer,
            turn_score=turn_score,
            turn_feedback=feedback,
            db=active_db,
        )

        # Extract evidence for target skills
        if candidate_answer and self.required_skills:
            await TurnManager.extract_and_record_evidence(
                session_id=self.session_id,
                turn_id=self.current_turn_id,
                answer_text=candidate_answer,
                target_skills=self.required_skills,
                db=active_db,
            )

        self.completed_turns.append({
            "turn_index": self.current_turn_index,
            "stage": self.current_stage,
            "question": ai_question,
            "answer": candidate_answer,
            "score": turn_score,
        })

        # Advance to next turn index
        self.current_turn_index += 1
        self.current_turn_id = None
        self._ai_buffer.clear()
        self._candidate_buffer.clear()
        self._current_turn_ai_text.clear()
        self._current_turn_candidate_text.clear()

        # Update stage for next question only if unset (prevent overwriting active adaptive stage)
        if not self.current_stage:
            self.current_stage = determine_stage_for_turn(
                self.has_cv, self.current_turn_index, self.max_questions
            )
        return turn

    @property
    def has_candidate_answer(self) -> bool:
        """Return True if current turn has accumulated candidate answer text."""
        return bool(self._current_turn_candidate_text or self._candidate_buffer)

    @property
    def is_finished(self) -> bool:
        """Return True only when an explicit positive turn budget has been exceeded."""
        if self.max_questions is None or self.max_questions <= 0:
            return False
        return self.current_turn_index > self.max_questions
