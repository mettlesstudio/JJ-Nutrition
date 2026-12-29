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
| `20261222_0009_pg_cron_schedule.sql` | Standalone SQL (`supabase/sql/`) | **Deferred (NOT applied)** | Vault-backed `pg_cron` + `pg_net` schedules (activate only after backup & live worker email test pass and explicit approval is given) |

> **Important:** `supabase_migrations.schema_migrations` does not exist on this database. Do **not** run a blanket `supabase db push` or modify `alembic_version` to falsely mark standalone SQL files as Alembic revisions.

---

## 2. Approved Encrypted Backup Destination & Key Setup

Supabase Free does **not** include automated PITR or daily downloadable backups. Current production size is **~13 MB** (DB) and **0 objects** in Storage (`blog-covers`, `patient-intake-documents`).

### Proposed Destination (Subject to Owner Approval)
- **Destination:** A client-controlled, access-restricted **Google Workspace Drive** folder (e.g., `JJ Nutrition — Encrypted Backups`, restricted exclusively to the owner account with 2FA enabled; no link sharing, no public access).
- **Encryption:** Asymmetric `age` encryption.
  - **Public key (`age1...`):** Used on the workstation to encrypt backups. Safe to keep in local backup instructions.
  - **Private key (`AGE-SECRET-KEY-...`):** Generated and held **exclusively** by the client (e.g., client password manager / offline recovery copy). **Never** share, commit, paste in chat, or store alongside the backups in the same Drive folder.

### `APP_ENCRYPTION_KEY` Recovery Limitation
### `APP_ENCRYPTION_KEY` Recovery Limitation (Audited)
- **Codebase audit result:** `APP_ENCRYPTION_KEY` is used **exclusively** in `supabase/functions/_shared/crypto.ts` (`encryptSecretAesGcm` / `decryptSecretAesGcm`) and called **only** by `supabase/functions/_shared/google-calendar.ts` to encrypt/decrypt `practitioner_settings.google_refresh_token_encrypted` (and legacy FastAPI `backend/app/models/practice.py` for the same column). It does **not** encrypt intake responses, patient records, payments, agreements, or emails.
- Existing production `APP_ENCRYPTION_KEY` is write-only in Supabase Edge Function secrets and is **not** rotated or extracted during this phase.
- **Disaster Recovery Limitation (for client approval):** If a full restore occurs into a new Supabase project and the original `APP_ENCRYPTION_KEY` is unavailable from escrow, previously encrypted Google OAuth refresh tokens (`v2:` AES-GCM) inside `practitioner_settings` cannot be decrypted. Recovery requires the practitioner to click **Connect Google Calendar** once inside `/admin` → **Calendar & Outbox** to re-authorize OAuth and store a freshly encrypted token.
- **Disaster Recovery Limitation (accepted subject to client approval):** If a full restore occurs into a new Supabase project and the original `APP_ENCRYPTION_KEY` is unavailable from escrow, previously encrypted Google OAuth refresh tokens (`v2:` AES-GCM) inside `practitioner_settings` cannot be decrypted. Recovery requires the practitioner to click **Connect Google Calendar** once inside `/admin` → **Calendar & Outbox** to re-authorize OAuth and store a freshly encrypted token.

---

## 3. Plaintext-Free Encrypted Backup Procedure
## 3. Plaintext-Free Binary-Safe Encrypted Backup Procedure

> **Why `--no-privileges` MUST NOT be used:** Skipping privileges strips `GRANT`/`REVOKE` statements, which are essential to preserve `service_role`-only access, `anon`/`authenticated` lockouts, and RPC `EXECUTE` permissions. Always **preserve privileges** in backups.
>
> **Why Windows PowerShell 5.1 piping MUST NOT be used:** PowerShell 5.1 alters binary streams (encoding/CRLF). Always use **PowerShell 7.4+ (`pwsh`)**, **bash**, or **Python raw binary OS pipes (`subprocess.Popen`)**, and verify **both** `pg_dump` and `age` exit codes independently so an encrypted incomplete dump is never accepted as valid.

