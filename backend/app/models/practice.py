import uuid
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import Boolean, DateTime, Enum, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.enums import ConsultationCategory


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class PractitionerSettings(Base):
    __tablename__ = "practitioner_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    practitioner_name: Mapped[str] = mapped_column(String(120), nullable=False, default="Selvi")
    practice_timezone: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)

    default_buffer_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=15)
    min_notice_hours: Mapped[int] = mapped_column(Integer, nullable=False, default=12)
    max_horizon_days: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    slot_interval_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=15)
    hold_duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=10)

    public_booking_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    business_email: Mapped[str] = mapped_column(
        String(255), nullable=False, default="info@jjnutrition.com.au"
    )
    business_phone: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    whatsapp_number: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    atms_membership_number: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)

    # Google Calendar OAuth integration (tokens encrypted at rest via APP_ENCRYPTION_KEY)
    google_calendar_connected: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    google_calendar_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    google_calendar_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    google_refresh_token_encrypted: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    google_last_sync_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    google_sync_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class ConsultationType(Base):
    __tablename__ = "consultation_types"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    slug: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    category: Mapped[ConsultationCategory] = mapped_column(
        Enum(ConsultationCategory, name="consultation_category"), nullable=False
    )
    display_name: Mapped[str] = mapped_column(String(160), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    price_aud_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="AUD")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )
