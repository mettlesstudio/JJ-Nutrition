# JJ Nutrition — FastAPI Booking & Practice Backend

Production-oriented Australia-only (AUD) backend for **JJ Nutrition**, built with **Python 3.12+ / FastAPI / SQLAlchemy 2.0 / PostgreSQL / Alembic / Stripe Australia / Google Calendar & Meet / Supabase Auth & Storage / Google Cloud Run & Cloud Tasks**.

---

## 1. Architecture Overview

- **Public API (`/api/v1/public/...`)**:
  - `GET /config` — practice readiness, Stripe publishable key, active agreement version & sections.
  - `GET /consultation-types` — active AUD consultation packages.
  - `GET /availability` — live slot computation (weekly rules + date overrides + blocked periods + active holds/confirmed bookings + Google Calendar FreeBusy).
  - `POST /bookings/hold` — creates a 10-minute `PENDING_PAYMENT` reservation, records signed agreement snapshot, and creates a Stripe `PaymentIntent` (`currency="aud"`).
  - `GET /bookings/status` — polls verified booking status (`booking_reference` + `status_token`), returning confirmation, Google Meet URL (once ready), intake link, and self-service manage link.
  - `GET /bookings/manage/{token}`, `POST /bookings/manage/{token}/cancel`, `POST /bookings/manage/{token}/reschedule` — tokenized self-service management.
  - `GET /intake/{token}`, `POST /intake/{token}`, `POST /intake/{token}/documents` — expiring 7-day post-booking health questionnaire and private Supabase Storage document uploads.
- **Webhooks (`/api/v1/payments/stripe/webhook`)**:
  - Verified Stripe signature (`STRIPE_WEBHOOK_SECRET`), idempotent `payment_events` tracking, confirmation on `payment_intent.succeeded`, late-payment conflict detection (`LATE_PAYMENT_NEEDS_REVIEW`), and refund sync.
- **Workers (`/api/v1/workers/...`)**:
  - `POST /outbox/process` & `POST /holds/expire` — Cloud Tasks / Cloud Scheduler OIDC-verified endpoints for async Google Calendar + Meet creation, client & practitioner emails, and stale hold expiration.
- **Admin API (`/api/v1/admin/...`)**:
  - Protected by Supabase Auth JWT (`SUPABASE_JWT_SECRET`) + strict `ADMIN_USER_IDS` allowlist.
  - Manages appointments, clinical notes, no-show/completed status, manual Stripe refund approvals, availability rules/overrides/blocked periods, AUD consultation pricing, practice timezone & onboarding (`practice_timezone`, `public_booking_enabled`), agreement versions, Google Calendar OAuth2, and outbox retries.

---

## 2. Local Development Setup

### Prerequisites
- Python 3.12+ (tested locally on Python 3.14 with `psycopg[binary]`)
- PostgreSQL 15+ (or Supabase Postgres)
- Node.js 18+ (for the Vite React frontend)

### Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Edit `backend/.env` and set your local or Supabase `DATABASE_URL` plus keys (see Section 5 below).

Run Alembic migrations:

```powershell
$env:PYTHONPATH = "."
alembic upgrade head
```

Start the FastAPI server:

```powershell
uvicorn app.main:app --reload --port 8000
```

Run backend invariant tests:

```powershell
$env:PYTHONPATH = "."
pytest app/tests/test_booking_invariants.py -v
```

---

## 3. External Service Setup

### A. Supabase (PostgreSQL, Auth, Private Storage)
1. Create a Supabase project in **Sydney (`ap-southeast-2`)**.
2. Copy the Postgres connection string (use `postgresql+psycopg://...`) into `DATABASE_URL`.
3. Create Selvi's owner account in **Supabase Authentication -> Users**.
4. Copy her **User UUID** into `ADMIN_USER_IDS` in `backend/.env`.
5. Copy **Project URL**, **Anon Key**, and **JWT Secret** (`Settings -> API`) into `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, and frontend `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.
6. Create a **private** Storage bucket named `intake-documents` (default in `SUPABASE_STORAGE_BUCKET`).

