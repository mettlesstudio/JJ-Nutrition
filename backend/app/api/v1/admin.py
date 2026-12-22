from datetime import datetime, timedelta, timezone
import re
from typing import List, Optional
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, File, Query, UploadFile
from fastapi.responses import RedirectResponse
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.api.dependencies import require_admin_user
from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import ForbiddenError, NotFoundError, ValidationAppError
from app.core.security import generate_secure_token
from app.integrations.google_calendar_client import GoogleCalendarClient
from app.integrations.stripe_client import get_payment_provider
from app.integrations.supabase_storage import SupabaseStorageClient
from app.models.availability import AvailabilityOverride, AvailabilityRule, BlockedPeriod
from app.models.blog import BlogPost
from app.models.review import GoogleReview
from app.models.booking import Booking, Client
from app.models.consent import AgreementAcceptance, AgreementVersion
from app.models.enums import (
    BookingStatus,
    CancellationReviewStatus,
    MeetingStatus,
    OutboxTaskStatus,
)
from app.models.intake import HealthIntakeResponse
from app.models.outbox import AuditLog, OutboxTask
from app.models.payment import CancellationRequest, Payment
from app.models.practice import ConsultationType
from app.schemas.admin import (
    AdminAppointmentDetailOut,
    AdminAppointmentListItemOut,
    AdminCancelOrNoShowIn,
    AdminDashboardSummaryOut,
    AdminNotesUpdateIn,
    AdminRefundApprovalIn,
    AdminRescheduleIn,
    AgreementVersionCreateIn,
    AgreementVersionOut,
    AvailabilityOverrideIn,
    AvailabilityOverrideOut,
    AvailabilityRuleIn,
    AvailabilityRuleOut,
    BlockedPeriodIn,
    BlockedPeriodOut,
    AdminGoogleReviewListOut,
    AdminGoogleReviewOut,
    AdminGoogleReviewVisibilityIn,
    BlogPostCreateIn,
    BlogPostOut,
    BlogPostUpdateIn,
    ConsultationTypeUpdateIn,
    DurationPricingOut,
    DurationPricingUpdateIn,
    OutboxTaskOut,
    PracticeSettingsOut,
    PracticeSettingsUpdateIn,
)
from app.services.availability_service import get_practitioner_settings
from app.services.cancellation_service import (
    approve_refund_and_cancel,
    calculate_cancellation_policy,
    reschedule_booking,
)
from app.services.consent_service import (
    create_agreement_version,
    get_active_agreement,
    publish_agreement_version,
)
from app.services.intake_service import issue_intake_token
from app.workers.outbox_worker import process_single_outbox_task, refresh_google_calendar_busy_cache

router = APIRouter(prefix="/admin", tags=["admin"])

# Ephemeral state map for OAuth CSRF + PKCE code_verifier storage
_OAUTH_STATES: dict[str, dict] = {}


