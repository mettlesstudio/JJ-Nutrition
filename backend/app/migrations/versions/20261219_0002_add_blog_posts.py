"""Add blog_posts table for practitioner-managed clinical blogs and education

Revision ID: 20261219_0002
Revises: 20261207_0001
Create Date: 2026-12-19 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261219_0002"
down_revision: Union[str, None] = "20261207_0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "blog_posts",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("post_type", sa.String(20), nullable=False, server_default="blog", index=True),
        sa.Column("category", sa.String(120), nullable=False),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("date_label", sa.String(64), nullable=False),
        sa.Column("read_time", sa.String(64), nullable=False, server_default="5 min read"),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column(
            "author",
            sa.String(120),
            nullable=False,
            server_default="Practitioner Selvi, RDN",
        ),
        sa.Column(
            "author_role",
            sa.String(160),
            nullable=False,
            server_default="Clinical Nutritionist & Supplement Specialist",
        ),
        sa.Column("image_url", sa.String(500), nullable=True),
        sa.Column("content_json", sa.JSON(), nullable=False),
        sa.Column("key_takeaways_json", sa.JSON(), nullable=False),
        sa.Column("is_published", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("blog_posts")
