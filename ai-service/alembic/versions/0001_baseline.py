"""Create the Alembic baseline.

Revision ID: 0001_baseline
Revises:
Create Date: 2026-09-09
"""

from typing import Sequence

from alembic import op

revision: str = "0001_baseline"
down_revision: str | None = None
branch_labels: Sequence[str] | None = None
depends_on: Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
