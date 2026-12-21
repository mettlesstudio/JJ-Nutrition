from datetime import date, datetime, time, timedelta, timezone
from typing import List, Optional, Tuple
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import BookingDisabledError, ConflictError, ValidationAppError
from app.integrations.google_calendar_client import GoogleCalendarClient
from app.models.availability import (
    AvailabilityOverride,
    AvailabilityRule,
    BlockedPeriod,
    CalendarBusyCache,
)
from app.models.booking import Booking
from app.models.consent import AgreementVersion
from app.models.enums import BookingStatus, PaymentStatus
from app.models.practice import ConsultationType, PractitionerSettings


ACTIVE_HOLD_OR_BOOKING_STATUSES = (
    BookingStatus.HELD,
    BookingStatus.CONFIRMED,
    BookingStatus.CANCELLATION_REQUESTED,
)


def get_practitioner_settings(db: Session) -> PractitionerSettings:
    settings_row = db.get(PractitionerSettings, 1)
    if not settings_row:
        raise BookingDisabledError("Practitioner settings have not been initialised.")
    return settings_row


def ensure_public_booking_ready(db: Session) -> Tuple[PractitionerSettings, AgreementVersion]:
    settings_row = get_practitioner_settings(db)
    if not settings_row.practice_timezone:
        raise BookingDisabledError(
            "Online booking is disabled until the practitioner configures the practice timezone."
        )
    try:
        ZoneInfo(settings_row.practice_timezone)
    except ZoneInfoNotFoundError as exc:
        raise BookingDisabledError("Configured practice timezone is invalid.") from exc

    if not settings_row.public_booking_enabled:
        raise BookingDisabledError("Online bookings are currently paused by the practitioner.")

    active_agreement = db.scalar(
        select(AgreementVersion).where(AgreementVersion.is_active.is_(True))
    )
    if not active_agreement:
        raise BookingDisabledError(
            "Online booking is disabled until an active practice agreement version is published."
        )
    return settings_row, active_agreement


def _intervals_overlap(a_start: datetime, a_end: datetime, b_start: datetime, b_end: datetime) -> bool:
    return a_start < b_end and a_end > b_start


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def get_working_windows_for_local_date(
    db: Session, local_date: date
) -> List[Tuple[time, time]]:
    overrides = db.scalars(
        select(AvailabilityOverride).where(AvailabilityOverride.override_date == local_date)
    ).all()

    if overrides:
        if any(not o.is_available for o in overrides):
            return []
        windows = [
            (o.start_time, o.end_time)
            for o in overrides
            if o.is_available and o.start_time is not None and o.end_time is not None
        ]
        return sorted(windows, key=lambda w: w[0])

    day_of_week = local_date.weekday()
    rules = db.scalars(
        select(AvailabilityRule).where(
            AvailabilityRule.day_of_week == day_of_week,
            AvailabilityRule.is_active.is_(True),
        )
    ).all()
    return sorted([(r.start_time, r.end_time) for r in rules], key=lambda w: w[0])


def sync_google_calendar_busy_if_needed(
    db: Session,
    settings_row: PractitionerSettings,
    range_start_utc: datetime,
    range_end_utc: datetime,
) -> None:
    if not settings_row.google_calendar_connected:
        return
    if not settings_row.google_refresh_token_encrypted:
        raise BookingDisabledError(
            "Google Calendar connection is incomplete. Please reconnect Google Calendar."
        )

    app_settings = get_settings()
    now_utc = datetime.now(timezone.utc)
    stale_threshold = timedelta(seconds=app_settings.CALENDAR_BUSY_STALE_THRESHOLD_SECONDS)
    last_sync = _ensure_utc(settings_row.google_last_sync_at) if settings_row.google_last_sync_at else None

    if last_sync and (now_utc - last_sync) <= stale_threshold:
        return

    client = GoogleCalendarClient()
    if not client.is_configured():
        raise BookingDisabledError(
            "Google Calendar OAuth is not configured; availability cannot be verified."
        )

    try:
        # Always sync the full booking horizon so narrow slot validations never wipe cached days
        sync_start = now_utc
        sync_end = now_utc + timedelta(days=settings_row.max_horizon_days + 2)
        busy = client.fetch_free_busy(
            encrypted_refresh_token=settings_row.google_refresh_token_encrypted,
            calendar_id=settings_row.google_calendar_id or "primary",
            time_min_utc=sync_start,
            time_max_utc=sync_end,
        )
        db.query(CalendarBusyCache).delete()
        for b_start, b_end in busy:
            db.add(
                CalendarBusyCache(
                    start_utc=_ensure_utc(b_start),
                    end_utc=_ensure_utc(b_end),
                    synced_at_utc=now_utc,
                )
            )
        settings_row.google_last_sync_at = now_utc
        settings_row.google_sync_error = None
        db.flush()
    except Exception as exc:
        settings_row.google_sync_error = str(exc)[:500]
        db.flush()
        raise BookingDisabledError(
            "Unable to verify external calendar availability right now. Please try again shortly."
        ) from exc


