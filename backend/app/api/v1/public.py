from datetime import date, datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, File, Query, UploadFile
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import ForbiddenError, NotFoundError, ValidationAppError
from app.core.security import hash_token
from app.integrations.stripe_client import get_payment_provider
from app.integrations.supabase_storage import SupabaseStorageClient
from app.models.blog import BlogPost
from app.models.review import GoogleReview
from app.models.booking import Booking, Client
from app.models.enums import BookingStatus, PaymentStatus
from app.models.payment import Payment
from app.models.enums import BookingStatus
from app.models.intake import HealthIntakeResponse, IntakeToken
from app.models.practice import ConsultationType
from app.schemas.public import (
    ActiveAgreementOut,
    AvailabilityResponseOut,
    BookingManagementOut,
    BookingStatusOut,
    CreateBookingHoldIn,
    CreateBookingHoldOut,
    CustomerCancellationIn,
    CustomerRescheduleIn,
    IntakeFormOut,
    IntakeSubmissionIn,
    PublicBlogPostOut,
    PublicGoogleReviewOut,
    PublicConfigOut,
    PublicConsultationTypeOut,
)
from app.services.availability_service import (
    ensure_public_booking_ready,
    generate_available_slots,
    get_practitioner_settings,
)
from app.services.booking_service import create_booking_hold
from app.services.cancellation_service import (
    calculate_cancellation_policy,
    request_customer_cancellation,
    reschedule_booking,
)
from app.services.consent_service import get_active_agreement
from app.services.intake_service import issue_intake_token, resolve_intake_token, submit_health_intake
from app.services.receipt_service import build_receipt_pdf_bytes

router = APIRouter(tags=["public"])


@router.get("/public/config", response_model=PublicConfigOut)
def get_public_config(db: Session = Depends(get_db)):
    app_settings = get_settings()
    prac = get_practitioner_settings(db)
    active_agreement = get_active_agreement(db)

    disabled_reason = None
    enabled = True
    try:
        ensure_public_booking_ready(db)
        if not app_settings.stripe_configured:
            enabled = False
            disabled_reason = "Online payment provider is awaiting configuration."
    except Exception as exc:
        enabled = False
        detail = getattr(exc, "detail", None)
        disabled_reason = (
            detail.get("message") if isinstance(detail, dict) else "Online booking is not yet active."
        )

    agreement_out = (
        ActiveAgreementOut(
            id=active_agreement.id,
            version=active_agreement.version,
            title=active_agreement.title,
            sections=active_agreement.sections_json,
            acknowledgement_statements=active_agreement.acknowledgement_statements_json,
            published_at_utc=active_agreement.published_at_utc,
        )
        if active_agreement
        else None
    )

    return PublicConfigOut(
        public_booking_enabled=enabled,
        booking_disabled_reason=disabled_reason,
        practice_timezone=prac.practice_timezone,
        practitioner_name=prac.practitioner_name,
        stripe_configured=app_settings.stripe_configured,
        stripe_publishable_key=app_settings.STRIPE_PUBLISHABLE_KEY or None,
        google_calendar_connected=prac.google_calendar_connected,
        min_notice_hours=prac.min_notice_hours,
        max_horizon_days=prac.max_horizon_days,
        slot_interval_minutes=prac.slot_interval_minutes,
        default_buffer_minutes=prac.default_buffer_minutes,
        hold_duration_minutes=prac.hold_duration_minutes,
        business_email=prac.business_email,
        business_phone=prac.business_phone,
        whatsapp_number=prac.whatsapp_number,
        active_agreement=agreement_out,
    )


