import uuid
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import Boolean, CheckConstraint, DateTime, Index, JSON, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class BlogPost(Base):
    __tablename__ = "blog_posts"
    __table_args__ = (
        CheckConstraint(
            "NOT is_featured OR is_published",
            name="ck_blog_posts_featured_published",
        ),
        Index(
            "uq_blog_posts_one_featured_per_type",
            "post_type",
            unique=True,
            postgresql_where=text("is_featured = true"),
            sqlite_where=text("is_featured = 1"),
        ),
    )

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    slug: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, unique=True, index=True)
    post_type: Mapped[str] = mapped_column(String(20), nullable=False, default="blog", index=True)
    category: Mapped[str] = mapped_column(String(120), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    date_label: Mapped[str] = mapped_column(String(64), nullable=False)
    read_time: Mapped[str] = mapped_column(String(64), nullable=False, default="5 min read")
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    author: Mapped[str] = mapped_column(String(120), nullable=False, default="Practitioner Selvi, RDN")
    author_role: Mapped[str] = mapped_column(
        String(160), nullable=False, default="Clinical Nutritionist & Supplement Specialist"
    )
    image_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    content_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    key_takeaways_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    is_published: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_featured: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )
