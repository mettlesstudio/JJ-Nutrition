from datetime import datetime, timedelta, timezone
import secrets
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.exceptions import BookingDisabledError, ConflictError, ValidationAppError
from app.core.security import generate_secure_token, hash_token
from app.integrations.stripe_client import PaymentProviderInterface
from app.models.booking import Booking, Client
from app.models.enums import BookingStatus, MeetingStatus, PaymentStatus
from app.models.outbox import AuditLog
from app.models.payment import Payment
from app.models.practice import ConsultationType
from app.schemas.public import CreateBookingHoldIn
from app.services.availability_service import (
    ACTIVE_HOLD_OR_BOOKING_STATUSES,
    ensure_public_booking_ready,
    validate_slot_is_available,
)
from app.services.consent_service import record_agreement_acceptance


def _generate_booking_reference() -> str:
    year = datetime.now(timezone.utc).year
    suffix = secrets.token_hex(3).upper()
    return f"JJN-{year}-{suffix}"


def create_booking_hold(
    db: Session,
    payload: CreateBookingHoldIn,
    payment_provider: PaymentProviderInterface,
) -> dict:
    settings_row, active_agreement = ensure_public_booking_ready(db)

    if not payment_provider.is_configured():
        raise BookingDisabledError(
            "Online payments are not yet configured. Please contact the clinic directly."
        )

    consult_type = db.get(ConsultationType, payload.consultation_type_id)
    if not consult_type or not consult_type.is_active:
        raise ValidationAppError("Selected consultation type is not available.")

    # Idempotency check: if an active hold already exists for this idempotency_key, return cleanly
    existing_payment = db.scalar(
        select(Payment).where(Payment.idempotency_key == payload.idempotency_key)
    )
    if existing_payment:
        existing_booking = db.get(Booking, existing_payment.booking_id)
        if existing_booking:
            intent = payment_provider.retrieve_payment_intent(existing_payment.provider_payment_id)
            return {
                "booking_id": existing_booking.id,
                "booking_reference": existing_booking.booking_reference,
                "booking_status": existing_booking.booking_status,
                "payment_status": existing_booking.payment_status,
                "hold_expires_at_utc": existing_booking.hold_expires_at_utc,
                "amount_cents": existing_booking.price_snapshot_cents,
                "currency": existing_booking.currency_snapshot,
                "stripe_client_secret": intent.get("client_secret"),
                "stripe_configured": True,
                "management_token": "",
                "status_token": existing_booking.management_token_hash,
            }

    # Revalidate availability inside transaction
    start_utc, end_utc, reserved_until_utc = validate_slot_is_available(
        db=db,
        settings_row=settings_row,
        start_utc=payload.start_utc,
        duration_minutes=consult_type.duration_minutes,
        buffer_minutes=settings_row.default_buffer_minutes,
    )

    # Explicit transactional overlap check (complements PostgreSQL GiST exclusion constraint)
    overlapping = db.scalar(
        select(Booking).where(
            Booking.booking_status.in_(ACTIVE_HOLD_OR_BOOKING_STATUSES),
            Booking.start_utc < reserved_until_utc,
            Booking.reserved_until_utc > start_utc,
        )
    )
    if overlapping:
        now_utc = datetime.now(timezone.utc)
        hold_exp = (
            overlapping.hold_expires_at_utc.replace(tzinfo=timezone.utc)
            if overlapping.hold_expires_at_utc and overlapping.hold_expires_at_utc.tzinfo is None
            else overlapping.hold_expires_at_utc
        )
        if not (
            overlapping.booking_status == BookingStatus.HELD
            and hold_exp
            and hold_exp <= now_utc
            and overlapping.payment_status != PaymentStatus.PROCESSING
        ):
            raise ConflictError("The selected time slot is no longer available.")

    client = Client(
        full_legal_name=payload.client.full_legal_name.strip(),
        date_of_birth=payload.client.date_of_birth,
        residential_address=payload.client.residential_address.strip(),
        country=payload.client.country.strip(),
        country_code=payload.client.country_code.upper(),
        email=payload.client.email.lower().strip(),
        phone=payload.client.phone.strip(),
    )
    db.add(client)
    db.flush()

    raw_management_token = generate_secure_token(32)
    management_token_hash = hash_token(raw_management_token)
    now_utc = datetime.now(timezone.utc)
    hold_expires_at = now_utc + timedelta(minutes=settings_row.hold_duration_minutes)

    booking = Booking(
        booking_reference=_generate_booking_reference(),
        management_token_hash=management_token_hash,
        consultation_type_id=consult_type.id,
        client_id=client.id,
        clinical_focus_slug=payload.clinical_focus_slug,
        clinical_focus_title=payload.clinical_focus_title,
        consultation_name_snapshot=consult_type.display_name,
        duration_minutes=consult_type.duration_minutes,
        buffer_minutes=settings_row.default_buffer_minutes,
        start_utc=start_utc,
        end_utc=end_utc,
        reserved_until_utc=reserved_until_utc,
        hold_expires_at_utc=hold_expires_at,
        local_timezone=settings_row.practice_timezone,  # type: ignore[arg-type]
        booking_status=BookingStatus.HELD,
        payment_status=PaymentStatus.CREATED,
        meeting_status=MeetingStatus.NOT_REQUESTED,
        price_snapshot_cents=consult_type.price_aud_cents,
        currency_snapshot=consult_type.currency,
        agreement_version_snapshot=active_agreement.version,
        preferred_method=payload.preferred_method,
    )
    db.add(booking)

    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("The selected time slot has just been reserved.") from exc

    record_agreement_acceptance(db, booking.id, active_agreement, payload.agreement)

    try:
        intent_res = payment_provider.create_payment_intent(
            amount_cents=consult_type.price_aud_cents,
            currency=consult_type.currency,
            idempotency_key=payload.idempotency_key,
            metadata={
                "booking_id": booking.id,
                "booking_reference": booking.booking_reference,
                "consultation_type": consult_type.slug,
            },
        )
    except Exception as exc:
        # Release hold immediately if PaymentIntent setup fails
        booking.booking_status = BookingStatus.CANCELLED
        booking.payment_status = PaymentStatus.FAILED
        db.commit()
        raise BookingDisabledError("Unable to initialise payment session. Please try again.") from exc

    payment = Payment(
        booking_id=booking.id,
        provider=intent_res.provider,
        provider_payment_id=intent_res.provider_payment_id,
        amount_cents=consult_type.price_aud_cents,
        currency=consult_type.currency,
        status=PaymentStatus.CREATED,
        idempotency_key=payload.idempotency_key,
    )
    db.add(payment)
    db.add(
        AuditLog(
            actor_type="CLIENT",
            actor_id=client.id,
            action="BOOKING_HOLD_CREATED",
            entity_type="booking",
            entity_id=booking.id,
            metadata_json={
                "booking_reference": booking.booking_reference,
                "amount_cents": consult_type.price_aud_cents,
            },
        )
    )
    db.commit()

    return {
        "booking_id": booking.id,
        "booking_reference": booking.booking_reference,
        "booking_status": booking.booking_status,
        "payment_status": booking.payment_status,
        "hold_expires_at_utc": booking.hold_expires_at_utc,
        "amount_cents": booking.price_snapshot_cents,
        "currency": booking.currency_snapshot,
        "stripe_client_secret": intent_res.client_secret,
        "stripe_configured": True,
        "management_token": raw_management_token,
        "status_token": management_token_hash,
    }
