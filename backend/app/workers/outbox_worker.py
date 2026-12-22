from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.logging import logger
from app.integrations.email_provider import get_email_provider
from app.integrations.google_calendar_client import GoogleCalendarClient
from app.integrations.stripe_client import get_payment_provider
from app.models.availability import CalendarBusyCache
from app.models.booking import Booking, Client
from app.models.enums import MeetingStatus, OutboxTaskStatus
from app.models.outbox import OutboxTask
from app.services.availability_service import get_practitioner_settings
from app.services.notification_service import (
    send_client_confirmation_email,
    send_practitioner_notification_email,
)


def _format_local_time(dt_utc: datetime, tz_name: str) -> str:
    aware = dt_utc.replace(tzinfo=timezone.utc) if dt_utc.tzinfo is None else dt_utc
    local = aware.astimezone(ZoneInfo(tz_name))
    return local.strftime("%a, %d %b %Y at %I:%M %p")


def process_single_outbox_task(db: Session, task: OutboxTask) -> None:
    settings = get_settings()
    prac = get_practitioner_settings(db)
    task.status = OutboxTaskStatus.PROCESSING
    task.attempts += 1
    db.flush()

    try:
        payload = task.payload_json or {}

        if task.task_type == "CREATE_GOOGLE_CALENDAR_EVENT":
            booking = db.get(Booking, payload.get("booking_id"))
            if not booking:
                task.status = OutboxTaskStatus.SUCCEEDED
                db.commit()
                return
            # Idempotency guard: never create a duplicate Calendar event on retry
            if booking.google_calendar_event_id and (
                booking.preferred_method != "GOOGLE_MEET" or booking.google_meet_url
            ):
                booking.meeting_status = MeetingStatus.CREATED
                task.status = OutboxTaskStatus.SUCCEEDED
                task.last_error = None
                db.commit()
                return
            if not prac.google_calendar_connected or not prac.google_refresh_token_encrypted:
                booking.meeting_status = MeetingStatus.FAILED
                raise RuntimeError("Google Calendar is not connected.")

            cal_client = GoogleCalendarClient()
            event_id, meet_url = cal_client.create_private_event_with_meet(
                encrypted_refresh_token=prac.google_refresh_token_encrypted,
                calendar_id=prac.google_calendar_id or "primary",
                start_utc=booking.start_utc,
                reserved_until_utc=booking.reserved_until_utc,
                request_id=f"jjn-{booking.id}",
                booking_reference=booking.booking_reference,
                create_meet=(booking.preferred_method == "GOOGLE_MEET"),
            )
            booking.google_calendar_event_id = event_id
            if meet_url:
                booking.google_meet_url = meet_url
                booking.meeting_status = MeetingStatus.CREATED
            else:
                booking.meeting_status = MeetingStatus.FAILED
                send_practitioner_notification_email(
                    subject=f"Action Needed: Meet Link Pending for {booking.booking_reference}",
                    summary_lines=[
                        f"Booking {booking.booking_reference} calendar event created ({event_id}),",
                        "but Google Meet link was not returned immediately. Please check Admin Portal.",
                    ],
                )

        elif task.task_type == "UPDATE_GOOGLE_CALENDAR_EVENT":
            booking = db.get(Booking, payload.get("booking_id"))
            event_id = payload.get("event_id")
            if booking and event_id and prac.google_calendar_connected and prac.google_refresh_token_encrypted:
                GoogleCalendarClient().update_event_times(
                    encrypted_refresh_token=prac.google_refresh_token_encrypted,
                    calendar_id=prac.google_calendar_id or "primary",
                    event_id=event_id,
                    start_utc=booking.start_utc,
                    reserved_until_utc=booking.reserved_until_utc,
                )

        elif task.task_type == "DELETE_GOOGLE_CALENDAR_EVENT":
            event_id = payload.get("event_id")
            if event_id and prac.google_calendar_connected and prac.google_refresh_token_encrypted:
                GoogleCalendarClient().delete_event(
                    encrypted_refresh_token=prac.google_refresh_token_encrypted,
                    calendar_id=prac.google_calendar_id or "primary",
                    event_id=event_id,
                )

        elif task.task_type == "SEND_BOOKING_CONFIRMATION_EMAILS":
            booking = db.get(Booking, payload.get("booking_id"))
            if booking:
                local_label = _format_local_time(booking.start_utc, booking.local_timezone)
                if payload.get("client_email"):
                    send_client_confirmation_email(
                        to_email=payload["client_email"],
                        booking_reference=booking.booking_reference,
                        consultation_name=booking.consultation_name_snapshot,
                        local_time_label=local_label,
                        timezone_name=booking.local_timezone,
                        intake_url=payload.get("intake_url", ""),
                        management_url=payload.get("management_url", ""),
                        meet_url=booking.google_meet_url,
                    )
                send_practitioner_notification_email(
                    subject=f"New Confirmed Booking — {booking.booking_reference}",
                    summary_lines=[
                        f"Reference: {booking.booking_reference}",
                        f"Consultation: {booking.consultation_name_snapshot}",
                        f"When: {local_label} ({booking.local_timezone})",
                        f"Fee Paid: AUD ${booking.price_snapshot_cents / 100:.2f}",
                    ],
                )

        elif task.task_type == "HANDLE_LATE_PAYMENT_CONFLICT":
            booking = db.get(Booking, payload.get("booking_id"))
            provider_payment_id = payload.get("provider_payment_id")
            if booking and provider_payment_id:
                pp = get_payment_provider()
                if pp.is_configured():
                    pp.create_refund(
                        provider_payment_id=provider_payment_id,
                        amount_cents=booking.price_snapshot_cents,
                        reason="Late payment after reservation hold expired",
                        idempotency_key=f"late-refund:{booking.id}",
                    )
                send_practitioner_notification_email(
                    subject=f"URGENT: Late Payment Conflict — {booking.booking_reference}",
                    summary_lines=[
                        f"Booking {booking.booking_reference} received a late payment after hold expiry.",
                        "Automatic refund & incident logged for review.",
                    ],
                )
                client = db.get(Client, booking.client_id)
                if client:
                    get_email_provider().send_email(
                        to_email=client.email,
                        subject=f"JJ Nutrition Booking Update — {booking.booking_reference}",
                        text_body=(
                            f"Your selected appointment time for reference {booking.booking_reference} "
                            "expired before payment completed and was reserved by another client. "
                            "A full refund has been initiated and Practitioner Selvi has been notified."
                        ),
                        html_body=(
                            f"<p>Your selected appointment time for reference <strong>{booking.booking_reference}</strong> "
                            "expired before payment completed. A full refund has been initiated.</p>"
                        ),
                    )

        elif task.task_type in (
            "SEND_CANCELLATION_REQUEST_EMAILS",
            "SEND_CANCELLATION_OUTCOME_EMAIL",
            "SEND_RESCHEDULE_EMAIL",
        ):
            booking = db.get(Booking, payload.get("booking_id"))
            client_email = payload.get("client_email")
            if booking and client_email:
                get_email_provider().send_email(
                    to_email=client_email,
                    subject=f"JJ Nutrition Appointment Update — {booking.booking_reference}",
                    text_body=(
                        f"Update regarding your JJ Nutrition booking {booking.booking_reference}: "
                        f"Status is now {booking.booking_status.value}."
                    ),
                    html_body=(
                        f"<p>Update regarding your JJ Nutrition booking <strong>{booking.booking_reference}</strong>: "
                        f"Status is now <strong>{booking.booking_status.value}</strong>.</p>"
                    ),
                )

        task.status = OutboxTaskStatus.SUCCEEDED
        task.last_error = None
        db.commit()
    except Exception as exc:
        logger.error("Outbox task %s (%s) failed: %s", task.id, task.task_type, str(exc))
        task.last_error = str(exc)[:1000]
        if task.attempts >= task.max_attempts:
            task.status = OutboxTaskStatus.FAILED
        else:
            task.status = OutboxTaskStatus.PENDING
            task.run_after_utc = datetime.now(timezone.utc) + timedelta(minutes=2 * task.attempts)
        db.commit()


