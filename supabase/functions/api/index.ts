import { buildCorsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { getAdminDb } from '../_shared/db.ts';
import { generateSecureToken, sha256Hex } from '../_shared/crypto.ts';
import { enforceRateLimit, getRateLimitRule } from '../_shared/rate-limit.ts';

function normalizePath(url: URL): string {
  return url.pathname
    .replace(/^\/functions\/v1\/api/, '')
    .replace(/^\/api\/v1/, '')
    .replace(/^\/api/, '') || '/';
}

function xmlEscape(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getLocalParts(dt: Date, timeZone: string): {
  dateStr: string;
  timeStr: string;
  weekday: number;
  minutesSinceMidnight: number;
} {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    weekday: 'short',
  });
  const parts = Object.fromEntries(fmt.formatToParts(dt).map((p) => [p.type, p.value]));
  const hour = Number(parts.hour === '24' ? '0' : parts.hour);
  const minute = Number(parts.minute);
  const wdMap: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
  return {
    dateStr: `${parts.year}-${parts.month}-${parts.day}`,
    timeStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    weekday: wdMap[parts.weekday] ?? 0,
    minutesSinceMidnight: hour * 60 + minute,
  };
}

function parseHHMM(val: string): number {
  const [h, m] = val.split(':').map(Number);
  return h * 60 + m;
}

