from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient
import jwt
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.core.database import Base, get_db
from app.core.exceptions import ConflictError
from app.integrations.stripe_client import PaymentIntentResult, PaymentProviderInterface, RefundResult
from app.main import app
from app.models.availability import AvailabilityRule, BlockedPeriod
from app.models.booking import Booking
from app.models.consent import AgreementAcceptance, AgreementVersion
from app.models.enums import (
    BlockedReasonType,
    BookingStatus,
    CancellationPolicyCategory,
    ConsultationCategory,
    PaymentStatus,
)
from app.models.payment import Payment, PaymentIncident
from app.models.practice import ConsultationType, PractitionerSettings
from app.services.availability_service import generate_available_slots
from app.services.booking_service import create_booking_hold
from app.services.cancellation_service import (
    approve_refund_and_cancel,
    calculate_cancellation_policy,
)
from app.services.consent_service import create_agreement_version
from app.services.payment_service import process_stripe_webhook, reconcile_expired_holds
from app.schemas.public import AgreementAcceptanceIn, ClientDetailsIn, CreateBookingHoldIn


class FakeTestStripeProvider(PaymentProviderInterface):
    def __init__(self, pi_status: str = "requires_payment_method") -> None:
        self.counter = 0
        self.pi_status = pi_status
        self.refunds: list[dict] = []
        self.cancelled_pis: list[str] = []

    def is_configured(self) -> bool:
        return True

    def create_payment_intent(self, amount_cents, currency, idempotency_key, metadata):
        self.counter += 1
        return PaymentIntentResult(
            provider="stripe",
            provider_payment_id=f"pi_test_{self.counter}",
            client_secret=f"pi_test_{self.counter}_secret_abc",
            status="requires_payment_method",
        )

    def retrieve_payment_intent(self, provider_payment_id):
        return {
            "id": provider_payment_id,
            "client_secret": f"{provider_payment_id}_secret_abc",
            "status": self.pi_status,
        }

    def cancel_payment_intent(self, provider_payment_id):
        self.cancelled_pis.append(provider_payment_id)
        return "canceled"

    def create_refund(self, provider_payment_id, amount_cents, reason, idempotency_key):
        ref = {
            "id": f"re_test_{len(self.refunds) + 1}",
            "payment_intent": provider_payment_id,
            "amount_cents": amount_cents,
        }
        self.refunds.append(ref)
        return RefundResult(provider_refund_id=ref["id"], status="succeeded", amount_cents=amount_cents)

    def verify_webhook_event(self, payload: bytes, sig_header: str):
        import json
        return json.loads(payload.decode("utf-8"))


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = TestingSession()

    # Seed practitioner with valid IANA timezone for tests
    db.add(
        PractitionerSettings(
            id=1,
            practitioner_name="Selvi",
            practice_timezone="Australia/Melbourne",
            default_buffer_minutes=15,
            min_notice_hours=12,
            max_horizon_days=60,
            slot_interval_minutes=15,
            hold_duration_minutes=10,
            public_booking_enabled=True,
            business_email="info@jjnutrition.com.au",
        )
    )
    db.add(
        ConsultationType(
            id="ct-30",
            slug="initial-30",
            category=ConsultationCategory.INITIAL,
            display_name="Initial Consultation (30 Minutes)",
            duration_minutes=30,
            price_aud_cents=10000,
            currency="AUD",
            is_active=True,
            sort_order=1,
        )
    )
    db.add(
        ConsultationType(
            id="ct-60",
            slug="initial-60",
            category=ConsultationCategory.INITIAL,
            display_name="Initial Consultation (60 Minutes)",
            duration_minutes=60,
            price_aud_cents=20000,
            currency="AUD",
            is_active=True,
            sort_order=2,
        )
    )
    create_agreement_version(
        db=db,
        version="1.0.0-test",
        title="JJ Nutrition Agreement",
        sections_json=[{"number": 1, "title": "Scope", "paragraphs": ["Complementary care."]}],
        acknowledgement_statements_json=[{"id": i, "text": f"Statement {i}"} for i in range(1, 12)],
        publish_immediately=True,
    )
    # Working window on target weekday (10:00 - 14:00)
    target_date = (datetime.now(ZoneInfo("Australia/Melbourne")) + timedelta(days=3)).date()
    db.add(
        AvailabilityRule(
            day_of_week=target_date.weekday(),
            start_time=time(10, 0),
            end_time=time(14, 0),
            is_active=True,
        )
    )
    db.commit()
    try:
        yield db, target_date
    finally:
        db.close()


def _make_hold_payload(consult_type_id: str, start_utc: datetime, agreement_id: str, idem: str) -> CreateBookingHoldIn:
    return CreateBookingHoldIn(
        consultation_type_id=consult_type_id,
        start_utc=start_utc,
        client=ClientDetailsIn(
            full_legal_name="Jane Citizen",
            date_of_birth=date(1990, 5, 10),
            residential_address="10 Collins Street, Melbourne VIC 3000",
            email="jane@example.com",
            phone="+61400000000",
        ),
        agreement=AgreementAcceptanceIn(
            agreement_version_id=agreement_id,
            typed_legal_name="Jane Citizen",
            electronic_signature="Jane Citizen",
            acknowledged_statement_ids=list(range(1, 12)),
        ),
        idempotency_key=idem,
    )


def test_availability_generation_and_buffer_fit(db_session):
    db, target_date = db_session
    res_30 = generate_available_slots(db, "ct-30", target_date, target_date)
    # 10:00-14:00 with 30m + 15m buffer (45m): last start is 13:15 (ends 13:45, buffer 14:00)
    starts_30 = [s["local_start_time"] for s in res_30["slots"]]
    assert starts_30[0] == "10:00"
    assert starts_30[-1] == "13:15"

    res_60 = generate_available_slots(db, "ct-60", target_date, target_date)
    # 10:00-14:00 with 60m + 15m buffer (75m): last start is 12:45 (ends 13:45, buffer 14:00)
    starts_60 = [s["local_start_time"] for s in res_60["slots"]]
    assert starts_60[0] == "10:00"
    assert starts_60[-1] == "12:45"


