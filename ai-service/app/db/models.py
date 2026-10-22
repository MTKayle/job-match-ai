from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    String,
    Table,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base

JSON_TYPE = JSON().with_variant(JSONB, "postgresql")

# Stubs for foreign tables managed by Flyway (allows SQLAlchemy to resolve FK targets)
Table("candidate_profiles", Base.metadata, Column("id", PG_UUID(as_uuid=True), primary_key=True))
Table("jobs", Base.metadata, Column("id", PG_UUID(as_uuid=True), primary_key=True))
Table("cvs", Base.metadata, Column("id", PG_UUID(as_uuid=True), primary_key=True))
Table("applications", Base.metadata, Column("id", PG_UUID(as_uuid=True), primary_key=True))
Table("users", Base.metadata, Column("id", PG_UUID(as_uuid=True), primary_key=True))


class CandidateProfileEmbedding(Base):
    """Vector embeddings of Candidate Profile (used for Job Browsing & Recommendations)."""

    __tablename__ = "candidate_profile_embeddings"

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    candidate_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("candidate_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    section: Mapped[str] = mapped_column(String(50), nullable=False)
    source_text: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[list[float]] = mapped_column(Vector(768), nullable=False)
    model_name: Mapped[str] = mapped_column(
        String(100), default="models/text-embedding-004", nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )

    __table_args__ = (
        Index("ix_candidate_profile_embeddings_cand_section", "candidate_id", "section"),
        Index(
            "ix_candidate_profile_embeddings_embedding",
            "embedding",
            postgresql_using="hnsw",
            postgresql_with={"m": 16, "ef_construction": 64},
            postgresql_ops={"embedding": "vector_cosine_ops"},
        ),
    )


class CvEmbedding(Base):
    """Vector embeddings of specific uploaded CVs (used for Application matching & Deep Match)."""

    __tablename__ = "cv_embeddings"

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    cv_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("cvs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    candidate_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("candidate_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    section: Mapped[str] = mapped_column(String(50), nullable=False)
    source_text: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[list[float]] = mapped_column(Vector(768), nullable=False)
    model_name: Mapped[str] = mapped_column(
        String(100), default="models/text-embedding-004", nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )

    __table_args__ = (
        Index("ix_cv_embeddings_cv_section", "cv_id", "section"),
        Index("ix_cv_embeddings_candidate", "candidate_id"),
        Index(
            "ix_cv_embeddings_embedding",
            "embedding",
            postgresql_using="hnsw",
            postgresql_with={"m": 16, "ef_construction": 64},
            postgresql_ops={"embedding": "vector_cosine_ops"},
        ),
    )


class ApplicationMatch(Base):
    """Snapshot Fast Match baseline score computed at application creation time."""

    __tablename__ = "application_matches"

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    application_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("applications.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    cv_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("cvs.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    overall_score: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)
    skill_score: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)
    experience_score: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)
    education_score: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
        nullable=False,
    )


class CandidateJobInsight(Base):
    """B2C Deep Match — Private to Candidate (Career Coach, CV Advice & Interview Prep)."""

    __tablename__ = "candidate_job_insights"

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    candidate_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("candidate_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    cv_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("cvs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    job_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("jobs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    jd_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    match_score: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)
    strengths: Mapped[list[Any]] = mapped_column(JSON_TYPE, default=list, nullable=False)
    skill_gaps: Mapped[list[Any]] = mapped_column(JSON_TYPE, default=list, nullable=False)
    cv_customization_tips: Mapped[list[Any]] = mapped_column(JSON_TYPE, default=list, nullable=False)
    interview_talking_points: Mapped[list[Any]] = mapped_column(JSON_TYPE, default=list, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
        nullable=False,
    )

    __table_args__ = (
        UniqueConstraint(
            "candidate_id", "cv_id", "job_id", "jd_version", name="uq_candidate_job_insights"
        ),
        Index("ix_candidate_job_insights_candidate_job", "candidate_id", "job_id"),
        Index("ix_candidate_job_insights_cv", "cv_id"),
    )


class RecruiterApplicationScreening(Base):
    """B2B Deep Match — Private to Recruiter (Vetting, Risk Assessment & Interview Cheatsheet)."""

    __tablename__ = "recruiter_application_screenings"

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    recruiter_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    application_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("applications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    job_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("jobs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    cv_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("cvs.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    jd_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    hiring_recommendation: Mapped[str] = mapped_column(String(50), nullable=False)
    risk_analysis: Mapped[dict[str, Any]] = mapped_column(JSON_TYPE, default=dict, nullable=False)
    technical_fit_summary: Mapped[str] = mapped_column(Text, nullable=False)
    suggested_interview_questions: Mapped[list[Any]] = mapped_column(
        JSON_TYPE, default=list, nullable=False
    )
    is_stale: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
        nullable=False,
    )

    __table_args__ = (
        UniqueConstraint("application_id", "jd_version", name="uq_recruiter_app_screenings"),
        Index("ix_recruiter_screenings_recruiter", "recruiter_id"),
        Index("ix_recruiter_screenings_job", "job_id"),
        Index("ix_recruiter_screenings_cv", "cv_id"),
    )


class CandidateEmbedding(Base):
    """Legacy Candidate Embedding table — maintained for backwards compatibility during migration."""

    __tablename__ = "candidate_embeddings"

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    candidate_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("candidate_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    section: Mapped[str] = mapped_column(String(50), nullable=False)
    source_text: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[list[float]] = mapped_column(Vector(768), nullable=False)
    model_name: Mapped[str] = mapped_column(String(100), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )

    __table_args__ = (
        Index("ix_candidate_embeddings_candidate_section", "candidate_id", "section"),
        Index(
            "ix_candidate_embeddings_embedding",
            "embedding",
            postgresql_using="hnsw",
            postgresql_with={"m": 16, "ef_construction": 64},
            postgresql_ops={"embedding": "vector_cosine_ops"},
        ),
    )


class JobEmbedding(Base):
    __tablename__ = "job_embeddings"

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    job_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("jobs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    section: Mapped[str] = mapped_column(String(50), nullable=False)
    source_text: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[list[float]] = mapped_column(Vector(768), nullable=False)
    model_name: Mapped[str] = mapped_column(String(100), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )

    __table_args__ = (
        Index("ix_job_embeddings_job_section", "job_id", "section"),
        Index(
            "ix_job_embeddings_embedding",
            "embedding",
            postgresql_using="hnsw",
            postgresql_with={"m": 16, "ef_construction": 64},
            postgresql_ops={"embedding": "vector_cosine_ops"},
        ),
    )


class RecommendationResult(Base):
    __tablename__ = "recommendation_results"

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    candidate_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("candidate_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    job_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("jobs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    score: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)
    match_type: Mapped[str] = mapped_column(String(50), nullable=False, default="FAST_MATCH")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )

    __table_args__ = (
        UniqueConstraint("candidate_id", "job_id", name="uq_recommendation_results_candidate_job"),
        Index("ix_recommendation_results_candidate_score", "candidate_id", "score"),
        Index("ix_recommendation_results_job_score", "job_id", "score"),
    )


__all__ = [
    "ApplicationMatch",
    "CandidateEmbedding",
    "CandidateJobInsight",
    "CandidateProfileEmbedding",
    "CvEmbedding",
    "JobEmbedding",
    "RecruiterApplicationScreening",
    "RecommendationResult",
]
