"""Add google_reviews table with persistent per-review visibility control

Revision ID: 20261220_0003
Revises: 20261219_0002
Create Date: 2026-12-20 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261220_0003"
down_revision: Union[str, None] = "20261219_0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "google_reviews",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("google_review_id", sa.String(255), nullable=False, unique=True, index=True),
        sa.Column("source", sa.String(32), nullable=False, server_default="google"),
        sa.Column("reviewer_name", sa.String(160), nullable=False),
        sa.Column("location", sa.String(160), nullable=True),
        sa.Column("rating", sa.Integer(), nullable=False),
        sa.Column("quote_title", sa.String(255), nullable=True),
        sa.Column("review_text", sa.Text(), nullable=False),
        sa.Column("review_date_label", sa.String(64), nullable=True),
        sa.Column("reviewed_at_utc", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_visible", sa.Boolean(), nullable=False, server_default=sa.true(), index=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("google_reviews")
