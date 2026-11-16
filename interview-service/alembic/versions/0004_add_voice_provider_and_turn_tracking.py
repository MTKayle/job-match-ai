"""Add voice_provider, provider_config, transcript_status, response_status, and response_id.

Revision ID: 0004_add_voice_provider_and_turn_tracking
Revises: 0003_interview_state_tracking
Create Date: 2026-11-16
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0004_add_voice_provider_and_turn_tracking"
down_revision: str | None = "0003_interview_state_tracking"
branch_labels: Sequence[str] | None = None
depends_on: Sequence[str] | None = None


def upgrade() -> None:
    # 1. Add voice_provider and provider_config to interview_sessions
    with op.batch_alter_table("interview_sessions") as batch_op:
        batch_op.add_column(
            sa.Column(
                "voice_provider",
                sa.String(length=20),
                nullable=False,
                server_default="LIVE_S2S",
            )
        )
        batch_op.add_column(
            sa.Column(
                "provider_config",
                sa.JSON().with_variant(
                    postgresql.JSONB(astext_type=sa.Text()), "postgresql"
                ),
                nullable=True,
                server_default=sa.text("'{}'"),
            )
        )

    # 2. Add transcript_status and response_id to interview_transcripts
    with op.batch_alter_table("interview_transcripts") as batch_op:
        batch_op.add_column(
            sa.Column(
                "transcript_status",
                sa.String(length=20),
                nullable=False,
                server_default="FINAL",
            )
        )
        batch_op.add_column(
            sa.Column(
                "response_id",
                sa.String(length=64),
                nullable=True,
            )
        )

    # 3. Add response_status and response_id to interview_turns
    with op.batch_alter_table("interview_turns") as batch_op:
        batch_op.add_column(
            sa.Column(
                "response_status",
                sa.String(length=20),
                nullable=False,
                server_default="COMPLETED",
            )
        )
        batch_op.add_column(
            sa.Column(
                "response_id",
                sa.String(length=64),
                nullable=True,
            )
        )


def downgrade() -> None:
    with op.batch_alter_table("interview_turns") as batch_op:
        batch_op.drop_column("response_id")
        batch_op.drop_column("response_status")

    with op.batch_alter_table("interview_transcripts") as batch_op:
        batch_op.drop_column("response_id")
        batch_op.drop_column("transcript_status")

    with op.batch_alter_table("interview_sessions") as batch_op:
        batch_op.drop_column("provider_config")
        batch_op.drop_column("voice_provider")