def test_overlap_prevention_across_different_durations_and_simultaneous_holds(db_session):
    db, target_date = db_session
    agreement = db.scalar(select(AgreementVersion).where(AgreementVersion.is_active.is_(True)))
    provider = FakeTestStripeProvider()
    tz = ZoneInfo("Australia/Melbourne")

    # 30-min hold at 10:00 -> actual 10:00-10:30, reserved with 15m buffer until 10:45
    start_1000 = datetime.combine(target_date, time(10, 0), tzinfo=tz).astimezone(timezone.utc)
    hold1 = create_booking_hold(db, _make_hold_payload("ct-30", start_1000, agreement.id, "idem-1-aaaaaaaa"), provider)
    assert hold1["amount_cents"] == 10000

    # 60-min hold at 10:30 overlaps the 10:00-10:45 reserved buffer -> MUST fail
    start_1030 = datetime.combine(target_date, time(10, 30), tzinfo=tz).astimezone(timezone.utc)
    with pytest.raises(ConflictError):
        create_booking_hold(db, _make_hold_payload("ct-60", start_1030, agreement.id, "idem-2-aaaaaaaa"), provider)

    # Simultaneous hold at exact same 10:00 -> MUST fail
    with pytest.raises(ConflictError):
        create_booking_hold(db, _make_hold_payload("ct-30", start_1000, agreement.id, "idem-3-aaaaaaaa"), provider)

    # 60-min hold at 10:45 (right after 10:45 buffer) -> MUST succeed
    start_1045 = datetime.combine(target_date, time(10, 45), tzinfo=tz).astimezone(timezone.utc)
    hold2 = create_booking_hold(db, _make_hold_payload("ct-60", start_1045, agreement.id, "idem-4-aaaaaaaa"), provider)
    assert hold2["amount_cents"] == 20000


def test_hold_expiration_reconciliation_and_processing_protection(db_session):
    db, target_date = db_session
    agreement = db.scalar(select(AgreementVersion).where(AgreementVersion.is_active.is_(True)))
    provider = FakeTestStripeProvider(pi_status="requires_payment_method")
    tz = ZoneInfo("Australia/Melbourne")
    start_1000 = datetime.combine(target_date, time(10, 0), tzinfo=tz).astimezone(timezone.utc)

    hold = create_booking_hold(db, _make_hold_payload("ct-30", start_1000, agreement.id, "idem-exp-1111"), provider)
    booking = db.get(Booking, hold["booking_id"])
    booking.hold_expires_at_utc = datetime.now(timezone.utc) - timedelta(minutes=1)
    db.commit()

    # Reconcile should expire hold and cancel PI
    reconciled = reconcile_expired_holds(db, provider)
    assert reconciled == 1
    db.refresh(booking)
    assert booking.booking_status == BookingStatus.EXPIRED
    assert len(provider.cancelled_pis) == 1

    # Slot 10:00 is now free again!
    hold_new = create_booking_hold(db, _make_hold_payload("ct-30", start_1000, agreement.id, "idem-exp-2222"), provider)
    assert hold_new["booking_status"] == BookingStatus.HELD


def test_webhook_idempotency_and_late_payment_conflict(db_session):
    import json

    db, target_date = db_session
    agreement = db.scalar(select(AgreementVersion).where(AgreementVersion.is_active.is_(True)))
    provider = FakeTestStripeProvider()
    tz = ZoneInfo("Australia/Melbourne")
    start_1000 = datetime.combine(target_date, time(10, 0), tzinfo=tz).astimezone(timezone.utc)

    hold1 = create_booking_hold(db, _make_hold_payload("ct-30", start_1000, agreement.id, "idem-wh-1111"), provider)
    payment1 = db.scalar(select(Payment).where(Payment.booking_id == hold1["booking_id"]))

    evt_payload = json.dumps(
        {
            "id": "evt_123",
            "type": "payment_intent.succeeded",
            "data": {"object": {"id": payment1.provider_payment_id}},
        }
    ).encode("utf-8")

    res1 = process_stripe_webhook(db, evt_payload, "sig_ok", provider)
    assert res1["duplicate"] is False
    booking1 = db.get(Booking, hold1["booking_id"])
    assert booking1.booking_status == BookingStatus.CONFIRMED

    # Duplicate webhook delivery must be idempotent
    res2 = process_stripe_webhook(db, evt_payload, "sig_ok", provider)
    assert res2["duplicate"] is True

    # Late payment on an expired hold where another booking now owns the slot -> incident logged, no double booking
    start_1100 = datetime.combine(target_date, time(11, 0), tzinfo=tz).astimezone(timezone.utc)
    hold_late = create_booking_hold(db, _make_hold_payload("ct-30", start_1100, agreement.id, "idem-wh-2222"), provider)
    payment_late = db.scalar(select(Payment).where(Payment.booking_id == hold_late["booking_id"]))
    b_late = db.get(Booking, hold_late["booking_id"])
    b_late.booking_status = BookingStatus.EXPIRED
    db.commit()

    # Another client claims 11:00
    hold_winner = create_booking_hold(db, _make_hold_payload("ct-30", start_1100, agreement.id, "idem-wh-3333"), provider)
    assert hold_winner["booking_status"] == BookingStatus.HELD

    late_evt = json.dumps(
        {
            "id": "evt_late_999",
            "type": "payment_intent.succeeded",
            "data": {"object": {"id": payment_late.provider_payment_id}},
        }
    ).encode("utf-8")
    process_stripe_webhook(db, late_evt, "sig_ok", provider)

    db.refresh(b_late)
    assert b_late.booking_status == BookingStatus.EXPIRED
    incident = db.scalar(select(PaymentIncident).where(PaymentIncident.booking_id == b_late.id))
    assert incident is not None
    assert incident.incident_type == "LATE_PAYMENT_CONFLICT"


