"""Create candidate_embeddings, job_embeddings, and recommendation_results tables with HNSW indexes.

Revision ID: 0004_embeddings
Revises: 0002_schema_v1
Create Date: 2026-10-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from pgvector.sqlalchemy import Vector
from sqlalchemy.dialects import postgresql

revision: str = "0004_embeddings"
down_revision: str | None = "0002_schema_v1"
branch_labels: Sequence[str] | None = None
depends_on: Sequence[str] | None = None


def upgrade() -> None:
    # 0. Ensure vector extension exists
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    # 1. candidate_embeddings table
    op.create_table(
        "candidate_embeddings",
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
        sa.Column("model_name", sa.String(length=100), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
    )
    op.create_index(
        "ix_candidate_embeddings_candidate_id",
        "candidate_embeddings",
        ["candidate_id"],
    )
    op.create_index(
        "ix_candidate_embeddings_candidate_section",
        "candidate_embeddings",
        ["candidate_id", "section"],
    )

    # HNSW index for candidate vector cosine similarity
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS ix_candidate_embeddings_embedding
        ON candidate_embeddings
        USING hnsw (embedding vector_cosine_ops)
        WITH (m = 16, ef_construction = 64);
    """
    )

    # 2. job_embeddings table
    op.create_table(
        "job_embeddings",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "job_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("jobs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("section", sa.String(length=50), nullable=False),
        sa.Column("source_text", sa.Text(), nullable=False),
        sa.Column("embedding", Vector(768), nullable=False),
        sa.Column("model_name", sa.String(length=100), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
    )
    op.create_index(
        "ix_job_embeddings_job_id",
        "job_embeddings",
        ["job_id"],
    )
    op.create_index(
        "ix_job_embeddings_job_section",
        "job_embeddings",
        ["job_id", "section"],
    )

    # HNSW index for job vector cosine similarity
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS ix_job_embeddings_embedding
        ON job_embeddings
        USING hnsw (embedding vector_cosine_ops)
        WITH (m = 16, ef_construction = 64);
    """
    )

    # 3. recommendation_results table
    op.create_table(
        "recommendation_results",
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
            "job_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("jobs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("score", sa.Numeric(precision=5, scale=4), nullable=False),
        sa.Column(
            "match_type",
            sa.String(length=50),
            nullable=False,
            server_default="FAST_MATCH",
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("timezone('utc', now())"),
            nullable=False,
        ),
        sa.UniqueConstraint(
            "candidate_id",
            "job_id",
            name="uq_recommendation_results_candidate_job",
        ),
    )
    op.create_index(
        "ix_recommendation_results_candidate_id",
        "recommendation_results",
        ["candidate_id"],
    )
    op.create_index(
        "ix_recommendation_results_job_id",
        "recommendation_results",
        ["job_id"],
    )
    op.create_index(
        "ix_recommendation_results_candidate_score",
        "recommendation_results",
        ["candidate_id", "score"],
    )
    op.create_index(
        "ix_recommendation_results_job_score",
        "recommendation_results",
        ["job_id", "score"],
    )


def downgrade() -> None:
    op.drop_table("recommendation_results")
    op.drop_table("job_embeddings")
    op.drop_table("candidate_embeddings")