@router.get("/consultation-types", response_model=List[PublicConsultationTypeOut])
def list_public_consultation_types(db: Session = Depends(get_db)):
    rows = db.scalars(
        select(ConsultationType)
        .where(ConsultationType.is_active.is_(True))
        .order_by(ConsultationType.sort_order.asc())
    ).all()
    return [
        PublicConsultationTypeOut(
            id=r.id,
            slug=r.slug,
            category=r.category,
            display_name=r.display_name,
            duration_minutes=r.duration_minutes,
            price_aud_cents=r.price_aud_cents,
            currency=r.currency,
            description=r.description,
            sort_order=r.sort_order,
        )
        for r in rows
    ]


@router.get("/availability", response_model=AvailabilityResponseOut)
def get_public_availability(
    consultation_type_id: str = Query(...),
    date_from: date = Query(...),
    date_to: date = Query(...),
    db: Session = Depends(get_db),
):
    return generate_available_slots(db, consultation_type_id, date_from, date_to)


@router.post("/bookings/hold", response_model=CreateBookingHoldOut)
def create_public_booking_hold(
    payload: CreateBookingHoldIn,
    db: Session = Depends(get_db),
):
    payment_provider = get_payment_provider()
    return create_booking_hold(db, payload, payment_provider)


@router.get("/bookings/status", response_model=BookingStatusOut)
def get_public_booking_status(
    booking_reference: str = Query(...),
    status_token: str = Query(...),
    db: Session = Depends(get_db),
):
    booking = db.scalar(
        select(Booking).where(
            Booking.booking_reference == booking_reference,
            Booking.management_token_hash == status_token,
        )
    )
    if not booking:
        raise NotFoundError("Booking status record not found.")

    intake_url = None
    if booking.booking_status == BookingStatus.CONFIRMED:
        already_submitted = db.scalar(
            select(IntakeToken).where(
                IntakeToken.booking_id == booking.id,
                IntakeToken.submitted_at_utc.is_not(None),
            )
        )
        if not already_submitted:
            raw_intake_token, _ = issue_intake_token(db, booking.id, revoke_existing=False)
            db.commit()
            intake_url = f"/intake/{raw_intake_token}"

    return BookingStatusOut(
        booking_reference=booking.booking_reference,
        booking_status=booking.booking_status,
        payment_status=booking.payment_status,
        meeting_status=booking.meeting_status,
        consultation_name=booking.consultation_name_snapshot,
        duration_minutes=booking.duration_minutes,
        price_snapshot_cents=booking.price_snapshot_cents,
        currency_snapshot=booking.currency_snapshot,
        start_utc=booking.start_utc,
        end_utc=booking.end_utc,
        local_timezone=booking.local_timezone,
        preferred_method=booking.preferred_method,
        google_meet_url=booking.google_meet_url,
        intake_url=intake_url,
        hold_expires_at_utc=booking.hold_expires_at_utc,
    )


@router.get("/bookings/receipt.pdf")
def download_booking_receipt_pdf(
    booking_reference: str = Query(...),
    status_token: str = Query(...),
    db: Session = Depends(get_db),
):
    booking = db.scalar(
        select(Booking).where(
            Booking.booking_reference == booking_reference,
            Booking.management_token_hash == status_token,
        )
    )
    if not booking:
        raise NotFoundError("Receipt record not found or unauthorized.")
    if booking.payment_status not in (
        PaymentStatus.SUCCEEDED,
        PaymentStatus.PARTIALLY_REFUNDED,
        PaymentStatus.REFUNDED,
    ):
        raise ForbiddenError("A payment receipt is only available after payment is verified.")

    client = db.get(Client, booking.client_id)
    payment = db.scalar(select(Payment).where(Payment.booking_id == booking.id))
    prac = get_practitioner_settings(db)
    if not client or not payment:
        raise NotFoundError("Verified payment details not found for this booking.")

    pdf_bytes = build_receipt_pdf_bytes(booking, client, payment, prac)
    safe_ref = "".join(c for c in booking.booking_reference if c.isalnum() or c == "-") or "receipt"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="JJ-Nutrition-Receipt-{safe_ref}.pdf"',
            "Cache-Control": "no-store",
        },
    )