def get_busy_intervals_utc(
    db: Session,
    settings_row: PractitionerSettings,
    range_start_utc: datetime,
    range_end_utc: datetime,
    exclude_booking_id: Optional[str] = None,
) -> List[Tuple[datetime, datetime]]:
    now_utc = datetime.now(timezone.utc)
    busy: List[Tuple[datetime, datetime]] = []

    booking_stmt = select(Booking).where(
        Booking.booking_status.in_(ACTIVE_HOLD_OR_BOOKING_STATUSES),
        Booking.start_utc < range_end_utc,
        Booking.reserved_until_utc > range_start_utc,
    )
    if exclude_booking_id:
        booking_stmt = booking_stmt.where(Booking.id != exclude_booking_id)

    for b in db.scalars(booking_stmt).all():
        if b.booking_status == BookingStatus.HELD:
            hold_exp = _ensure_utc(b.hold_expires_at_utc) if b.hold_expires_at_utc else None
            # Keep hold blocking if unexpired OR payment is actively processing
            if hold_exp and hold_exp <= now_utc and b.payment_status != PaymentStatus.PROCESSING:
                continue
        busy.append((_ensure_utc(b.start_utc), _ensure_utc(b.reserved_until_utc)))

    blocked_stmt = select(BlockedPeriod).where(
        BlockedPeriod.start_utc < range_end_utc,
        BlockedPeriod.end_utc > range_start_utc,
    )
    for blk in db.scalars(blocked_stmt).all():
        busy.append((_ensure_utc(blk.start_utc), _ensure_utc(blk.end_utc)))

    if settings_row.google_calendar_connected:
        sync_google_calendar_busy_if_needed(db, settings_row, range_start_utc, range_end_utc)
        cal_stmt = select(CalendarBusyCache).where(
            CalendarBusyCache.start_utc < range_end_utc,
            CalendarBusyCache.end_utc > range_start_utc,
        )
        for cal in db.scalars(cal_stmt).all():
            busy.append((_ensure_utc(cal.start_utc), _ensure_utc(cal.end_utc)))

    return busy


def generate_available_slots(
    db: Session,
    consultation_type_id: str,
    date_from: date,
    date_to: date,
) -> dict:
    settings_row, _ = ensure_public_booking_ready(db)
    consult_type = db.get(ConsultationType, consultation_type_id)
    if not consult_type or not consult_type.is_active:
        raise ValidationAppError("Selected consultation type is unavailable.", code="INVALID_TYPE")

    if date_to < date_from:
        raise ValidationAppError("date_to must be on or after date_from.")
    if (date_to - date_from).days > 62:
        raise ValidationAppError("Requested date range cannot exceed 62 days.")

    tz = ZoneInfo(settings_row.practice_timezone)  # type: ignore[arg-type]
    now_utc = datetime.now(timezone.utc)
    min_start_utc = now_utc + timedelta(hours=settings_row.min_notice_hours)
    max_start_utc = now_utc + timedelta(days=settings_row.max_horizon_days)

    range_start_local = datetime.combine(date_from, time(0, 0), tzinfo=tz)
    range_end_local = datetime.combine(date_to + timedelta(days=1), time(0, 0), tzinfo=tz)
    range_start_utc = range_start_local.astimezone(timezone.utc)
    range_end_utc = range_end_local.astimezone(timezone.utc)
    busy_intervals = get_busy_intervals_utc(
        db,
        settings_row,
        range_start_utc,
        range_end_utc,
    )
    confirmed_intervals = [
        (_ensure_utc(b.start_utc), _ensure_utc(b.reserved_until_utc))
        for b in db.scalars(
            select(Booking).where(
                Booking.booking_status.in_(
                    (BookingStatus.CONFIRMED, BookingStatus.CANCELLATION_REQUESTED)
                ),
                Booking.start_utc < range_end_utc,
                Booking.reserved_until_utc > range_start_utc,
            )
        ).all()
    ]

    duration = timedelta(minutes=consult_type.duration_minutes)
    buffer_delta = timedelta(minutes=settings_row.default_buffer_minutes)
    interval_minutes = settings_row.slot_interval_minutes

    slots = []
    cur_date = date_from
    while cur_date <= date_to:
        windows = get_working_windows_for_local_date(db, cur_date)
        for win_start_t, win_end_t in windows:
            win_start_local = datetime.combine(cur_date, win_start_t, tzinfo=tz)
            win_end_local = datetime.combine(cur_date, win_end_t, tzinfo=tz)

            # Align to 15-minute quarter-hour clock times
            rem = win_start_local.minute % interval_minutes
            if rem != 0 or win_start_local.second != 0:
                delta_min = interval_minutes - rem if rem != 0 else 0
                candidate_local = win_start_local.replace(second=0, microsecond=0) + timedelta(
                    minutes=delta_min
                )
            else:
                candidate_local = win_start_local.replace(second=0, microsecond=0)

            while candidate_local + duration + buffer_delta <= win_end_local:
                cand_start_utc = candidate_local.astimezone(timezone.utc)
                cand_end_utc = (candidate_local + duration).astimezone(timezone.utc)
                cand_reserved_until_utc = (candidate_local + duration + buffer_delta).astimezone(
                    timezone.utc
                )

                if min_start_utc <= cand_start_utc <= max_start_utc:
                    overlaps_confirmed = any(
                        _intervals_overlap(
                            cand_start_utc, cand_reserved_until_utc, b_start, b_end
                        )
                        for b_start, b_end in confirmed_intervals
                    )
                    overlaps_any_busy = overlaps_confirmed or any(
                        _intervals_overlap(
                            cand_start_utc, cand_reserved_until_utc, b_start, b_end
                        )
                        for b_start, b_end in busy_intervals
                    )
                    if not overlaps_any_busy:
                        slots.append(
                            {
                                "start_utc": cand_start_utc,
                                "end_utc": cand_end_utc,
                                "local_date": cur_date.isoformat(),
                                "local_start_time": candidate_local.strftime("%H:%M"),
                                "local_end_time": (candidate_local + duration).strftime("%H:%M"),
                                "timezone": settings_row.practice_timezone,
                                "status": "available",
                            }
                        )
                    elif overlaps_confirmed:
                        # Expose ONLY neutral "booked" state with zero customer PII
                        slots.append(
                            {
                                "start_utc": cand_start_utc,
                                "end_utc": cand_end_utc,
                                "local_date": cur_date.isoformat(),
                                "local_start_time": candidate_local.strftime("%H:%M"),
                                "local_end_time": (candidate_local + duration).strftime("%H:%M"),
                                "timezone": settings_row.practice_timezone,
                                "status": "booked",
                            }
                        )

                candidate_local += timedelta(minutes=interval_minutes)

        cur_date += timedelta(days=1)

    return {
        "consultation_type_id": consult_type.id,
        "duration_minutes": consult_type.duration_minutes,
        "buffer_minutes": settings_row.default_buffer_minutes,
        "timezone": settings_row.practice_timezone,
        "date_from": date_from,
        "date_to": date_to,
        "slots": slots,
    }