### B. Stripe Australia (AUD)
1. Create a Stripe Australia account (`AUD` settlement).
2. Set `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY` (and `VITE_STRIPE_PUBLISHABLE_KEY`), and `STRIPE_WEBHOOK_SECRET`.
3. For local webhook testing with Stripe CLI:
   ```bash
   stripe listen --events payment_intent.succeeded,payment_intent.payment_failed,payment_intent.canceled,charge.refunded --forward-to http://localhost:8000/api/v1/payments/stripe/webhook
   ```

### C. Google Calendar & Google Meet (OAuth2)
1. In Google Cloud Console, enable the **Google Calendar API**.
2. Configure OAuth Consent Screen and create a Web Application OAuth2 Client ID.
3. Add authorized redirect URI: `https://<your-api-domain>/api/v1/admin/integrations/google-calendar/callback` (or `http://localhost:8000/...` locally).
4. Set `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`, and a Fernet key in `TOKEN_ENCRYPTION_KEY`:
   ```powershell
   python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
   ```
5. Sign in to `/admin` -> **Calendar & Outbox** -> **Connect Google Calendar**.

### D. Transactional Email (Resend)
1. Verify your domain (`jjnutrition.com.au`) in Resend.
2. Set `RESEND_API_KEY` and `EMAIL_FROM_ADDRESS`.

---

## 4. Google Cloud Deployment (`australia-southeast1` Sydney)

### Cloud Run
```bash
gcloud builds submit --tag australia-southeast1-docker.pkg.dev/PROJECT_ID/jjn/api ./backend
gcloud run deploy jjn-api \
  --image australia-southeast1-docker.pkg.dev/PROJECT_ID/jjn/api \
  --region australia-southeast1 \
  --platform managed \
  --allow-unauthenticated
```

### Cloud Tasks & Cloud Scheduler
1. Create a Cloud Tasks queue in `australia-southeast1` (`jjn-outbox`) and set `CLOUD_TASKS_PROJECT_ID`, `CLOUD_TASKS_LOCATION=australia-southeast1`, `CLOUD_TASKS_QUEUE`, `CLOUD_TASKS_SERVICE_ACCOUNT_EMAIL`, and `PUBLIC_BACKEND_BASE_URL`.
2. Create a Cloud Scheduler job every 2 minutes calling `POST https://<api-url>/api/v1/workers/holds/expire` with OIDC auth (`WORKER_OIDC_AUDIENCE`).

---

## 5. Production Readiness Checklist

- [ ] Run `alembic upgrade head` against production PostgreSQL (`btree_gist` + `excl_bookings_no_overlap` active).
- [ ] Set `PRACTICE_TIMEZONE` in `/admin` -> **Pricing & Setup** (e.g. `Australia/Sydney`).
- [ ] Publish an active 14-section Disclosure & Consent Agreement in `/admin` -> **Agreements**.
- [ ] Connect Selvi's Google Calendar via `/admin` -> **Calendar & Outbox**.
- [ ] Configure Stripe live keys + live webhook endpoint for `payment_intent.succeeded`, `payment_intent.payment_failed`, `charge.refunded`.
- [ ] Enable `public_booking_enabled` in `/admin` -> **Pricing & Setup**.

---

## 6. Troubleshooting

- **"Public booking is disabled"**: Check `/admin` -> **Pricing & Setup** to ensure `practice_timezone` is set, an agreement is published (`has_active_agreement`), and `public_booking_enabled` is checked.
- **Stripe Elements not appearing in Step 6**: Ensure `VITE_STRIPE_PUBLISHABLE_KEY` (or backend `STRIPE_PUBLISHABLE_KEY`) and `STRIPE_SECRET_KEY` are configured.
- **403 Forbidden on `/admin`**: Confirm the signed-in Supabase user's UUID is listed in `ADMIN_USER_IDS`.
