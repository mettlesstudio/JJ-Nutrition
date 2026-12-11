import uuid
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import Boolean, DateTime, ForeignKey, JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class AgreementVersion(Base):
    __tablename__ = "agreement_versions"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    version: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    sections_json: Mapped[list] = mapped_column(JSON, nullable=False)
    acknowledgement_statements_json: Mapped[list] = mapped_column(JSON, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    published_at_utc: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class AgreementAcceptance(Base):
    __tablename__ = "agreement_acceptances"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    booking_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("bookings.id"), unique=True, nullable=False
    )
    agreement_version_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("agreement_versions.id"), nullable=False
    )
    agreement_version_snapshot: Mapped[str] = mapped_column(String(64), nullable=False)
    sections_snapshot_json: Mapped[list] = mapped_column(JSON, nullable=False)
    typed_legal_name: Mapped[str] = mapped_column(String(200), nullable=False)
    electronic_signature: Mapped[str] = mapped_column(String(200), nullable=False)
    acknowledgements_json: Mapped[list] = mapped_column(JSON, nullable=False)
    accepted_at_utc: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
