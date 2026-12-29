-- =============================================================================
-- Phase 4E: Supabase Cron (pg_cron + pg_net) Durable Outbox & Sync Schedule
-- VAULT-BACKED HARDENED VERSION — DO NOT EXECUTE UNTIL:
--   1. Encrypted DB + Storage backup is completed & verified in client storage.
--   2. Live worker Resend email delivery test passes (EMAIL_PROVIDER=resend).
--   3. WORKER_SECRET is stored in Supabase Vault under name 'worker_secret'
--      matching the Edge Function secret WORKER_SECRET.
--   4. Explicit approval is given to activate Cron.
--
-- Security notes:
--   * Never hardcode WORKER_SECRET or store it in ALTER DATABASE ... SET GUCs.
--   * Reading from vault.decrypted_secrets keeps the secret out of cron.job
--     command text, Git, and application logs.
--   * Note: Regular Cron activity does NOT guarantee exemption from Supabase
--     Free-tier inactivity pausing. Monitor project status externally.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS supabase_vault;

-- Fail fast if required Vault secret is missing (prevents scheduling broken jobs)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets WHERE name = 'worker_secret'
  ) THEN
    RAISE EXCEPTION 'Missing required Vault secret: worker_secret. Insert it in Supabase Vault before running 0009.';
  END IF;
END $$;

-- Ensure anon/authenticated cannot read pg_net request/response queues
REVOKE ALL ON SCHEMA net FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SCHEMA cron FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SCHEMA vault FROM PUBLIC, anon, authenticated;

-- Idempotent cleanup if re-applying after rotation or timeout tuning
SELECT cron.unschedule(jobname)
FROM cron.job
WHERE jobname IN ('jj-process-outbox', 'jj-reconcile-holds', 'jj-sync-calendar-busy');

-- 1. Process pending / stale outbox tasks every 1 minute (~43,200 req/month)
SELECT cron.schedule(
  'jj-process-outbox',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := 'https://ankrvimgawrooldkwhad.supabase.co/functions/v1/worker/process-pending-outbox',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Worker-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'worker_secret' LIMIT 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);

-- 2. Reconcile expired HELD bookings every 5 minutes (~8,640 req/month)
SELECT cron.schedule(
  'jj-reconcile-holds',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://ankrvimgawrooldkwhad.supabase.co/functions/v1/worker/reconcile-holds',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Worker-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'worker_secret' LIMIT 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 15000
  );
  $$
);

-- 3. Sync Google Calendar FreeBusy every 15 minutes (~2,880 req/month)
--    Total estimated Edge invocations across all 3 jobs: ~54,720 / month (~10.9% of 500k Free tier)
SELECT cron.schedule(
  'jj-sync-calendar-busy',
  '*/15 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://ankrvimgawrooldkwhad.supabase.co/functions/v1/worker/sync-calendar-busy',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Worker-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'worker_secret' LIMIT 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);

-- =============================================================================
-- Verification queries (run manually after activation):
--   SELECT jobid, jobname, schedule, active FROM cron.job ORDER BY jobid;
--   SELECT id, status_code, error_msg, created FROM net._http_response ORDER BY created DESC LIMIT 20;
--
-- Rollback (disable all 3 scheduled jobs immediately):
--   SELECT cron.unschedule(jobname)
--   FROM cron.job
--   WHERE jobname IN ('jj-process-outbox', 'jj-reconcile-holds', 'jj-sync-calendar-busy');
-- =============================================================================