def test_agreement_version_immutability_and_cancellation_refund_policy(db_session):
    db, target_date = db_session
    agreement_v1 = db.scalar(select(AgreementVersion).where(AgreementVersion.is_active.is_(True)))
    provider = FakeTestStripeProvider()
    tz = ZoneInfo("Australia/Melbourne")
    start_1000 = datetime.combine(target_date, time(10, 0), tzinfo=tz).astimezone(timezone.utc)

    hold = create_booking_hold(db, _make_hold_payload("ct-60", start_1000, agreement_v1.id, "idem-pol-1111"), provider)
    booking = db.get(Booking, hold["booking_id"])

    # Publish v2 agreement -> v1 acceptance snapshot must remain unchanged
    create_agreement_version(
        db=db,
        version="2.0.0-test",
        title="Updated Agreement",
        sections_json=[{"number": 1, "title": "Updated", "paragraphs": ["New terms."]}],
        acknowledgement_statements_json=[{"id": i, "text": f"New {i}"} for i in range(1, 12)],
        publish_immediately=True,
    )
    db.commit()
    acceptance = db.scalar(select(AgreementAcceptance).where(AgreementAcceptance.booking_id == booking.id))
    assert acceptance.agreement_version_snapshot == "1.0.0-test"

    # Cancellation policy: >= 24h -> full AUD $200; < 24h -> 50% AUD $100; no-show -> 0
    pol_gt24 = calculate_cancellation_policy(booking, now_utc=start_1000 - timedelta(hours=30))
    assert pol_gt24["policy_category"] == CancellationPolicyCategory.GT_24H_FULL
    assert pol_gt24["suggested_refund_cents"] == 20000

    pol_lt24 = calculate_cancellation_policy(booking, now_utc=start_1000 - timedelta(hours=6))
    assert pol_lt24["policy_category"] == CancellationPolicyCategory.LT_24H_50PCT
    assert pol_lt24["suggested_refund_cents"] == 10000

    pol_noshow = calculate_cancellation_policy(booking, mark_no_show=True)
    assert pol_noshow["policy_category"] == CancellationPolicyCategory.NO_SHOW_100PCT
    assert pol_noshow["suggested_refund_cents"] == 0

    # Manual refund approval
    payment = db.scalar(select(Payment).where(Payment.booking_id == booking.id))
    payment.status = PaymentStatus.SUCCEEDED
    booking.booking_status = BookingStatus.CONFIRMED
    db.commit()

    approve_refund_and_cancel(
        db=db,
        booking=booking,
        approved_refund_cents=10000,
        reason="Less than 24h notice",
        admin_actor_id="selvi-admin-id",
        payment_provider=provider,
    )
    assert booking.booking_status == BookingStatus.CANCELLED
    assert booking.payment_status == PaymentStatus.PARTIALLY_REFUNDED
    assert len(provider.refunds) == 1
    assert provider.refunds[0]["amount_cents"] == 10000


def test_admin_route_authorization(monkeypatch, db_session):
    db, _ = db_session
    monkeypatch.setenv("SUPABASE_JWT_SECRET", "test-secret-for-jwt-unit-tests-only")
    monkeypatch.setenv("ADMIN_USER_IDS", "selvi-owner-uuid")
    get_settings.cache_clear()

    def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db
    client = TestClient(app)

    # Unauthenticated -> 401
    r_unauth = client.get("/api/v1/admin/dashboard")
    assert r_unauth.status_code == 401

    # Wrong user -> 403
    wrong_tok = jwt.encode(
        {"sub": "other-user", "aud": "authenticated", "exp": datetime.now(timezone.utc) + timedelta(minutes=5)},
        "test-secret-for-jwt-unit-tests-only",
        algorithm="HS256",
    )
    r_wrong = client.get("/api/v1/admin/dashboard", headers={"Authorization": f"Bearer {wrong_tok}"})
    assert r_wrong.status_code == 403

    # Authorised Selvi user -> 200
    ok_tok = jwt.encode(
        {"sub": "selvi-owner-uuid", "aud": "authenticated", "exp": datetime.now(timezone.utc) + timedelta(minutes=5)},
        "test-secret-for-jwt-unit-tests-only",
        algorithm="HS256",
    )
    r_ok = client.get("/api/v1/admin/dashboard", headers={"Authorization": f"Bearer {ok_tok}"})
    assert r_ok.status_code == 200
    app.dependency_overrides.clear()
    get_settings.cache_clear()



