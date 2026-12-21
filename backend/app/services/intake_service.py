from datetime import datetime, timedelta, timezone
from typing import Tuple
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import NotFoundError, ValidationAppError
from app.core.security import generate_secure_token, hash_token
from app.models.booking import Booking
from app.models.intake import HealthIntakeResponse, IntakeToken
from app.schemas.public import IntakeSubmissionIn


def issue_intake_token(db: Session, booking_id: str, revoke_existing: bool = True) -> Tuple[str, IntakeToken]:
    settings = get_settings()
    now_utc = datetime.now(timezone.utc)
    if revoke_existing:
        # Revoke any previously unsubmitted tokens for this booking
        existing = db.scalars(
            select(IntakeToken).where(
                IntakeToken.booking_id == booking_id,
                IntakeToken.revoked_at_utc.is_(None),
                IntakeToken.submitted_at_utc.is_(None),
            )
        ).all()
        for tok in existing:
            tok.revoked_at_utc = now_utc

    raw_token = generate_secure_token(32)
    token_row = IntakeToken(
        booking_id=booking_id,
        token_hash=hash_token(raw_token),
        expires_at_utc=now_utc + timedelta(days=settings.INTAKE_TOKEN_TTL_DAYS),
    )
    db.add(token_row)
    db.flush()
    return raw_token, token_row


def resolve_intake_token(db: Session, raw_token: str) -> Tuple[IntakeToken, Booking]:
    token_row = db.scalar(
        select(IntakeToken).where(IntakeToken.token_hash == hash_token(raw_token))
    )
    if not token_row or token_row.revoked_at_utc is not None:
        raise NotFoundError("Health questionnaire link is invalid or has been revoked.")

    now_utc = datetime.now(timezone.utc)
    exp = (
        token_row.expires_at_utc.replace(tzinfo=timezone.utc)
        if token_row.expires_at_utc.tzinfo is None
        else token_row.expires_at_utc.astimezone(timezone.utc)
    )
    if exp <= now_utc:
        raise ValidationAppError(
            "This health questionnaire link has expired. Please request a fresh link.",
            code="INTAKE_TOKEN_EXPIRED",
        )

    booking = db.get(Booking, token_row.booking_id)
    if not booking:
        raise NotFoundError("Associated booking was not found.")
    return token_row, booking


def submit_health_intake(
    db: Session, raw_token: str, payload: IntakeSubmissionIn
) -> HealthIntakeResponse:
    token_row, booking = resolve_intake_token(db, raw_token)
    if token_row.submitted_at_utc is not None:
        raise ValidationAppError("Health questionnaire has already been submitted.")

    existing = db.scalar(
        select(HealthIntakeResponse).where(HealthIntakeResponse.booking_id == booking.id)
    )
    if existing:
        raise ValidationAppError("Health questionnaire has already been submitted.")

    expected_prefix = f"bookings/{booking.id}/"
    validated_paths = []
    for raw_path in payload.document_paths or []:
        path = (raw_path or "").strip()
        if (
            not path
            or not path.startswith(expected_prefix)
            or ".." in path
            or "\\" in path
            or "\x00" in path
        ):
            raise ValidationAppError("Invalid document attachment reference for this booking.")
        validated_paths.append(path)

    now_utc = datetime.now(timezone.utc)
    response = HealthIntakeResponse(
        booking_id=booking.id,
        medical_conditions=payload.medical_conditions.strip(),
        prescription_medications=payload.prescription_medications.strip(),
        non_prescription_medications=payload.non_prescription_medications.strip(),
        allergies_sensitivities=payload.allergies_sensitivities.strip(),
        supplements_herbs=payload.supplements_herbs.strip(),
        pathology_investigations=payload.pathology_investigations.strip(),
        pregnancy_breastfeeding_procedures=payload.pregnancy_breastfeeding_procedures.strip(),
        additional_notes=payload.additional_notes.strip(),
        document_paths_json=validated_paths,
        submitted_at_utc=now_utc,
    )
    token_row.submitted_at_utc = now_utc
    db.add(response)
    db.flush()
    return response
