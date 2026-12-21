"""Add unique weekday constraint on availability_rules.

Revision ID: 20261221_0007
Revises: 20261221_0006
Create Date: 2026-12-21
"""
from alembic import op


revision = "20261221_0007"
down_revision = "20261221_0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_unique_constraint(
        "uq_availability_rules_day_of_week",
        "availability_rules",
        ["day_of_week"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "uq_availability_rules_day_of_week",
        "availability_rules",
        type_="unique",
    )
