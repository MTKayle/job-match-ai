"""Make interview_sessions.max_questions nullable to remove fixed 5-question cap.

Revision ID: 0005
Revises: 0004
Create Date: 2026-11-25
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: Sequence[str] | None = None
depends_on: Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("interview_sessions") as batch_op:
        batch_op.alter_column(
            "max_questions",
            existing_type=sa.Integer(),
            nullable=True,
            server_default=None,
        )


def downgrade() -> None:
    op.execute("UPDATE interview_sessions SET max_questions = 5 WHERE max_questions IS NULL")
    with op.batch_alter_table("interview_sessions") as batch_op:
        batch_op.alter_column(
            "max_questions",
            existing_type=sa.Integer(),
            nullable=False,
            server_default="5",
        )