Stream `pg_dump` directly into `age` so **no plaintext dump file is ever written to disk**:

```bash
# Public schema + data + grants/ACLs + RLS + policies + RPCs
pg_dump \
  --format=custom \
  --no-owner \
  --schema=public \
  --dbname="$PROD_DATABASE_URL" \
| age -r "$CLIENT_BACKUP_PUBLIC_KEY" \
  -o "jjn-prod-public-$(date -u +%Y-%m-%dT%H%M%SZ).dump.age"

# Storage metadata (buckets + objects tables) and auth user UUID references
# (NOTE: Supabase auth.users passwords/MFA secrets remain managed by Supabase Auth;
#  restoring to a new project requires re-inviting admin users or using Supabase's
#  auth export, and updating ADMIN_USER_IDS if UUIDs change.)
pg_dump \
  --format=custom \
  --no-owner \
  --schema=storage \
  --table=storage.buckets \
  --table=storage.objects \
  --dbname="$PROD_DATABASE_URL" \
| age -r "$CLIENT_BACKUP_PUBLIC_KEY" \
  -o "jjn-prod-storage-meta-$(date -u +%Y-%m-%dT%H%M%SZ).dump.age"

# Verify SHA-256 checksums before uploading to the approved Google Workspace Drive folder
sha256sum jjn-prod-*.dump.age > "jjn-prod-$(date -u +%Y-%m-%d).sha256"
```

- **Storage binary objects:** Export `blog-covers` and `patient-intake-documents` objects through a `service_role` script piped directly into `age` before uploading (currently `0` objects exist in both buckets).
- **Never** upload plaintext `.dump`, `.sql`, or unencrypted patient documents to Drive, Git, chat, or developer machines.

---

## 4. Retention, Verified Restore Environment & Isolated Restore Drill
- **Verified restoration environment (PASS — 2026-12-29):** Native **PostgreSQL `17.12`** (exact match for production Supabase `ankrvimgawrooldkwhad` `PostgreSQL 17.12`, which includes the Nov 12, 2026 `pg_attver` composite-type security fix). Preserved zero-secret ops scripts live in `supabase/docs/ops/`:
  - `run_encrypted_backup.py` — binary-safe plaintext-free `pg_dump | age` exporter
  - `bootstrap_supabase_roles.sql` — minimal roles, schemas, `btree_gist`, and `storage` enum/trigger stubs
  - `verify_native_pg_restore.py` — isolated loopback-only native PostgreSQL `17.12` restore verifier
- **Verified baseline backup evidence (2026-12-29, uploaded to restricted Google Workspace Drive folder `JJ Nutrition — Encrypted Backups`):**
  - `jjn-prod-public-2026-12-29T034848Z.dump.age` (`109,590` bytes, `sha256=f31e474371221e5eecef428eb435db886fc31e6f640d73dc42644e605f6cb9f7`)
  - `jjn-prod-storage-meta-2026-12-29T034848Z.dump.age` (`21,260` bytes, `sha256=1d5a817d83886aa70f6d8e3bd0bea65bd34ef1a65751bb5abe9e3333ae402fad`)
  - Restore check: `23` `public` tables, `23` RLS-enabled tables, `161` `service_role` grants, `0` `anon`/`authenticated` grants, `3/3` RPCs, `2` storage buckets (`blog-covers:true`, `patient-intake-documents:false`), `0` objects, `age rc=0`, `pg_restore rc=0`.
