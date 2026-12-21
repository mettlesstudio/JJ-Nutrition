from datetime import datetime, timedelta, timezone
import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.core.database import Base, get_db
from app.main import app
from app.models.review import GoogleReview
from app.services.review_service import upsert_synced_google_review


@pytest.fixture()
def reviews_env(monkeypatch):
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("SUPABASE_JWT_SECRET", "test-secret-for-jwt-unit-tests-only")
    monkeypatch.setenv("ADMIN_USER_IDS", "selvi-owner-uuid")
    get_settings.cache_clear()

    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)
    db = TestingSession()

    def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db
    client = TestClient(app)

    admin_token = jwt.encode(
        {
            "sub": "selvi-owner-uuid",
            "aud": "authenticated",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=10),
        },
        "test-secret-for-jwt-unit-tests-only",
        algorithm="HS256",
    )
    non_admin_token = jwt.encode(
        {
            "sub": "other-user-uuid",
            "aud": "authenticated",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=10),
        },
        "test-secret-for-jwt-unit-tests-only",
        algorithm="HS256",
    )

    try:
        yield client, db, admin_token, non_admin_token
    finally:
        app.dependency_overrides.clear()
        db.close()
        engine.dispose()
        get_settings.cache_clear()


def test_review_visibility_sync_and_auth(reviews_env):
    client, db, admin_token, non_admin_token = reviews_env
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    non_admin_headers = {"Authorization": f"Bearer {non_admin_token}"}

    # 1. Newly synced reviews default to visible=True
    r1, created1 = upsert_synced_google_review(
        db,
        google_review_id="g-rev-001",
        reviewer_name="Synthetic Tester A",
        rating=5,
        review_text="Initial synced review text.",
        location="Sydney, Australia",
        review_date_label="Dec 2026",
        reviewed_at_utc=datetime(2026, 12, 10, 12, 0, tzinfo=timezone.utc),
    )
    r2, created2 = upsert_synced_google_review(
        db,
        google_review_id="g-rev-002",
        reviewer_name="Synthetic Tester B",
        rating=4,
        review_text="Second synced review text.",
        location="Melbourne, Australia",
        review_date_label="Dec 2026",
        reviewed_at_utc=datetime(2026, 12, 11, 12, 0, tzinfo=timezone.utc),
    )
    db.commit()
    assert created1 is True and r1.is_visible is True
    assert created2 is True and r2.is_visible is True

    # 2. Both visible on public API and admin API
    pub = client.get("/api/v1/public/reviews")
    assert pub.status_code == 200
    assert {item["google_review_id"] for item in pub.json()} == {"g-rev-001", "g-rev-002"}
    assert all("is_visible" not in item for item in pub.json())

    adm = client.get("/api/v1/admin/reviews", headers=admin_headers)
    assert adm.status_code == 200
    assert adm.json()["total"] == 2

    # 3. Unauthenticated & non-admin users cannot list or toggle visibility
    assert client.get("/api/v1/admin/reviews").status_code == 401
    assert client.patch(f"/api/v1/admin/reviews/{r1.id}/visibility", json={"is_visible": False}).status_code == 401
    assert (
        client.patch(
            f"/api/v1/admin/reviews/{r1.id}/visibility",
            json={"is_visible": False},
            headers=non_admin_headers,
        ).status_code
        == 403
    )

    # 4. Missing review ID returns 404
    assert (
        client.patch(
            "/api/v1/admin/reviews/does-not-exist/visibility",
            json={"is_visible": False},
            headers=admin_headers,
        ).status_code
        == 404
    )

    # 5. Admin hides r1 -> persists in DB, disappears from public API, remains in admin API
    hide_res = client.patch(
        f"/api/v1/admin/reviews/{r1.id}/visibility",
        json={"is_visible": False},
        headers=admin_headers,
    )
    assert hide_res.status_code == 200
    assert hide_res.json()["is_visible"] is False

    pub_after_hide = client.get("/api/v1/public/reviews").json()
    assert [item["google_review_id"] for item in pub_after_hide] == ["g-rev-002"]

    adm_after_hide = client.get("/api/v1/admin/reviews", headers=admin_headers).json()
    assert adm_after_hide["total"] == 2
    r1_adm = next(i for i in adm_after_hide["items"] if i["id"] == r1.id)
    assert r1_adm["is_visible"] is False

    # 6. Subsequent sync updates review text/rating WITHOUT resetting is_visible or duplicating
    r1_updated, created_again = upsert_synced_google_review(
        db,
        google_review_id="g-rev-001",
        reviewer_name="Synthetic Tester A Updated",
        rating=5,
        review_text="Updated review text from Google.",
        location="Sydney, NSW",
        review_date_label="Dec 2026",
        reviewed_at_utc=datetime(2026, 12, 12, 12, 0, tzinfo=timezone.utc),
    )
    db.commit()
    assert created_again is False
    assert r1_updated.id == r1.id
    assert r1_updated.reviewer_name == "Synthetic Tester A Updated"
    assert r1_updated.review_text == "Updated review text from Google."
    assert r1_updated.is_visible is False
    assert len(db.scalars(select(GoogleReview)).all()) == 2

    # Still hidden on public API after sync
    pub_after_sync = client.get("/api/v1/public/reviews").json()
    assert [item["google_review_id"] for item in pub_after_sync] == ["g-rev-002"]

    # 7. Admin restores r1 -> reappears on public API with updated content
    show_res = client.patch(
        f"/api/v1/admin/reviews/{r1.id}/visibility",
        json={"is_visible": True},
        headers=admin_headers,
    )
    assert show_res.status_code == 200
    assert show_res.json()["is_visible"] is True

    pub_restored = client.get("/api/v1/public/reviews").json()
    assert {item["google_review_id"] for item in pub_restored} == {"g-rev-001", "g-rev-002"}
    r1_pub = next(i for i in pub_restored if i["google_review_id"] == "g-rev-001")
    assert r1_pub["review_text"] == "Updated review text from Google."