function localDateTimeToUtc(dateStr: string, minutes: number, timeZone: string): Date {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  // Approximate UTC then adjust by exact zone offset
  const approx = new Date(`${dateStr}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);
  const lp = getLocalParts(approx, timeZone);
  const [ay, am, ad] = dateStr.split('-').map(Number);
  const [ly, lm, ld] = lp.dateStr.split('-').map(Number);
  const dayDiff = Math.round(
    (Date.UTC(ay, am - 1, ad) - Date.UTC(ly, lm - 1, ld)) / 86400000
  );
  const minDiff = dayDiff * 1440 + (minutes - lp.minutesSinceMidnight);
  return new Date(approx.getTime() + minDiff * 60000);
}

function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && aEnd > bStart;
}

const ALLOWED_UPLOAD_EXT = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.heic', '.doc', '.docx']);
const ALLOWED_UPLOAD_MIME = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

async function createStripePaymentIntent(params: {
  amountCents: number;
  currency: string;
  idempotencyKey: string;
  metadata: Record<string, string>;
}): Promise<{ id: string; client_secret: string; status: string }> {
  const secret = Deno.env.get('STRIPE_SECRET_KEY') || '';
  if (!secret) throw { status: 503, code: 'BOOKING_DISABLED', message: 'Payment provider is not configured.' };
  if (params.currency.toUpperCase() !== 'AUD') {
    throw { status: 400, code: 'VALIDATION_ERROR', message: 'Only AUD currency is supported.' };
  }
  const body = new URLSearchParams({
    amount: String(params.amountCents),
    currency: 'aud',
    'automatic_payment_methods[enabled]': 'true',
  });
  for (const [k, v] of Object.entries(params.metadata)) {
    body.set(`metadata[${k}]`, v);
  }
  const resp = await fetch('https://api.stripe.com/v1/payment_intents', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Idempotency-Key': params.idempotencyKey,
    },
    body: body.toString(),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw { status: 502, code: 'PAYMENT_INIT_FAILED', message: data?.error?.message || 'Stripe error.' };
  }
  return { id: data.id, client_secret: data.client_secret, status: data.status };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req) });
  }

  const url = new URL(req.url);
  const path = normalizePath(url);
  const db = getAdminDb();

  try {
    if (req.method === 'GET' && path === '/health') {
      return jsonResponse(req, { status: 'ok', runtime: 'supabase-edge' });
    }

    if (req.method === 'GET' && path === '/public/config') {
      const [{ data: prac }, { data: agr }] = await Promise.all([
        db.from('practitioner_settings').select('*').eq('id', 1).maybeSingle(),
        db.from('agreement_versions').select('*').eq('is_active', true).maybeSingle(),
      ]);
      if (!prac) {
        return errorResponse(req, 503, 'BOOKING_DISABLED', 'Practitioner settings not initialised.');
      }
      const stripeConfigured = Boolean(
        Deno.env.get('STRIPE_SECRET_KEY') && Deno.env.get('STRIPE_WEBHOOK_SECRET')
      );
      const enabled = Boolean(
        prac.public_booking_enabled && prac.practice_timezone && agr && stripeConfigured
      );
      let disabledReason: string | null = null;
      if (!prac.practice_timezone) disabledReason = 'Online booking is disabled until the practice timezone is configured.';
      else if (!prac.public_booking_enabled) disabledReason = 'Online bookings are currently paused by the practitioner.';
      else if (!agr) disabledReason = 'Online booking is disabled until an active agreement version is published.';
      else if (!stripeConfigured) disabledReason = 'Online payment provider is awaiting configuration.';

      return jsonResponse(req, {
        public_booking_enabled: enabled,
        booking_disabled_reason: disabledReason,
        practice_timezone: prac.practice_timezone,
        practitioner_name: prac.practitioner_name,
        stripe_configured: stripeConfigured,
        stripe_publishable_key: Deno.env.get('STRIPE_PUBLISHABLE_KEY') || null,
        google_calendar_connected: Boolean(prac.google_calendar_connected),
        min_notice_hours: prac.min_notice_hours,
        max_horizon_days: prac.max_horizon_days,
        slot_interval_minutes: prac.slot_interval_minutes,
        default_buffer_minutes: prac.default_buffer_minutes,
        hold_duration_minutes: prac.hold_duration_minutes,
        business_email: prac.business_email,
        business_phone: prac.business_phone,
        whatsapp_number: prac.whatsapp_number,
        active_agreement: agr
          ? {
              id: agr.id,
              version: agr.version,
              title: agr.title,
              sections: agr.sections_json,
              acknowledgement_statements: agr.acknowledgement_statements_json,
              published_at_utc: agr.published_at_utc,
            }
          : null,
      });
    }

    if (req.method === 'GET' && path === '/consultation-types') {
      const { data, error } = await db
        .from('consultation_types')
        .select('id, slug, category, display_name, duration_minutes, price_aud_cents, currency, description, sort_order')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });
      if (error) throw error;
      return jsonResponse(req, data || []);
    }

    if (req.method === 'GET' && path === '/availability') {
      const rl = await enforceRateLimit(req, db, getRateLimitRule('availability'));
      if (rl) return rl;
      const typeId = url.searchParams.get('consultation_type_id') || '';
      const dateFrom = url.searchParams.get('date_from') || '';
      const dateTo = url.searchParams.get('date_to') || '';
      if (!typeId || !dateFrom || !dateTo) {
        return errorResponse(req, 400, 'VALIDATION_ERROR', 'consultation_type_id, date_from, and date_to are required.');
      }

      const [{ data: prac }, { data: ct }, { data: agr }] = await Promise.all([
        db.from('practitioner_settings').select('*').eq('id', 1).maybeSingle(),
        db.from('consultation_types').select('*').eq('id', typeId).eq('is_active', true).maybeSingle(),
        db.from('agreement_versions').select('id').eq('is_active', true).maybeSingle(),
      ]);
      if (!prac || !prac.practice_timezone || !prac.public_booking_enabled || !agr) {
        return errorResponse(req, 503, 'BOOKING_DISABLED', 'Online booking is not currently enabled.');
      }
      if (!ct) return errorResponse(req, 400, 'INVALID_TYPE', 'Selected consultation type is unavailable.');

      const dFrom = new Date(`${dateFrom}T00:00:00Z`);
      const dTo = new Date(`${dateTo}T00:00:00Z`);
      if (Number.isNaN(dFrom.getTime()) || Number.isNaN(dTo.getTime()) || dTo < dFrom) {
        return errorResponse(req, 400, 'VALIDATION_ERROR', 'Invalid date range.');
      }
      if ((dTo.getTime() - dFrom.getTime()) / 86400000 > 62) {
        return errorResponse(req, 400, 'VALIDATION_ERROR', 'Requested date range cannot exceed 62 days.');
      }

      const tz = prac.practice_timezone;
      const nowMs = Date.now();
      const minStartMs = nowMs + prac.min_notice_hours * 3600_000;
      const maxStartMs = nowMs + prac.max_horizon_days * 86400_000;
      const rangeStartIso = localDateTimeToUtc(dateFrom, 0, tz).toISOString();
      const rangeEndIso = new Date(localDateTimeToUtc(dateTo, 0, tz).getTime() + 86400_000).toISOString();

      const [{ data: rules }, { data: overrides }, { data: blocks }, { data: busyCache }, { data: bookings }] =
        await Promise.all([
          db.from('availability_rules').select('*').eq('is_active', true),
          db.from('availability_overrides').select('*').gte('override_date', dateFrom).lte('override_date', dateTo),
          db.from('blocked_periods').select('start_utc, end_utc').lt('start_utc', rangeEndIso).gt('end_utc', rangeStartIso),
          db.from('calendar_busy_cache').select('start_utc, end_utc').lt('start_utc', rangeEndIso).gt('end_utc', rangeStartIso),
          db
            .from('bookings')
            .select('start_utc, reserved_until_utc, booking_status, payment_status, hold_expires_at_utc')
            .in('booking_status', ['HELD', 'CONFIRMED', 'CANCELLATION_REQUESTED'])
            .lt('start_utc', rangeEndIso)
            .gt('reserved_until_utc', rangeStartIso),
        ]);

      const busyIntervals: [number, number][] = [];
      const confirmedIntervals: [number, number][] = [];
      for (const blk of blocks || []) busyIntervals.push([Date.parse(blk.start_utc), Date.parse(blk.end_utc)]);
      if (prac.google_calendar_connected) {
        for (const c of busyCache || []) busyIntervals.push([Date.parse(c.start_utc), Date.parse(c.end_utc)]);
      }
      for (const b of bookings || []) {
        const s = Date.parse(b.start_utc);
        const e = Date.parse(b.reserved_until_utc);
        if (b.booking_status === 'HELD') {
          const exp = b.hold_expires_at_utc ? Date.parse(b.hold_expires_at_utc) : null;
          if (exp && exp <= nowMs && b.payment_status !== 'PROCESSING') continue;
          busyIntervals.push([s, e]);
        } else {
          confirmedIntervals.push([s, e]);
          busyIntervals.push([s, e]);
        }
      }

      const dur = Number(ct.duration_minutes);
      const buf = Number(prac.default_buffer_minutes);
      const interval = Number(prac.slot_interval_minutes);
      const slots = [];

      for (let t = dFrom.getTime(); t <= dTo.getTime(); t += 86400_000) {
        const curDateStr = new Date(t).toISOString().slice(0, 10);
        const wd = (new Date(t).getUTCDay() + 6) % 7; // 0=Mon..6=Sun
        const dayOverrides = (overrides || []).filter((o) => o.override_date === curDateStr);
        let windows: [number, number][] = [];
        if (dayOverrides.length > 0) {
          if (!dayOverrides.some((o) => !o.is_available)) {
            windows = dayOverrides
              .filter((o) => o.is_available && o.start_time && o.end_time)
              .map((o) => [parseHHMM(o.start_time), parseHHMM(o.end_time)]);
          }
        } else {
          windows = (rules || [])
            .filter((r) => r.day_of_week === wd)
            .map((r) => [parseHHMM(r.start_time), parseHHMM(r.end_time)]);
        }

        for (const [winStart, winEnd] of windows) {
          const startAligned = Math.ceil(winStart / interval) * interval;
          for (let curMin = startAligned; curMin + dur + buf <= winEnd; curMin += interval) {
            const startUtc = localDateTimeToUtc(curDateStr, curMin, tz);
            const sMs = startUtc.getTime();
            if (sMs < minStartMs || sMs > maxStartMs) continue;
            const eMs = sMs + dur * 60000;
            const resMs = eMs + buf * 60000;
            const overlapsConfirmed = confirmedIntervals.some(([a, b]) => intervalsOverlap(sMs, resMs, a, b));
            const overlapsBusy = overlapsConfirmed || busyIntervals.some(([a, b]) => intervalsOverlap(sMs, resMs, a, b));
            if (!overlapsBusy || overlapsConfirmed) {
              const endLp = getLocalParts(new Date(eMs), tz);
              const startLp = getLocalParts(startUtc, tz);
              slots.push({
                start_utc: startUtc.toISOString(),
                end_utc: new Date(eMs).toISOString(),
                local_date: curDateStr,
                local_start_time: startLp.timeStr,
                local_end_time: endLp.timeStr,
                timezone: tz,
                status: overlapsConfirmed ? 'booked' : 'available',
              });
            }
          }
        }
      }

      return jsonResponse(req, {
        consultation_type_id: ct.id,
        duration_minutes: dur,
        buffer_minutes: buf,
        timezone: tz,
        date_from: dateFrom,
        date_to: dateTo,
        slots,
      });
    }

    if (req.method === 'POST' && path === '/bookings/hold') {
      const rl = await enforceRateLimit(req, db, getRateLimitRule('hold'));
      if (rl) return rl;
      const body = await req.json().catch(() => null);
      if (!body?.consultation_type_id || !body?.start_utc || !body?.client || !body?.agreement || !body?.idempotency_key) {
        return errorResponse(req, 400, 'VALIDATION_ERROR', 'Missing required booking hold fields.');
      }
      const { data: prac } = await db.from('practitioner_settings').select('*').eq('id', 1).maybeSingle();
      if (!prac || !prac.public_booking_enabled || !prac.practice_timezone) {
        return errorResponse(req, 503, 'BOOKING_DISABLED', 'Online bookings are currently disabled.');
      }

      // Idempotency reuse check with client email & non-terminal check (resolves audit F-3)
      const normalizedEmail = String(body.client.email || '').trim().toLowerCase();
      const { data: existingPay } = await db
        .from('payments')
        .select('*, bookings(*, clients(email))')
        .eq('idempotency_key', String(body.idempotency_key))
        .maybeSingle();
      if (existingPay?.bookings) {
        const eb = existingPay.bookings;
        if (
          eb.clients?.email?.toLowerCase() === normalizedEmail &&
          !['EXPIRED', 'CANCELLED'].includes(eb.booking_status)
        ) {
          return errorResponse(
            req,
            409,
            'DUPLICATE_HOLD',
            'A booking hold for this idempotency key already exists. Please refresh your booking session.'
          );
        }
      }

      const startUtc = new Date(body.start_utc);
      if (Number.isNaN(startUtc.getTime())) {
        return errorResponse(req, 400, 'VALIDATION_ERROR', 'Invalid start_utc timestamp.');
      }
      const { data: ct } = await db
        .from('consultation_types')
        .select('*')
        .eq('id', body.consultation_type_id)
        .eq('is_active', true)
        .maybeSingle();
      if (!ct) return errorResponse(req, 400, 'INVALID_TYPE', 'Selected consultation type is unavailable.');

      const { data: agr } = await db.from('agreement_versions').select('*').eq('is_active', true).maybeSingle();
      if (!agr || body.agreement.agreement_version_id !== agr.id) {
        return errorResponse(req, 400, 'AGREEMENT_VERSION_MISMATCH', 'Please accept the latest agreement version.');
      }
      const expectedAckIds: number[] = (agr.acknowledgement_statements_json || []).map((a: { id: number }) => Number(a.id));
      const providedAckSet = new Set<number>((body.agreement.acknowledged_statement_ids || []).map(Number));
      if (!expectedAckIds.length || expectedAckIds.some((id) => !providedAckSet.has(id))) {
        return errorResponse(req, 400, 'INCOMPLETE_ACKNOWLEDGEMENTS', 'All acknowledgement statements must be confirmed.');
      }

      const dur = Number(ct.duration_minutes);
      const buf = Number(prac.default_buffer_minutes);
      const endUtc = new Date(startUtc.getTime() + dur * 60000);
      const reservedUntilUtc = new Date(endUtc.getTime() + buf * 60000);
      const holdExpiresAt = new Date(Date.now() + Number(prac.hold_duration_minutes) * 60000);
      const bookingId = crypto.randomUUID();
      const clientId = crypto.randomUUID();
      const bookingRef = `JJN-${new Date().getUTCFullYear()}-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
      const rawStatusToken = generateSecureToken(32);
      const tokenHash = await sha256Hex(rawStatusToken);

      const { data: rpcRows, error: rpcErr } = await db.rpc('create_booking_hold_tx', {
        p_booking_id: bookingId,
        p_booking_reference: bookingRef,
        p_client_id: clientId,
        p_consultation_type_id: ct.id,
        p_agreement_version_id: agr.id,
        p_start_utc: startUtc.toISOString(),
        p_end_utc: endUtc.toISOString(),
        p_reserved_until_utc: reservedUntilUtc.toISOString(),
        p_hold_expires_at_utc: holdExpiresAt.toISOString(),
        p_local_timezone: prac.practice_timezone,
        p_buffer_minutes: buf,
        p_preferred_method: body.preferred_method === 'FACETIME_REQUEST' ? 'FACETIME_REQUEST' : 'GOOGLE_MEET',
        p_clinical_focus_slug: body.clinical_focus_slug || null,
        p_clinical_focus_title: body.clinical_focus_title || null,
        p_management_token_hash: tokenHash,
        p_client_full_name: String(body.client.full_legal_name).trim(),
        p_client_dob: String(body.client.date_of_birth),
        p_client_address: String(body.client.residential_address).trim(),
        p_client_country: String(body.client.country || 'Australia').trim(),
        p_client_country_code: String(body.client.country_code || 'AU').trim().toUpperCase(),
        p_client_email: normalizedEmail,
        p_client_phone: String(body.client.phone).trim(),
        p_typed_legal_name: String(body.agreement.typed_legal_name).trim(),
        p_electronic_signature:
          String(body.agreement.electronic_signature || '').trim() ||
          'Accepted electronically via consent checkbox',
        p_acknowledgements_json: [...providedAckSet].sort((a, b) => a - b),
      });

      if (rpcErr) {
        if (rpcErr.code === '23P01' || String(rpcErr.message).includes('excl_bookings_no_overlap')) {
          return errorResponse(req, 409, 'SLOT_UNAVAILABLE', 'The selected time slot has just been reserved.');
        }
        return errorResponse(req, 400, 'HOLD_FAILED', rpcErr.message);
      }

      const row = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
      const pi = await createStripePaymentIntent({
        amountCents: row.price_snapshot_cents,
        currency: row.currency_snapshot,
        idempotencyKey: String(body.idempotency_key),
        metadata: {
          booking_id: bookingId,
          booking_reference: bookingRef,
          consultation_type: ct.slug,
        },
      });

      await db.from('payments').insert({
        id: crypto.randomUUID(),
        booking_id: bookingId,
        provider: 'stripe',
        provider_payment_id: pi.id,
        amount_cents: row.price_snapshot_cents,
        currency: row.currency_snapshot,
        status: 'CREATED',
        idempotency_key: String(body.idempotency_key),
      });

      return jsonResponse(req, {
        booking_id: bookingId,
        booking_reference: bookingRef,
        booking_status: 'HELD',
        payment_status: 'CREATED',
        hold_expires_at_utc: holdExpiresAt.toISOString(),
        amount_cents: row.price_snapshot_cents,
        currency: row.currency_snapshot,
        stripe_client_secret: pi.client_secret,
        stripe_configured: true,
        management_token: rawStatusToken,
        status_token: rawStatusToken,
      });
    }

    if (req.method === 'GET' && path === '/bookings/status') {
      const rl = await enforceRateLimit(req, db, getRateLimitRule('status'));
      if (rl) return rl;
      const ref = url.searchParams.get('booking_reference') || '';
      const rawStatusToken = url.searchParams.get('status_token') || '';
      if (!ref || !rawStatusToken) {
        return errorResponse(req, 404, 'NOT_FOUND', 'Booking status record not found.', true);
      }
      const tokenHash = await sha256Hex(rawStatusToken);
      const { data: booking } = await db
        .from('bookings')
        .select('*')
        .eq('booking_reference', ref)
        .eq('management_token_hash', tokenHash)
        .maybeSingle();
      if (!booking) return errorResponse(req, 404, 'NOT_FOUND', 'Booking status record not found.', true);

      return jsonResponse(
        req,
        {
          booking_reference: booking.booking_reference,
          booking_status: booking.booking_status,
          payment_status: booking.payment_status,
          meeting_status: booking.meeting_status,
          consultation_name: booking.consultation_name_snapshot,
          duration_minutes: booking.duration_minutes,
          price_snapshot_cents: booking.price_snapshot_cents,
          currency_snapshot: booking.currency_snapshot,
          start_utc: booking.start_utc,
          end_utc: booking.end_utc,
          local_timezone: booking.local_timezone,
          preferred_method: booking.preferred_method,
          google_meet_url: booking.google_meet_url,
          intake_url: null,
          hold_expires_at_utc: booking.hold_expires_at_utc,
        },
        200,
        true
      );
    }

    const intakeMatch = path.match(/^\/intake\/([^/]+)(\/upload)?$/);
    if (intakeMatch) {
      const rawToken = decodeURIComponent(intakeMatch[1]);
      const isUpload = Boolean(intakeMatch[2]);
      const tokenHash = await sha256Hex(rawToken);
      const rl = await enforceRateLimit(req, db, getRateLimitRule('intake'), { identityKey: tokenHash });
      if (rl) return rl;
      const { data: tok } = await db
        .from('intake_tokens')
        .select('*, bookings(*)')
        .eq('token_hash', tokenHash)
        .maybeSingle();

      if (!tok || tok.revoked_at_utc) {
        return errorResponse(req, 404, 'NOT_FOUND', 'Health questionnaire link is invalid or revoked.', true);
      }
      if (Date.parse(tok.expires_at_utc) <= Date.now()) {
        return errorResponse(req, 400, 'INTAKE_TOKEN_EXPIRED', 'This health questionnaire link has expired.', true);
      }
      const booking = tok.bookings;
      if (req.method === 'GET' && !isUpload) {
        return jsonResponse(
          req,
          {
            booking_reference: booking.booking_reference,
            consultation_name: booking.consultation_name_snapshot,
            appointment_start_utc: booking.start_utc,
            local_timezone: booking.local_timezone,
            already_submitted: Boolean(tok.submitted_at_utc),
            expires_at_utc: tok.expires_at_utc,
          },
          200,
          true
        );
      }
      if (req.method === 'POST' && isUpload) {
        if (tok.submitted_at_utc) {
          return errorResponse(req, 400, 'VALIDATION_ERROR', 'Questionnaire already submitted.', true);
        }
        const form = await req.formData();
        const file = form.get('file');
        if (!(file instanceof File)) {
          return errorResponse(req, 400, 'VALIDATION_ERROR', 'File is required.', true);
        }
        const ext = file.name.includes('.') ? `.${file.name.split('.').pop()!.toLowerCase()}` : '';
        if (!ALLOWED_UPLOAD_EXT.has(ext)) {
          return errorResponse(req, 400, 'VALIDATION_ERROR', 'Unsupported file type.', true);
        }
        if (file.type && !ALLOWED_UPLOAD_MIME.has(file.type.toLowerCase())) {
          return errorResponse(req, 400, 'VALIDATION_ERROR', 'Unsupported content type.', true);
        }
        if (file.size === 0 || file.size > 10 * 1024 * 1024) {
          return errorResponse(req, 400, 'VALIDATION_ERROR', 'File must be between 1 byte and 10 MB.', true);
        }
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 80) || 'document.pdf';
        const objectPath = `bookings/${booking.id}/${crypto.randomUUID()}-${safeName}`;
        const bytes = new Uint8Array(await file.arrayBuffer());
        const { error: upErr } = await db.storage
          .from('patient-intake-documents')
          .upload(objectPath, bytes, { contentType: file.type || 'application/pdf', upsert: false });
        if (upErr) throw upErr;
        return jsonResponse(req, { object_path: objectPath }, 200, true);
      }
      if (req.method === 'POST' && !isUpload) {
        if (tok.submitted_at_utc) {
          return errorResponse(req, 400, 'VALIDATION_ERROR', 'Questionnaire already submitted.', true);
        }
        const payload = await req.json().catch(() => ({}));
        const prefix = `bookings/${booking.id}/`;
        const docs = (Array.isArray(payload.document_paths) ? payload.document_paths : []).map((p: unknown) =>
          String(p || '').trim()
        );
        for (const p of docs) {
          if (!p || !p.startsWith(prefix) || p.includes('..') || p.includes('\\') || p.includes('\0')) {
            return errorResponse(req, 400, 'VALIDATION_ERROR', 'Invalid document attachment path.', true);
          }
        }
        const nowIso = new Date().toISOString();
        const { error: insErr } = await db.from('health_intake_responses').insert({
          id: crypto.randomUUID(),
          booking_id: booking.id,
          medical_conditions: String(payload.medical_conditions || '').trim(),
          prescription_medications: String(payload.prescription_medications || '').trim(),
          non_prescription_medications: String(payload.non_prescription_medications || '').trim(),
          allergies_sensitivities: String(payload.allergies_sensitivities || '').trim(),
          supplements_herbs: String(payload.supplements_herbs || '').trim(),
          pathology_investigations: String(payload.pathology_investigations || '').trim(),
          pregnancy_breastfeeding_procedures: String(payload.pregnancy_breastfeeding_procedures || '').trim(),
          additional_notes: String(payload.additional_notes || '').trim(),
          document_paths_json: docs,
          submitted_at_utc: nowIso,
        });
        if (insErr) return errorResponse(req, 400, 'VALIDATION_ERROR', insErr.message, true);
        await db.from('intake_tokens').update({ submitted_at_utc: nowIso }).eq('id', tok.id);
        return jsonResponse(req, { submitted: true, submitted_at_utc: nowIso }, 200, true);
      }
    }

    if (req.method === 'POST' && /^\/booking-management\/[^/]+\/reschedule-request$/.test(path)) {
      return errorResponse(
        req,
        403,
        'FORBIDDEN',
        'Appointment self-rescheduling is disabled. Please contact JJ Nutrition directly to request a change.'
      );
    }

    if (req.method === 'GET' && path === '/public/blogs') {
      const { data, error } = await db
        .from('blog_posts')
        .select('*')
        .eq('is_published', true)
        .order('is_featured', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return jsonResponse(
        req,
        (data || []).map((row) => ({
          id: row.id,
          slug: row.slug,
          post_type: row.post_type,
          category: row.category,
          title: row.title,
          date_label: row.date_label,
          read_time: row.read_time,
          summary: row.summary,
          author: row.author,
          author_role: row.author_role,
          image_url: row.image_url,
          content: row.content_json || [],
          key_takeaways: row.key_takeaways_json || [],
          is_featured: Boolean(row.is_featured),
          created_at: row.created_at,
        }))
      );
    }

    if (req.method === 'GET' && path === '/public/reviews') {
      const { data, error } = await db
        .from('google_reviews')
        .select(
          'id, google_review_id, source, reviewer_name, location, rating, quote_title, review_text, review_date_label, reviewed_at_utc'
        )
        .eq('is_visible', true)
        .order('reviewed_at_utc', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return jsonResponse(req, data || []);
    }

    if (req.method === 'GET' && path === '/public/sitemap.xml') {
      const siteUrl = 'https://www.jjnutrition.com.au';
      const { data: posts } = await db
        .from('blog_posts')
        .select('id, slug, post_type, updated_at')
        .eq('is_published', true)
        .order('updated_at', { ascending: false });

      const entries: [string, string, string, string | null][] = [
        [`${siteUrl}/`, 'weekly', '1.0', null],
        [`${siteUrl}/practitioner`, 'monthly', '0.9', null],
        [`${siteUrl}/blogs`, 'weekly', '0.8', null],
      ];
      for (const p of posts || []) {
        const prefix = p.post_type === 'education' ? '/education' : '/blogs';
        const slug = String(p.slug || p.id).trim();
        const lastmod = p.updated_at ? String(p.updated_at).slice(0, 10) : null;
        entries.push([`${siteUrl}${prefix}/${slug}`, 'monthly', '0.7', lastmod]);
      }

      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...entries.map(([loc, freq, prio, lastmod]) =>
          [
            '  <url>',
            `    <loc>${xmlEscape(loc)}</loc>`,
            lastmod ? `    <lastmod>${xmlEscape(lastmod)}</lastmod>` : '',
            `    <changefreq>${freq}</changefreq>`,
            `    <priority>${prio}</priority>`,
            '  </url>',
          ]
            .filter(Boolean)
            .join('\n')
        ),
        '</urlset>',
      ].join('\n');

      const headers = buildCorsHeaders(req);
      headers.set('Content-Type', 'application/xml');
      headers.set('Cache-Control', 'public, max-age=300');
      return new Response(xml, { status: 200, headers });
    }

    return errorResponse(req, 404, 'NOT_FOUND', `Route not found: ${req.method} ${path}`);
  } catch (err) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e?.status && e?.code && e?.message) {
      return errorResponse(req, e.status, e.code, e.message);
    }
    return errorResponse(req, 500, 'INTERNAL_ERROR', e?.message || 'Internal server error');
  }
});