def test_pdf_receipt_auth_and_self_reschedule_disabled(db_session):
    db, target_date = db_session
    agreement = db.scalar(select(AgreementVersion).where(AgreementVersion.is_active.is_(True)))
    provider = FakeTestStripeProvider()
    tz = ZoneInfo("Australia/Melbourne")
    start_1000 = datetime.combine(target_date, time(10, 0), tzinfo=tz).astimezone(timezone.utc)
    hold = create_booking_hold(db, _make_hold_payload("ct-30", start_1000, agreement.id, "idem-pdf-1"), provider)

    def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db
    client = TestClient(app)

    # 1. Wrong status token -> 404
    r_bad = client.get(
        "/api/v1/bookings/receipt.pdf",
        params={"booking_reference": hold["booking_reference"], "status_token": "wrong-token"},
    )
    assert r_bad.status_code == 404

    # 2. Unpaid booking -> 403
    r_unpaid = client.get(
        "/api/v1/bookings/receipt.pdf",
        params={"booking_reference": hold["booking_reference"], "status_token": hold["status_token"]},
    )
    assert r_unpaid.status_code == 403

    # 3. Verified paid booking -> valid PDF bytes + attachment filename
    booking = db.get(Booking, hold["booking_id"])
    payment = db.scalar(select(Payment).where(Payment.booking_id == booking.id))
    booking.booking_status = BookingStatus.CONFIRMED
    booking.payment_status = PaymentStatus.SUCCEEDED
    payment.status = PaymentStatus.SUCCEEDED
    payment.paid_at_utc = datetime.now(timezone.utc)
    db.commit()

    r_ok = client.get(
        "/api/v1/bookings/receipt.pdf",
        params={"booking_reference": hold["booking_reference"], "status_token": hold["status_token"]},
    )
    assert r_ok.status_code == 200
    assert r_ok.headers["content-type"] == "application/pdf"
    assert f'JJ-Nutrition-Receipt-{hold["booking_reference"]}.pdf' in r_ok.headers["content-disposition"]
    assert r_ok.content.startswith(b"%PDF-")

    # 4. Customer self-rescheduling endpoint is disabled (403)
    r_resch = client.post(
        f"/api/v1/booking-management/{hold['management_token']}/reschedule-request",
        json={"new_start_utc": (start_1000 + timedelta(days=7)).isoformat()},
    )
    assert r_resch.status_code == 403

    app.dependency_overrides.clear()


def test_audit_security_and_reliability_fixes():
    from app.main import _rate_limit_bucket
    from app.schemas.admin import BlogPostCreateIn
    from app.services import notification_service

    # Rate-limiter bucket normalization prevents unbounded token-key growth
    assert _rate_limit_bucket("/api/v1/intake/random-tok-123", "/api/v1") == "intake"
    assert _rate_limit_bucket("/api/v1/booking-management/tok-456", "/api/v1") == "manage"
    assert _rate_limit_bucket("/api/v1/bookings/hold", "/api/v1") == "hold"
    assert _rate_limit_bucket("/api/v1/public/blogs", "/api/v1") is None

    # Blog image_url rejects javascript: / data: schemes, allows https:// and /
    with pytest.raises(Exception):
        BlogPostCreateIn(
            category="Health",
            title="Valid Title",
            summary="A valid summary paragraph.",
            content=["Body paragraph"],
            image_url="javascript:alert(1)",
        )
    ok_post = BlogPostCreateIn(
        category="Health",
        title="Valid Title",
        summary="A valid summary paragraph.",
        content=["Body paragraph"],
        image_url="https://example.com/pic.jpg",
    )
    assert ok_post.image_url == "https://example.com/pic.jpg"

    # Confirmation email escapes HTML and omits empty management_url cleanly
    captured = {}

    class _FakeEmail:
        def send_email(self, to_email, subject, text_body, html_body):
            captured["text"] = text_body
            captured["html"] = html_body

    orig = notification_service.get_email_provider
    notification_service.get_email_provider = lambda: _FakeEmail()
    try:
        notification_service.send_client_confirmation_email(
            to_email="test@example.com",
            booking_reference="JJN-TEST-1",
            consultation_name="<script>x</script>",
            local_time_label="Mon 14 Dec",
            timezone_name="Australia/Sydney",
            intake_url="https://jjnutrition.com.au/intake/tok",
            management_url="",
            meet_url=None,
        )
    finally:
        notification_service.get_email_provider = orig

    assert "<script>" not in captured["html"]
    assert "&lt;script&gt;x&lt;/script&gt;" in captured["html"]
    assert "href=''" not in captured["html"]
    assert "/manage-booking/" not in captured["text"]


def test_dob_country_and_simplified_consent_validation(db_session):
    from pydantic import ValidationError
    from app.core.exceptions import ValidationAppError
    from app.models.booking import Client

    db, target_date = db_session
    agreement = db.scalar(select(AgreementVersion).where(AgreementVersion.is_active.is_(True)))
    provider = FakeTestStripeProvider()
    tz = ZoneInfo("Australia/Melbourne")
    start_1000 = datetime.combine(target_date, time(10, 0), tzinfo=tz).astimezone(timezone.utc)

    # DOB today must be rejected
    with pytest.raises(ValidationError):
        ClientDetailsIn(
            full_legal_name="Jane Citizen",
            date_of_birth=date.today(),
            residential_address="10 Collins Street, Melbourne VIC 3000",
            email="jane@example.com",
            phone="+61400000000",
        )

    # DOB in the future must be rejected
    with pytest.raises(ValidationError):
        ClientDetailsIn(
            full_legal_name="Jane Citizen",
            date_of_birth=date.today() + timedelta(days=10),
            residential_address="10 Collins Street, Melbourne VIC 3000",
            email="jane@example.com",
            phone="+61400000000",
        )

    # Invalid country code must be rejected
    with pytest.raises(ValidationError):
        ClientDetailsIn(
            full_legal_name="Jane Citizen",
            date_of_birth=date(2000, 2, 29),
            residential_address="10 Collins Street, Melbourne VIC 3000",
            email="jane@example.com",
            phone="+61400000000",
            country="New Zealand",
            country_code="INVALID",
        )

    # Leap-year valid past DOB + non-AU country + simplified checkbox consent without electronic_signature
    payload_ok = CreateBookingHoldIn(
        consultation_type_id="ct-30",
        start_utc=start_1000,
        client=ClientDetailsIn(
            full_legal_name="Jane Citizen",
            date_of_birth=date(2000, 2, 29),
            residential_address="20 Queen St, Auckland 1010",
            email="jane.nz@example.com",
            phone="+64210000000",
            country="New Zealand",
            country_code="nz",
        ),
        agreement=AgreementAcceptanceIn(
            agreement_version_id=agreement.id,
            typed_legal_name="Jane Citizen",
            final_accepted=True,
            acknowledged_statement_ids=list(range(1, 12)),
        ),
        idempotency_key="idem-consent-ok-1",
    )
    hold = create_booking_hold(db, payload_ok, provider)
    booking = db.get(Booking, hold["booking_id"])
    client_row = db.get(Client, booking.client_id)
    assert client_row.country == "New Zealand"
    assert client_row.country_code == "NZ"

    acceptance = db.scalar(select(AgreementAcceptance).where(AgreementAcceptance.booking_id == booking.id))
    assert acceptance.electronic_signature == "Accepted electronically via consent checkbox"

    # Unchecked final_accepted with no electronic_signature must be rejected
    start_1100 = datetime.combine(target_date, time(11, 0), tzinfo=tz).astimezone(timezone.utc)
    payload_bad = CreateBookingHoldIn(
        consultation_type_id="ct-30",
        start_utc=start_1100,
        client=ClientDetailsIn(
            full_legal_name="Jane Citizen",
            date_of_birth=date(1998, 8, 15),
            residential_address="10 Collins Street, Melbourne VIC 3000",
            email="jane@example.com",
            phone="+61400000000",
        ),
        agreement=AgreementAcceptanceIn(
            agreement_version_id=agreement.id,
            typed_legal_name="Jane Citizen",
            final_accepted=False,
            acknowledged_statement_ids=list(range(1, 12)),
        ),
        idempotency_key="idem-consent-bad-1",
    )
    with pytest.raises(ValidationAppError):
        create_booking_hold(db, payload_bad, provider)