def _get_booking_by_management_token(db: Session, secure_token: str) -> Booking:
    token_hash = hash_token(secure_token)
    booking = db.scalar(select(Booking).where(Booking.management_token_hash == token_hash))
    if not booking:
        raise NotFoundError("Invalid or expired booking management link.")
    return booking


@router.get("/booking-management/{secure_token}", response_model=BookingManagementOut)
def get_booking_management(secure_token: str, db: Session = Depends(get_db)):
    booking = _get_booking_by_management_token(db, secure_token)
    policy = calculate_cancellation_policy(booking, requested_by="CLIENT")
    intake_resp = db.scalar(
        select(HealthIntakeResponse).where(HealthIntakeResponse.booking_id == booking.id)
    )
    return BookingManagementOut(
        booking_reference=booking.booking_reference,
        booking_status=booking.booking_status,
        payment_status=booking.payment_status,
        meeting_status=booking.meeting_status,
        consultation_type_id=booking.consultation_type_id,
        consultation_name=booking.consultation_name_snapshot,
        duration_minutes=booking.duration_minutes,
        price_snapshot_cents=booking.price_snapshot_cents,
        currency_snapshot=booking.currency_snapshot,
        start_utc=booking.start_utc,
        end_utc=booking.end_utc,
        local_timezone=booking.local_timezone,
        preferred_method=booking.preferred_method,
        google_meet_url=booking.google_meet_url,
        can_reschedule=(booking.booking_status == BookingStatus.CONFIRMED),
        can_request_cancellation=(booking.booking_status == BookingStatus.CONFIRMED),
        cancellation_policy_summary=policy["explanation"],
        intake_completed=bool(intake_resp),
        intake_token=None,
    )


@router.post("/booking-management/{secure_token}/cancellation-request")
def post_customer_cancellation_request(
    secure_token: str,
    payload: CustomerCancellationIn,
    db: Session = Depends(get_db),
):
    booking = _get_booking_by_management_token(db, secure_token)
    req = request_customer_cancellation(
        db, booking, reason=payload.reason, is_emergency=payload.is_emergency
    )
    db.commit()
    return {
        "status": req.status.value,
        "policy_category": req.policy_category.value,
        "suggested_refund_cents": req.suggested_refund_cents,
    }


@router.post("/booking-management/{secure_token}/reschedule-request")
def post_customer_reschedule_request(
    secure_token: str,
    payload: CustomerRescheduleIn,
    db: Session = Depends(get_db),
):
    raise ForbiddenError(
        "Appointment self-rescheduling is disabled. Please contact JJ Nutrition directly to request a change."
    )


@router.get("/intake/{secure_token}", response_model=IntakeFormOut)
def get_health_intake(secure_token: str, db: Session = Depends(get_db)):
    token_row, booking = resolve_intake_token(db, secure_token)
    return IntakeFormOut(
        booking_reference=booking.booking_reference,
        consultation_name=booking.consultation_name_snapshot,
        appointment_start_utc=booking.start_utc,
        local_timezone=booking.local_timezone,
        already_submitted=(token_row.submitted_at_utc is not None),
        expires_at_utc=token_row.expires_at_utc,
    )


@router.post("/intake/{secure_token}")
def post_health_intake(
    secure_token: str,
    payload: IntakeSubmissionIn,
    db: Session = Depends(get_db),
):
    resp = submit_health_intake(db, secure_token, payload)
    db.commit()
    return {"submitted": True, "submitted_at_utc": resp.submitted_at_utc}


ALLOWED_UPLOAD_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png", ".webp", ".heic", ".doc", ".docx"}
ALLOWED_UPLOAD_MIME_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/heic",
    "image/heif",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}


