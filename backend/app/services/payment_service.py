from datetime import datetime, timezone
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.integrations.stripe_client import PaymentProviderInterface
from app.models.booking import Booking, Client
from app.models.enums import BookingStatus, MeetingStatus, PaymentStatus
from app.models.outbox import AuditLog
from app.models.payment import Payment, PaymentIncident, WebhookEvent
from app.services.availability_service import ACTIVE_HOLD_OR_BOOKING_STATUSES
from app.services.intake_service import issue_intake_token
from app.services.notification_service import enqueue_outbox_task


def _confirm_booking_from_payment(db: Session, booking: Booking, payment: Payment) -> None:
    now_utc = datetime.now(timezone.utc)

    # Check if another active booking already took the slot (e.g., late payment after hold expiry)
    conflict = db.scalar(
        select(Booking).where(
            Booking.id != booking.id,
            Booking.booking_status.in_(ACTIVE_HOLD_OR_BOOKING_STATUSES),
            Booking.start_utc < booking.reserved_until_utc,
            Booking.reserved_until_utc > booking.start_utc,
        )
    )

    if conflict or booking.booking_status in (BookingStatus.EXPIRED, BookingStatus.CANCELLED):
        payment.status = PaymentStatus.SUCCEEDED
        payment.paid_at_utc = now_utc
        booking.payment_status = PaymentStatus.SUCCEEDED
        incident = PaymentIncident(
            booking_id=booking.id,
            provider_payment_id=payment.provider_payment_id,
            incident_type="LATE_PAYMENT_CONFLICT",
            amount_cents=payment.amount_cents,
            resolution_status="OPEN",
            notes="Payment succeeded after hold expired or slot was claimed by another booking.",
        )
        db.add(incident)
        db.add(
            AuditLog(
                actor_type="WEBHOOK",
                actor_id=payment.provider_payment_id,
                action="LATE_PAYMENT_CONFLICT_DETECTED",
                entity_type="booking",
                entity_id=booking.id,
                metadata_json={"booking_reference": booking.booking_reference},
            )
        )
        enqueue_outbox_task(
            db,
            "HANDLE_LATE_PAYMENT_CONFLICT",
            {
                "booking_id": booking.id,
                "payment_id": payment.id,
                "provider_payment_id": payment.provider_payment_id,
            },
        )
        return

    payment.status = PaymentStatus.SUCCEEDED
    payment.paid_at_utc = now_utc

    booking.payment_status = PaymentStatus.SUCCEEDED
    booking.booking_status = BookingStatus.CONFIRMED
    booking.hold_expires_at_utc = None
    if booking.preferred_method == "GOOGLE_MEET":
        booking.meeting_status = MeetingStatus.PENDING

    raw_intake_token, _ = issue_intake_token(db, booking.id)
    settings = get_settings()
    intake_url = f"{settings.FRONTEND_BASE_URL.rstrip('/')}/intake/{raw_intake_token}"

    db.add(
        AuditLog(
            actor_type="WEBHOOK",
            actor_id=payment.provider_payment_id,
            action="BOOKING_CONFIRMED",
            entity_type="booking",
            entity_id=booking.id,
            metadata_json={"booking_reference": booking.booking_reference},
        )
    )

    if booking.preferred_method == "GOOGLE_MEET":
        enqueue_outbox_task(
            db,
            "CREATE_GOOGLE_CALENDAR_EVENT",
            {"booking_id": booking.id},
        )

    client = db.get(Client, booking.client_id)
    enqueue_outbox_task(
        db,
        "SEND_BOOKING_CONFIRMATION_EMAILS",
        {
            "booking_id": booking.id,
            "client_email": client.email if client else "",
            "intake_url": intake_url,
        },
    )


