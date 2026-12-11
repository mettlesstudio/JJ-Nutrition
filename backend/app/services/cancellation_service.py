from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, ValidationAppError
from app.integrations.stripe_client import PaymentProviderInterface
from app.models.booking import Booking, Client
from app.models.enums import (
    BookingStatus,
    CancellationPolicyCategory,
    CancellationReviewStatus,
    PaymentStatus,
)
from app.models.outbox import AuditLog
from app.models.payment import CancellationRequest, Payment
from app.services.availability_service import (
    get_practitioner_settings,
    validate_slot_is_available,
)
from app.services.notification_service import enqueue_outbox_task


def calculate_cancellation_policy(
    booking: Booking,
    now_utc: Optional[datetime] = None,
    is_emergency: bool = False,
    requested_by: str = "CLIENT",
    mark_no_show: bool = False,
) -> dict:
    now_utc = now_utc or datetime.now(timezone.utc)
    start_utc = (
        booking.start_utc.replace(tzinfo=timezone.utc)
        if booking.start_utc.tzinfo is None
        else booking.start_utc.astimezone(timezone.utc)
    )
    hours_before = int((start_utc - now_utc).total_seconds() // 3600)
    total_cents = booking.price_snapshot_cents

    if requested_by == "ADMIN" and not mark_no_show:
        return {
            "hours_before_appointment": hours_before,
            "policy_category": CancellationPolicyCategory.PRACTITIONER_CANCELLED,
            "suggested_refund_cents": total_cents,
            "explanation": "Cancelled by JJ Nutrition: full refund or rescheduling offered.",
        }
    if mark_no_show:
        return {
            "hours_before_appointment": hours_before,
            "policy_category": CancellationPolicyCategory.NO_SHOW_100PCT,
            "suggested_refund_cents": 0,
            "explanation": "No-show without notice: full consultation fee may be retained.",
        }
    if is_emergency:
        return {
            "hours_before_appointment": hours_before,
            "policy_category": CancellationPolicyCategory.EMERGENCY_REVIEW,
            "suggested_refund_cents": total_cents,
            "explanation": "Genuine emergency flagged for practitioner individual review.",
        }
    if hours_before >= 24:
        return {
            "hours_before_appointment": hours_before,
            "policy_category": CancellationPolicyCategory.GT_24H_FULL,
            "suggested_refund_cents": total_cents,
            "explanation": "More than 24 hours notice: no cancellation charge (full refund).",
        }
    return {
        "hours_before_appointment": max(hours_before, 0),
        "policy_category": CancellationPolicyCategory.LT_24H_50PCT,
        "suggested_refund_cents": total_cents // 2,
        "explanation": "Less than 24 hours notice: 50% cancellation fee may apply.",
    }


def request_customer_cancellation(
    db: Session, booking: Booking, reason: str, is_emergency: bool = False
) -> CancellationRequest:
    if booking.booking_status not in (
        BookingStatus.CONFIRMED,
        BookingStatus.CANCELLATION_REQUESTED,
    ):
        raise ValidationAppError("Only confirmed bookings can request cancellation.")

    existing = db.scalar(
        select(CancellationRequest).where(
            CancellationRequest.booking_id == booking.id,
            CancellationRequest.status == CancellationReviewStatus.PENDING,
        )
    )
    if existing:
        raise ConflictError("A cancellation request is already pending review for this booking.")

    policy = calculate_cancellation_policy(booking, is_emergency=is_emergency, requested_by="CLIENT")
    booking.booking_status = BookingStatus.CANCELLATION_REQUESTED

    req = CancellationRequest(
        booking_id=booking.id,
        requested_by="CLIENT",
        reason=reason.strip(),
        hours_before_appointment=policy["hours_before_appointment"],
        policy_category=policy["policy_category"],
        suggested_refund_cents=policy["suggested_refund_cents"],
        status=CancellationReviewStatus.PENDING,
    )
    db.add(req)
    db.add(
        AuditLog(
            actor_type="CLIENT",
            actor_id=booking.client_id,
            action="CANCELLATION_REQUESTED",
            entity_type="booking",
            entity_id=booking.id,
            metadata_json={"policy_category": policy["policy_category"].value},
        )
    )
    db.flush()

    client = db.get(Client, booking.client_id)
    enqueue_outbox_task(
        db,
        "SEND_CANCELLATION_REQUEST_EMAILS",
        {
            "booking_id": booking.id,
            "client_email": client.email if client else "",
            "policy_explanation": policy["explanation"],
        },
    )
    return req


def approve_refund_and_cancel(
    db: Session,
    booking: Booking,
    approved_refund_cents: int,
    reason: str,
    admin_actor_id: str,
    payment_provider: PaymentProviderInterface,
    cancellation_request_id: Optional[str] = None,
) -> Booking:
    payment = db.scalar(select(Payment).where(Payment.booking_id == booking.id))
    if not payment or payment.status not in (
        PaymentStatus.SUCCEEDED,
        PaymentStatus.PARTIALLY_REFUNDED,
    ):
        raise ValidationAppError("No refundable payment record exists for this booking.")

    remaining_refundable = payment.amount_cents - payment.refund_amount_cents
    if approved_refund_cents < 0 or approved_refund_cents > remaining_refundable:
        raise ValidationAppError(
            f"Approved refund must be between 0 and {remaining_refundable} cents."
        )

    refund_id: Optional[str] = None
    if approved_refund_cents > 0:
        refund_res = payment_provider.create_refund(
            provider_payment_id=payment.provider_payment_id,
            amount_cents=approved_refund_cents,
            reason=reason,
            idempotency_key=f"refund:{booking.id}:{payment.refund_amount_cents}:{approved_refund_cents}",
        )
        refund_id = refund_res.provider_refund_id
        payment.refund_amount_cents += approved_refund_cents
        if payment.refund_amount_cents >= payment.amount_cents:
            payment.status = PaymentStatus.REFUNDED
            booking.payment_status = PaymentStatus.REFUNDED
        else:
            payment.status = PaymentStatus.PARTIALLY_REFUNDED
            booking.payment_status = PaymentStatus.PARTIALLY_REFUNDED

    booking.booking_status = BookingStatus.CANCELLED
    now_utc = datetime.now(timezone.utc)

    if cancellation_request_id:
        req = db.get(CancellationRequest, cancellation_request_id)
        if req and req.booking_id == booking.id:
            req.approved_refund_cents = approved_refund_cents
            req.status = CancellationReviewStatus.APPROVED
            req.reviewed_by = admin_actor_id
            req.reviewed_at_utc = now_utc
            req.refund_provider_id = refund_id
    else:
        pending_reqs = db.scalars(
            select(CancellationRequest).where(
                CancellationRequest.booking_id == booking.id,
                CancellationRequest.status == CancellationReviewStatus.PENDING,
            )
        ).all()
        for req in pending_reqs:
            req.approved_refund_cents = approved_refund_cents
            req.status = CancellationReviewStatus.APPROVED
            req.reviewed_by = admin_actor_id
            req.reviewed_at_utc = now_utc
            req.refund_provider_id = refund_id

    db.add(
        AuditLog(
            actor_type="ADMIN",
            actor_id=admin_actor_id,
            action="CANCELLATION_AND_REFUND_APPROVED",
            entity_type="booking",
            entity_id=booking.id,
            metadata_json={"approved_refund_cents": approved_refund_cents, "reason": reason},
        )
    )
    if booking.google_calendar_event_id:
        enqueue_outbox_task(
            db,
            "DELETE_GOOGLE_CALENDAR_EVENT",
            {"event_id": booking.google_calendar_event_id},
        )

    client = db.get(Client, booking.client_id)
    enqueue_outbox_task(
        db,
        "SEND_CANCELLATION_OUTCOME_EMAIL",
        {
            "booking_id": booking.id,
            "client_email": client.email if client else "",
            "approved_refund_cents": approved_refund_cents,
        },
    )
    db.commit()
    return booking


def reschedule_booking(
    db: Session,
    booking: Booking,
    new_start_utc: datetime,
    actor_type: str,
    actor_id: str,
) -> Booking:
    if booking.booking_status != BookingStatus.CONFIRMED:
        raise ValidationAppError("Only confirmed bookings can be rescheduled.")

    settings_row = get_practitioner_settings(db)
    # Validate replacement slot BEFORE altering original slot
    start_utc, end_utc, reserved_until_utc = validate_slot_is_available(
        db=db,
        settings_row=settings_row,
        start_utc=new_start_utc,
        duration_minutes=booking.duration_minutes,
        buffer_minutes=booking.buffer_minutes,
        exclude_booking_id=booking.id,
    )

    old_start = booking.start_utc.isoformat()
    booking.start_utc = start_utc
    booking.end_utc = end_utc
    booking.reserved_until_utc = reserved_until_utc
    booking.local_timezone = settings_row.practice_timezone or booking.local_timezone

    db.add(
        AuditLog(
            actor_type=actor_type,
            actor_id=actor_id,
            action="BOOKING_RESCHEDULED",
            entity_type="booking",
            entity_id=booking.id,
            metadata_json={"old_start_utc": old_start, "new_start_utc": start_utc.isoformat()},
        )
    )

    if booking.google_calendar_event_id:
        enqueue_outbox_task(
            db,
            "UPDATE_GOOGLE_CALENDAR_EVENT",
            {
                "booking_id": booking.id,
                "event_id": booking.google_calendar_event_id,
            },
        )
    client = db.get(Client, booking.client_id)
    enqueue_outbox_task(
        db,
        "SEND_RESCHEDULE_EMAIL",
        {
            "booking_id": booking.id,
            "client_email": client.email if client else "",
        },
    )
    db.commit()
    return booking
