import uuid
from datetime import date, datetime, timezone
from typing import Optional
from sqlalchemy import Date, DateTime, Enum, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.enums import BookingStatus, MeetingStatus, PaymentStatus


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Client(Base):
    __tablename__ = "clients"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    full_legal_name: Mapped[str] = mapped_column(String(200), nullable=False)
    date_of_birth: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    residential_address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    country: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, default="Australia")
    country_code: Mapped[Optional[str]] = mapped_column(String(2), nullable=True, default="AU")
    email: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    phone: Mapped[str] = mapped_column(String(60), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class Booking(Base):
    __tablename__ = "bookings"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    booking_reference: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    management_token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)

    consultation_type_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("consultation_types.id"), nullable=False
    )
    client_id: Mapped[str] = mapped_column(String(36), ForeignKey("clients.id"), nullable=False)

    clinical_focus_slug: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    clinical_focus_title: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    consultation_name_snapshot: Mapped[str] = mapped_column(String(160), nullable=False)

    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    buffer_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    start_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    end_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    reserved_until_utc: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    hold_expires_at_utc: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    local_timezone: Mapped[str] = mapped_column(String(64), nullable=False)

    booking_status: Mapped[BookingStatus] = mapped_column(
        Enum(BookingStatus, name="booking_status"),
        nullable=False,
        default=BookingStatus.HELD,
        index=True,
    )
    payment_status: Mapped[PaymentStatus] = mapped_column(
        Enum(PaymentStatus, name="payment_status"),
        nullable=False,
        default=PaymentStatus.CREATED,
    )
    meeting_status: Mapped[MeetingStatus] = mapped_column(
        Enum(MeetingStatus, name="meeting_status"),
        nullable=False,
        default=MeetingStatus.NOT_REQUESTED,
    )

    price_snapshot_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    currency_snapshot: Mapped[str] = mapped_column(String(3), nullable=False, default="AUD")
    agreement_version_snapshot: Mapped[str] = mapped_column(String(64), nullable=False)

    preferred_method: Mapped[str] = mapped_column(String(32), nullable=False, default="GOOGLE_MEET")
    google_calendar_event_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    google_meet_url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    rescheduled_from_booking_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("bookings.id"), nullable=True
    )
    practitioner_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    client: Mapped["Client"] = relationship("Client")
