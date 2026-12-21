"""Deactivate follow-up and alcohol counselling consultation types

Revision ID: 20261221_0004
Revises: 20261220_0003
Create Date: 2026-12-21 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261221_0004"
down_revision: Union[str, None] = "20261220_0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

DEACTIVATED_SLUGS = (
    "follow-up-30",
    "follow-up-60",
    "alcohol-counselling-30",
)


def upgrade() -> None:
    op.execute(
        sa.text(
            "UPDATE consultation_types SET is_active = false "
            "WHERE slug IN ('follow-up-30', 'follow-up-60', 'alcohol-counselling-30')"
        )
    )


def downgrade() -> None:
    op.execute(
        sa.text(
            "UPDATE consultation_types SET is_active = true "
            "WHERE slug IN ('follow-up-30', 'follow-up-60', 'alcohol-counselling-30')"
        )
    )