def test_security_hardening_regressions(monkeypatch, db_session):
    from app.core.exceptions import AuthError, ValidationAppError
    from app.core.security import verify_supabase_jwt
    from app.integrations.supabase_storage import SupabaseStorageClient
    from app.schemas.public import IntakeSubmissionIn
    from app.services.intake_service import issue_intake_token, submit_health_intake

    db, target_date = db_session
    agreement = db.scalar(select(AgreementVersion).where(AgreementVersion.is_active.is_(True)))
    provider = FakeTestStripeProvider()
    tz = ZoneInfo("Australia/Melbourne")
    start_1000 = datetime.combine(target_date, time(10, 0), tzinfo=tz).astimezone(timezone.utc)
    hold = create_booking_hold(db, _make_hold_payload("ct-30", start_1000, agreement.id, "idem-sec-1"), provider)
    booking_id = hold["booking_id"]
    raw_tok, _ = issue_intake_token(db, booking_id)
    db.commit()

    # Cross-booking IDOR document path MUST be rejected
    with pytest.raises(ValidationAppError):
        submit_health_intake(
            db,
            raw_tok,
            IntakeSubmissionIn(
                medical_conditions="None",
                document_paths=["bookings/victim-booking-id/pathology.pdf"],
            ),
        )

    # Path traversal document path MUST be rejected
    with pytest.raises(ValidationAppError):
        submit_health_intake(
            db,
            raw_tok,
            IntakeSubmissionIn(
                medical_conditions="None",
                document_paths=[f"bookings/{booking_id}/../other/pathology.pdf"],
            ),
        )

    # Valid scoped document path MUST succeed
    resp = submit_health_intake(
        db,
        raw_tok,
        IntakeSubmissionIn(
            medical_conditions="None",
            document_paths=[f"bookings/{booking_id}/uuid-pathology.pdf"],
        ),
    )
    assert resp.document_paths_json == [f"bookings/{booking_id}/uuid-pathology.pdf"]

    # Storage signed URL path traversal rejected
    storage = SupabaseStorageClient()
    if storage.is_configured():
        with pytest.raises(ValueError):
            storage.create_signed_download_url("bookings/../etc/passwd")

    # Upload rejects disallowed extensions (.html / .svg)
    raw_tok2, _ = issue_intake_token(db, booking_id)
    db.commit()

    def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db
    client = TestClient(app)
    r_bad_upload = client.post(
        f"/api/v1/intake/{raw_tok2}/upload",
        files={"file": ("evil.html", b"<script>alert(1)</script>", "text/html")},
    )
    assert r_bad_upload.status_code == 400

    # Security headers present on responses
    r_health = client.get("/health")
    assert r_health.headers.get("X-Content-Type-Options") == "nosniff"
    assert r_health.headers.get("X-Frame-Options") == "DENY"
    assert r_health.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"

    # Admin unauthenticated response includes Cache-Control: no-store
    r_admin = client.get("/api/v1/admin/dashboard")
    assert r_admin.status_code == 401
    assert r_admin.headers.get("Cache-Control") == "no-store"

    # JWT HS512 rejected (only HS256 allowlisted)
    monkeypatch.setenv("SUPABASE_JWT_SECRET", "test-secret-for-jwt-unit-tests-only")
    monkeypatch.setenv("ADMIN_USER_IDS", "selvi-owner-uuid")
    get_settings.cache_clear()
    hs512_tok = jwt.encode(
        {"sub": "selvi-owner-uuid", "aud": "authenticated", "exp": datetime.now(timezone.utc) + timedelta(minutes=5)},
        "test-secret-for-jwt-unit-tests-only",
        algorithm="HS512",
    )
    with pytest.raises(AuthError):
        verify_supabase_jwt(hs512_tok)

    app.dependency_overrides.clear()
    get_settings.cache_clear()



