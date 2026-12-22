# JJ Nutrition — Phase 3: FastAPI → Supabase Edge Functions Migration Analysis & PoC

> [!IMPORTANT]
> **Branch:** `deployment/supabase-edge` (created cleanly; `main`, existing FastAPI backend, all 14 `pytest` tests, dev DB, and production DB `ankrvimgawrooldkwhad` remain **untouched**).
> **Stopped at analysis & isolated PoC** as requested — no full backend migration or production deployment has been started.

---

## 1. Complete Endpoint Inventory & Migration Map (65 Endpoints)

All routes preserved with **identical paths, methods, JSON response shapes, and HTTP status codes** for zero frontend UI/UX changes.

### A. Public & Webhook & Worker Routes (21 Endpoints)
| FastAPI Endpoint | Target Edge Function | Auth | Notes |
|---|---|---|---|
| `GET /health` | `api` (router) | Public | Returns `{status: "ok"}` |
| `GET /api/v1/public/config` | `api` | Public | Reads `practitioner_settings` + active `agreement_versions` |
| `GET /api/v1/consultation-types` | `api` | Public | Active `consultation_types` ordered by `sort_order` |
| `GET /api/v1/availability` | `api` | Public | Dynamic 15m slots in `Australia/Sydney` + `calendar_busy_cache` |
| `POST /api/v1/bookings/hold` | `api` | Public (rate-limited) | Atomic Postgres RPC `create_booking_hold` + Stripe PaymentIntent |
| `GET /api/v1/bookings/status` | `api` | `status_token` | Verified token lookup (fix **F-2** during port: hash `status_token`) |
| `GET /api/v1/bookings/receipt.pdf` | `receipt-pdf` | `status_token` | A4 PDF via `pdf-lib` from authoritative DB snapshot |
| `GET /api/v1/booking-management/{token}` | `api` | `token_hash` | Legacy read-only summary (confirm keep/retire) |
| `POST /api/v1/booking-management/{token}/cancellation-request` | `api` | `token_hash` | Policy-calculated cancellation request |
| `POST /api/v1/booking-management/{token}/reschedule-request` | `api` | `403` | Remains disabled (`ForbiddenError`) |
| `GET /api/v1/intake/{token}` | `api` | `token_hash` | Validates expiry/revocation/submitted state |
| `POST /api/v1/intake/{token}` | `api` | `token_hash` | Validates `bookings/{id}/` document paths |
| `POST /api/v1/intake/{token}/upload` | `api` | `token_hash` | Extension/MIME/10 MB check → private `patient-intake-documents` |
| `GET /api/v1/public/blogs` | `api` | Public | Published only, featured first |
| `GET /api/v1/public/reviews` | `api` | Public | `is_visible = true` only |
| `GET /api/v1/public/sitemap.xml` | `api` | Public | Live XML sitemap (static + published `blog_posts`) |
| `POST /api/v1/payments/stripe/webhook` | `stripe-webhook` | HMAC `Stripe-Signature` | Web Crypto verification + idempotent `webhook_events` + `charge.refunded` handler (fix **F-4/F-5**) |
| `POST /api/v1/workers/process-outbox-task` | `worker` | Shared secret / Cron | Single task execution with row locking |
| `POST /api/v1/workers/process-pending-outbox` | `worker` | Shared secret / Cron | Sweeps `PENDING` tasks due (`FOR UPDATE SKIP LOCKED`) |
| `POST /api/v1/workers/reconcile-holds` | `worker` | Shared secret / Cron | Expires stale `HELD` bookings after checking Stripe |
| `POST /api/v1/workers/sync-calendar-busy` | `worker` | Shared secret / Cron | Pulls Google FreeBusy → `calendar_busy_cache` |

### B. Admin Routes (44 Endpoints — All Protected by JWT + `ADMIN_USER_IDS` Except OAuth Callback)
| Group | Count | Endpoints | Target Edge Function |
|---|---:|---|---|
| **Dashboard & Appointments** | 10 | `dashboard`, `appointments`, `appointments/{id}`, `notes`, `complete`, `no-show`, `reschedule`, `approve-refund`, `reissue-intake-link`, `intake-document-url` | `admin` |
| **Availability** | 10 | `rules` (GET/POST/PATCH/DELETE), `overrides` (GET/POST/DELETE), `blocked-periods` (GET/POST/DELETE) | `admin` |
| **Pricing & Settings** | 6 | `pricing` (GET/PATCH), `consultation-types` (GET/PATCH — **remove `price_aud_cents` per F-1**), `settings` (GET/PATCH) | `admin` |
| **Agreements (Disabled)** | 3 | `agreements` (GET/POST), `agreements/{id}/publish` (POST) → keep `403` | `admin` |
| **Google Calendar OAuth** | 4 | `connect` (GET), `callback` (GET — DB-backed `state` + PKCE `code_verifier`), `disconnect` (POST), `sync` (POST) | `admin` |
| **Outbox** | 2 | `outbox-tasks` (GET), `outbox-tasks/{id}/retry` (POST) | `admin` |
| **Blogs & Education CMS** | 7 | `blogs/upload-cover`, `blogs` (GET/POST), `blogs/{id}` (PATCH/DELETE), `pin`, `unpin` | `admin` |
| **Google Reviews** | 2 | `reviews` (GET), `reviews/{id}/visibility` (PATCH) | `admin` |

