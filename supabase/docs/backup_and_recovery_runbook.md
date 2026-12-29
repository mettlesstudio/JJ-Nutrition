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
| `20261223_0011_api_rate_limits.sql` | Standalone SQL (`supabase/sql/`) | **Applied & verified** | `api_rate_limits` table + atomic `check_rate_limit` RPC (`SECURITY INVOKER`) |
| `20261222_0009_pg_cron_schedule.sql` | Standalone SQL (`supabase/sql/`) | **Deferred (NOT applied)** | Vault-backed `pg_cron` + `pg_net` schedules (activate only after backup & live worker email test pass) |

> **Important:** `supabase_migrations.schema_migrations` does not exist on this database. Do **not** run a blanket `supabase db push` or modify `alembic_version` to falsely mark standalone SQL files as Alembic revisions.

---

## 2. Database & Storage Backup Procedure

Supabase Free does **not** include automated PITR or daily downloadable backups. Current production size is **~13 MB** (DB) and **0 objects** in Storage (`blog-covers`, `patient-intake-documents`).

### Approved Client-Controlled Storage Requirement
Before exporting sensitive or encrypted data, the client must designate:
1. An **approved client-controlled encrypted destination** (e.g., client-owned Bitwarden/1Password attachment vault, encrypted external drive, or client-owned private cloud bucket with MFA).
2. An **asymmetric encryption key pair** (e.g., `age` public key held for backup encryption; private key stored **exclusively** in the client's password manager / offline escrow).
3. **Escrow of `APP_ENCRYPTION_KEY`** alongside the backup key in the client's password manager. Without `APP_ENCRYPTION_KEY`, encrypted Google OAuth refresh tokens (`v2:` AES-GCM) inside a restored database cannot be decrypted (requiring a fresh Google Calendar OAuth reconnect).

### Recommended Backup Workflow (Run on a Client-Authorised Workstation)
```bash
# 1. Create custom-format PostgreSQL dump (schema + data)
pg_dump --format=custom --no-owner --no-privileges "$PROD_DATABASE_URL" -f "jjn-prod-$(date +%Y-%m-%d).dump"

# 2. Encrypt immediately with the client's public key
age -r "$CLIENT_BACKUP_PUBLIC_KEY" -o "jjn-prod-$(date +%Y-%m-%d).dump.age" "jjn-prod-$(date +%Y-%m-%d).dump"

# 3. Record SHA-256 checksum and remove plaintext immediately
sha256sum "jjn-prod-$(date +%Y-%m-%d).dump.age" > "jjn-prod-$(date +%Y-%m-%d).dump.age.sha256"
rm -f "jjn-prod-$(date +%Y-%m-%d).dump"
```
- **Storage backup (`patient-intake-documents` private bucket + `blog-covers` public bucket):** Export object manifests and encrypt downloaded archives using the same `age` key before uploading to client-controlled storage. Never store real patient records or unencrypted dumps on developer machines or inside Git.

---

## 3. Retention & Isolated Restore Drill
- **Retention:** Weekly encrypted backups retained for 90 days; monthly snapshots retained per Australian health-record obligations (generally 7 years for adult records).
- **Restore drill (isolated environment ONLY — never production or `eaxulsmbqyiglxjfelot`):**
  1. Spin up an isolated temporary local Postgres container (with no production network credentials).
  2. Decrypt the `.dump.age` archive in memory / temp dir using the client's private key.
  3. Restore with `pg_restore --no-owner --no-privileges -d "$ISOLATED_DB_URL"`.
  4. Verify all 23 `public` tables, row counts, RLS enabled status, RPCs, and storage metadata.
  5. Destroy the temporary container and securely delete decrypted temp files.

---

## 4. Production Rollback Procedure
- **Frontend (Cloudflare Workers):** Roll back via Cloudflare Dashboard → Workers → `jj-nutrition` → Deployments → *Rollback* to the prior deployment version.
- **Backend (Supabase Edge Functions):** Redeploy any single function from the previous known-good Git commit on `deployment/supabase-edge`:
  ```powershell
  npx supabase functions deploy <fn-name> --remote=ankrvimgawrooldkwhad --use-api --yes
  ```
- **Cron (`0009`):** Immediately disable all scheduled jobs without dropping data:
  ```sql
  SELECT cron.unschedule(jobname)
  FROM cron.job
  WHERE jobname IN ('jj-process-outbox', 'jj-reconcile-holds', 'jj-sync-calendar-busy');
  ```
- **Database:** Verify schema/data compatibility before rolling back application code. Additive migrations (`0008`, `0010`, `0011`) do not by themselves guarantee rollback safety if newer code writes enum/status values or relies on new constraints.

---

## 5. Free-Tier Limits & Inactivity Notice
| Service | Free Limit | Notes / Risk |
| --- | --- | --- |
| Supabase Postgres | 500 MB DB, 1 GB Storage, 7-day inactivity pause | Currently **13 MB**. **Cron does NOT guarantee exemption from Supabase Free-tier inactivity pausing** — monitor externally and restore from Dashboard if ever paused. |
| Supabase Edge Functions | 500,000 invocations / month | Cron (`1/min` + `5/min` + `15/min`) ≈ **54,720/month** (~10.9%, leaving ~89% headroom). |
| Cloudflare Workers Static Assets | Unlimited static asset requests | Zero Worker script invocations (pure static SPA). |
| Resend Free | 100 emails/day, 3,000/month | Sufficient for low-volume private clinical practice; monitor quota alerts. |

---

## 6. Vault-Backed `WORKER_SECRET` Provisioning for Cron (`0009`)
`WORKER_SECRET` is used **exclusively** by `worker` (`supabase/functions/_shared/auth.ts` → `requireWorkerAuth`). Frontend, `api`, `admin`, `stripe-webhook`, `receipt-pdf`, Google OAuth, and Stripe do **not** read `WORKER_SECRET`.

1. Generate a high-entropy random secret (≥ 32 bytes base64url) on a trusted workstation and store it in the client's password manager.
2. Update the Supabase Edge Function secret (never print or commit it):
   ```powershell
   npx supabase secrets set --remote=ankrvimgawrooldkwhad WORKER_SECRET="<HIGH_ENTROPY_SECRET>" --yes
   ```
3. Store the **exact same value** in Supabase Vault (Dashboard → Integrations → Vault, or SQL Editor):
   ```sql
   SELECT vault.create_secret('<HIGH_ENTROPY_SECRET>', 'worker_secret', 'Shared secret for pg_cron -> worker Edge Function');
   ```
   *(If updating an existing secret, use `vault.update_secret(...)` instead of `ALTER DATABASE ... SET` GUCs.)*
4. **Only after** the backup drill and live worker Resend email test pass, execute [20261222_0009_pg_cron_schedule.sql](file:///c:/Users/Kathik/Desktop/JJ/supabase/sql/20261222_0009_pg_cron_schedule.sql).
5. Verify scheduled executions return HTTP `200` (not just job existence):
   ```sql
   SELECT id, status_code, error_msg, created
   FROM net._http_response
   ORDER BY created DESC
   LIMIT 20;
   ```