def test_pdf_receipt_auth_and_self_reschedule_disabled(db_session):
    db, target_date = db_session
    agreement = db.scalar(select(AgreementVersion).where(AgreementVersion.is_active.is_(True)))
    provider = FakeTestStripeProvider()
    tz = ZoneInfo("Australia/Melbourne")
    start_1000 = datetime.combine(target_date, time(10, 0), tzinfo=tz).astimezone(timezone.utc)
    hold = create_booking_hold(db, _make_hold_payload("ct-30", start_1000, agreement.id, "idem-pdf-1"), provider)

    def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db
    client = TestClient(app)

    # 1. Wrong status token -> 404
    r_bad = client.get(
        "/api/v1/bookings/receipt.pdf",
        params={"booking_reference": hold["booking_reference"], "status_token": "wrong-token"},
    )
    assert r_bad.status_code == 404

    # 2. Unpaid booking -> 403
    r_unpaid = client.get(
        "/api/v1/bookings/receipt.pdf",
        params={"booking_reference": hold["booking_reference"], "status_token": hold["status_token"]},
    )
    assert r_unpaid.status_code == 403

    # 3. Verified paid booking -> valid PDF bytes + attachment filename
    booking = db.get(Booking, hold["booking_id"])
    payment = db.scalar(select(Payment).where(Payment.booking_id == booking.id))
    booking.booking_status = BookingStatus.CONFIRMED
    booking.payment_status = PaymentStatus.SUCCEEDED
    payment.status = PaymentStatus.SUCCEEDED
    payment.paid_at_utc = datetime.now(timezone.utc)
    db.commit()

    r_ok = client.get(
        "/api/v1/bookings/receipt.pdf",
        params={"booking_reference": hold["booking_reference"], "status_token": hold["status_token"]},
    )
    assert r_ok.status_code == 200
    assert r_ok.headers["content-type"] == "application/pdf"
    assert f'JJ-Nutrition-Receipt-{hold["booking_reference"]}.pdf' in r_ok.headers["content-disposition"]
    assert r_ok.content.startswith(b"%PDF-")

    # 4. Customer self-rescheduling endpoint is disabled (403)
    r_resch = client.post(
        f"/api/v1/booking-management/{hold['management_token']}/reschedule-request",
        json={"new_start_utc": (start_1000 + timedelta(days=7)).isoformat()},
    )
    assert r_resch.status_code == 403

    app.dependency_overrides.clear()


def test_declined_card_keeps_hold_active_for_retry_then_confirms(db_session):
    import json

    db, target_date = db_session
    agreement = db.scalar(select(AgreementVersion).where(AgreementVersion.is_active.is_(True)))
    provider = FakeTestStripeProvider()
    tz = ZoneInfo("Australia/Melbourne")
    start_1000 = datetime.combine(target_date, time(10, 0), tzinfo=tz).astimezone(timezone.utc)

    hold = create_booking_hold(db, _make_hold_payload("ct-30", start_1000, agreement.id, "idem-retry-1"), provider)
    booking = db.get(Booking, hold["booking_id"])
    payment = db.scalar(select(Payment).where(Payment.booking_id == booking.id))

    # 1. Card declined webhook -> booking MUST remain HELD so customer can retry inside 10m hold
    fail_evt = json.dumps(
        {
            "id": "evt_fail_retry_1",
            "type": "payment_intent.payment_failed",
            "data": {
                "object": {
                    "id": payment.provider_payment_id,
                    "last_payment_error": {"message": "Your card was declined."},
                }
            },
        }
    ).encode("utf-8")
    process_stripe_webhook(db, fail_evt, "sig_ok", provider)
    db.refresh(booking)
    db.refresh(payment)
    assert booking.booking_status == BookingStatus.HELD
    assert booking.payment_status == PaymentStatus.FAILED
    assert payment.failure_reason == "Your card was declined."

    # 2. Retry succeeds -> booking MUST transition cleanly to CONFIRMED with zero conflict incidents
    ok_evt = json.dumps(
        {
            "id": "evt_ok_retry_2",
            "type": "payment_intent.succeeded",
            "data": {"object": {"id": payment.provider_payment_id}},
        }
    ).encode("utf-8")
    process_stripe_webhook(db, ok_evt, "sig_ok", provider)
    db.refresh(booking)
    db.refresh(payment)
    assert booking.booking_status == BookingStatus.CONFIRMED
    assert booking.payment_status == PaymentStatus.SUCCEEDED
    assert db.scalar(select(PaymentIncident).where(PaymentIncident.booking_id == booking.id)) is None