def process_stripe_webhook(
    db: Session,
    payload_bytes: bytes,
    sig_header: str,
    payment_provider: PaymentProviderInterface,
) -> dict:
    event = payment_provider.verify_webhook_event(payload_bytes, sig_header)
    event_id = event["id"]
    event_type = event["type"]

    existing_evt = db.scalar(
        select(WebhookEvent).where(WebhookEvent.provider_event_id == event_id)
    )
    if existing_evt:
        return {"received": True, "duplicate": True}

    webhook_row = WebhookEvent(
        provider="stripe",
        provider_event_id=event_id,
        event_type=event_type,
        payload_json={"id": event_id, "type": event_type},
    )
    db.add(webhook_row)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        return {"received": True, "duplicate": True}

    data_obj = event.get("data", {}).get("object", {})
    provider_payment_id = data_obj.get("id")
    if not provider_payment_id:
        db.commit()
        return {"received": True, "ignored": True}

    payment = db.scalar(
        select(Payment).where(Payment.provider_payment_id == provider_payment_id)
    )
    if not payment:
        db.commit()
        return {"received": True, "unmatched": True}

    booking = db.get(Booking, payment.booking_id)
    if not booking:
        db.commit()
        return {"received": True, "unmatched": True}

    confirmed_booking_id: str | None = None
    if event_type == "payment_intent.succeeded":
        if payment.status != PaymentStatus.SUCCEEDED:
            _confirm_booking_from_payment(db, booking, payment)
            if booking.booking_status == BookingStatus.CONFIRMED:
                confirmed_booking_id = booking.id
    elif event_type == "payment_intent.processing":
        if payment.status not in (PaymentStatus.SUCCEEDED, PaymentStatus.REFUNDED):
            payment.status = PaymentStatus.PROCESSING
            booking.payment_status = PaymentStatus.PROCESSING
    elif event_type == "payment_intent.requires_action":
        if payment.status not in (PaymentStatus.SUCCEEDED, PaymentStatus.REFUNDED):
            payment.status = PaymentStatus.REQUIRES_ACTION
            booking.payment_status = PaymentStatus.REQUIRES_ACTION
    elif event_type == "payment_intent.payment_failed":
        # A card decline is recoverable in Stripe (PaymentIntent returns to requires_payment_method).
        # Record the failure reason for retry visibility, but keep the booking HELD until hold_expires_at_utc.
        if payment.status not in (PaymentStatus.SUCCEEDED, PaymentStatus.REFUNDED):
            payment.status = PaymentStatus.FAILED
            payment.failure_reason = (data_obj.get("last_payment_error") or {}).get("message")
            booking.payment_status = PaymentStatus.FAILED
    elif event_type == "payment_intent.canceled":
        if booking.booking_status == BookingStatus.HELD and payment.status not in (
            PaymentStatus.SUCCEEDED,
            PaymentStatus.REFUNDED,
        ):
            payment.status = PaymentStatus.CANCELLED
            payment.failure_reason = (data_obj.get("last_payment_error") or {}).get("message")
            booking.payment_status = PaymentStatus.CANCELLED
            booking.booking_status = BookingStatus.EXPIRED

    db.commit()
    result = {"received": True, "duplicate": False, "event_type": event_type}
    if confirmed_booking_id:
        result["confirmed_booking_id"] = confirmed_booking_id
    return result


def reconcile_expired_holds(
    db: Session, payment_provider: PaymentProviderInterface
) -> int:
    now_utc = datetime.now(timezone.utc)
    expired_holds = db.scalars(
        select(Booking).where(
            Booking.booking_status == BookingStatus.HELD,
            Booking.hold_expires_at_utc.is_not(None),
            Booking.hold_expires_at_utc <= now_utc,
            Booking.payment_status != PaymentStatus.PROCESSING,
        )
    ).all()

    reconciled_count = 0
    for booking in expired_holds:
        payment = db.scalar(select(Payment).where(Payment.booking_id == booking.id))
        if payment and payment_provider.is_configured():
            try:
                intent = payment_provider.retrieve_payment_intent(payment.provider_payment_id)
                pi_status = intent.get("status")
                if pi_status == "succeeded":
                    _confirm_booking_from_payment(db, booking, payment)
                    reconciled_count += 1
                    continue
                if pi_status == "processing":
                    payment.status = PaymentStatus.PROCESSING
                    booking.payment_status = PaymentStatus.PROCESSING
                    continue
                payment_provider.cancel_payment_intent(payment.provider_payment_id)
            except Exception:
                # Leave unresolved if provider check fails temporarily
                continue

        if payment:
            payment.status = PaymentStatus.CANCELLED
        booking.payment_status = PaymentStatus.CANCELLED
        booking.booking_status = BookingStatus.EXPIRED
        reconciled_count += 1

    db.commit()
    return reconciled_count