---

## 2. Python → TypeScript/Deno Dependency Replacement Matrix

| Python Dependency | Deno / Edge Functions Replacement | Notes |
|---|---|---|
| `fastapi` + `uvicorn` | `Deno.serve` + lightweight path router (e.g., `Hono` or native URLPattern) | Zero extra runtime needed |
| `pydantic` | `zod` (via `npm:zod` or `esm.sh`) | Exact same input validation & field constraints |
| `sqlalchemy` + `psycopg[binary]` | `@supabase/supabase-js` (`service_role`) + PostgreSQL RPC functions for atomic multi-row transactions | Avoids raw TCP pool pressure; preserves GiST exclusion atomicity |
| `stripe` | Direct Stripe REST API via `fetch` + **Web Crypto HMAC-SHA256** webhook check | PoC verified: **`2.27 ms`** |
| `PyJWT[crypto]` | Supabase Auth `supabase.auth.getUser(jwt)` or `jose` JWKS verification + `ADMIN_USER_IDS` allowlist | Handles `ES256`/`RS256`/`HS256` cleanly |
| `cryptography` (Fernet) | Native Web Crypto **AES-256-GCM** (new tokens) + AES-128-CBC/HMAC helper if reading legacy Fernet | Fresh prod DB has 0 OAuth tokens, so **AES-256-GCM** is clean from day 1 |
| `google-api-python-client` + `google-auth-oauthlib` | Direct Google OAuth2 + Calendar v3 REST `fetch` + Web Crypto PKCE `S256` | Much smaller & faster than Python discovery SDK |
| `reportlab` | `pdf-lib` (`npm:pdf-lib`) | Generates clean, searchable A4 portrait PDFs in pure JS |
| `httpx` | Native Web `fetch` | Built into Deno |
| `Cloud Tasks` | **Supabase Cron (`pg_cron` + `pg_net`)** | Zero card, runs inside Sydney Postgres |

---

## 3. Proposed Edge Functions Folder Structure

```text
supabase/
├── config.toml
├── migrations/                  # Optional SQL RPCs (atomic hold, outbox lock/claim, OAuth state table)
└── functions/
    ├── _shared/
    │   ├── auth.ts              # JWT + ADMIN_USER_IDS check, worker secret check
    │   ├── crypto.ts            # AES-256-GCM token encryption, SHA-256 hashing, PKCE S256
    │   ├── cors.ts              # Strict CORS allowlist + security headers
    │   ├── db.ts                # Supabase service_role client
    │   ├── email.ts             # Resend REST client (HTML-escaped)
    │   ├── google-calendar.ts   # OAuth2 token refresh, FreeBusy, private event + Meet REST
    │   ├── stripe.ts            # PaymentIntent, Refund, HMAC-SHA256 webhook verify
    │   └── validation.ts        # Zod schemas matching FastAPI DTOs
    ├── api/index.ts             # Public booking, availability, intake, blogs, reviews, sitemap
    ├── admin/index.ts           # All 44 authenticated admin endpoints
    ├── stripe-webhook/index.ts  # Stripe webhook + immediate outbox kick-off
    ├── receipt-pdf/index.ts     # Searchable A4 PDF receipt via pdf-lib
    └── worker/index.ts          # Outbox processor, hold reconciler, FreeBusy sync
```

---

## 4. Transactional Concurrency & Durable Outbox Design

1. **Atomic Booking Hold (`create_booking_hold` Postgres RPC):**
   - Runs inside a **single PostgreSQL transaction**: looks up authoritative `consultation_types.price_aud_cents`, validates `agreement_versions.is_active`, inserts `clients`, `bookings` (guarded by existing GiST `excl_bookings_no_overlap`), and `agreement_acceptances`. Concurrent double-booking attempts fail atomically with `23P01` → HTTP `409 Conflict`.
2. **Durable Outbox Locking (`claim_outbox_tasks` Postgres RPC):**
   - Uses `SELECT ... FROM public.outbox_tasks WHERE status = 'PENDING' AND run_after_utc <= now() ORDER BY created_at ASC LIMIT 10 FOR UPDATE SKIP LOCKED` and flips claimed rows to `PROCESSING`.
   - Prevents duplicate execution even if `stripe-webhook` and `pg_cron` run concurrently!
   - Enforces `CREATE_GOOGLE_CALENDAR_EVENT` **before** `SEND_BOOKING_CONFIRMATION_EMAILS` with the existing idempotency guard (`google_calendar_event_id` already set → `SUCCEEDED`).
3. **Database-Backed OAuth State (`oauth_states` table, planned):**
   - Replaces in-memory `_OAUTH_STATES` so serverless cold starts/multiple isolates never lose PKCE `code_verifier` or CSRF `state`!
