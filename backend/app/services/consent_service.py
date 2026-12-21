from datetime import datetime, timezone
from typing import List
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.exceptions import ValidationAppError
from app.models.consent import AgreementAcceptance, AgreementVersion
from app.schemas.public import AgreementAcceptanceIn


def get_active_agreement(db: Session) -> AgreementVersion | None:
    return db.scalar(select(AgreementVersion).where(AgreementVersion.is_active.is_(True)))


def create_agreement_version(
    db: Session,
    version: str,
    title: str,
    sections_json: list,
    acknowledgement_statements_json: list,
    publish_immediately: bool,
) -> AgreementVersion:
    existing = db.scalar(select(AgreementVersion).where(AgreementVersion.version == version))
    if existing:
        raise ValidationAppError(f"Agreement version '{version}' already exists.")

    now_utc = datetime.now(timezone.utc)
    if publish_immediately:
        db.execute(update(AgreementVersion).values(is_active=False))

    doc = AgreementVersion(
        version=version,
        title=title,
        sections_json=sections_json,
        acknowledgement_statements_json=acknowledgement_statements_json,
        is_active=publish_immediately,
        published_at_utc=now_utc if publish_immediately else None,
    )
    db.add(doc)
    db.flush()
    return doc


def publish_agreement_version(db: Session, version_id: str) -> AgreementVersion:
    doc = db.get(AgreementVersion, version_id)
    if not doc:
        raise ValidationAppError("Agreement version not found.")
    db.execute(update(AgreementVersion).values(is_active=False))
    doc.is_active = True
    if not doc.published_at_utc:
        doc.published_at_utc = datetime.now(timezone.utc)
    db.flush()
    return doc


def record_agreement_acceptance(
    db: Session,
    booking_id: str,
    active_agreement: AgreementVersion,
    acceptance_in: AgreementAcceptanceIn,
) -> AgreementAcceptance:
    if acceptance_in.agreement_version_id != active_agreement.id:
        raise ValidationAppError(
            "The agreement version has been updated. Please review and accept the latest agreement.",
            code="AGREEMENT_VERSION_MISMATCH",
        )

    expected_ids: List[int] = [
        int(item["id"]) for item in active_agreement.acknowledgement_statements_json
    ]
    provided_set = set(acceptance_in.acknowledged_statement_ids)
    if not expected_ids or not set(expected_ids).issubset(provided_set):
        raise ValidationAppError(
            "All required client acknowledgement statements must be individually confirmed.",
            code="INCOMPLETE_ACKNOWLEDGEMENTS",
        )

    sig_text = (acceptance_in.electronic_signature or "").strip()
    if not acceptance_in.final_accepted and len(sig_text) < 2:
        raise ValidationAppError(
            "Please confirm final acceptance of the Client Agreement and Consent before proceeding.",
            code="FINAL_ACCEPTANCE_REQUIRED",
        )

    recorded_signature = sig_text if len(sig_text) >= 2 else "Accepted electronically via consent checkbox"

    acceptance = AgreementAcceptance(
        booking_id=booking_id,
        agreement_version_id=active_agreement.id,
        agreement_version_snapshot=active_agreement.version,
        sections_snapshot_json=active_agreement.sections_json,
        typed_legal_name=acceptance_in.typed_legal_name.strip(),
        electronic_signature=recorded_signature,
        acknowledgements_json=sorted(list(provided_set)),
        accepted_at_utc=datetime.now(timezone.utc),
    )
    db.add(acceptance)
    db.flush()
    return acceptance