def test_admin_duration_pricing_agreements_disabled_and_blog_cms(monkeypatch, db_session):
    from app.models.blog import BlogPost

    db, target_date = db_session
    monkeypatch.setenv("SUPABASE_JWT_SECRET", "test-secret-for-jwt-unit-tests-only")
    monkeypatch.setenv("ADMIN_USER_IDS", "selvi-owner-uuid")
    get_settings.cache_clear()

    def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db
    client = TestClient(app)
    tok = jwt.encode(
        {"sub": "selvi-owner-uuid", "aud": "authenticated", "exp": datetime.now(timezone.utc) + timedelta(minutes=5)},
        "test-secret-for-jwt-unit-tests-only",
        algorithm="HS256",
    )
    headers = {"Authorization": f"Bearer {tok}"}

    # 1. Existing booking snapshot stays immutable when duration pricing updates
    agreement = db.scalar(select(AgreementVersion).where(AgreementVersion.is_active.is_(True)))
    provider = FakeTestStripeProvider()
    tz = ZoneInfo("Australia/Melbourne")
    start_1000 = datetime.combine(target_date, time(10, 0), tzinfo=tz).astimezone(timezone.utc)
    hold = create_booking_hold(db, _make_hold_payload("ct-30", start_1000, agreement.id, "idem-price-snap-1"), provider)
    existing_booking = db.get(Booking, hold["booking_id"])
    assert existing_booking.price_snapshot_cents == 10000

    r_pricing = client.get("/api/v1/admin/pricing", headers=headers)
    assert r_pricing.status_code == 200
    assert [p["duration_minutes"] for p in r_pricing.json()] == [30, 60]

    r_upd = client.patch("/api/v1/admin/pricing/30", headers=headers, json={"price_aud_cents": 12500})
    assert r_upd.status_code == 200
    assert r_upd.json()["price_aud_cents"] == 12500
    db.refresh(existing_booking)
    assert existing_booking.price_snapshot_cents == 10000  # historical snapshot untouched!

    # Invalid duration rejected
    assert client.patch("/api/v1/admin/pricing/45", headers=headers, json={"price_aud_cents": 15000}).status_code == 400

    # 2. Client-facing admin agreements routes are disabled (403) while /public/config still serves active agreement
    assert client.get("/api/v1/admin/agreements", headers=headers).status_code == 403
    assert client.post("/api/v1/admin/agreements/fake/publish", headers=headers).status_code == 403
    r_pub_cfg = client.get("/api/v1/public/config")
    assert r_pub_cfg.status_code == 200
    assert r_pub_cfg.json()["active_agreement"] is not None

    # 3. Blog CMS: create, sanitize HTML, pin atomically per post_type, unpublish clears pin, delete hides publicly
    b1 = client.post(
        "/api/v1/admin/blogs",
        headers=headers,
        json={
            "post_type": "blog",
            "category": "Gut Health",
            "title": "First Blog <script>x</script>",
            "summary": "Summary for first blog post here.",
            "content": ["Paragraph one."],
            "key_takeaways": ["Takeaway one"],
            "is_published": True,
        },
    )
    assert b1.status_code == 200
    b1_data = b1.json()
    assert "<script>" not in b1_data["title"]

    b2 = client.post(
        "/api/v1/admin/blogs",
        headers=headers,
        json={
            "post_type": "blog",
            "category": "Sleep",
            "title": "Second Blog Post",
            "summary": "Summary for second blog post here.",
            "content": ["Paragraph two."],
            "key_takeaways": [],
            "is_published": True,
        },
    ).json()

    e1 = client.post(
        "/api/v1/admin/blogs",
        headers=headers,
        json={
            "post_type": "education",
            "category": "Science",
            "title": "First Education Guide",
            "summary": "Summary for education guide here.",
            "content": ["Guide paragraph."],
            "key_takeaways": [],
            "is_published": True,
        },
    ).json()

    # Pin b1 and e1 independently -> both stay pinned
    assert client.post(f"/api/v1/admin/blogs/{b1_data['id']}/pin", headers=headers).status_code == 200
    assert client.post(f"/api/v1/admin/blogs/{e1['id']}/pin", headers=headers).status_code == 200

    # Pin b2 -> b1 automatically unpins, e1 stays pinned
    assert client.post(f"/api/v1/admin/blogs/{b2['id']}/pin", headers=headers).status_code == 200
    assert db.get(BlogPost, b1_data["id"]).is_featured is False
    assert db.get(BlogPost, b2["id"]).is_featured is True
    assert db.get(BlogPost, e1["id"]).is_featured is True

    # Unpublish b2 -> automatically clears is_featured & disappears from /public/blogs
    r_unpub = client.patch(f"/api/v1/admin/blogs/{b2['id']}", headers=headers, json={"is_published": False})
    assert r_unpub.status_code == 200
    assert r_unpub.json()["is_featured"] is False
    pub_ids = [r["id"] for r in client.get("/api/v1/public/blogs").json()]
    assert b2["id"] not in pub_ids

    # Upload rejects non-image magic bytes
    r_bad_img = client.post(
        "/api/v1/admin/blogs/upload-cover",
        headers=headers,
        files={"file": ("fake.png", b"not-a-real-image", "image/png")},
    )
    assert r_bad_img.status_code == 400

    # Unauthenticated cannot access CMS endpoints
    assert client.get("/api/v1/admin/pricing").status_code == 401
    assert client.post(f"/api/v1/admin/blogs/{b1_data['id']}/pin").status_code == 401

    app.dependency_overrides.clear()
    get_settings.cache_clear()



def test_pdf_receipt_auth_and_self_reschedule_disabled(db_session):
    db, target_date = db_session
    agreement = db.scalar(select(AgreementVersion).where(AgreementVersion.is_active.is_(True)))
    provider = FakeTestStripeProvider()
    tz = ZoneInfo("Australia/Melbourne")
    start_1000 = datetime.combine(target_date, time(10, 0), tzinfo=tz).astimezone(timezone.utc)
    hold = create_booking_hold(db, _make_hold_payload("ct-30", start_1000, agreement.id, "idem-pdf-1"), provider)

    def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db
    client = TestClient(app)

    # 1. Wrong status token -> 404
    r_bad = client.get(
        "/api/v1/bookings/receipt.pdf",
        params={"booking_reference": hold["booking_reference"], "status_token": "wrong-token"},
    )
    assert r_bad.status_code == 404

    # 2. Unpaid booking -> 403
    r_unpaid = client.get(
        "/api/v1/bookings/receipt.pdf",
        params={"booking_reference": hold["booking_reference"], "status_token": hold["status_token"]},
    )
    assert r_unpaid.status_code == 403

    # 3. Verified paid booking -> valid PDF bytes + attachment filename
    booking = db.get(Booking, hold["booking_id"])
    payment = db.scalar(select(Payment).where(Payment.booking_id == booking.id))
    booking.booking_status = BookingStatus.CONFIRMED
    booking.payment_status = PaymentStatus.SUCCEEDED
    payment.status = PaymentStatus.SUCCEEDED
    payment.paid_at_utc = datetime.now(timezone.utc)
    db.commit()

    r_ok = client.get(
        "/api/v1/bookings/receipt.pdf",
        params={"booking_reference": hold["booking_reference"], "status_token": hold["status_token"]},
    )
    assert r_ok.status_code == 200
    assert r_ok.headers["content-type"] == "application/pdf"
    assert f'JJ-Nutrition-Receipt-{hold["booking_reference"]}.pdf' in r_ok.headers["content-disposition"]
    assert r_ok.content.startswith(b"%PDF-")

    # 4. Customer self-rescheduling endpoint is disabled (403)
    r_resch = client.post(
        f"/api/v1/booking-management/{hold['management_token']}/reschedule-request",
        json={"new_start_utc": (start_1000 + timedelta(days=7)).isoformat()},
    )
    assert r_resch.status_code == 403

    app.dependency_overrides.clear()


