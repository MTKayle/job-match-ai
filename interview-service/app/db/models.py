from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    Uuid,
    text as sql_text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

JSON_TYPE = JSON().with_variant(JSONB, "postgresql")
UUID_TYPE = Uuid().with_variant(PG_UUID(as_uuid=True), "postgresql")


class InterviewSession(Base):
    """Root entity for candidate AI mock / practice interview sessions in jobmatch_interview."""

    __tablename__ = "interview_sessions"

    id: Mapped[UUID] = mapped_column(UUID_TYPE, primary_key=True, default=uuid4)
    candidate_id: Mapped[UUID] = mapped_column(UUID_TYPE, nullable=False, index=True)
    job_id: Mapped[UUID] = mapped_column(UUID_TYPE, nullable=False, index=True)
    cv_id: Mapped[UUID | None] = mapped_column(UUID_TYPE, nullable=True)
    application_id: Mapped[UUID | None] = mapped_column(UUID_TYPE, nullable=True, index=True)
    interview_type: Mapped[str] = mapped_column(
        String(30), default="PRACTICE", nullable=False, index=True
    )
    idempotency_key: Mapped[str | None] = mapped_column(
        String(255), nullable=True, index=True
    )

    status: Mapped[str] = mapped_column(
        String(30), default="PENDING", nullable=False, index=True
    )
    current_state: Mapped[str] = mapped_column(
        String(50), default="INTRODUCTION", nullable=False, index=True
    )
    turns_in_state: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    followups_in_state: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    mode: Mapped[str] = mapped_column(String(20), default="TEXT", nullable=False)
    language: Mapped[str] = mapped_column(String(20), default="flexible", nullable=False)
    max_questions: Mapped[int | None] = mapped_column(Integer, default=None, nullable=True)
    voice_provider: Mapped[str] = mapped_column(
        String(20), default="LIVE_S2S", server_default="LIVE_S2S", nullable=False
    )
    provider_config: Mapped[dict[str, Any] | None] = mapped_column(
        JSON_TYPE, default=dict, nullable=True
    )

    session_token: Mapped[str | None] = mapped_column(String(500), nullable=True)
    token_expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    snapshot_data: Mapped[dict[str, Any] | None] = mapped_column(JSON_TYPE, nullable=True)

    overall_score: Mapped[Decimal | None] = mapped_column(Numeric(5, 4), nullable=True)
    final_report: Mapped[dict[str, Any] | None] = mapped_column(JSON_TYPE, nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
        nullable=False,
    )

    # Relationships to child entities
    def __init__(self, **kwargs: Any) -> None:
        kwargs.setdefault("voice_provider", "LIVE_S2S")
        kwargs.setdefault("provider_config", {})
        super().__init__(**kwargs)

    turns: Mapped[list[InterviewTurn]] = relationship(
        "InterviewTurn",
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="InterviewTurn.turn_index",
    )
    transcripts: Mapped[list[InterviewTranscript]] = relationship(
        "InterviewTranscript",
        back_populates="session",
        cascade="all, delete-orphan",
    )
    evidence: Mapped[list[InterviewEvidence]] = relationship(
        "InterviewEvidence",
        back_populates="session",
        cascade="all, delete-orphan",
    )
    evaluations: Mapped[list[InterviewAiEvaluation]] = relationship(
        "InterviewAiEvaluation",
        back_populates="session",
        cascade="all, delete-orphan",
    )
    context_summaries: Mapped[list[InterviewContextSummary]] = relationship(
        "InterviewContextSummary",
        back_populates="session",
        cascade="all, delete-orphan",
    )
    model_runs: Mapped[list[InterviewModelRun]] = relationship(
        "InterviewModelRun",
        back_populates="session",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        Index("ix_interview_sessions_candidate_job", "candidate_id", "job_id"),
        Index(
            "uq_interview_active_candidate_job",
            "candidate_id",
            "job_id",
            unique=True,
            postgresql_where=sql_text("status IN ('PENDING', 'ACTIVE')"),
            sqlite_where=sql_text("status IN ('PENDING', 'ACTIVE')"),
        ),
        Index(
            "uq_interview_sessions_idempotency_key",
            "idempotency_key",
            unique=True,
            postgresql_where=sql_text("idempotency_key IS NOT NULL"),
            sqlite_where=sql_text("idempotency_key IS NOT NULL"),
        ),
    )


