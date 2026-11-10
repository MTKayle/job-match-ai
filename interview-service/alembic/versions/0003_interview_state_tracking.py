"""Add current_state, turns_in_state, and followups_in_state to interview_sessions.

Revision ID: 0003_interview_state_tracking
Revises: 0002_practice_domain_and_idempotency
Create Date: 2026-11-10
"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa

revision: str = "0003_interview_state_tracking"
down_revision: str | None = "0002_practice_domain_and_idempotency"
branch_labels: Sequence[str] | None = None
depends_on: Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "interview_sessions",
        sa.Column(
            "current_state",
            sa.String(length=50),
            nullable=False,
            server_default="INTRODUCTION",
        ),
    )
    op.add_column(
        "interview_sessions",
        sa.Column(
            "turns_in_state",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
    )
    op.add_column(
        "interview_sessions",
        sa.Column(
            "followups_in_state",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
    )
    op.create_index(
        "ix_interview_sessions_current_state",
        "interview_sessions",
        ["current_state"],
    )


def downgrade() -> None:
    op.drop_index("ix_interview_sessions_current_state", table_name="interview_sessions")
    op.drop_column("interview_sessions", "followups_in_state")
    op.drop_column("interview_sessions", "turns_in_state")
    op.drop_column("interview_sessions", "current_state")
