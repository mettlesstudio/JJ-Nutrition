-- =============================================================================
-- Phase 4C: Supabase Cron (pg_cron + pg_net) Durable Outbox & Sync Schedule
-- Replace <PROJECT_REF> and <WORKER_SECRET> via Supabase Vault or SQL Editor
-- during Phase 4E deployment. Do NOT commit secrets.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- 1. Sweep pending/stale outbox tasks every 1 minute
SELECT cron.schedule(
  'jj-process-outbox',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/worker/process-pending-outbox',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Worker-Secret', current_setting('app.worker_secret', true)
    ),
    body := '{}'::jsonb
  );
  $$
);

-- 2. Reconcile expired HELD bookings every 5 minutes
SELECT cron.schedule(
  'jj-reconcile-holds',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/worker/reconcile-holds',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Worker-Secret', current_setting('app.worker_secret', true)
    ),
    body := '{}'::jsonb
  );
  $$
);

-- 3. Sync Google Calendar FreeBusy every 15 minutes
--    (Also guarantees regular Postgres activity to prevent 7-day Free-tier pause)
SELECT cron.schedule(
  'jj-sync-calendar-busy',
  '*/15 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/worker/sync-calendar-busy',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Worker-Secret', current_setting('app.worker_secret', true)
    ),
    body := '{}'::jsonb
  );
  $$
);