def process_pending_outbox_tasks(db: Session, limit: int = 20) -> int:
    now_utc = datetime.now(timezone.utc)
    tasks = db.scalars(
        select(OutboxTask)
        .where(
            OutboxTask.status == OutboxTaskStatus.PENDING,
            OutboxTask.run_after_utc <= now_utc,
        )
        .order_by(OutboxTask.created_at.asc())
        .limit(limit)
    ).all()
    for t in tasks:
        process_single_outbox_task(db, t)
    return len(tasks)


def process_outbox_tasks_for_booking(booking_id: str) -> int:
    """Safely process pending outbox tasks for a single booking in a dedicated DB session.
    Runs CREATE_GOOGLE_CALENDAR_EVENT before SEND_BOOKING_CONFIRMATION_EMAILS so confirmation
    emails always receive the newly generated Google Meet link."""
    from app.core.database import SessionLocal

    db = SessionLocal()
    try:
        tasks = db.scalars(
            select(OutboxTask)
            .where(OutboxTask.status == OutboxTaskStatus.PENDING)
            .order_by(OutboxTask.created_at.asc())
        ).all()
        matching = [
            t for t in tasks if (t.payload_json or {}).get("booking_id") == booking_id
        ]
        # Ensure Calendar/Meet creation always executes before confirmation emails
        matching.sort(
            key=lambda t: (
                0 if t.task_type == "CREATE_GOOGLE_CALENDAR_EVENT" else 1,
                t.created_at,
            )
        )
        for t in matching:
            process_single_outbox_task(db, t)
        return len(matching)
    except Exception as exc:
        logger.error("Automatic outbox dispatch failed for booking %s: %s", booking_id, str(exc))
        return 0
    finally:
        db.close()


def refresh_google_calendar_busy_cache(db: Session) -> int:
    prac = get_practitioner_settings(db)
    if not prac.google_calendar_connected or not prac.google_refresh_token_encrypted:
        return 0
    now_utc = datetime.now(timezone.utc)
    horizon_end = now_utc + timedelta(days=prac.max_horizon_days + 2)
    busy = GoogleCalendarClient().fetch_free_busy(
        encrypted_refresh_token=prac.google_refresh_token_encrypted,
        calendar_id=prac.google_calendar_id or "primary",
        time_min_utc=now_utc,
        time_max_utc=horizon_end,
    )
    db.query(CalendarBusyCache).delete()
    for start_dt, end_dt in busy:
        db.add(CalendarBusyCache(start_utc=start_dt, end_utc=end_dt, synced_at_utc=now_utc))
    prac.google_last_sync_at = now_utc
    prac.google_sync_error = None
    db.commit()
    return len(busy)
