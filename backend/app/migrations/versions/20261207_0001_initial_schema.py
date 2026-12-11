"""Initial schema with GiST booking exclusion constraint and agreed consultation seed

Revision ID: 20261207_0001
Revises:
Create Date: 2026-12-07 00:00:00.000000

"""
from typing import Sequence, Union
import json
from datetime import datetime, timezone

from alembic import op
import sqlalchemy as sa


revision: str = "20261207_0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


SEED_CONSULTATION_TYPES = [
    (
        "11111111-1111-4111-8111-111111111101",
        "initial-30",
        "INITIAL",
        "Initial Consultation (30 Minutes)",
        30,
        10000,
        "AUD",
        True,
        "Focused 30-minute initial clinical nutrition consultation with Practitioner Selvi.",
        1,
    ),
    (
        "11111111-1111-4111-8111-111111111102",
        "initial-60",
        "INITIAL",
        "Initial Consultation (60 Minutes)",
        60,
        20000,
        "AUD",
        True,
        "Comprehensive 60-minute initial clinical nutrition assessment with Practitioner Selvi.",
        2,
    ),
    (
        "11111111-1111-4111-8111-111111111103",
        "follow-up-30",
        "FOLLOW_UP",
        "Follow-Up Consultation (30 Minutes)",
        30,
        10000,
        "AUD",
        True,
        "30-minute follow-up review of progress, nutrition plan, and practitioner-guided support.",
        3,
    ),
    (
        "11111111-1111-4111-8111-111111111104",
        "follow-up-60",
        "FOLLOW_UP",
        "Follow-Up Consultation (60 Minutes)",
        60,
        20000,
        "AUD",
        True,
        "In-depth 60-minute follow-up clinical review and protocol refinement.",
        4,
    ),
    (
        "11111111-1111-4111-8111-111111111105",
        "alcohol-counselling-30",
        "ALCOHOL_COUNSELLING",
        "Alcohol Weaning Support Counselling (30 Minutes)",
        30,
        10000,
        "AUD",
        True,
        "Dedicated 30-minute alcohol weaning support counselling session.",
        5,
    ),
]