4. **Supabase Cron Schedule (`pg_cron` + `pg_net`):**
   - **Every 1 min:** `POST /functions/v1/worker/process-pending-outbox`
   - **Every 5 min:** `POST /functions/v1/worker/reconcile-holds`
   - **Every 15 min:** `POST /functions/v1/worker/sync-calendar-busy` *(also guarantees continuous Postgres activity so the 7-day Free-tier inactivity pause never triggers!)*

---

## 5. Isolated Proof-of-Concept Test Results

### ✅ Test 1 — Web Crypto Stripe Webhook HMAC-SHA256 (Node `v24.14.1`, identical Web Crypto API in Deno)
- Valid signature accepted: **`okValid: true`**
- Tampered payload rejected: **`okTamper: false`**
- Stale timestamp (`> 300s`) rejected: **`okStale: false`**
- Total elapsed time for 3 full verifications: **`2.27 ms`** (0.11% of Supabase's **2,000 ms** CPU limit).

### ✅ Test 2 — Live Private Storage Unauthorized Access With Known Synthetic Object (Dev Project `eaxulsmbqyiglxjfelot`)
Uploaded `bookings/poc-unauth-test/synthetic-probe.txt` via `service_role`, tested every unauthorized vector, then deleted it:
1. `SERVICE_ROLE UPLOAD`: **`HTTP 200`**
2. `SERVICE_ROLE READ`: **`HTTP 200` (`match=True`)**
3. `ANON PUBLIC URL READ`: **`HTTP 400` (`blocked=True`)**
4. `ANON AUTHENTICATED READ`: **`HTTP 400` (`blocked=True`)**
5. `ANON LIST KNOWN PREFIX`: **`HTTP 200` (`body=[]` — zero exposure)**
6. `ANON OVERWRITE`: **`HTTP 400` (`blocked=True`)**
7. `ANON DELETE`: **`HTTP 400` (`blocked=True`)**
8. `SIGNED URL READ (60s TTL)`: **`HTTP 200` (`match=True`)**
9. `CLEANUP DELETE`: **`HTTP 200`**

### ⚠️ Not Yet Tested Locally (Honest Gap Report)
- **Deno runtime & `pdf-lib` benchmark:** `deno` and `supabase` CLI are **not installed** on this Windows machine yet (only Node `v24.14.1` is installed). I will install/test inside Deno once you approve Phase 4 implementation—I am not claiming Deno/Edge Function execution passed until actually executed.
- **Valid non-admin `authenticated` JWT test:** Needs a second synthetic non-admin test user in Supabase Auth (not created on production to keep prod clean).

---

## 6. Runtime Limits, Privacy & Regional Evaluation

- **Supabase Free Limits:** 500,000 Edge Function invocations/mo, 256 MB RAM, **2 s CPU**, 150 s wall clock. Solo practitioner volume (~1k–20k req/mo) is well under 5% of quota.
- **Region:** Production Supabase DB is in **Sydney (`ap-southeast-2`)**; Edge Functions execute globally at the nearest Deno region. Sensitive health intake responses stay exclusively in Sydney Postgres and private Sydney Storage.
- **Security improvements to fold into Phase 4 port:** Fix **F-1** (remove per-type price override), **F-2** (hash `status_token`), **F-3** (idempotency email/status check), **F-4/F-5** (webhook amount/currency check + `charge.refunded`), and **F-6** (stop minting duplicate `intake_tokens` on status polls).
- **Free-tier privacy caveats:** No automated daily backups / PITR and no formal BAA on Supabase Free.

---

## 7. Remaining Production Blockers (Before Full Migration / Launch)
1. **Install `supabase` CLI & `deno`** locally to run/test Edge Functions before deploying.
2. **Client-owned external accounts:**
   - Stripe Australia **LIVE** keys + webhook signing secret.
   - Production Google Cloud OAuth app moved out of **Testing** mode (removes 7-day expiry) + Selvi's authorization after launch.
   - `jjnutrition.com.au` DNS verification in **Resend** so emails send from `info@jjnutrition.com.au`.
3. **Admin account UUID:** Create Selvi's owner account in production Supabase Auth (`ankrvimgawrooldkwhad`), disable public sign-ups, and set `ADMIN_USER_IDS`.
4. **Operating hours:** Selvi sets her working weekdays in `/admin` before flipping `public_booking_enabled = true`.

---

## 8. Migration Phases (Awaiting Your Approval)
1. **Phase 4A:** SQL RPCs (`create_booking_hold`, `claim_outbox_tasks`, `oauth_states` table) + `_shared/*` helpers.
2. **Phase 4B:** `api` + `receipt-pdf` Edge Functions + verify with synthetic data.
3. **Phase 4C:** `stripe-webhook` + `worker` Edge Functions + `pg_cron` schedule.
4. **Phase 4D:** `admin` Edge Function (all 44 endpoints) + full parity & unauthorized-access tests.
5. **Phase 4E:** Deploy to **Cloudflare Pages** + **Supabase Edge Functions**, run final live checks, then hand over for Selvi's OAuth/hours/go-live toggle.

**Stopped here as instructed.** Reply **"approve phase 4"** (or let me know any adjustments) when you're ready for me to start implementing the Edge Functions on `deployment/supabase-edge`.
