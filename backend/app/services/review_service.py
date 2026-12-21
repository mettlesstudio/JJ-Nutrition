from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.review import GoogleReview


def upsert_synced_google_review(
    db: Session,
    *,
    google_review_id: str,
    reviewer_name: str,
    rating: int,
    review_text: str,
    location: Optional[str] = None,
    quote_title: Optional[str] = None,
    review_date_label: Optional[str] = None,
    reviewed_at_utc: Optional[datetime] = None,
    source: str = "google",
) -> tuple[GoogleReview, bool]:
    """
    Upsert a review from Google Business Profile using its stable google_review_id.

    Visibility rules:
    - Newly synchronised reviews default to is_visible=True.
    - Existing reviews keep their admin-chosen is_visible value unchanged even when
      text, rating, author, or date fields are updated by a subsequent sync.
    """
    now_utc = datetime.now(timezone.utc)
    existing = db.scalar(
        select(GoogleReview).where(GoogleReview.google_review_id == google_review_id)
    )
    if existing:
        existing.source = source
        existing.reviewer_name = reviewer_name.strip()
        existing.location = location.strip() if location else None
        existing.rating = max(1, min(5, int(rating)))
        existing.quote_title = quote_title.strip() if quote_title else None
        existing.review_text = review_text.strip()
        existing.review_date_label = review_date_label.strip() if review_date_label else None
        existing.reviewed_at_utc = reviewed_at_utc
        existing.updated_at = now_utc
        db.flush()
        return existing, False

    row = GoogleReview(
        google_review_id=google_review_id.strip(),
        source=source,
        reviewer_name=reviewer_name.strip(),
        location=location.strip() if location else None,
        rating=max(1, min(5, int(rating))),
        quote_title=quote_title.strip() if quote_title else None,
        review_text=review_text.strip(),
        review_date_label=review_date_label.strip() if review_date_label else None,
        reviewed_at_utc=reviewed_at_utc,
        is_visible=True,
        created_at=now_utc,
        updated_at=now_utc,
    )
    db.add(row)
    db.flush()
    return row, True
