-- =============================================================================
-- Migration 0011: Concurrency-Safe Backend Rate Limiting for Edge Functions
--
-- Why required:
--   The frontend calls Supabase Edge Functions directly, so a Cloudflare WAF
--   rule on www.jjnutrition.com.au cannot protect direct Edge Function calls.
--   In-memory counters reset across Edge isolates; this table + atomic RPC
--   enforces concurrency-safe, bounded, SHA-256-hashed rate limits across all
--   instances on the Supabase Free plan.
--
-- Privilege model:
--   SECURITY INVOKER (no elevated privileges needed because only service_role
--   is granted EXECUTE and service_role holds direct table privileges).
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  bucket_key text PRIMARY KEY,
  window_start timestamptz NOT NULL,
  request_count integer NOT NULL DEFAULT 1,
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_api_rate_limits_expires_at
  ON public.api_rate_limits (expires_at);

ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.api_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.api_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_bucket_key text,
  p_max_requests integer,
  p_window_seconds integer
)
RETURNS TABLE (
  allowed boolean,
  retry_after_seconds integer,
  current_count integer
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_now timestamptz := pg_catalog.now();
  v_window interval := pg_catalog.make_interval(secs => GREATEST(1, p_window_seconds));
  v_count integer;
  v_expires timestamptz;
BEGIN
  -- Bounded opportunistic cleanup of expired buckets (~5% of calls)
  IF pg_catalog.random() < 0.05 THEN
    DELETE FROM public.api_rate_limits
    WHERE bucket_key IN (
      SELECT rl.bucket_key
      FROM public.api_rate_limits rl
      WHERE rl.expires_at <= v_now
      LIMIT 200
    );
  END IF;

  INSERT INTO public.api_rate_limits AS rl (bucket_key, window_start, request_count, expires_at)
  VALUES (p_bucket_key, v_now, 1, v_now + v_window)
  ON CONFLICT (bucket_key) DO UPDATE SET
    request_count = CASE
      WHEN rl.expires_at <= v_now THEN 1
      ELSE rl.request_count + 1
    END,
    window_start = CASE
      WHEN rl.expires_at <= v_now THEN v_now
      ELSE rl.window_start
    END,
    expires_at = CASE
      WHEN rl.expires_at <= v_now THEN v_now + v_window
      ELSE rl.expires_at
    END
  RETURNING rl.request_count, rl.expires_at INTO v_count, v_expires;

  IF v_count <= GREATEST(1, p_max_requests) THEN
    RETURN QUERY SELECT true, 0, v_count;
  ELSE
    RETURN QUERY SELECT false, GREATEST(1, pg_catalog.ceil(EXTRACT(EPOCH FROM (v_expires - v_now)))::integer), v_count;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.check_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, integer, integer) TO service_role;
