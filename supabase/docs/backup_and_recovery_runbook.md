# JJ Nutrition — Production Backup, Recovery & Operations Runbook

**Production Supabase Project:** `ankrvimgawrooldkwhad` (`ap-southeast-2`, Sydney)  
**Production Website:** `https://www.jjnutrition.com.au`  
**Branch:** `deployment/supabase-edge`

---

## 1. Current Migration History

| Identifier | Tracking System | Status on `ankrvimgawrooldkwhad` | Purpose |
| --- | --- | --- | --- |
| `0001`–`20261221_0007` | `public.alembic_version` | **Applied** (`20261221_0007`) | Core schema (21 tables), RLS, storage buckets, seed config |
| `20261222_0008_edge_rpc_and_oauth_states.sql` | Standalone SQL (`supabase/sql/`) | **Applied & verified** | `oauth_states` (RLS on, 0 anon/auth grants), `outbox_tasks.locked_until_utc`, `claim_outbox_tasks`, `create_booking_hold_tx` |
| `20261223_0010_outbox_notification_idempotency.sql` | Standalone SQL (`supabase/sql/`) | **Applied & verified** | Partial unique index `ux_outbox_tasks_notification_key` (`json`-compatible) |
| `20261222_0009_pg_cron_schedule.sql` | Standalone SQL (`supabase/sql/`) | **Deferred (NOT applied)** | `pg_cron` + `pg_net` schedules (activate only after Stripe, Google OAuth, and Resend are live) |
| `20261223_0011_api_rate_limits.sql` | Standalone SQL (`supabase/sql/`) | **Prepared (NOT applied)** | `api_rate_limits` table + atomic `check_rate_limit` RPC |

> **Important:** `supabase_migrations.schema_migrations` does not exist on this database. Do **not** run a blanket `supabase db push` or modify `alembic_version` to falsely mark standalone SQL files as Alembic revisions.

---

## 2. Database & Storage Backup Procedure

Supabase Free does **not** include automated PITR or daily downloadable backups.

### Recommended Client-Controlled Backup Workflow
- **Database dump (schema + data, run only on a client-authorised workstation):**
  ```bash
  pg_dump --format=custom --no-owner --no-privileges "$PROD_DATABASE_URL" -f "jjn-prod-$(date +%Y-%m-%d).dump"
  ```
- **Encrypt immediately before storing:**
  ```bash
  age -r "$CLIENT_BACKUP_PUBLIC_KEY" -o "jjn-prod-$(date +%Y-%m-%d).dump.age" "jjn-prod-$(date +%Y-%m-%d).dump"
  rm -f "jjn-prod-$(date +%Y-%m-%d).dump"
  ```
- **Storage backup (`patient-intake-documents` private bucket + `blog-covers`):**
  Export object lists and encrypted archives to **client-controlled encrypted storage** (e.g., encrypted cloud vault / Bitwarden / client-owned offline encrypted drive). **Never** store real patient records or unencrypted backups on developer machines or inside Git.

---

## 3. Retention & Recovery Testing
- **Retention:** Weekly encrypted backups retained for 90 days; monthly snapshots retained per Australian health-record obligations (generally 7 years for adult records).
- **Quarterly restore test:** Restore an encrypted backup into an **isolated temporary local Postgres container**, verify table counts, RLS policies, and storage references, then wipe the local container.

---

## 4. Production Rollback Procedure
- **Frontend (Cloudflare Workers):** Roll back instantaneously via Cloudflare Dashboard → Workers → `jj-nutrition` → Deployments → *Rollback* to the prior deployment version.
- **Backend (Supabase Edge Functions):** Redeploy any single function from the previous known-good Git commit on `deployment/supabase-edge`:
  ```powershell
  npx supabase functions deploy <fn-name> --remote=ankrvimgawrooldkwhad --no-verify-jwt --yes
  ```
- **Database:** Migrations `0008`, `0010`, and `0011` are strictly additive (no destructive column drops or data rewrites), so rolling back application code remains schema-compatible.

---

## 5. Free-Tier Limits & Availability Risks
| Service | Free Limit | Risk / Mitigation |
| --- | --- | --- |
| Supabase Postgres | 500 MB DB, 1 GB Storage, 7-day inactivity pause | Once `0009` Cron runs, every-minute activity prevents inactivity pause. Monitor DB size quarterly. |
| Supabase Edge Functions | 500,000 invocations / month | Cron (`1/min` + `5/min` + `15/min`) uses ~55k/month (~89% headroom for patient traffic). |
| Cloudflare Workers Static Assets | Unlimited static asset requests | Zero Worker script invocations (pure static SPA). |
| Resend Free | 100 emails/day, 3,000/month | Sufficient for low-volume private clinical practice; monitor quota alerts. |

---

## 6. Worker Secret Handling for Future Cron Activation (`0009`)
Before applying [20261222_0009_pg_cron_schedule.sql](file:///c:/Users/Kathik/Desktop/JJ/supabase/sql/20261222_0009_pg_cron_schedule.sql):
1. Retrieve the high-entropy `WORKER_SECRET` from the client's password manager (it must match the Edge Function secret `WORKER_SECRET`).
2. Store it in Postgres via Supabase Dashboard SQL Editor (never commit to Git):
   ```sql
   ALTER DATABASE postgres SET app.worker_secret = '<EXACT_WORKER_SECRET>';
   ```
3. Replace `<PROJECT_REF>` with `ankrvimgawrooldkwhad` in `0009` and execute **only after** Stripe, Google OAuth, and `EMAIL_PROVIDER=resend` are verified.
4. Rotate both `WORKER_SECRET` (Edge secret) and `app.worker_secret` (DB setting) together whenever rotating credentials.