def test_unique_weekday_rule_and_booked_slot_status(monkeypatch, db_session):
    db, target_date = db_session
    monkeypatch.setenv("SUPABASE_JWT_SECRET", "test-secret-for-jwt-unit-tests-only")
    monkeypatch.setenv("ADMIN_USER_IDS", "selvi-owner-uuid")
    get_settings.cache_clear()

    def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db
    client = TestClient(app)
    tok = jwt.encode(
        {"sub": "selvi-owner-uuid", "aud": "authenticated", "exp": datetime.now(timezone.utc) + timedelta(minutes=5)},
        "test-secret-for-jwt-unit-tests-only",
        algorithm="HS256",
    )
    headers = {"Authorization": f"Bearer {tok}"}

    # 1. Duplicate weekday rule MUST be rejected (target_date.weekday() is already seeded)
    r_dup = client.post(
        "/api/v1/admin/availability/rules",
        headers=headers,
        json={
            "day_of_week": target_date.weekday(),
            "start_time": "11:00",
            "end_time": "15:00",
            "is_active": True,
        },
    )
    assert r_dup.status_code == 400

    # 2. Updating the existing rule works
    rule_id = client.get("/api/v1/admin/availability/rules", headers=headers).json()[0]["id"]
    r_patch = client.patch(
        f"/api/v1/admin/availability/rules/{rule_id}",
        headers=headers,
        json={
            "day_of_week": target_date.weekday(),
            "start_time": "10:00",
            "end_time": "14:00",
            "is_active": True,
        },
    )
    assert r_patch.status_code == 200

    # 3. Confirmed booking shows affected slots (10:00, 10:15, 10:30) as status="booked" with NO PII
    agreement = db.scalar(select(AgreementVersion).where(AgreementVersion.is_active.is_(True)))
    provider = FakeTestStripeProvider()
    tz = ZoneInfo("Australia/Melbourne")
    start_1000 = datetime.combine(target_date, time(10, 0), tzinfo=tz).astimezone(timezone.utc)
    hold = create_booking_hold(db, _make_hold_payload("ct-30", start_1000, agreement.id, "idem-booked-vis-1"), provider)
    booking = db.get(Booking, hold["booking_id"])
    booking.booking_status = BookingStatus.CONFIRMED
    booking.payment_status = PaymentStatus.SUCCEEDED
    db.commit()

    res = generate_available_slots(db, "ct-30", target_date, target_date)
    by_time = {s["local_start_time"]: s for s in res["slots"]}
    assert by_time["10:00"]["status"] == "booked"
    assert by_time["10:15"]["status"] == "booked"
    assert by_time["10:30"]["status"] == "booked"
    assert by_time["10:45"]["status"] == "available"
    # Confirm zero PII keys leaked
    assert set(by_time["10:00"].keys()) == {
        "start_utc",
        "end_utc",
        "local_date",
        "local_start_time",
        "local_end_time",
        "timezone",
        "status",
    }

    app.dependency_overrides.clear()
    get_settings.cache_clear()


def test_pdf_receipt_auth_and_self_reschedule_disabled(db_session):
    db, target_date = db_session
    agreement = db.scalar(select(AgreementVersion).where(AgreementVersion.is_active.is_(True)))
    provider = FakeTestStripeProvider()
    tz = ZoneInfo("Australia/Melbourne")
    start_1000 = datetime.combine(target_date, time(10, 0), tzinfo=tz).astimezone(timezone.utc)
    hold = create_booking_hold(db, _make_hold_payload("ct-30", start_1000, agreement.id, "idem-pdf-1"), provider)

    def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db
    client = TestClient(app)

    # 1. Wrong status token -> 404
    r_bad = client.get(
        "/api/v1/bookings/receipt.pdf",
        params={"booking_reference": hold["booking_reference"], "status_token": "wrong-token"},
    )
    assert r_bad.status_code == 404

    # 2. Unpaid booking -> 403
    r_unpaid = client.get(
        "/api/v1/bookings/receipt.pdf",
        params={"booking_reference": hold["booking_reference"], "status_token": hold["status_token"]},
    )
    assert r_unpaid.status_code == 403

    # 3. Verified paid booking -> valid PDF bytes + attachment filename
    booking = db.get(Booking, hold["booking_id"])
    payment = db.scalar(select(Payment).where(Payment.booking_id == booking.id))
    booking.booking_status = BookingStatus.CONFIRMED
    booking.payment_status = PaymentStatus.SUCCEEDED
    payment.status = PaymentStatus.SUCCEEDED
    payment.paid_at_utc = datetime.now(timezone.utc)
    db.commit()

    r_ok = client.get(
        "/api/v1/bookings/receipt.pdf",
        params={"booking_reference": hold["booking_reference"], "status_token": hold["status_token"]},
    )
    assert r_ok.status_code == 200
    assert r_ok.headers["content-type"] == "application/pdf"
    assert f'JJ-Nutrition-Receipt-{hold["booking_reference"]}.pdf' in r_ok.headers["content-disposition"]
    assert r_ok.content.startswith(b"%PDF-")

    # 4. Customer self-rescheduling endpoint is disabled (403)
    r_resch = client.post(
        f"/api/v1/booking-management/{hold['management_token']}/reschedule-request",
        json={"new_start_utc": (start_1000 + timedelta(days=7)).isoformat()},
    )
    assert r_resch.status_code == 403

    app.dependency_overrides.clear()
