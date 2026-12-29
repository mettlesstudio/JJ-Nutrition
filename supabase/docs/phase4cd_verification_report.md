# JJ Nutrition — Phase 4C & 4D Consolidated Verification Report

**Branch:** `deployment/supabase-edge`  
**Status:** All local verification checks **PASS** — stopped cleanly **before Phase 4E** (no production deployment, no production DB writes, no merge to `main`).

> [!IMPORTANT]
> Production database `ankrvimgawrooldkwhad` was **not** modified, no live Stripe/Google/Resend credentials were used, and the original FastAPI backend remains intact and passing (`pytest`: `14 passed`).

---

## 1. Scope Implemented (Phase 4C + 4D)

| Function / File | Responsibility |
| --- | --- |
| [stripe-webhook/index.ts](file:///c:/Users/Kathik/Desktop/JJ/supabase/functions/stripe-webhook/index.ts) | HMAC-SHA256 signature verification, `webhook_events` idempotency dedup, backend-authoritative amount/currency check (**F-4**), `payment_intent.succeeded` confirmation + intake token + ordered outbox tasks, `payment_intent.payment_failed` retry-safe `HELD` retention, `payment_intent.canceled` hold release, `charge.refunded` reconciliation (**F-5**). |
| [worker/index.ts](file:///c:/Users/Kathik/Desktop/JJ/supabase/functions/worker/index.ts) | Secret-authenticated (`X-Worker-Secret`) durable worker: `process-pending-outbox` (via `claim_outbox_tasks` leases & dependency ordering), `process-outbox-task`, `reconcile-holds`, `sync-calendar-busy`. |
| [admin/index.ts](file:///c:/Users/Kathik/Desktop/JJ/supabase/functions/admin/index.ts) | Full admin API with server-side JWT + `ADMIN_USER_IDS` allowlist, centralized duration pricing (**F-1** blocked on per-type `PATCH`), disabled agreements (`403`), DB-backed OAuth CSRF + PKCE (`S256`) + graceful `302` callback errors, appointments, availability CRUD (`start_time < end_time` validated), blogs/education CMS (HTML-stripped, pin/unpin), Google Reviews visibility, outbox retries, and signed private intake document URLs. |
| [receipt-pdf/index.ts](file:///c:/Users/Kathik/Desktop/JJ/supabase/functions/receipt-pdf/index.ts) | Token-gated A4 portrait PDF receipt generation via `pdf-lib@1.17.1` (only after verified payment). |
| [20261222_0009_pg_cron_schedule.sql](file:///c:/Users/Kathik/Desktop/JJ/supabase/sql/20261222_0009_pg_cron_schedule.sql) | `pg_cron` + `pg_net` schedules: outbox sweep (`* * * * *`), hold reconciliation (`*/5 * * * *`), calendar FreeBusy sync (`*/15 * * * *`). Placeholders `<PROJECT_REF>` and `app.worker_secret` preserved for Phase 4E. |

Supporting shared modules under `supabase/functions/_shared/`: `auth.ts`, `cors.ts`, `crypto.ts`, `db.ts`, `email.ts`, `google-calendar.ts`, `stripe.ts`.

---

## 2. Bugs Found & Fixed During Live E2E Testing

1. **Missing `NOT NULL` timestamps without SQL defaults** (caught live against local Postgres 15):
   - `stripe-webhook/index.ts`: Added `processed_at_utc` on `webhook_events.insert(...)`, `created_at` on `payment_incidents`, `intake_tokens`, and `audit_logs`, and `created_at` + `updated_at` on `outbox_tasks`.
   - `admin/index.ts`: Added `created_at` on all `audit_logs` and `intake_tokens` inserts, and `created_at` + `updated_at` on `outbox_tasks` inserts (reschedule/refund calendar jobs).
2. **Availability rule time-range validation**:
   - Added `start_time < end_time` check returning `400 VALIDATION_ERROR` on `POST /availability/rules` and `PATCH /availability/rules/:id` in `admin/index.ts`.
3. **Exact Google OAuth env var name documented**:
   - `_shared/google-calendar.ts` reads `GOOGLE_OAUTH_REDIRECT_URI` (not `GOOGLE_REDIRECT_URI`).

---

## 3. Live Verification Results

### A. Static Checks & Regressions
| Check | Result |
| --- | --- |
| `deno check --config deno.json` (all 12 TS files) | **PASS** (`exit 0`) |
| `pytest -q` (FastAPI backend regression suite) | **PASS** (`14 passed in 15.27s`, `exit 0`) |
| `npm run build` (`tsc && vite build`) | **PASS** (`built in 36.36s`, `exit 0`) |
| Local Postgres extensions | `btree_gist`, `pg_cron`, `pg_net` all installed |
| Local synthetic cleanup | `CLEANUP_COMPLETE` (zero synthetic rows left behind) |

### B. Live Supabase Edge Runtime E2E Suite (`34 / 34 PASS`)
Ran directly against `supabase functions serve --no-verify-jwt` on local Docker Supabase (`127.0.0.1:54321` / `54322`):

- **Admin Auth & RBAC:** Missing JWT `401`, valid non-admin JWT `403`, valid admin JWT `200`, disabled `/agreements` `403`.
- **Centralized Pricing & F-1:** `GET /pricing`, `PATCH /pricing/30` updates all 30-minute rows centrally, `PATCH /consultation-types/:id` with `price_aud_cents: 1` leaves DB price unchanged.
- **Availability Rules:** Invalid `17:00–09:00` rejected `400`; `POST` / `PATCH` / `DELETE` succeed.
- **Blogs & Reviews:** `<script>` stripped on create; `pin`, `unpin`, `delete`, and review visibility toggle (`is_visible: false`) all pass.
- **Google OAuth:** `GET /integrations/google-calendar/connect` generates PKCE `S256` URL and stores DB-backed state; `callback?error=access_denied` redirects `302` with error query param.
- **Stripe Webhook & Security:**
  - Invalid signature → `400`.
  - **F-4** amount mismatch → `mismatch: true` and `payment_incidents` row logged (`inc_cnt=1`).
  - `payment_intent.succeeded` → booking `CONFIRMED`, payment `SUCCEEDED`, 2 ordered outbox tasks (`CREATE_GOOGLE_CALENDAR_EVENT`, `SEND_BOOKING_CONFIRMATION_EMAILS`).
  - Duplicate event ID → `duplicate: true`.
  - `payment_intent.payment_failed` → keeps `booking_status = HELD`, `payment_status = FAILED`.
  - **F-5** `charge.refunded` → `PARTIALLY_REFUNDED` then `REFUNDED`.
- **Receipt PDF Content Verification:**
  - Unpaid booking → `403`; wrong token → `404`.
  - Paid booking → `200 application/pdf` (`1,812 B`, starts with `%PDF-`).
  - **Extracted text verified:** booking reference, `Synthetic E2E Client`, `Initial Consultation (30 Minutes)`, and `AUD $100.00` all present (`missing=[]`).
- **Worker & Outbox Durability:**
  - Missing `X-Worker-Secret` → `401`.
  - Dependency ordering: `CREATE_GOOGLE_CALENDAR_EVENT` ran first, failed cleanly (`Google Calendar is not connected.`), and `SEND_BOOKING_CONFIRMATION_EMAILS` remained untouched (`attempts=0`).
  - `reconcile-holds`: expired `HELD` booking transitioned to `EXPIRED` / `CANCELLED`.
  - `sync-calendar-busy`: skipped cleanly when Calendar is disconnected.

### C. Previously Verified (Phase 4A & 4B on Same Branch)
- Concurrent booking hold race condition (`create_booking_hold_tx`): `['WINNER', 'BLOCKED_23P01']`.
- GoTrue + Mailpit Auth E2E (`test_local_mailpit_auth.py`): signup disabled `422`, invite → set password, reused invite `303`, login, refresh rotation, recovery → change password, logout revocation `400`, non-admin DB/RPC `403`.
- Direct anonymous RPC invocation blocked (`401`/`404`).

---

## 4. Free-Tier Resource Estimates

| Resource | Supabase Free Limit | Estimated JJ Nutrition Usage (Early Clinic) | Margin |
| --- | --- | --- | --- |
| Edge Function invocations | 500,000 / month | ~48,000–60,000 / month (`pg_cron` 1/min + 5/min + 15/min + booking/admin traffic) | ~88–90% headroom |
| Edge CPU / wall-clock | 2 s CPU / 150 s wall (standard) | `pdf-lib`: ~141 ms; API/webhook/worker: ~20–120 ms | Well within limits |
| Postgres size | 500 MB | < 15 MB initially | Ample |
| Inactivity pause | Pauses after 7 days idle | Prevented automatically by `pg_cron` running every minute | Active |

---

## 5. Production Compliance & External Blockers (Before Phase 4E)

1. **Google OAuth consent screen publishing:** Must move from *Testing* (7-day refresh token expiry) to *Production* (or Workspace Internal) so Selvi does not lose Calendar sync weekly.
2. **Domain DNS for Resend:** Sender `onboarding@resend.dev` cannot deliver to arbitrary patient emails in production; verify client domain DNS (SPF/DKIM) in Resend.
3. **Australian Privacy Act / sensitive health data:** Confirm client-approved privacy policy covers offshore processing (Cloudflare edge, Stripe, Resend, Google Calendar) alongside Sydney-hosted Supabase Postgres/Storage.
4. **Stripe live account & webhook:** Client must activate live AUD Stripe keys and configure webhook events (`payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.canceled`, `charge.refunded`).
5. **No payment card constraint:** Verify Cloudflare Pages Free + Supabase Free account limits remain acceptable with commercial use terms; monitor monthly invocation counts once `pg_cron` runs 24/7.
6. **Frontend routing (Phase 4E):** Map `/api/v1/*` and webhook/receipt/admin endpoints to the 5 Edge Functions via Cloudflare Pages `_redirects`/Functions proxy or per-function base URLs in `src/lib/apiClient.ts`.

---

## 6. Exact Phase 4E Checklist (Not Executed Yet)

1. Set Edge Function secrets on production project `ankrvimgawrooldkwhad`:
   - `ADMIN_USER_IDS`, `APP_ENCRYPTION_KEY`, `FRONTEND_BASE_URL`, `ALLOWED_ORIGINS`
   - `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`
   - `RESEND_API_KEY`, `EMAIL_PROVIDER=resend`, `EMAIL_FROM`
   - `WORKER_SECRET`
2. Apply `supabase/sql/20261222_0008_edge_rpc_and_oauth_states.sql` and `20261222_0009_pg_cron_schedule.sql` (substituting `<PROJECT_REF>` and setting `app.worker_secret`).
3. Deploy the 5 Edge Functions (`api`, `admin`, `stripe-webhook`, `worker`, `receipt-pdf`) and deploy frontend to Cloudflare Pages.
4. Connect Selvi's Google Calendar via Admin panel, configure weekly availability, and flip `public_booking_enabled = true` only after client sign-off.
