from datetime import date, datetime, time
from typing import List, Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from pydantic import BaseModel, Field, field_validator

from app.models.enums import (
    BlockedReasonType,
    BookingStatus,
    CancellationPolicyCategory,
    CancellationReviewStatus,
    ConsultationCategory,
    MeetingStatus,
    OutboxTaskStatus,
    PaymentStatus,
)


class AdminDashboardSummaryOut(BaseModel):
    today_appointments_count: int
    upcoming_appointments_count: int
    awaiting_action_count: int
    pending_cancellations_count: int
    pending_intakes_count: int
    failed_calendar_tasks_count: int
    google_calendar_connected: bool
    stripe_configured: bool
    timezone_configured: bool
    active_agreement_configured: bool
    public_booking_enabled: bool


class AdminAppointmentListItemOut(BaseModel):
    id: str
    booking_reference: str
    client_name: str
    client_email: str
    client_phone: str
    consultation_name: str
    clinical_focus_title: Optional[str] = None
    duration_minutes: int
    price_snapshot_cents: int
    currency_snapshot: str
    start_utc: datetime
    end_utc: datetime
    reserved_until_utc: datetime
    local_timezone: str
    booking_status: BookingStatus
    payment_status: PaymentStatus
    meeting_status: MeetingStatus
    intake_completed: bool
    google_meet_url: Optional[str] = None
    created_at: datetime


class AdminAppointmentDetailOut(AdminAppointmentListItemOut):
    client_dob: Optional[date] = None
    client_address: Optional[str] = None
    client_country: Optional[str] = None
    client_country_code: Optional[str] = None
    preferred_method: str
    agreement_version_snapshot: str
    agreement_accepted_at: Optional[datetime] = None
    agreement_legal_name: Optional[str] = None
    practitioner_notes: Optional[str] = None
    google_calendar_event_id: Optional[str] = None
    payment_provider_id: Optional[str] = None
    refund_amount_cents: int = 0
    cancellation_policy_preview: dict
    intake_response: Optional[dict] = None


class AdminNotesUpdateIn(BaseModel):
    practitioner_notes: str = Field(max_length=5000)


class AdminRescheduleIn(BaseModel):
    new_start_utc: datetime


class AdminCancelOrNoShowIn(BaseModel):
    reason: Optional[str] = Field(default=None, max_length=1000)
    is_emergency: bool = False


class AdminRefundApprovalIn(BaseModel):
    cancellation_request_id: Optional[str] = None
    approved_refund_cents: int = Field(ge=0)
    reason: str = Field(min_length=2, max_length=500)
    confirm_refund: bool


class AvailabilityRuleIn(BaseModel):
    day_of_week: int = Field(ge=0, le=6)
    start_time: time
    end_time: time
    is_active: bool = True

    @field_validator("end_time")
    @classmethod
    def validate_window(cls, v: time, info):
        start = info.data.get("start_time")
        if start and v <= start:
            raise ValueError("end_time must be after start_time")
        return v


class AvailabilityRuleOut(AvailabilityRuleIn):
    id: str


class AvailabilityOverrideIn(BaseModel):
    override_date: date
    is_available: bool
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    note: Optional[str] = Field(default=None, max_length=255)


class AvailabilityOverrideOut(AvailabilityOverrideIn):
    id: str


class BlockedPeriodIn(BaseModel):
    start_utc: datetime
    end_utc: datetime
    reason_type: BlockedReasonType = BlockedReasonType.MANUAL_BLOCK
    note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("end_utc")
    @classmethod
    def validate_range(cls, v: datetime, info):
        start = info.data.get("start_utc")
        if start and v <= start:
            raise ValueError("end_utc must be after start_utc")
        return v


class BlockedPeriodOut(BlockedPeriodIn):
    id: str


class ConsultationTypeUpdateIn(BaseModel):
    display_name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    price_aud_cents: Optional[int] = Field(default=None, ge=100, le=500000)
    is_active: Optional[bool] = None
    description: Optional[str] = Field(default=None, max_length=1000)


