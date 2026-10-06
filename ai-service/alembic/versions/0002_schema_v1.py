"""Initialize vector extension.

Revision ID: 0002_schema_v1
Revises: 0001_baseline
Create Date: 2026-09-09
"""

from typing import Sequence

from alembic import op
import sqlalchemy as sa

revision: str = "0002_schema_v1"
down_revision: str | None = "0001_baseline"
branch_labels: Sequence[str] | None = None
depends_on: Sequence[str] | None = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")


def downgrade() -> None:
    op.execute("DROP EXTENSION IF EXISTS vector")