@router.get("/dashboard", response_model=AdminDashboardSummaryOut)
def get_admin_dashboard(
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    app_settings = get_settings()
    prac = get_practitioner_settings(db)
    active_agreement = get_active_agreement(db)
    now_utc = datetime.now(timezone.utc)

    tz = ZoneInfo(prac.practice_timezone) if prac.practice_timezone else timezone.utc
    now_local = now_utc.astimezone(tz)
    today_start_utc = now_local.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(
        timezone.utc
    )
    today_end_utc = today_start_utc + timedelta(days=1)

    bookings = db.scalars(select(Booking)).all()
    today_count = sum(
        1
        for b in bookings
        if b.booking_status in (BookingStatus.CONFIRMED, BookingStatus.CANCELLATION_REQUESTED)
        and today_start_utc <= b.start_utc.replace(tzinfo=timezone.utc) < today_end_utc
    )
    upcoming_count = sum(
        1
        for b in bookings
        if b.booking_status in (BookingStatus.CONFIRMED, BookingStatus.CANCELLATION_REQUESTED)
        and b.start_utc.replace(tzinfo=timezone.utc) >= now_utc
    )
    awaiting_action = sum(
        1
        for b in bookings
        if b.booking_status == BookingStatus.CANCELLATION_REQUESTED
        or b.meeting_status == MeetingStatus.FAILED
    )
    pending_cancellations = db.scalars(
        select(CancellationRequest).where(
            CancellationRequest.status == CancellationReviewStatus.PENDING
        )
    ).all()
    intakes_done_ids = {
        r.booking_id for r in db.scalars(select(HealthIntakeResponse)).all()
    }
    pending_intakes = sum(
        1
        for b in bookings
        if b.booking_status == BookingStatus.CONFIRMED and b.id not in intakes_done_ids
    )
    failed_tasks = db.scalars(
        select(OutboxTask).where(OutboxTask.status == OutboxTaskStatus.FAILED)
    ).all()

    return AdminDashboardSummaryOut(
        today_appointments_count=today_count,
        upcoming_appointments_count=upcoming_count,
        awaiting_action_count=awaiting_action,
        pending_cancellations_count=len(pending_cancellations),
        pending_intakes_count=pending_intakes,
        failed_calendar_tasks_count=len(failed_tasks),
        google_calendar_connected=prac.google_calendar_connected,
        stripe_configured=app_settings.stripe_configured,
        timezone_configured=bool(prac.practice_timezone),
        active_agreement_configured=bool(active_agreement),
        public_booking_enabled=prac.public_booking_enabled,
    )


@router.get("/appointments", response_model=List[AdminAppointmentListItemOut])
def list_admin_appointments(
    status: Optional[BookingStatus] = Query(default=None),
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    stmt = select(Booking).order_by(Booking.start_utc.desc())
    if status:
        stmt = stmt.where(Booking.booking_status == status)
    rows = db.scalars(stmt).all()
    intakes_done_ids = {
        r.booking_id for r in db.scalars(select(HealthIntakeResponse)).all()
    }
    result = []
    for b in rows:
        client = db.get(Client, b.client_id)
        result.append(
            AdminAppointmentListItemOut(
                id=b.id,
                booking_reference=b.booking_reference,
                client_name=client.full_legal_name if client else "",
                client_email=client.email if client else "",
                client_phone=client.phone if client else "",
                consultation_name=b.consultation_name_snapshot,
                clinical_focus_title=b.clinical_focus_title,
                duration_minutes=b.duration_minutes,
                price_snapshot_cents=b.price_snapshot_cents,
                currency_snapshot=b.currency_snapshot,
                start_utc=b.start_utc,
                end_utc=b.end_utc,
                reserved_until_utc=b.reserved_until_utc,
                local_timezone=b.local_timezone,
                booking_status=b.booking_status,
                payment_status=b.payment_status,
                meeting_status=b.meeting_status,
                intake_completed=(b.id in intakes_done_ids),
                google_meet_url=b.google_meet_url,
                created_at=b.created_at,
            )
        )
    return result


@router.get("/appointments/{booking_id}", response_model=AdminAppointmentDetailOut)
def get_admin_appointment_detail(
    booking_id: str,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    booking = db.get(Booking, booking_id)
    if not booking:
        raise NotFoundError("Appointment not found.")
    client = db.get(Client, booking.client_id)
    acceptance = db.scalar(
        select(AgreementAcceptance).where(AgreementAcceptance.booking_id == booking.id)
    )
    payment = db.scalar(select(Payment).where(Payment.booking_id == booking.id))
    intake = db.scalar(
        select(HealthIntakeResponse).where(HealthIntakeResponse.booking_id == booking.id)
    )
    policy_preview = calculate_cancellation_policy(booking, requested_by="CLIENT")

    return AdminAppointmentDetailOut(
        id=booking.id,
        booking_reference=booking.booking_reference,
        client_name=client.full_legal_name if client else "",
        client_email=client.email if client else "",
        client_phone=client.phone if client else "",
        client_dob=client.date_of_birth if client else None,
        client_address=client.residential_address if client else None,
        client_country=client.country if client else None,
        client_country_code=client.country_code if client else None,
        consultation_name=booking.consultation_name_snapshot,
        clinical_focus_title=booking.clinical_focus_title,
        duration_minutes=booking.duration_minutes,
        price_snapshot_cents=booking.price_snapshot_cents,
        currency_snapshot=booking.currency_snapshot,
        start_utc=booking.start_utc,
        end_utc=booking.end_utc,
        reserved_until_utc=booking.reserved_until_utc,
        local_timezone=booking.local_timezone,
        booking_status=booking.booking_status,
        payment_status=booking.payment_status,
        meeting_status=booking.meeting_status,
        intake_completed=bool(intake),
        google_meet_url=booking.google_meet_url,
        created_at=booking.created_at,
        preferred_method=booking.preferred_method,
        agreement_version_snapshot=booking.agreement_version_snapshot,
        agreement_accepted_at=acceptance.accepted_at_utc if acceptance else None,
        agreement_legal_name=acceptance.typed_legal_name if acceptance else None,
        practitioner_notes=booking.practitioner_notes,
        google_calendar_event_id=booking.google_calendar_event_id,
        payment_provider_id=payment.provider_payment_id if payment else None,
        refund_amount_cents=payment.refund_amount_cents if payment else 0,
        cancellation_policy_preview={
            "policy_category": policy_preview["policy_category"].value,
            "suggested_refund_cents": policy_preview["suggested_refund_cents"],
            "explanation": policy_preview["explanation"],
        },
        intake_response=(
            {
                "medical_conditions": intake.medical_conditions,
                "prescription_medications": intake.prescription_medications,
                "non_prescription_medications": intake.non_prescription_medications,
                "allergies_sensitivities": intake.allergies_sensitivities,
                "supplements_herbs": intake.supplements_herbs,
                "pathology_investigations": intake.pathology_investigations,
                "pregnancy_breastfeeding_procedures": intake.pregnancy_breastfeeding_procedures,
                "additional_notes": intake.additional_notes,
                "document_paths": intake.document_paths_json,
                "submitted_at_utc": intake.submitted_at_utc,
            }
            if intake
            else None
        ),
    )


@router.patch("/appointments/{booking_id}/notes")
def update_admin_notes(
    booking_id: str,
    payload: AdminNotesUpdateIn,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    booking = db.get(Booking, booking_id)
    if not booking:
        raise NotFoundError("Appointment not found.")
    booking.practitioner_notes = payload.practitioner_notes
    db.commit()
    return {"updated": True}


@router.post("/appointments/{booking_id}/complete")
def mark_appointment_completed(
    booking_id: str,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    booking = db.get(Booking, booking_id)
    if not booking:
        raise NotFoundError("Appointment not found.")
    booking.booking_status = BookingStatus.COMPLETED
    db.add(
        AuditLog(
            actor_type="ADMIN",
            actor_id=admin_user["sub"],
            action="BOOKING_MARKED_COMPLETED",
            entity_type="booking",
            entity_id=booking.id,
            metadata_json={},
        )
    )
    db.commit()
    return {"booking_status": booking.booking_status.value}


@router.post("/appointments/{booking_id}/no-show")
def mark_appointment_no_show(
    booking_id: str,
    payload: AdminCancelOrNoShowIn,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    booking = db.get(Booking, booking_id)
    if not booking:
        raise NotFoundError("Appointment not found.")
    policy = calculate_cancellation_policy(booking, mark_no_show=True)
    booking.booking_status = BookingStatus.NO_SHOW
    db.add(
        AuditLog(
            actor_type="ADMIN",
            actor_id=admin_user["sub"],
            action="BOOKING_MARKED_NO_SHOW",
            entity_type="booking",
            entity_id=booking.id,
            metadata_json={"reason": payload.reason or "", "policy": policy["explanation"]},
        )
    )
    db.commit()
    return {
        "booking_status": booking.booking_status.value,
        "policy_explanation": policy["explanation"],
        "suggested_refund_cents": policy["suggested_refund_cents"],
    }


@router.post("/appointments/{booking_id}/reschedule")
def admin_reschedule_appointment(
    booking_id: str,
    payload: AdminRescheduleIn,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    booking = db.get(Booking, booking_id)
    if not booking:
        raise NotFoundError("Appointment not found.")
    updated = reschedule_booking(
        db,
        booking,
        new_start_utc=payload.new_start_utc,
        actor_type="ADMIN",
        actor_id=admin_user["sub"],
    )
    return {"start_utc": updated.start_utc, "end_utc": updated.end_utc}


@router.post("/appointments/{booking_id}/approve-refund")
def admin_approve_refund(
    booking_id: str,
    payload: AdminRefundApprovalIn,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    if not payload.confirm_refund:
        raise ValidationAppError("Explicit confirmation is required before issuing a refund.")
    booking = db.get(Booking, booking_id)
    if not booking:
        raise NotFoundError("Appointment not found.")
    updated = approve_refund_and_cancel(
        db=db,
        booking=booking,
        approved_refund_cents=payload.approved_refund_cents,
        reason=payload.reason,
        admin_actor_id=admin_user["sub"],
        payment_provider=get_payment_provider(),
        cancellation_request_id=payload.cancellation_request_id,
    )
    return {
        "booking_status": updated.booking_status.value,
        "payment_status": updated.payment_status.value,
    }


@router.post("/appointments/{booking_id}/reissue-intake-link")
def admin_reissue_intake_link(
    booking_id: str,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    booking = db.get(Booking, booking_id)
    if not booking:
        raise NotFoundError("Appointment not found.")
    raw_token, tok = issue_intake_token(db, booking.id)
    db.commit()
    settings = get_settings()
    return {
        "intake_url": f"{settings.FRONTEND_BASE_URL.rstrip('/')}/intake/{raw_token}",
        "expires_at_utc": tok.expires_at_utc,
    }


@router.get("/intake-document-url")
def get_signed_intake_document_url(
    object_path: str = Query(...),
    admin_user: dict = Depends(require_admin_user),
):
    url = SupabaseStorageClient().create_signed_download_url(object_path)
    return {"signed_url": url}


# --- Availability Management ---
@router.get("/availability/rules", response_model=List[AvailabilityRuleOut])
def list_availability_rules(
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(AvailabilityRule).order_by(AvailabilityRule.day_of_week, AvailabilityRule.start_time)
    ).all()
    return [
        AvailabilityRuleOut(
            id=r.id,
            day_of_week=r.day_of_week,
            start_time=r.start_time,
            end_time=r.end_time,
            is_active=r.is_active,
        )
        for r in rows
    ]


@router.post("/availability/rules", response_model=AvailabilityRuleOut)
def create_availability_rule(
    payload: AvailabilityRuleIn,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    existing = db.scalar(
        select(AvailabilityRule).where(AvailabilityRule.day_of_week == payload.day_of_week)
    )
    if existing:
        weekday_names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
        raise ValidationAppError(
            f"Weekly availability for {weekday_names[payload.day_of_week]} is already configured. Please edit the existing entry instead."
        )
    rule = AvailabilityRule(
        day_of_week=payload.day_of_week,
        start_time=payload.start_time,
        end_time=payload.end_time,
        is_active=payload.is_active,
    )
    db.add(rule)
    db.commit()
    return AvailabilityRuleOut(
        id=rule.id,
        day_of_week=rule.day_of_week,
        start_time=rule.start_time,
        end_time=rule.end_time,
        is_active=rule.is_active,
    )


@router.patch("/availability/rules/{rule_id}", response_model=AvailabilityRuleOut)
def update_availability_rule(
    rule_id: str,
    payload: AvailabilityRuleIn,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    rule = db.get(AvailabilityRule, rule_id)
    if not rule:
        raise NotFoundError("Rule not found.")
    if payload.day_of_week != rule.day_of_week:
        conflict = db.scalar(
            select(AvailabilityRule).where(
                AvailabilityRule.day_of_week == payload.day_of_week,
                AvailabilityRule.id != rule.id,
            )
        )
        if conflict:
            weekday_names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
            raise ValidationAppError(
                f"Weekly availability for {weekday_names[payload.day_of_week]} is already configured."
            )
    rule.day_of_week = payload.day_of_week
    rule.start_time = payload.start_time
    rule.end_time = payload.end_time
    rule.is_active = payload.is_active
    db.commit()
    return AvailabilityRuleOut(
        id=rule.id,
        day_of_week=rule.day_of_week,
        start_time=rule.start_time,
        end_time=rule.end_time,
        is_active=rule.is_active,
    )


@router.delete("/availability/rules/{rule_id}")
def delete_availability_rule(
    rule_id: str,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    rule = db.get(AvailabilityRule, rule_id)
    if not rule:
        raise NotFoundError("Rule not found.")
    db.delete(rule)
    db.commit()
    return {"deleted": True}


@router.get("/availability/overrides", response_model=List[AvailabilityOverrideOut])
def list_availability_overrides(
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(AvailabilityOverride).order_by(AvailabilityOverride.override_date.asc())
    ).all()
    return [
        AvailabilityOverrideOut(
            id=o.id,
            override_date=o.override_date,
            is_available=o.is_available,
            start_time=o.start_time,
            end_time=o.end_time,
            note=o.note,
        )
        for o in rows
    ]


@router.post("/availability/overrides", response_model=AvailabilityOverrideOut)
def create_availability_override(
    payload: AvailabilityOverrideIn,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    ov = AvailabilityOverride(
        override_date=payload.override_date,
        is_available=payload.is_available,
        start_time=payload.start_time,
        end_time=payload.end_time,
        note=payload.note,
    )
    db.add(ov)
    db.commit()
    return AvailabilityOverrideOut(
        id=ov.id,
        override_date=ov.override_date,
        is_available=ov.is_available,
        start_time=ov.start_time,
        end_time=ov.end_time,
        note=ov.note,
    )


@router.delete("/availability/overrides/{override_id}")
def delete_availability_override(
    override_id: str,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    ov = db.get(AvailabilityOverride, override_id)
    if not ov:
        raise NotFoundError("Override not found.")
    db.delete(ov)
    db.commit()
    return {"deleted": True}


@router.get("/availability/blocked-periods", response_model=List[BlockedPeriodOut])
def list_blocked_periods(
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    rows = db.scalars(select(BlockedPeriod).order_by(BlockedPeriod.start_utc.asc())).all()
    return [
        BlockedPeriodOut(
            id=b.id,
            start_utc=b.start_utc,
            end_utc=b.end_utc,
            reason_type=b.reason_type,
            note=b.note,
        )
        for b in rows
    ]


@router.post("/availability/blocked-periods", response_model=BlockedPeriodOut)
def create_blocked_period(
    payload: BlockedPeriodIn,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    blk = BlockedPeriod(
        start_utc=payload.start_utc,
        end_utc=payload.end_utc,
        reason_type=payload.reason_type,
        note=payload.note,
    )
    db.add(blk)
    db.commit()
    return BlockedPeriodOut(
        id=blk.id,
        start_utc=blk.start_utc,
        end_utc=blk.end_utc,
        reason_type=blk.reason_type,
        note=blk.note,
    )


@router.delete("/availability/blocked-periods/{block_id}")
def delete_blocked_period(
    block_id: str,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    blk = db.get(BlockedPeriod, block_id)
    if not blk:
        raise NotFoundError("Blocked period not found.")
    db.delete(blk)
    db.commit()
    return {"deleted": True}


# --- Centralized Duration-Based Pricing (30-min & 60-min) ---
@router.get("/pricing", response_model=List[DurationPricingOut])
def get_admin_duration_pricing(
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    results: List[DurationPricingOut] = []
    for dur, label in ((30, "30-Minute Consultation"), (60, "60-Minute Consultation")):
        ct = db.scalar(
            select(ConsultationType)
            .where(ConsultationType.duration_minutes == dur, ConsultationType.is_active.is_(True))
            .order_by(ConsultationType.sort_order.asc())
        ) or db.scalar(
            select(ConsultationType)
            .where(ConsultationType.duration_minutes == dur)
            .order_by(ConsultationType.sort_order.asc())
        )
        if ct:
            results.append(
                DurationPricingOut(
                    duration_minutes=dur,
                    label=label,
                    price_aud_cents=ct.price_aud_cents,
                    currency=ct.currency,
                )
            )
    return results


@router.patch("/pricing/{duration_minutes}", response_model=DurationPricingOut)
def update_admin_duration_pricing(
    duration_minutes: int,
    payload: DurationPricingUpdateIn,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    if duration_minutes not in (30, 60):
        raise ValidationAppError("Only 30-minute and 60-minute consultation pricing can be edited.")
    rows = db.scalars(
        select(ConsultationType).where(ConsultationType.duration_minutes == duration_minutes)
    ).all()
    if not rows:
        raise NotFoundError(f"No consultation types found for {duration_minutes} minutes.")
    for ct in rows:
        ct.price_aud_cents = payload.price_aud_cents
    db.add(
        AuditLog(
            actor_type="ADMIN",
            actor_id=admin_user["sub"],
            action="DURATION_PRICING_UPDATED",
            entity_type="consultation_pricing",
            entity_id=str(duration_minutes),
            metadata_json={
                "duration_minutes": duration_minutes,
                "price_aud_cents": payload.price_aud_cents,
                "updated_type_count": len(rows),
            },
        )
    )
    db.commit()
    label = "30-Minute Consultation" if duration_minutes == 30 else "60-Minute Consultation"
    return DurationPricingOut(
        duration_minutes=duration_minutes,
        label=label,
        price_aud_cents=payload.price_aud_cents,
        currency="AUD",
    )


# --- Pricing & Consultation Configuration ---
@router.get("/consultation-types")
def list_admin_consultation_types(
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    rows = db.scalars(select(ConsultationType).order_by(ConsultationType.sort_order.asc())).all()
    return [
        {
            "id": r.id,
            "slug": r.slug,
            "category": r.category.value,
            "display_name": r.display_name,
            "duration_minutes": r.duration_minutes,
            "price_aud_cents": r.price_aud_cents,
            "currency": r.currency,
            "is_active": r.is_active,
            "description": r.description,
        }
        for r in rows
    ]


@router.patch("/consultation-types/{type_id}")
def update_admin_consultation_type(
    type_id: str,
    payload: ConsultationTypeUpdateIn,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    ct = db.get(ConsultationType, type_id)
    if not ct:
        raise NotFoundError("Consultation type not found.")
    if payload.display_name is not None:
        ct.display_name = payload.display_name
    if payload.price_aud_cents is not None:
        ct.price_aud_cents = payload.price_aud_cents
    if payload.is_active is not None:
        ct.is_active = payload.is_active
    if payload.description is not None:
        ct.description = payload.description
    db.add(
        AuditLog(
            actor_type="ADMIN",
            actor_id=admin_user["sub"],
            action="CONSULTATION_TYPE_UPDATED",
            entity_type="consultation_type",
            entity_id=ct.id,
            metadata_json={"price_aud_cents": ct.price_aud_cents, "is_active": ct.is_active},
        )
    )
    db.commit()
    return {"updated": True}


# --- Practice Settings & Timezone Onboarding ---
@router.get("/settings", response_model=PracticeSettingsOut)
def get_admin_practice_settings(
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    prac = get_practitioner_settings(db)
    return PracticeSettingsOut(
        practitioner_name=prac.practitioner_name,
        practice_timezone=prac.practice_timezone,
        default_buffer_minutes=prac.default_buffer_minutes,
        min_notice_hours=prac.min_notice_hours,
        max_horizon_days=prac.max_horizon_days,
        slot_interval_minutes=prac.slot_interval_minutes,
        hold_duration_minutes=prac.hold_duration_minutes,
        public_booking_enabled=prac.public_booking_enabled,
        business_email=prac.business_email,
        business_phone=prac.business_phone,
        whatsapp_number=prac.whatsapp_number,
        atms_membership_number=prac.atms_membership_number,
        google_calendar_connected=prac.google_calendar_connected,
        google_calendar_id=prac.google_calendar_id,
        google_calendar_email=prac.google_calendar_email,
        google_last_sync_at=prac.google_last_sync_at,
        google_sync_error=prac.google_sync_error,
    )


@router.patch("/settings", response_model=PracticeSettingsOut)
def update_admin_practice_settings(
    payload: PracticeSettingsUpdateIn,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    prac = get_practitioner_settings(db)
    data = payload.model_dump(exclude_unset=True)
    if data.get("public_booking_enabled") is True and not (
        data.get("practice_timezone") or prac.practice_timezone
    ):
        raise ValidationAppError(
            "Please configure a valid IANA practice timezone before enabling public booking."
        )
    for key, val in data.items():
        setattr(prac, key, val)
    db.commit()
    return get_admin_practice_settings(admin_user=admin_user, db=db)


# --- Agreement Versions (Disabled in Client-Facing Admin Panel) ---
# Internal agreement versioning & active agreement delivery via /public/config remain fully intact.
@router.get("/agreements", response_model=List[AgreementVersionOut])
def list_admin_agreements(
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    raise ForbiddenError("Agreement management is disabled in the practitioner admin panel.")


@router.post("/agreements", response_model=AgreementVersionOut)
def create_admin_agreement(
    payload: AgreementVersionCreateIn,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    raise ForbiddenError("Agreement management is disabled in the practitioner admin panel.")


@router.post("/agreements/{version_id}/publish", response_model=AgreementVersionOut)
def publish_admin_agreement(
    version_id: str,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    raise ForbiddenError("Agreement management is disabled in the practitioner admin panel.")


# --- Google Calendar OAuth Integration ---
@router.get("/integrations/google-calendar/connect")
def google_calendar_connect(admin_user: dict = Depends(require_admin_user)):
    # shortcut: in-memory OAuth state + PKCE map; move to DB/shared store if scaling past 1 instance
    now_utc = datetime.now(timezone.utc)
    for k, entry in list(_OAUTH_STATES.items()):
        exp = entry.get("expires_at") if isinstance(entry, dict) else entry
        if not exp or exp < now_utc:
            _OAUTH_STATES.pop(k, None)
    state = generate_secure_token(24)
    auth_url, code_verifier = GoogleCalendarClient().build_auth_url(state=state)
    _OAUTH_STATES[state] = {
        "expires_at": now_utc + timedelta(minutes=10),
        "code_verifier": code_verifier,
    }
    return {"auth_url": auth_url}


@router.get("/integrations/google-calendar/callback")
def google_calendar_callback(
    code: Optional[str] = Query(default=None),
    state: Optional[str] = Query(default=None),
    error: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    from urllib.parse import quote

    settings = get_settings()
    admin_url = f"{settings.FRONTEND_BASE_URL.rstrip('/')}/admin"

    if error:
        if state:
            _OAUTH_STATES.pop(state, None)
        reason = "Access was cancelled or denied in Google." if error == "access_denied" else f"Google returned error: {error}"
        return RedirectResponse(url=f"{admin_url}?calendar=error&reason={quote(reason)}")

    if not code or not state:
        return RedirectResponse(
            url=f"{admin_url}?calendar=error&reason={quote('Missing authorization response parameters from Google.')}"
        )

    entry = _OAUTH_STATES.pop(state, None)
    exp = entry.get("expires_at") if isinstance(entry, dict) else None
    code_verifier = entry.get("code_verifier") if isinstance(entry, dict) else None
    if not exp or exp < datetime.now(timezone.utc):
        return RedirectResponse(
            url=f"{admin_url}?calendar=error&reason={quote('Authorization session expired. Please click Connect Google Calendar again.')}"
        )

    try:
        encrypted_refresh, calendar_id, calendar_email = GoogleCalendarClient().exchange_code(
            code, code_verifier=code_verifier
        )
        prac = get_practitioner_settings(db)
        prac.google_refresh_token_encrypted = encrypted_refresh
        prac.google_calendar_id = calendar_id or "primary"
        prac.google_calendar_email = calendar_email
        prac.google_calendar_connected = True
        prac.google_sync_error = None
        db.commit()
    except Exception as exc:
        # Never log auth codes, access/refresh tokens, or client secrets
        import logging
        logging.getLogger(__name__).error(
            "Google Calendar OAuth callback failed (%s)", type(exc).__name__
        )
        msg = str(exc) if isinstance(exc, (ValidationAppError,)) else "Could not complete Google Calendar connection. Please try again."
        detail = getattr(exc, "detail", None)
        if isinstance(detail, dict) and detail.get("message"):
            msg = str(detail["message"])
        return RedirectResponse(url=f"{admin_url}?calendar=error&reason={quote(msg[:180])}")

    return RedirectResponse(url=f"{admin_url}?calendar=connected")


@router.post("/integrations/google-calendar/disconnect")
def google_calendar_disconnect(
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    prac = get_practitioner_settings(db)
    prac.google_calendar_connected = False
    prac.google_refresh_token_encrypted = None
    prac.google_calendar_id = None
    prac.google_calendar_email = None
    prac.google_last_sync_at = None
    db.commit()
    return {"connected": False}


@router.post("/integrations/google-calendar/sync")
def google_calendar_sync_now(
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    count = refresh_google_calendar_busy_cache(db)
    return {"busy_intervals_cached": count}


# --- Outbox Tasks & Retries ---
@router.get("/outbox-tasks", response_model=List[OutboxTaskOut])
def list_admin_outbox_tasks(
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    rows = db.scalars(select(OutboxTask).order_by(OutboxTask.created_at.desc()).limit(50)).all()
    return [
        OutboxTaskOut(
            id=t.id,
            task_type=t.task_type,
            status=t.status,
            attempts=t.attempts,
            max_attempts=t.max_attempts,
            last_error=t.last_error,
            run_after_utc=t.run_after_utc,
            created_at=t.created_at,
        )
        for t in rows
    ]


@router.post("/outbox-tasks/{task_id}/retry")
def retry_admin_outbox_task(
    task_id: str,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    task = db.get(OutboxTask, task_id)
    if not task:
        raise NotFoundError("Outbox task not found.")
    task.status = OutboxTaskStatus.PENDING
    task.attempts = 0
    process_single_outbox_task(db, task)
    return {"task_id": task.id, "status": task.status.value}


# --- Blog & Education CMS ---
def _slugify_title(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", (value or "").lower()).strip("-")
    return slug[:200] or "article"


def _strip_html_tags(value: str) -> str:
    return re.sub(r"<[^>]+>", "", value or "").strip()


def _detect_image_format(data: bytes) -> Optional[tuple[str, str]]:
    if data.startswith(b"\xff\xd8\xff"):
        return ("image/jpeg", "jpg")
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ("image/png", "png")
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ("image/webp", "webp")
    return None


def _cleanup_unused_cover_image(db: Session, image_url: Optional[str], exclude_post_id: Optional[str] = None) -> None:
    if not image_url or "/storage/v1/object/public/blog-covers/" not in image_url:
        return
    stmt = select(func.count(BlogPost.id)).where(BlogPost.image_url == image_url)
    if exclude_post_id:
        stmt = stmt.where(BlogPost.id != exclude_post_id)
    ref_count = db.scalar(stmt) or 0
    if ref_count == 0:
        SupabaseStorageClient().delete_blog_cover_image(image_url)


def _serialize_admin_blog(row: BlogPost) -> BlogPostOut:
    return BlogPostOut(
        id=row.id,
        slug=row.slug,
        post_type=row.post_type,
        category=row.category,
        title=row.title,
        date_label=row.date_label,
        read_time=row.read_time,
        summary=row.summary,
        author=row.author,
        author_role=row.author_role,
        image_url=row.image_url,
        content=list(row.content_json or []),
        key_takeaways=list(row.key_takeaways_json or []),
        is_published=row.is_published,
        is_featured=bool(row.is_featured),
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


@router.post("/blogs/upload-cover")
async def upload_blog_cover(
    file: UploadFile = File(...),
    admin_user: dict = Depends(require_admin_user),
):
    data = await file.read()
    if not data:
        raise ValidationAppError("Uploaded image is empty.")
    if len(data) > 5 * 1024 * 1024:
        raise ValidationAppError("Cover image must be 5 MB or smaller.")
    detected = _detect_image_format(data)
    if not detected:
        raise ValidationAppError("Only valid JPEG, PNG, and WebP images are supported.")
    content_type, ext = detected
    public_url, object_path = SupabaseStorageClient().upload_blog_cover_image(
        content_type=content_type,
        ext=ext,
        data=data,
    )
    return {"image_url": public_url, "object_path": object_path}


@router.get("/blogs", response_model=List[BlogPostOut])
def list_admin_blogs(
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(BlogPost).order_by(BlogPost.is_featured.desc(), BlogPost.created_at.desc())
    ).all()
    return [_serialize_admin_blog(row) for row in rows]


@router.post("/blogs", response_model=BlogPostOut)
def create_admin_blog(
    payload: BlogPostCreateIn,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    cleaned_content = [_strip_html_tags(p) for p in payload.content if _strip_html_tags(p)]
    if not cleaned_content:
        raise ValidationAppError("Article content must include at least one paragraph.")
    cleaned_takeaways = [_strip_html_tags(t) for t in payload.key_takeaways if _strip_html_tags(t)]
    date_label = (payload.date_label or "").strip() or datetime.now(timezone.utc).strftime("%b %Y").upper()

    base_slug = _slugify_title(payload.slug or payload.title)
    slug = base_slug
    counter = 2
    while db.scalar(select(BlogPost.id).where(BlogPost.slug == slug)):
        slug = f"{base_slug}-{counter}"
        counter += 1

    post = BlogPost(
        slug=slug,
        post_type=payload.post_type,
        category=_strip_html_tags(payload.category),
        title=_strip_html_tags(payload.title),
        date_label=date_label,
        read_time=_strip_html_tags(payload.read_time),
        summary=_strip_html_tags(payload.summary),
        author=_strip_html_tags(payload.author),
        author_role=_strip_html_tags(payload.author_role),
        image_url=payload.image_url.strip() if payload.image_url and payload.image_url.strip() else None,
        content_json=cleaned_content,
        key_takeaways_json=cleaned_takeaways,
        is_published=payload.is_published,
        is_featured=False,
    )
    db.add(post)
    db.flush()
    db.add(
        AuditLog(
            actor_type="admin",
            actor_id=admin_user["sub"],
            action="blog.created",
            entity_type="blog_post",
            entity_id=post.id,
            metadata_json={"title": post.title, "post_type": post.post_type, "slug": post.slug},
        )
    )
    db.commit()
    db.refresh(post)
    return _serialize_admin_blog(post)


@router.patch("/blogs/{post_id}", response_model=BlogPostOut)
def update_admin_blog(
    post_id: str,
    payload: BlogPostUpdateIn,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    post = db.get(BlogPost, post_id)
    if not post:
        raise NotFoundError("Article not found.")

    old_image_url = post.image_url
    data = payload.model_dump(exclude_unset=True)

    if "post_type" in data and data["post_type"] is not None:
        if data["post_type"] != post.post_type and post.is_featured:
            post.is_featured = False
        post.post_type = data["post_type"]
    if "category" in data and data["category"] is not None:
        post.category = _strip_html_tags(data["category"])
    if "title" in data and data["title"] is not None:
        post.title = _strip_html_tags(data["title"])
    if "date_label" in data and data["date_label"] is not None:
        post.date_label = _strip_html_tags(data["date_label"])
    if "read_time" in data and data["read_time"] is not None:
        post.read_time = _strip_html_tags(data["read_time"])
    if "summary" in data and data["summary"] is not None:
        post.summary = _strip_html_tags(data["summary"])
    if "author" in data and data["author"] is not None:
        post.author = _strip_html_tags(data["author"])
    if "author_role" in data and data["author_role"] is not None:
        post.author_role = _strip_html_tags(data["author_role"])
    if "image_url" in data:
        val = (data["image_url"] or "").strip()
        post.image_url = val if val else None
    if "content" in data and data["content"] is not None:
        cleaned = [_strip_html_tags(p) for p in data["content"] if _strip_html_tags(p)]
        if not cleaned:
            raise ValidationAppError("Article content must include at least one paragraph.")
        post.content_json = cleaned
    if "key_takeaways" in data and data["key_takeaways"] is not None:
        post.key_takeaways_json = [_strip_html_tags(t) for t in data["key_takeaways"] if _strip_html_tags(t)]
    if "is_published" in data and data["is_published"] is not None:
        post.is_published = bool(data["is_published"])
        if not post.is_published:
            post.is_featured = False

    post.updated_at = datetime.now(timezone.utc)
    db.add(
        AuditLog(
            actor_type="admin",
            actor_id=admin_user["sub"],
            action="blog.updated",
            entity_type="blog_post",
            entity_id=post.id,
            metadata_json={"title": post.title, "is_published": post.is_published, "is_featured": post.is_featured},
        )
    )
    db.commit()
    db.refresh(post)

    if old_image_url and old_image_url != post.image_url:
        _cleanup_unused_cover_image(db, old_image_url, exclude_post_id=post.id)

    return _serialize_admin_blog(post)


@router.post("/blogs/{post_id}/pin", response_model=BlogPostOut)
def pin_admin_blog(
    post_id: str,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    post = db.get(BlogPost, post_id)
    if not post:
        raise NotFoundError("Article not found.")
    if not post.is_published:
        raise ValidationAppError("Only published articles can be pinned as featured.")

    # Atomic replacement per post_type so concurrent requests satisfy unique partial index
    db.execute(
        update(BlogPost)
        .where(BlogPost.post_type == post.post_type, BlogPost.id != post.id, BlogPost.is_featured.is_(True))
        .values(is_featured=False, updated_at=datetime.now(timezone.utc))
    )
    db.flush()
    post.is_featured = True
    post.updated_at = datetime.now(timezone.utc)
    db.add(
        AuditLog(
            actor_type="admin",
            actor_id=admin_user["sub"],
            action="blog.pinned",
            entity_type="blog_post",
            entity_id=post.id,
            metadata_json={"title": post.title, "post_type": post.post_type},
        )
    )
    db.commit()
    db.refresh(post)
    return _serialize_admin_blog(post)


@router.post("/blogs/{post_id}/unpin", response_model=BlogPostOut)
def unpin_admin_blog(
    post_id: str,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    post = db.get(BlogPost, post_id)
    if not post:
        raise NotFoundError("Article not found.")
    post.is_featured = False
    post.updated_at = datetime.now(timezone.utc)
    db.add(
        AuditLog(
            actor_type="admin",
            actor_id=admin_user["sub"],
            action="blog.unpinned",
            entity_type="blog_post",
            entity_id=post.id,
            metadata_json={"title": post.title, "post_type": post.post_type},
        )
    )
    db.commit()
    db.refresh(post)
    return _serialize_admin_blog(post)


@router.delete("/blogs/{post_id}")
def delete_admin_blog(
    post_id: str,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    post = db.get(BlogPost, post_id)
    if not post:
        raise NotFoundError("Article not found.")
    title = post.title
    image_url = post.image_url
    db.delete(post)
    db.add(
        AuditLog(
            actor_type="admin",
            actor_id=admin_user["sub"],
            action="blog.deleted",
            entity_type="blog_post",
            entity_id=post_id,
            metadata_json={"title": title},
        )
    )
    db.commit()
    _cleanup_unused_cover_image(db, image_url, exclude_post_id=post_id)
    return {"deleted": True, "id": post_id}


# --- Google Reviews Visibility Management ---
def _serialize_admin_review(row: GoogleReview) -> AdminGoogleReviewOut:
    return AdminGoogleReviewOut(
        id=row.id,
        google_review_id=row.google_review_id,
        source=row.source,
        reviewer_name=row.reviewer_name,
        location=row.location,
        rating=row.rating,
        quote_title=row.quote_title,
        review_text=row.review_text,
        review_date_label=row.review_date_label,
        reviewed_at_utc=row.reviewed_at_utc,
        is_visible=row.is_visible,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


@router.get("/reviews", response_model=AdminGoogleReviewListOut)
def list_admin_reviews(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    from sqlalchemy import func

    total = db.scalar(select(func.count(GoogleReview.id))) or 0
    rows = db.scalars(
        select(GoogleReview)
        .order_by(GoogleReview.reviewed_at_utc.desc().nullslast(), GoogleReview.created_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return AdminGoogleReviewListOut(
        items=[_serialize_admin_review(row) for row in rows],
        total=int(total),
        limit=limit,
        offset=offset,
    )


@router.patch("/reviews/{review_id}/visibility", response_model=AdminGoogleReviewOut)
def update_admin_review_visibility(
    review_id: str,
    payload: AdminGoogleReviewVisibilityIn,
    admin_user: dict = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    row = db.get(GoogleReview, review_id)
    if not row:
        raise NotFoundError("Review not found.")

    previous_visible = row.is_visible
    row.is_visible = payload.is_visible
    row.updated_at = datetime.now(timezone.utc)
    db.add(
        AuditLog(
            actor_type="admin",
            actor_id=admin_user["sub"],
            action="review.visibility_updated",
            entity_type="google_review",
            entity_id=row.id,
            metadata_json={
                "google_review_id": row.google_review_id,
                "previous_is_visible": previous_visible,
                "is_visible": row.is_visible,
            },
        )
    )
    db.commit()
    db.refresh(row)
    return _serialize_admin_review(row)
