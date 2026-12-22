-- =============================================================================
-- Phase 4A: Edge Functions Supporting Tables & Atomic PostgreSQL RPCs
-- Do NOT execute against production until approved.
-- =============================================================================

-- 1. DB-backed Google OAuth CSRF state + PKCE code_verifier (replaces in-memory dict)
CREATE TABLE IF NOT EXISTS public.oauth_states (
  state_hash text PRIMARY KEY,
  code_verifier text,
  expires_at_utc timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.oauth_states ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.oauth_states FROM anon, authenticated;

-- 2. Durable outbox leases, stale-task recovery, and dependency ordering
ALTER TABLE public.outbox_tasks
  ADD COLUMN IF NOT EXISTS locked_until_utc timestamptz;

CREATE INDEX IF NOT EXISTS ix_outbox_tasks_lease
  ON public.outbox_tasks (status, locked_until_utc, run_after_utc);

-- Atomic outbox task claiming using FOR UPDATE SKIP LOCKED with:
--  - stale PROCESSING lease recovery (locked_until_utc <= now())
--  - dependency ordering: SEND_BOOKING_CONFIRMATION_EMAILS waits until any
--    CREATE_GOOGLE_CALENDAR_EVENT for the same booking_id has finished
--  - retry limit guard (attempts < max_attempts)
CREATE OR REPLACE FUNCTION public.claim_outbox_tasks(
  p_limit integer DEFAULT 10,
  p_lease_seconds integer DEFAULT 120
)
RETURNS SETOF public.outbox_tasks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH picked AS (
    SELECT t.id
    FROM public.outbox_tasks t
    WHERE (
      (t.status = 'PENDING' AND t.run_after_utc <= now())
      OR (t.status = 'PROCESSING' AND t.locked_until_utc IS NOT NULL AND t.locked_until_utc <= now())
    )
    AND t.attempts < t.max_attempts
    AND NOT (
      t.task_type = 'SEND_BOOKING_CONFIRMATION_EMAILS'
      AND EXISTS (
        SELECT 1
        FROM public.outbox_tasks dep
        WHERE dep.task_type = 'CREATE_GOOGLE_CALENDAR_EVENT'
          AND (dep.payload_json->>'booking_id') = (t.payload_json->>'booking_id')
          AND dep.status IN ('PENDING', 'PROCESSING')
      )
    )
    ORDER BY
      CASE WHEN t.task_type = 'CREATE_GOOGLE_CALENDAR_EVENT' THEN 0 ELSE 1 END,
      t.created_at ASC
    LIMIT GREATEST(1, LEAST(p_limit, 50))
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.outbox_tasks u
  SET status = 'PROCESSING',
      attempts = u.attempts + 1,
      locked_until_utc = now() + make_interval(secs => GREATEST(30, LEAST(p_lease_seconds, 600))),
      updated_at = now()
  FROM picked
  WHERE u.id = picked.id
  RETURNING u.*;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_outbox_tasks(integer, integer) FROM anon, authenticated, PUBLIC;

-- 3. Atomic booking hold RPC (preserves server-side pricing, consent check, and GiST exclusion)
CREATE OR REPLACE FUNCTION public.create_booking_hold_tx(
  p_booking_id text,
  p_booking_reference text,
  p_client_id text,
  p_consultation_type_id text,
  p_agreement_version_id text,
  p_start_utc timestamptz,
  p_end_utc timestamptz,
  p_reserved_until_utc timestamptz,
  p_hold_expires_at_utc timestamptz,
  p_local_timezone text,
  p_buffer_minutes integer,
  p_preferred_method text,
  p_clinical_focus_slug text,
  p_clinical_focus_title text,
  p_management_token_hash text,
  p_client_full_name text,
  p_client_dob date,
  p_client_address text,
  p_client_country text,
  p_client_country_code text,
  p_client_email text,
  p_client_phone text,
  p_typed_legal_name text,
  p_electronic_signature text,
  p_acknowledgements_json jsonb
)
RETURNS TABLE (
  booking_id text,
  booking_reference text,
  price_snapshot_cents integer,
  currency_snapshot text,
  duration_minutes integer,
  consultation_name text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ct public.consultation_types%ROWTYPE;
  v_agr public.agreement_versions%ROWTYPE;
BEGIN
  SELECT * INTO v_ct
  FROM public.consultation_types
  WHERE id = p_consultation_type_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_TYPE: Selected consultation type is not available.';
  END IF;

  SELECT * INTO v_agr
  FROM public.agreement_versions
  WHERE id = p_agreement_version_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'AGREEMENT_VERSION_MISMATCH: Active agreement version has changed.';
  END IF;

  INSERT INTO public.clients (
    id, full_legal_name, date_of_birth, residential_address,
    country, country_code, email, phone, created_at, updated_at
  ) VALUES (
    p_client_id, p_client_full_name, p_client_dob, p_client_address,
    p_client_country, UPPER(p_client_country_code), LOWER(TRIM(p_client_email)), p_client_phone, now(), now()
  );

  INSERT INTO public.bookings (
    id, booking_reference, management_token_hash, consultation_type_id, client_id,
    clinical_focus_slug, clinical_focus_title, consultation_name_snapshot,
    duration_minutes, buffer_minutes, start_utc, end_utc, reserved_until_utc,
    hold_expires_at_utc, local_timezone, booking_status, payment_status, meeting_status,
    price_snapshot_cents, currency_snapshot, agreement_version_snapshot, preferred_method,
    created_at, updated_at
  ) VALUES (
    p_booking_id, p_booking_reference, p_management_token_hash, v_ct.id, p_client_id,
    p_clinical_focus_slug, p_clinical_focus_title, v_ct.display_name,
    v_ct.duration_minutes, p_buffer_minutes, p_start_utc, p_end_utc, p_reserved_until_utc,
    p_hold_expires_at_utc, p_local_timezone, 'HELD', 'CREATED', 'NOT_REQUESTED',
    v_ct.price_aud_cents, v_ct.currency, v_agr.version, p_preferred_method,
    now(), now()
  );

  INSERT INTO public.agreement_acceptances (
    id, booking_id, agreement_version_id, agreement_version_snapshot,
    sections_snapshot_json, typed_legal_name, electronic_signature,
    acknowledgements_json, accepted_at_utc
  ) VALUES (
    gen_random_uuid()::text, p_booking_id, v_agr.id, v_agr.version,
    v_agr.sections_json, p_typed_legal_name, p_electronic_signature,
    p_acknowledgements_json, now()
  );

  RETURN QUERY SELECT
    p_booking_id, p_booking_reference, v_ct.price_aud_cents,
    v_ct.currency::text, v_ct.duration_minutes, v_ct.display_name::text;
END;
$$;

REVOKE ALL ON FUNCTION public.create_booking_hold_tx(
  text, text, text, text, text, timestamptz, timestamptz, timestamptz, timestamptz,
  text, integer, text, text, text, text, text, date, text, text, text, text, text,
  text, text, jsonb
) FROM anon, authenticated, PUBLIC;