def upgrade() -> None:
    bind = op.get_bind()
    is_postgres = bind.dialect.name == "postgresql"

    if is_postgres:
        op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")

    op.create_table(
        "practitioner_settings",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("practitioner_name", sa.String(120), nullable=False, server_default="Selvi"),
        sa.Column("practice_timezone", sa.String(64), nullable=True),
        sa.Column("default_buffer_minutes", sa.Integer(), nullable=False, server_default="15"),
        sa.Column("min_notice_hours", sa.Integer(), nullable=False, server_default="12"),
        sa.Column("max_horizon_days", sa.Integer(), nullable=False, server_default="60"),
        sa.Column("slot_interval_minutes", sa.Integer(), nullable=False, server_default="15"),
        sa.Column("hold_duration_minutes", sa.Integer(), nullable=False, server_default="10"),
        sa.Column("public_booking_enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "business_email",
            sa.String(255),
            nullable=False,
            server_default="info@jjnutrition.com.au",
        ),
        sa.Column("business_phone", sa.String(40), nullable=True),
        sa.Column("whatsapp_number", sa.String(40), nullable=True),
        sa.Column("atms_membership_number", sa.String(64), nullable=True),
        sa.Column("google_calendar_connected", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("google_calendar_id", sa.String(255), nullable=True),
        sa.Column("google_calendar_email", sa.String(255), nullable=True),
        sa.Column("google_refresh_token_encrypted", sa.Text(), nullable=True),
        sa.Column("google_last_sync_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("google_sync_error", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "consultation_types",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("slug", sa.String(80), nullable=False, unique=True),
        sa.Column(
            "category",
            sa.Enum("INITIAL", "FOLLOW_UP", "ALCOHOL_COUNSELLING", name="consultation_category"),
            nullable=False,
        ),
        sa.Column("display_name", sa.String(160), nullable=False),
        sa.Column("duration_minutes", sa.Integer(), nullable=False),
        sa.Column("price_aud_cents", sa.Integer(), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False, server_default="AUD"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "availability_rules",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("day_of_week", sa.Integer(), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("end_time", sa.Time(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "availability_overrides",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("override_date", sa.Date(), nullable=False, index=True),
        sa.Column("is_available", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("start_time", sa.Time(), nullable=True),
        sa.Column("end_time", sa.Time(), nullable=True),
        sa.Column("note", sa.String(255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "blocked_periods",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("start_utc", sa.DateTime(timezone=True), nullable=False, index=True),
        sa.Column("end_utc", sa.DateTime(timezone=True), nullable=False, index=True),
        sa.Column(
            "reason_type",
            sa.Enum("BREAK", "HOLIDAY", "LEAVE", "MANUAL_BLOCK", name="blocked_reason_type"),
            nullable=False,
        ),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "calendar_busy_cache",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("start_utc", sa.DateTime(timezone=True), nullable=False, index=True),
        sa.Column("end_utc", sa.DateTime(timezone=True), nullable=False, index=True),
        sa.Column("synced_at_utc", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "clients",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("full_legal_name", sa.String(200), nullable=False),
        sa.Column("date_of_birth", sa.Date(), nullable=True),
        sa.Column("residential_address", sa.Text(), nullable=True),
        sa.Column("email", sa.String(255), nullable=False, index=True),
        sa.Column("phone", sa.String(60), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "bookings",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("booking_reference", sa.String(32), nullable=False, unique=True),
        sa.Column("management_token_hash", sa.String(64), nullable=False, unique=True),
        sa.Column(
            "consultation_type_id",
            sa.String(36),
            sa.ForeignKey("consultation_types.id"),
            nullable=False,
        ),
        sa.Column("client_id", sa.String(36), sa.ForeignKey("clients.id"), nullable=False),
        sa.Column("clinical_focus_slug", sa.String(100), nullable=True),
        sa.Column("clinical_focus_title", sa.String(180), nullable=True),
        sa.Column("consultation_name_snapshot", sa.String(160), nullable=False),
        sa.Column("duration_minutes", sa.Integer(), nullable=False),
        sa.Column("buffer_minutes", sa.Integer(), nullable=False),
        sa.Column("start_utc", sa.DateTime(timezone=True), nullable=False, index=True),
        sa.Column("end_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("reserved_until_utc", sa.DateTime(timezone=True), nullable=False, index=True),
        sa.Column("hold_expires_at_utc", sa.DateTime(timezone=True), nullable=True, index=True),
        sa.Column("local_timezone", sa.String(64), nullable=False),
        sa.Column(
            "booking_status",
            sa.Enum(
                "HELD",
                "CONFIRMED",
                "CANCELLATION_REQUESTED",
                "CANCELLED",
                "COMPLETED",
                "NO_SHOW",
                "EXPIRED",
                name="booking_status",
            ),
            nullable=False,
            index=True,
        ),
        sa.Column(
            "payment_status",
            sa.Enum(
                "CREATED",
                "REQUIRES_ACTION",
                "PROCESSING",
                "SUCCEEDED",
                "FAILED",
                "CANCELLED",
                "PARTIALLY_REFUNDED",
                "REFUNDED",
                name="payment_status",
            ),
            nullable=False,
        ),
        sa.Column(
            "meeting_status",
            sa.Enum("NOT_REQUESTED", "PENDING", "CREATED", "FAILED", name="meeting_status"),
            nullable=False,
        ),
        sa.Column("price_snapshot_cents", sa.Integer(), nullable=False),
        sa.Column("currency_snapshot", sa.String(3), nullable=False, server_default="AUD"),
        sa.Column("agreement_version_snapshot", sa.String(64), nullable=False),
        sa.Column("preferred_method", sa.String(32), nullable=False, server_default="GOOGLE_MEET"),
        sa.Column("google_calendar_event_id", sa.String(255), nullable=True),
        sa.Column("google_meet_url", sa.String(512), nullable=True),
        sa.Column(
            "rescheduled_from_booking_id",
            sa.String(36),
            sa.ForeignKey("bookings.id"),
            nullable=True,
        ),
        sa.Column("practitioner_notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    if is_postgres:
        op.execute(
            """
            ALTER TABLE bookings
            ADD CONSTRAINT excl_bookings_no_overlap
            EXCLUDE USING gist (tstzrange(start_utc, reserved_until_utc, '[)') WITH &&)
            WHERE (booking_status IN ('HELD', 'CONFIRMED', 'CANCELLATION_REQUESTED'));
            """
        )

    op.create_table(
        "payments",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("booking_id", sa.String(36), sa.ForeignKey("bookings.id"), nullable=False, index=True),
        sa.Column("provider", sa.String(32), nullable=False, server_default="stripe"),
        sa.Column("provider_payment_id", sa.String(128), nullable=False, unique=True),
        sa.Column("amount_cents", sa.Integer(), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False, server_default="AUD"),
        sa.Column(
            "status",
            sa.Enum(
                "CREATED",
                "REQUIRES_ACTION",
                "PROCESSING",
                "SUCCEEDED",
                "FAILED",
                "CANCELLED",
                "PARTIALLY_REFUNDED",
                "REFUNDED",
                name="payment_record_status",
            ),
            nullable=False,
        ),
        sa.Column("refund_amount_cents", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("idempotency_key", sa.String(128), nullable=False, unique=True),
        sa.Column("failure_reason", sa.Text(), nullable=True),
        sa.Column("paid_at_utc", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "webhook_events",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("provider", sa.String(32), nullable=False, server_default="stripe"),
        sa.Column("provider_event_id", sa.String(128), nullable=False, unique=True),
        sa.Column("event_type", sa.String(128), nullable=False),
        sa.Column("payload_json", sa.JSON(), nullable=False),
        sa.Column("processed_at_utc", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "payment_incidents",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("booking_id", sa.String(36), sa.ForeignKey("bookings.id"), nullable=True),
        sa.Column("provider_payment_id", sa.String(128), nullable=False),
        sa.Column("incident_type", sa.String(64), nullable=False),
        sa.Column("amount_cents", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("resolution_status", sa.String(32), nullable=False, server_default="OPEN"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "cancellation_requests",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("booking_id", sa.String(36), sa.ForeignKey("bookings.id"), nullable=False, index=True),
        sa.Column("requested_by", sa.String(32), nullable=False, server_default="CLIENT"),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("hours_before_appointment", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "policy_category",
            sa.Enum(
                "GT_24H_FULL",
                "LT_24H_50PCT",
                "NO_SHOW_100PCT",
                "EMERGENCY_REVIEW",
                "PRACTITIONER_CANCELLED",
                name="cancellation_policy_category",
            ),
            nullable=False,
        ),
        sa.Column("suggested_refund_cents", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("approved_refund_cents", sa.Integer(), nullable=True),
        sa.Column(
            "status",
            sa.Enum("PENDING", "APPROVED", "REJECTED", name="cancellation_review_status"),
            nullable=False,
        ),
        sa.Column("reviewed_by", sa.String(120), nullable=True),
        sa.Column("reviewed_at_utc", sa.DateTime(timezone=True), nullable=True),
        sa.Column("refund_provider_id", sa.String(128), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "agreement_versions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("version", sa.String(64), nullable=False, unique=True),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("sections_json", sa.JSON(), nullable=False),
        sa.Column("acknowledgement_statements_json", sa.JSON(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("published_at_utc", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "agreement_acceptances",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("booking_id", sa.String(36), sa.ForeignKey("bookings.id"), nullable=False, unique=True),
        sa.Column(
            "agreement_version_id",
            sa.String(36),
            sa.ForeignKey("agreement_versions.id"),
            nullable=False,
        ),
        sa.Column("agreement_version_snapshot", sa.String(64), nullable=False),
        sa.Column("sections_snapshot_json", sa.JSON(), nullable=False),
        sa.Column("typed_legal_name", sa.String(200), nullable=False),
        sa.Column("electronic_signature", sa.String(200), nullable=False),
        sa.Column("acknowledgements_json", sa.JSON(), nullable=False),
        sa.Column("accepted_at_utc", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "intake_tokens",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("booking_id", sa.String(36), sa.ForeignKey("bookings.id"), nullable=False, index=True),
        sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("expires_at_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("submitted_at_utc", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at_utc", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "health_intake_responses",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("booking_id", sa.String(36), sa.ForeignKey("bookings.id"), nullable=False, unique=True),
        sa.Column("medical_conditions", sa.Text(), nullable=False, server_default=""),
        sa.Column("prescription_medications", sa.Text(), nullable=False, server_default=""),
        sa.Column("non_prescription_medications", sa.Text(), nullable=False, server_default=""),
        sa.Column("allergies_sensitivities", sa.Text(), nullable=False, server_default=""),
        sa.Column("supplements_herbs", sa.Text(), nullable=False, server_default=""),
        sa.Column("pathology_investigations", sa.Text(), nullable=False, server_default=""),
        sa.Column(
            "pregnancy_breastfeeding_procedures", sa.Text(), nullable=False, server_default=""
        ),
        sa.Column("additional_notes", sa.Text(), nullable=False, server_default=""),
        sa.Column("document_paths_json", sa.JSON(), nullable=False),
        sa.Column("submitted_at_utc", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "outbox_tasks",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("task_type", sa.String(80), nullable=False, index=True),
        sa.Column("payload_json", sa.JSON(), nullable=False),
        sa.Column(
            "status",
            sa.Enum("PENDING", "PROCESSING", "SUCCEEDED", "FAILED", name="outbox_task_status"),
            nullable=False,
            index=True,
        ),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("max_attempts", sa.Integer(), nullable=False, server_default="5"),
        sa.Column("last_error", sa.Text(), nullable=True),
        sa.Column("run_after_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "audit_logs",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("actor_type", sa.String(32), nullable=False),
        sa.Column("actor_id", sa.String(128), nullable=False),
        sa.Column("action", sa.String(120), nullable=False),
        sa.Column("entity_type", sa.String(64), nullable=False),
        sa.Column("entity_id", sa.String(64), nullable=False),
        sa.Column("metadata_json", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )

    # Seed ONLY practitioner default row (timezone=NULL, public_booking_enabled=False) and agreed consultation types
    now = datetime.now(timezone.utc)
    op.execute(
        sa.text(
            """
            INSERT INTO practitioner_settings (
                id, practitioner_name, practice_timezone, default_buffer_minutes,
                min_notice_hours, max_horizon_days, slot_interval_minutes,
                hold_duration_minutes, public_booking_enabled, business_email,
                google_calendar_connected, created_at, updated_at
            ) VALUES (
                1, 'Selvi', NULL, 15, 12, 60, 15, 10, false, 'info@jjnutrition.com.au',
                false, :now, :now
            )
            """
        ).bindparams(now=now)
    )

    category_expr = "CAST(:category AS consultation_category)" if is_postgres else ":category"
    for row in SEED_CONSULTATION_TYPES:
        op.execute(
            sa.text(
                f"""
                INSERT INTO consultation_types (
                    id, slug, category, display_name, duration_minutes,
                    price_aud_cents, currency, is_active, description, sort_order,
                    created_at, updated_at
                ) VALUES (
                    :id, :slug, {category_expr}, :display_name, :duration_minutes,
                    :price_aud_cents, :currency, :is_active, :description, :sort_order,
                    :now, :now
                )
                """
            ).bindparams(
                id=row[0],
                slug=row[1],
                category=row[2],
                display_name=row[3],
                duration_minutes=row[4],
                price_aud_cents=row[5],
                currency=row[6],
                is_active=row[7],
                description=row[8],
                sort_order=row[9],
                now=now,
            )
        )


def downgrade() -> None:
    for table in [
        "audit_logs",
        "outbox_tasks",
        "health_intake_responses",
        "intake_tokens",
        "agreement_acceptances",
        "agreement_versions",
        "cancellation_requests",
        "payment_incidents",
        "webhook_events",
        "payments",
        "bookings",
        "clients",
        "calendar_busy_cache",
        "blocked_periods",
        "availability_overrides",
        "availability_rules",
        "consultation_types",
        "practitioner_settings",
    ]:
        op.drop_table(table)
