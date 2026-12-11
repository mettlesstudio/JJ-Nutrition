import uuid
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import DateTime, ForeignKey, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class IntakeToken(Base):
    __tablename__ = "intake_tokens"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    booking_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("bookings.id"), nullable=False, index=True
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    expires_at_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    submitted_at_utc: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    revoked_at_utc: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class HealthIntakeResponse(Base):
    __tablename__ = "health_intake_responses"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    booking_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("bookings.id"), unique=True, nullable=False
    )
    medical_conditions: Mapped[str] = mapped_column(Text, nullable=False, default="")
    prescription_medications: Mapped[str] = mapped_column(Text, nullable=False, default="")
    non_prescription_medications: Mapped[str] = mapped_column(Text, nullable=False, default="")
    allergies_sensitivities: Mapped[str] = mapped_column(Text, nullable=False, default="")
    supplements_herbs: Mapped[str] = mapped_column(Text, nullable=False, default="")
    pathology_investigations: Mapped[str] = mapped_column(Text, nullable=False, default="")
    pregnancy_breastfeeding_procedures: Mapped[str] = mapped_column(
        Text, nullable=False, default=""
    )
    additional_notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    document_paths_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    submitted_at_utc: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