@router.post("/intake/{secure_token}/upload")
async def upload_intake_document(
    secure_token: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    token_row, booking = resolve_intake_token(db, secure_token)
    if token_row.submitted_at_utc is not None:
        raise ValidationAppError("Questionnaire has already been submitted.")
    filename = (file.filename or "document.pdf").strip()
    ext = ("." + filename.rsplit(".", 1)[-1].lower()) if "." in filename else ""
    if ext not in ALLOWED_UPLOAD_EXTENSIONS:
        raise ValidationAppError("Unsupported file type. Allowed: PDF, JPG, PNG, WEBP, HEIC, DOC, DOCX.")
    content_type = (file.content_type or "").split(";", 1)[0].strip().lower()
    if content_type and content_type not in ALLOWED_UPLOAD_MIME_TYPES:
        raise ValidationAppError("Unsupported document content type.")
    data = await file.read()
    if not data:
        raise ValidationAppError("Uploaded file is empty.")
    if len(data) > 10 * 1024 * 1024:
        raise ValidationAppError("Uploaded file exceeds 10 MB limit.")
    storage = SupabaseStorageClient()
    object_path = storage.upload_private_document(
        booking_id=booking.id,
        filename=filename,
        content_type=content_type or "application/pdf",
        data=data,
    )
    return {"object_path": object_path}


@router.get("/public/blogs", response_model=List[PublicBlogPostOut])
def list_public_blogs(db: Session = Depends(get_db)):
    rows = db.scalars(
        select(BlogPost)
        .where(BlogPost.is_published.is_(True))
        .order_by(BlogPost.is_featured.desc(), BlogPost.created_at.desc())
    ).all()
    return [
        PublicBlogPostOut(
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
            is_featured=bool(row.is_featured),
            created_at=row.created_at,
        )
        for row in rows
    ]


@router.get("/public/reviews", response_model=List[PublicGoogleReviewOut])
def list_public_reviews(db: Session = Depends(get_db)):
    rows = db.scalars(
        select(GoogleReview)
        .where(GoogleReview.is_visible.is_(True))
        .order_by(GoogleReview.reviewed_at_utc.desc().nullslast(), GoogleReview.created_at.desc())
    ).all()
    return [
        PublicGoogleReviewOut(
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
        )
        for row in rows
    ]


@router.get("/public/sitemap.xml")
def get_dynamic_sitemap_xml(db: Session = Depends(get_db)):
    """Return an always-current XML sitemap containing static public routes and
    only currently published blog/education articles (unpublished/deleted articles are excluded)."""
    from xml.sax.saxutils import escape as xml_escape

    site_url = "https://www.jjnutrition.com.au"
    entries = [
        (f"{site_url}/", "weekly", "1.0", None),
        (f"{site_url}/practitioner", "monthly", "0.9", None),
        (f"{site_url}/blogs", "weekly", "0.8", None),
    ]

    published_posts = db.scalars(
        select(BlogPost)
        .where(BlogPost.is_published.is_(True))
        .order_by(BlogPost.updated_at.desc())
    ).all()
    for post in published_posts:
        prefix = "/education" if post.post_type == "education" else "/blogs"
        slug = (post.slug or post.id).strip()
        lastmod = post.updated_at.date().isoformat() if post.updated_at else None
        entries.append((f"{site_url}{prefix}/{slug}", "monthly", "0.7", lastmod))

    xml_lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ]
    for loc, changefreq, priority, lastmod in entries:
        xml_lines.append("  <url>")
        xml_lines.append(f"    <loc>{xml_escape(loc)}</loc>")
        if lastmod:
            xml_lines.append(f"    <lastmod>{xml_escape(lastmod)}</lastmod>")
        xml_lines.append(f"    <changefreq>{changefreq}</changefreq>")
        xml_lines.append(f"    <priority>{priority}</priority>")
        xml_lines.append("  </url>")
    xml_lines.append("</urlset>")

    return Response(
        content="\n".join(xml_lines),
        media_type="application/xml",
        headers={"Cache-Control": "public, max-age=300"},
    )