- **Retention schedule:** Must be confirmed by the client / legal advisor under applicable Australian privacy and health-record obligations. Do **not** assume a fixed statutory retention period without client verification.
- **Isolated restore drill (NEVER against production or `eaxulsmbqyiglxjfelot`):**
  1. Launch an isolated, temporary local Postgres container with no production network access.
  2. Decrypt the `.dump.age` archive directly into `pg_restore` via pipe (avoid plaintext temp files):
     ```bash
     age -d -i "$CLIENT_BACKUP_PRIVATE_KEY_FILE" "jjn-prod-public-*.dump.age" \
       | pg_restore --no-owner --dbname="$ISOLATED_DB_URL"
     ```
  3. Verify:
     - All `23` `public` tables exist with matching row counts.
     - RLS is enabled on all protected tables.
     - `service_role` grants and `anon`/`authenticated` lockouts are intact.
     - RPCs (`check_rate_limit`, `claim_outbox_tasks`, `create_booking_hold_tx`) exist with expected `EXECUTE` grants.
  4. Verify `storage.buckets` and `storage.objects` metadata restore cleanly in the isolated container.
  5. Destroy the temporary container immediately after verification.
  5. Destroy the temporary container **and its associated volumes** (`docker rm -fv <container>`) immediately after verification.
  6. **Client-side decryption check (no private key sharing):** If the private key stays strictly on the client's machine, the client runs `age -d -i "$HOME\jjn-backup-key.txt" jjn-prod-public-*.dump.age | pg_restore --list` locally to verify decryption & archive integrity without ever sending the private key.

---

## 5. Production Rollback Procedure
- **Frontend (Cloudflare Workers):** Roll back via Cloudflare Dashboard → Workers → `jj-nutrition` → Deployments → *Rollback* to the prior compatible deployment version.
- **Backend (Supabase Edge Functions):** Redeploy any single function from the previous compatible Git commit on `deployment/supabase-edge`:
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

## 6. Free-Tier Limits & Inactivity Notice
| Service | Free Limit | Notes / Risk |
| --- | --- | --- |
| Supabase Postgres | 500 MB DB, 1 GB Storage, 7-day inactivity pause | Currently **13 MB**. **Cron does NOT guarantee exemption from Supabase Free-tier inactivity pausing** — monitor externally and restore from Dashboard if ever paused. |
| Supabase Edge Functions | 500,000 invocations / month | Cron (`1/min` + `5/min` + `15/min`) ≈ **54,720/month** (~10.9%, leaving ~89% headroom). |
| Cloudflare Workers Static Assets | Unlimited static asset requests | Zero Worker script invocations (pure static SPA). |
| Resend Free | 100 emails/day, 3,000/month | Sufficient for low-volume private clinical practice; monitor quota alerts. |

### If Supabase Ever Pauses the Project
1. Log in to the Supabase Dashboard → select **`ankrvimgawrooldkwhad`**.
2. Click **Restore project** and wait 1–3 minutes until status shows `ACTIVE_HEALTHY`.
3. Re-verify:
   - `cron.job` shows all 3 jobs active and `net._http_response` returns HTTP `200`.
   - All 5 Edge Functions (`api`, `admin`, `stripe-webhook`, `worker`, `receipt-pdf`) are `ACTIVE`.
   - `/admin` → **Calendar & Outbox** → click **Sync Now** to refresh FreeBusy cache.
   - Public `/book` behaves according to `public_booking_enabled`.

---

## 7. Vault-Backed `WORKER_SECRET` Provisioning for Cron (`0009`)
`WORKER_SECRET` is used **exclusively** by `worker` (`supabase/functions/_shared/auth.ts` → `requireWorkerAuth`). Frontend, `api`, `admin`, `stripe-webhook`, `receipt-pdf`, Google OAuth, and Stripe do **not** read `WORKER_SECRET`.

1. Generate a high-entropy random secret (≥ 32 bytes base64url) on a trusted workstation and store it in the client's password manager.
2. Provision it into Supabase Edge secrets (`WORKER_SECRET`) and Supabase Vault (`worker_secret`) without echoing it in chat, logs, Git, or SQL query history.
3. **Only after** backup verification and live worker Resend email delivery pass and explicit approval is granted, execute [20261222_0009_pg_cron_schedule.sql](file:///c:/Users/Kathik/Desktop/JJ/supabase/sql/20261222_0009_pg_cron_schedule.sql).
4. Verify scheduled executions return HTTP `200` (not merely job existence):
   ```sql
   SELECT id, status_code, error_msg, created
   FROM net._http_response
   ORDER BY created DESC
   LIMIT 20;
   ```
