"""Add slug and featured/pinned constraints to blog_posts.

Revision ID: 20261221_0006
Revises: 20261221_0005
Create Date: 2026-12-21
"""
from alembic import op
import sqlalchemy as sa


revision = "20261221_0006"
down_revision = "20261221_0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("blog_posts", sa.Column("slug", sa.String(length=255), nullable=True))
    op.add_column(
        "blog_posts",
        sa.Column("is_featured", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )
    op.create_index("ix_blog_posts_slug", "blog_posts", ["slug"], unique=True)

    # DB-level invariant: unpublished articles cannot be featured, and max 1 featured per post_type
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute(
            "ALTER TABLE blog_posts ADD CONSTRAINT ck_blog_posts_featured_published "
            "CHECK (NOT is_featured OR is_published)"
        )
        op.execute(
            "CREATE UNIQUE INDEX uq_blog_posts_one_featured_per_type "
            "ON blog_posts (post_type) WHERE is_featured = true"
        )
    else:
        op.create_index(
            "uq_blog_posts_one_featured_per_type",
            "blog_posts",
            ["post_type"],
            unique=True,
            sqlite_where=sa.text("is_featured = 1"),
        )


def downgrade() -> None:
    bind = op.get_bind()
    op.drop_index("uq_blog_posts_one_featured_per_type", table_name="blog_posts")
    if bind.dialect.name == "postgresql":
        op.execute("ALTER TABLE blog_posts DROP CONSTRAINT IF EXISTS ck_blog_posts_featured_published")
    op.drop_index("ix_blog_posts_slug", table_name="blog_posts")
    op.drop_column("blog_posts", "is_featured")
    op.drop_column("blog_posts", "slug")

