"""Add application_id, interview_type, idempotency_key, and partial unique indexes for practice interview.

Revision ID: 0002_practice_domain_and_idempotency
Revises: 0001_init_interview_schema
Create Date: 2026-11-10
"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0002_practice_domain_and_idempotency"
down_revision: str | None = "0001_init_interview_schema"
branch_labels: Sequence[str] | None = None
depends_on: Sequence[str] | None = None


def upgrade() -> None:
    # 1. Add new domain and idempotency columns to interview_sessions
    op.add_column(
        "interview_sessions",
        sa.Column("application_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.add_column(
        "interview_sessions",
        sa.Column(
            "interview_type",
            sa.String(length=30),
            nullable=False,
            server_default="PRACTICE",
        ),
    )
    op.add_column(
        "interview_sessions",
        sa.Column("idempotency_key", sa.String(length=255), nullable=True),
    )

    # 2. Add regular index for application_id
    op.create_index(
        "ix_interview_sessions_application_id",
        "interview_sessions",
        ["application_id"],
    )

    # 3. Partial Unique Index: only 1 PENDING or ACTIVE session per candidate and job
    # Allows multiple COMPLETED practice sessions for the same job.
    op.create_index(
        "uq_interview_active_candidate_job",
        "interview_sessions",
        ["candidate_id", "job_id"],
        unique=True,
        postgresql_where=sa.text("status IN ('PENDING', 'ACTIVE')"),
    )

    # 4. Partial Unique Index: idempotency_key must be unique when present
    op.create_index(
        "uq_interview_sessions_idempotency_key",
        "interview_sessions",
        ["idempotency_key"],
        unique=True,
        postgresql_where=sa.text("idempotency_key IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index("uq_interview_sessions_idempotency_key", table_name="interview_sessions")
    op.drop_index("uq_interview_active_candidate_job", table_name="interview_sessions")
    op.drop_index("ix_interview_sessions_application_id", table_name="interview_sessions")
    op.drop_column("interview_sessions", "idempotency_key")
    op.drop_column("interview_sessions", "interview_type")
    op.drop_column("interview_sessions", "application_id")