class InterviewTurn(Base):
    """A single Q&A turn within an interview session."""

    __tablename__ = "interview_turns"

    id: Mapped[UUID] = mapped_column(UUID_TYPE, primary_key=True, default=uuid4)
    session_id: Mapped[UUID] = mapped_column(
        UUID_TYPE,
        ForeignKey("interview_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    turn_index: Mapped[int] = mapped_column(Integer, nullable=False)
    stage: Mapped[str] = mapped_column(String(50), nullable=False)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    candidate_audio_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    candidate_transcript: Mapped[str | None] = mapped_column(Text, nullable=True)
    turn_score: Mapped[Decimal | None] = mapped_column(Numeric(5, 4), nullable=True)
    turn_feedback: Mapped[str | None] = mapped_column(Text, nullable=True)
    response_status: Mapped[str] = mapped_column(
        String(20), default="COMPLETED", server_default="COMPLETED", nullable=False
    )
    response_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )

    # Relationships
    def __init__(self, **kwargs: Any) -> None:
        kwargs.setdefault("response_status", "COMPLETED")
        super().__init__(**kwargs)

    session: Mapped[InterviewSession] = relationship(
        "InterviewSession", back_populates="turns"
    )
    transcripts: Mapped[list[InterviewTranscript]] = relationship(
        "InterviewTranscript", back_populates="turn"
    )
    evidence: Mapped[list[InterviewEvidence]] = relationship(
        "InterviewEvidence", back_populates="turn"
    )

    __table_args__ = (
        Index("ix_interview_turns_session_turn", "session_id", "turn_index"),
    )


class InterviewTranscript(Base):
    """Realtime speech-to-text transcript segments from candidate or AI."""

    __tablename__ = "interview_transcripts"

    id: Mapped[UUID] = mapped_column(UUID_TYPE, primary_key=True, default=uuid4)
    session_id: Mapped[UUID] = mapped_column(
        UUID_TYPE,
        ForeignKey("interview_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    turn_id: Mapped[UUID | None] = mapped_column(
        UUID_TYPE,
        ForeignKey("interview_turns.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    speaker: Mapped[str] = mapped_column(String(20), nullable=False)  # CANDIDATE, AI
    content: Mapped[str] = mapped_column(Text, nullable=False)
    start_time_ms: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    end_time_ms: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    transcript_status: Mapped[str] = mapped_column(
        String(20), default="FINAL", server_default="FINAL", nullable=False
    )
    response_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )

    # Relationships
    def __init__(self, **kwargs: Any) -> None:
        kwargs.setdefault("transcript_status", "FINAL")
        super().__init__(**kwargs)

    session: Mapped[InterviewSession] = relationship(
        "InterviewSession", back_populates="transcripts"
    )
    turn: Mapped[InterviewTurn | None] = relationship(
        "InterviewTurn", back_populates="transcripts"
    )


class InterviewEvidence(Base):
    """Concrete evidence extracted from candidate answers mapped to skills."""

    __tablename__ = "interview_evidence"

    id: Mapped[UUID] = mapped_column(UUID_TYPE, primary_key=True, default=uuid4)
    session_id: Mapped[UUID] = mapped_column(
        UUID_TYPE,
        ForeignKey("interview_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    turn_id: Mapped[UUID | None] = mapped_column(
        UUID_TYPE,
        ForeignKey("interview_turns.id", ondelete="SET NULL"),
        nullable=True,
    )
    skill_name: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    claim: Mapped[str | None] = mapped_column(Text, nullable=True)
    evidence_quote: Mapped[str] = mapped_column(Text, nullable=False)
    confidence_score: Mapped[Decimal | None] = mapped_column(Numeric(5, 4), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )

    # Relationships
    session: Mapped[InterviewSession] = relationship(
        "InterviewSession", back_populates="evidence"
    )
    turn: Mapped[InterviewTurn | None] = relationship(
        "InterviewTurn", back_populates="evidence"
    )


class InterviewAiEvaluation(Base):
    """Post-interview structured evaluation generated by Gemini."""

    __tablename__ = "interview_ai_evaluations"

    id: Mapped[UUID] = mapped_column(UUID_TYPE, primary_key=True, default=uuid4)
    session_id: Mapped[UUID] = mapped_column(
        UUID_TYPE,
        ForeignKey("interview_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    evaluator_model: Mapped[str] = mapped_column(String(100), nullable=False)
    rubric_scores: Mapped[dict[str, Any]] = mapped_column(
        JSON_TYPE, default=dict, nullable=False
    )
    strengths: Mapped[list[Any]] = mapped_column(JSON_TYPE, default=list, nullable=False)
    weaknesses: Mapped[list[Any]] = mapped_column(JSON_TYPE, default=list, nullable=False)
    skill_gap_analysis: Mapped[dict[str, Any]] = mapped_column(
        JSON_TYPE, default=dict, nullable=False
    )
    raw_response: Mapped[dict[str, Any] | None] = mapped_column(JSON_TYPE, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )

    # Relationships
    session: Mapped[InterviewSession] = relationship(
        "InterviewSession", back_populates="evaluations"
    )


class InterviewContextSummary(Base):
    """Rolling context summary of the interview used for state continuity."""

    __tablename__ = "interview_context_summaries"

    id: Mapped[UUID] = mapped_column(UUID_TYPE, primary_key=True, default=uuid4)
    session_id: Mapped[UUID] = mapped_column(
        UUID_TYPE,
        ForeignKey("interview_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    summary_content: Mapped[str] = mapped_column(Text, nullable=False)
    covered_skills: Mapped[list[Any]] = mapped_column(
        JSON_TYPE, default=list, nullable=False
    )
    pending_skills: Mapped[list[Any]] = mapped_column(
        JSON_TYPE, default=list, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )

    # Relationships
    session: Mapped[InterviewSession] = relationship(
        "InterviewSession", back_populates="context_summaries"
    )


class InterviewModelRun(Base):
    """Audit log of AI model invocations during an interview session."""

    __tablename__ = "interview_model_runs"

    id: Mapped[UUID] = mapped_column(UUID_TYPE, primary_key=True, default=uuid4)
    session_id: Mapped[UUID] = mapped_column(
        UUID_TYPE,
        ForeignKey("interview_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    operation: Mapped[str] = mapped_column(String(50), nullable=False)
    model_name: Mapped[str] = mapped_column(String(100), nullable=False)
    prompt_tokens: Mapped[int | None] = mapped_column(Integer, nullable=True)
    completion_tokens: Mapped[int | None] = mapped_column(Integer, nullable=True)
    latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )

    # Relationships
    session: Mapped[InterviewSession] = relationship(
        "InterviewSession", back_populates="model_runs"
    )


__all__ = [
    "InterviewSession",
    "InterviewTurn",
    "InterviewTranscript",
    "InterviewEvidence",
    "InterviewAiEvaluation",
    "InterviewContextSummary",
    "InterviewModelRun",
]
