"""Add cv_embeddings, candidate_profile_embeddings, application_matches,
candidate_job_insights, recruiter_application_screenings, deduplication columns,
and versioning/locking flags.

Revision ID: 0005_cv_embeddings_and_dual_matching
Revises: 0004_embeddings
Create Date: 2026-10-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from pgvector.sqlalchemy import Vector
from sqlalchemy.dialects import postgresql

revision: str = "0005_cv_embeddings_and_dual_matching"
down_revision: str | None = "0004_embeddings"
branch_labels: Sequence[str] | None = None
depends_on: Sequence[str] | None = None


def upgrade() -> None:
    # 0. Ensure vector extension exists
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    # Drop legacy candidate_embeddings table (replaced by candidate_profile_embeddings and cv_embeddings)
    op.execute("DROP TABLE IF EXISTS candidate_embeddings CASCADE")

    # 1. Deduplication columns on cvs
    op.add_column(
        "cvs",
        sa.Column("file_hash", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "cvs",
        sa.Column("text_hash", sa.String(length=64), nullable=True),
    )
    op.create_index(
        "ix_cvs_candidate_file_hash",
        "cvs",
        ["candidate_id", "file_hash"],
    )
    op.create_index(
        "ix_cvs_candidate_text_hash",
        "cvs",
        ["candidate_id", "text_hash"],
    )

    # 2. Versioning & Locking flags
    op.add_column(
        "jobs",
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
    )
    op.add_column(
        "applications",
        sa.Column("is_locked", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )

    # 3. candidate_profile_embeddings table
    op.create_table(
        "candidate_profile_embeddings",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "candidate_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("candidate_profiles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("section", sa.String(length=50), nullable=False),
        sa.Column("source_text", sa.Text(), nullable=False),
        sa.Column("embedding", Vector(768), nullable=False),
        sa.Column(
            "model_name",
            sa.String(length=100),
            server_default="models/text-embedding-004",
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
    )
    op.create_index(
        "ix_candidate_profile_embeddings_cand_section",
        "candidate_profile_embeddings",
        ["candidate_id", "section"],
    )
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS ix_candidate_profile_embeddings_embedding
        ON candidate_profile_embeddings
        USING hnsw (embedding vector_cosine_ops)
        WITH (m = 16, ef_construction = 64);
        """
    )

    # 4. cv_embeddings table
    op.create_table(
        "cv_embeddings",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "cv_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("cvs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "candidate_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("candidate_profiles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("section", sa.String(length=50), nullable=False),
        sa.Column("source_text", sa.Text(), nullable=False),
        sa.Column("embedding", Vector(768), nullable=False),
        sa.Column(
            "model_name",
            sa.String(length=100),
            server_default="models/text-embedding-004",
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
    )
    op.create_index(
        "ix_cv_embeddings_cv_section",
        "cv_embeddings",
        ["cv_id", "section"],
    )
    op.create_index(
        "ix_cv_embeddings_candidate",
        "cv_embeddings",
        ["candidate_id"],
    )
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS ix_cv_embeddings_embedding
        ON cv_embeddings
        USING hnsw (embedding vector_cosine_ops)
        WITH (m = 16, ef_construction = 64);
        """
    )

    # 5. application_matches table
    op.create_table(
        "application_matches",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "application_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("applications.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column(
            "cv_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("cvs.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("overall_score", sa.Numeric(precision=5, scale=4), nullable=False),
        sa.Column("skill_score", sa.Numeric(precision=5, scale=4), nullable=False),
        sa.Column("experience_score", sa.Numeric(precision=5, scale=4), nullable=False),
        sa.Column("education_score", sa.Numeric(precision=5, scale=4), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
    )
    op.create_index(
        "ix_application_matches_cv",
        "application_matches",
        ["cv_id"],
    )

    # 6. candidate_job_insights table (B2C)
    op.create_table(
        "candidate_job_insights",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "candidate_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("candidate_profiles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "cv_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("cvs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "job_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("jobs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("jd_version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("match_score", sa.Numeric(precision=5, scale=4), nullable=False),
        sa.Column(
            "strengths",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "skill_gaps",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "cv_customization_tips",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "interview_talking_points",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.UniqueConstraint(
            "candidate_id", "cv_id", "job_id", "jd_version", name="uq_candidate_job_insights"
        ),
    )
    op.create_index(
        "ix_candidate_job_insights_candidate_job",
        "candidate_job_insights",
        ["candidate_id", "job_id"],
    )
    op.create_index(
        "ix_candidate_job_insights_cv",
        "candidate_job_insights",
        ["cv_id"],
    )

    # 7. recruiter_application_screenings table (B2B)
    op.create_table(
        "recruiter_application_screenings",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "recruiter_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "application_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("applications.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "job_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("jobs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "cv_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("cvs.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("jd_version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("hiring_recommendation", sa.String(length=50), nullable=False),
        sa.Column(
            "risk_analysis",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column("technical_fit_summary", sa.Text(), nullable=False),
        sa.Column(
            "suggested_interview_questions",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "is_stale",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.UniqueConstraint(
            "application_id", "jd_version", name="uq_recruiter_app_screenings"
        ),
    )
    op.create_index(
        "ix_recruiter_screenings_recruiter",
        "recruiter_application_screenings",
        ["recruiter_id"],
    )
    op.create_index(
        "ix_recruiter_screenings_job",
        "recruiter_application_screenings",
        ["job_id"],
    )
    op.create_index(
        "ix_recruiter_screenings_cv",
        "recruiter_application_screenings",
        ["cv_id"],
    )


def downgrade() -> None:
    op.drop_table("recruiter_application_screenings")
    op.drop_table("candidate_job_insights")
    op.drop_table("application_matches")
    op.drop_table("cv_embeddings")
    op.drop_table("candidate_profile_embeddings")
    op.drop_column("applications", "is_locked")
    op.drop_column("jobs", "version")
    op.drop_index("ix_cvs_candidate_text_hash", table_name="cvs")
    op.drop_index("ix_cvs_candidate_file_hash", table_name="cvs")
    op.drop_column("cvs", "text_hash")
    op.drop_column("cvs", "file_hash")