class PracticeSettingsUpdateIn(BaseModel):
    practitioner_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    practice_timezone: Optional[str] = None
    default_buffer_minutes: Optional[int] = Field(default=None, ge=10, le=15)
    min_notice_hours: Optional[int] = Field(default=None, ge=1, le=168)
    max_horizon_days: Optional[int] = Field(default=None, ge=7, le=365)
    slot_interval_minutes: Optional[int] = Field(default=None, ge=15, le=15)
    hold_duration_minutes: Optional[int] = Field(default=None, ge=5, le=30)
    public_booking_enabled: Optional[bool] = None
    business_email: Optional[str] = Field(default=None, max_length=255)
    business_phone: Optional[str] = Field(default=None, max_length=40)
    whatsapp_number: Optional[str] = Field(default=None, max_length=40)
    atms_membership_number: Optional[str] = Field(default=None, max_length=64)

    @field_validator("practice_timezone")
    @classmethod
    def validate_iana_timezone(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        v = v.strip()
        if not v:
            return None
        try:
            ZoneInfo(v)
        except ZoneInfoNotFoundError as exc:
            raise ValueError(f"Invalid IANA timezone identifier: {v}") from exc
        return v


class PracticeSettingsOut(BaseModel):
    practitioner_name: str
    practice_timezone: Optional[str] = None
    default_buffer_minutes: int
    min_notice_hours: int
    max_horizon_days: int
    slot_interval_minutes: int
    hold_duration_minutes: int
    public_booking_enabled: bool
    business_email: str
    business_phone: Optional[str] = None
    whatsapp_number: Optional[str] = None
    atms_membership_number: Optional[str] = None
    google_calendar_connected: bool
    google_calendar_id: Optional[str] = None
    google_calendar_email: Optional[str] = None
    google_last_sync_at: Optional[datetime] = None
    google_sync_error: Optional[str] = None


class AgreementVersionCreateIn(BaseModel):
    version: str = Field(min_length=2, max_length=64)
    title: str = Field(min_length=3, max_length=255)
    sections_json: list
    acknowledgement_statements_json: list
    publish_immediately: bool = False


class AgreementVersionOut(BaseModel):
    id: str
    version: str
    title: str
    sections_json: list
    acknowledgement_statements_json: list
    is_active: bool
    published_at_utc: Optional[datetime] = None
    created_at: datetime


class OutboxTaskOut(BaseModel):
    id: str
    task_type: str
    status: OutboxTaskStatus
    attempts: int
    max_attempts: int
    last_error: Optional[str] = None
    run_after_utc: datetime
    created_at: datetime


class DurationPricingOut(BaseModel):
    duration_minutes: int
    label: str
    price_aud_cents: int
    currency: str = "AUD"


class DurationPricingUpdateIn(BaseModel):
    price_aud_cents: int = Field(ge=100, le=500000)


class BlogPostCreateIn(BaseModel):
    post_type: str = Field(default="blog", pattern="^(blog|education)$")
    slug: Optional[str] = Field(default=None, max_length=255)
    category: str = Field(min_length=2, max_length=120)
    title: str = Field(min_length=3, max_length=255)
    date_label: Optional[str] = Field(default=None, max_length=64)
    read_time: str = Field(default="5 min read", min_length=2, max_length=64)
    summary: str = Field(min_length=10, max_length=2000)
    author: str = Field(default="Practitioner Selvi, RDN", min_length=2, max_length=120)
    author_role: str = Field(
        default="Clinical Nutritionist & Supplement Specialist",
        min_length=2,
        max_length=160,
    )
    image_url: Optional[str] = Field(default=None, max_length=500)
    content: List[str] = Field(min_length=1)
    key_takeaways: List[str] = Field(default_factory=list)
    is_published: bool = True

    @field_validator("image_url")
    @classmethod
    def validate_image_url_scheme(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        stripped = v.strip()
        if not stripped:
            return None
        if not (
            stripped.startswith("https://")
            or stripped.startswith("http://")
            or stripped.startswith("/")
        ):
            raise ValueError("image_url must start with https://, http://, or /")
        return stripped


class BlogPostUpdateIn(BaseModel):
    post_type: Optional[str] = Field(default=None, pattern="^(blog|education)$")
    category: Optional[str] = Field(default=None, min_length=2, max_length=120)
    title: Optional[str] = Field(default=None, min_length=3, max_length=255)
    date_label: Optional[str] = Field(default=None, max_length=64)
    read_time: Optional[str] = Field(default=None, min_length=2, max_length=64)
    summary: Optional[str] = Field(default=None, min_length=10, max_length=2000)
    author: Optional[str] = Field(default=None, min_length=2, max_length=120)
    author_role: Optional[str] = Field(default=None, min_length=2, max_length=160)
    image_url: Optional[str] = Field(default=None, max_length=500)
    content: Optional[List[str]] = None
    key_takeaways: Optional[List[str]] = None
    is_published: Optional[bool] = None

    @field_validator("image_url")
    @classmethod
    def validate_image_url_scheme(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        stripped = v.strip()
        if not stripped:
            return ""
        if not (
            stripped.startswith("https://")
            or stripped.startswith("http://")
            or stripped.startswith("/")
        ):
            raise ValueError("image_url must start with https://, http://, or /")
        return stripped


class BlogPostOut(BaseModel):
    id: str
    slug: Optional[str] = None
    post_type: str
    category: str
    title: str
    date_label: str
    read_time: str
    summary: str
    author: str
    author_role: str
    image_url: Optional[str] = None
    content: List[str]
    key_takeaways: List[str]
    is_published: bool
    is_featured: bool = False
    created_at: datetime
    updated_at: datetime


class AdminGoogleReviewOut(BaseModel):
    id: str
    google_review_id: str
    source: str
    reviewer_name: str
    location: Optional[str] = None
    rating: int
    quote_title: Optional[str] = None
    review_text: str
    review_date_label: Optional[str] = None
    reviewed_at_utc: Optional[datetime] = None
    is_visible: bool
    created_at: datetime
    updated_at: datetime


class AdminGoogleReviewListOut(BaseModel):
    items: List[AdminGoogleReviewOut]
    total: int
    limit: int
    offset: int


class AdminGoogleReviewVisibilityIn(BaseModel):
    is_visible: bool
