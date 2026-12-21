from datetime import date, datetime
from typing import List, Optional
from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models.enums import BookingStatus, ConsultationCategory, MeetingStatus, PaymentStatus


class PublicConsultationTypeOut(BaseModel):
    id: str
    slug: str
    category: ConsultationCategory
    display_name: str
    duration_minutes: int
    price_aud_cents: int
    currency: str
    description: str
    sort_order: int


class ActiveAgreementOut(BaseModel):
    id: str
    version: str
    title: str
    sections: list
    acknowledgement_statements: list
    published_at_utc: Optional[datetime]


class PublicConfigOut(BaseModel):
    public_booking_enabled: bool
    booking_disabled_reason: Optional[str] = None
    practice_timezone: Optional[str] = None
    practitioner_name: str
    stripe_configured: bool
    stripe_publishable_key: Optional[str] = None
    google_calendar_connected: bool
    min_notice_hours: int
    max_horizon_days: int
    slot_interval_minutes: int
    default_buffer_minutes: int
    hold_duration_minutes: int
    business_email: str
    business_phone: Optional[str] = None
    whatsapp_number: Optional[str] = None
    active_agreement: Optional[ActiveAgreementOut] = None


class AvailabilitySlotOut(BaseModel):
    start_utc: datetime
    end_utc: datetime
    local_date: str
    local_start_time: str
    local_end_time: str
    timezone: str
    status: str = "available"


class AvailabilityResponseOut(BaseModel):
    consultation_type_id: str
    duration_minutes: int
    buffer_minutes: int
    timezone: str
    date_from: date
    date_to: date
    slots: List[AvailabilitySlotOut]


class ClientDetailsIn(BaseModel):
    full_legal_name: str = Field(min_length=2, max_length=200)
    date_of_birth: date
    residential_address: str = Field(min_length=5, max_length=500)
    country: str = Field(default="Australia", min_length=2, max_length=100)
    country_code: str = Field(default="AU", min_length=2, max_length=2)
    email: EmailStr
    phone: str = Field(min_length=6, max_length=60)

    @field_validator("date_of_birth")
    @classmethod
    def validate_dob_is_past(cls, v: date) -> date:
        if v >= date.today():
            raise ValueError("Date of birth must be a valid date in the past.")
        return v

    @field_validator("country_code")
    @classmethod
    def validate_country_code(cls, v: str) -> str:
        code = v.strip().upper()
        if len(code) != 2 or not code.isalpha():
            raise ValueError("country_code must be a valid 2-letter ISO country code.")
        return code


class AgreementAcceptanceIn(BaseModel):
    agreement_version_id: str
    typed_legal_name: str = Field(min_length=2, max_length=200)
    electronic_signature: Optional[str] = Field(default=None, max_length=200)
    final_accepted: bool = Field(default=False)
    acknowledged_statement_ids: List[int] = Field(min_length=11)


class CreateBookingHoldIn(BaseModel):
    consultation_type_id: str
    start_utc: datetime
    clinical_focus_slug: Optional[str] = Field(default=None, max_length=100)
    clinical_focus_title: Optional[str] = Field(default=None, max_length=180)
    preferred_method: str = Field(default="GOOGLE_MEET", pattern="^(GOOGLE_MEET|FACETIME_REQUEST)$")
    client: ClientDetailsIn
    agreement: AgreementAcceptanceIn
    idempotency_key: str = Field(min_length=8, max_length=128)


class CreateBookingHoldOut(BaseModel):
    booking_id: str
    booking_reference: str
    booking_status: BookingStatus
    payment_status: PaymentStatus
    hold_expires_at_utc: datetime
    amount_cents: int
    currency: str
    stripe_client_secret: Optional[str] = None
    stripe_configured: bool
    management_token: str
    status_token: str


class BookingStatusOut(BaseModel):
    booking_reference: str
    booking_status: BookingStatus
    payment_status: PaymentStatus
    meeting_status: MeetingStatus
    consultation_name: str
    duration_minutes: int
    price_snapshot_cents: int
    currency_snapshot: str
    start_utc: datetime
    end_utc: datetime
    local_timezone: str
    preferred_method: str
    google_meet_url: Optional[str] = None
    intake_url: Optional[str] = None
    hold_expires_at_utc: Optional[datetime] = None


class BookingManagementOut(BaseModel):
    booking_reference: str
    booking_status: BookingStatus
    payment_status: PaymentStatus
    meeting_status: MeetingStatus
    consultation_type_id: str
    consultation_name: str
    duration_minutes: int
    price_snapshot_cents: int
    currency_snapshot: str
    start_utc: datetime
    end_utc: datetime
    local_timezone: str
    preferred_method: str
    google_meet_url: Optional[str] = None
    can_reschedule: bool
    can_request_cancellation: bool
    cancellation_policy_summary: str
    intake_completed: bool
    intake_token: Optional[str] = None


class CustomerCancellationIn(BaseModel):
    reason: str = Field(min_length=3, max_length=1000)
    is_emergency: bool = False


class CustomerRescheduleIn(BaseModel):
    new_start_utc: datetime


class IntakeFormOut(BaseModel):
    booking_reference: str
    consultation_name: str
    appointment_start_utc: datetime
    local_timezone: str
    already_submitted: bool
    expires_at_utc: datetime


class IntakeSubmissionIn(BaseModel):
    medical_conditions: str = ""
    prescription_medications: str = ""
    non_prescription_medications: str = ""
    allergies_sensitivities: str = ""
    supplements_herbs: str = ""
    pathology_investigations: str = ""
    pregnancy_breastfeeding_procedures: str = ""
    additional_notes: str = ""
    document_paths: List[str] = Field(default_factory=list)


class PublicBlogPostOut(BaseModel):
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
    is_featured: bool = False
    created_at: datetime


class PublicGoogleReviewOut(BaseModel):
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