def validate_slot_is_available(
    db: Session,
    settings_row: PractitionerSettings,
    start_utc: datetime,
    duration_minutes: int,
    buffer_minutes: int,
    exclude_booking_id: Optional[str] = None,
) -> Tuple[datetime, datetime, datetime]:
    if not settings_row.practice_timezone:
        raise BookingDisabledError("Practice timezone is not configured.")

    tz = ZoneInfo(settings_row.practice_timezone)
    start_utc = _ensure_utc(start_utc)
    start_local = start_utc.astimezone(tz)

    if (
        start_local.minute % settings_row.slot_interval_minutes != 0
        or start_local.second != 0
        or start_local.microsecond != 0
    ):
        raise ValidationAppError("Appointment start time must align to 15-minute intervals.")

    now_utc = datetime.now(timezone.utc)
    if start_utc < now_utc + timedelta(hours=settings_row.min_notice_hours):
        raise ValidationAppError(
            f"Appointments require at least {settings_row.min_notice_hours} hours advance notice."
        )
    if start_utc > now_utc + timedelta(days=settings_row.max_horizon_days):
        raise ValidationAppError(
            f"Appointments cannot be booked more than {settings_row.max_horizon_days} days in advance."
        )

    duration = timedelta(minutes=duration_minutes)
    buffer_delta = timedelta(minutes=buffer_minutes)
    end_utc = start_utc + duration
    reserved_until_utc = end_utc + buffer_delta
    reserved_until_local = reserved_until_utc.astimezone(tz)

    windows = get_working_windows_for_local_date(db, start_local.date())
    fits_window = False
    for win_start_t, win_end_t in windows:
        win_start_local = datetime.combine(start_local.date(), win_start_t, tzinfo=tz)
        win_end_local = datetime.combine(start_local.date(), win_end_t, tzinfo=tz)
        if start_local >= win_start_local and reserved_until_local <= win_end_local:
            fits_window = True
            break

    if not fits_window:
        raise ConflictError("Selected time falls outside practitioner working hours.")

    busy_intervals = get_busy_intervals_utc(
        db,
        settings_row,
        start_utc - timedelta(hours=1),
        reserved_until_utc + timedelta(hours=1),
        exclude_booking_id=exclude_booking_id,
    )
    if any(
        _intervals_overlap(start_utc, reserved_until_utc, b_start, b_end)
        for b_start, b_end in busy_intervals
    ):
        raise ConflictError("The selected time slot is no longer available.")

    return start_utc, end_utc, reserved_until_utc
