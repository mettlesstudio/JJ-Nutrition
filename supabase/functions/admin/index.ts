import { requireAdminUser } from '../_shared/auth.ts';
import { buildCorsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { generateSecureToken, sha256Hex } from '../_shared/crypto.ts';
import { getAdminDb } from '../_shared/db.ts';
import { enqueueNotificationOnce } from '../_shared/email.ts';
import {
  buildGoogleAuthUrl,
  exchangeGoogleCode,
  fetchGoogleFreeBusy,
  revokeGoogleToken,
} from '../_shared/google-calendar.ts';
import { createStripeRefund } from '../_shared/stripe.ts';

function normalizePath(url: URL): string {
  return url.pathname
    .replace(/^\/functions\/v1\/admin/, '')
    .replace(/^\/api\/v1\/admin/, '')
    .replace(/^\/admin/, '') || '/';
}

function stripHtml(value: string): string {
  return String(value || '').replace(/<[^>]+>/g, '').trim();
}

function slugify(value: string): string {
  return (
    String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 200) || 'article'
  );
}

function detectImageFormat(bytes: Uint8Array): { contentType: string; ext: string } | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { contentType: 'image/jpeg', ext: 'jpg' };
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { contentType: 'image/png', ext: 'png' };
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return { contentType: 'image/webp', ext: 'webp' };
  }
  return null;
}

function validateImageUrlScheme(url: string | null | undefined): string | null {
  if (!url) return null;
  const s = url.trim();
  if (!s) return null;
  if (!s.startsWith('https://') && !s.startsWith('http://') && !s.startsWith('/')) {
    throw { status: 400, code: 'VALIDATION_ERROR', message: 'image_url must start with https://, http://, or /' };
  }
  return s;
}

function calcCancelPolicy(booking: Record<string, unknown>, markNoShow = false) {
  const startMs = Date.parse(String(booking.start_utc));
  const hoursBefore = Math.floor((startMs - Date.now()) / 3600_000);
  const total = Number(booking.price_snapshot_cents || 0);
  if (markNoShow) {
    return { policy_category: 'NO_SHOW_100PCT', suggested_refund_cents: 0, explanation: 'No-show without notice: full consultation fee may be retained.' };
  }
  if (hoursBefore >= 24) {
    return { policy_category: 'GT_24H_FULL', suggested_refund_cents: total, explanation: 'More than 24 hours notice: no cancellation charge (full refund).' };
  }
  return { policy_category: 'LT_24H_50PCT', suggested_refund_cents: Math.floor(total / 2), explanation: 'Less than 24 hours notice: 50% cancellation fee may apply.' };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, true) });
  }

  const url = new URL(req.url);
  const path = normalizePath(url);
  const db = getAdminDb();

  try {
    // Public OAuth callback (authenticated by DB-backed single-use CSRF state + PKCE code_verifier)
    if (req.method === 'GET' && path === '/integrations/google-calendar/callback') {
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state');
      const error = url.searchParams.get('error');
      const adminUrl = `${(Deno.env.get('FRONTEND_BASE_URL') || 'https://www.jjnutrition.com.au').replace(/\/$/, '')}/admin`;

      if (error) {
        if (state) await db.from('oauth_states').delete().eq('state_hash', await sha256Hex(state));
        const reason = error === 'access_denied' ? 'Access was cancelled or denied in Google.' : `Google returned error: ${error}`;
        return Response.redirect(`${adminUrl}?calendar=error&reason=${encodeURIComponent(reason)}`, 302);
      }
      if (!code || !state) {
        return Response.redirect(`${adminUrl}?calendar=error&reason=${encodeURIComponent('Missing authorization parameters.')}`, 302);
      }

      const stateHash = await sha256Hex(state);
      const { data: st } = await db.from('oauth_states').select('*').eq('state_hash', stateHash).maybeSingle();
      await db.from('oauth_states').delete().eq('state_hash', stateHash);
      if (!st || Date.parse(st.expires_at_utc) < Date.now()) {
        return Response.redirect(`${adminUrl}?calendar=error&reason=${encodeURIComponent('Authorization session expired. Please reconnect.')}`, 302);
      }

      try {
        const res = await exchangeGoogleCode(code, st.code_verifier);
        await db.from('practitioner_settings').update({
          google_refresh_token_encrypted: res.encryptedRefresh,
          google_calendar_id: res.calendarId,
          google_calendar_email: res.calendarEmail,
          google_calendar_connected: true,
          google_sync_error: null,
          updated_at: new Date().toISOString(),
        }).eq('id', 1);
        return Response.redirect(`${adminUrl}?calendar=connected`, 302);
      } catch {
        return Response.redirect(`${adminUrl}?calendar=error&reason=${encodeURIComponent('Could not complete Google Calendar connection.')}`, 302);
      }
    }

    // EVERY other /admin route strictly requires verified JWT + ADMIN_USER_IDS allowlist
    const admin = await requireAdminUser(req);
    const nowIso = new Date().toISOString();

    // --- 1. Dashboard ---
    if (req.method === 'GET' && path === '/dashboard') {
      const [{ data: prac }, { data: agr }, { data: bookings }, { data: cancelReqs }, { data: intakes }, { data: failed }] =
        await Promise.all([
          db.from('practitioner_settings').select('*').eq('id', 1).maybeSingle(),
          db.from('agreement_versions').select('id').eq('is_active', true).maybeSingle(),
          db.from('bookings').select('id, booking_status, meeting_status, start_utc'),
          db.from('cancellation_requests').select('id').eq('status', 'PENDING'),
          db.from('health_intake_responses').select('booking_id'),
          db.from('outbox_tasks').select('id').eq('status', 'FAILED'),
        ]);
      const nowMs = Date.now();
      const intakeSet = new Set((intakes || []).map((i) => i.booking_id));
      const bList = bookings || [];
      return jsonResponse(req, {
        today_appointments_count: bList.filter((b) => ['CONFIRMED', 'CANCELLATION_REQUESTED'].includes(b.booking_status) && Date.parse(b.start_utc) >= nowMs && Date.parse(b.start_utc) < nowMs + 86400_000).length,
        upcoming_appointments_count: bList.filter((b) => ['CONFIRMED', 'CANCELLATION_REQUESTED'].includes(b.booking_status) && Date.parse(b.start_utc) >= nowMs).length,
        awaiting_action_count: bList.filter((b) => b.booking_status === 'CANCELLATION_REQUESTED' || b.meeting_status === 'FAILED').length,
        pending_cancellations_count: (cancelReqs || []).length,
        pending_intakes_count: bList.filter((b) => b.booking_status === 'CONFIRMED' && !intakeSet.has(b.id)).length,
        failed_calendar_tasks_count: (failed || []).length,
        google_calendar_connected: Boolean(prac?.google_calendar_connected),
        stripe_configured: Boolean(Deno.env.get('STRIPE_SECRET_KEY') && Deno.env.get('STRIPE_WEBHOOK_SECRET')),
        timezone_configured: Boolean(prac?.practice_timezone),
        active_agreement_configured: Boolean(agr),
        public_booking_enabled: Boolean(prac?.public_booking_enabled),
      }, 200, true);
    }

    // --- 2. Agreements (Intentionally Disabled: 403) ---
    if (path === '/agreements' || /^\/agreements\/[^/]+\/publish$/.test(path)) {
      return errorResponse(req, 403, 'FORBIDDEN', 'Agreement management is disabled in the practitioner admin panel.', true);
    }

    // --- 3. Appointments ---
    if (req.method === 'GET' && path === '/appointments') {
      const statusFilter = url.searchParams.get('status');
      let q = db.from('bookings').select('*, clients(full_legal_name, email, phone)').order('start_utc', { ascending: false });
      if (statusFilter) q = q.eq('booking_status', statusFilter);
      const [{ data: rows }, { data: intakes }] = await Promise.all([
        q,
        db.from('health_intake_responses').select('booking_id'),
      ]);
      const intakeSet = new Set((intakes || []).map((i) => i.booking_id));
      return jsonResponse(req, (rows || []).map((b) => ({
        id: b.id,
        booking_reference: b.booking_reference,
        client_name: b.clients?.full_legal_name || '',
        client_email: b.clients?.email || '',
        client_phone: b.clients?.phone || '',
        consultation_name: b.consultation_name_snapshot,
        clinical_focus_title: b.clinical_focus_title,
        duration_minutes: b.duration_minutes,
        price_snapshot_cents: b.price_snapshot_cents,
        currency_snapshot: b.currency_snapshot,
        start_utc: b.start_utc,
        end_utc: b.end_utc,
        reserved_until_utc: b.reserved_until_utc,
        local_timezone: b.local_timezone,
        booking_status: b.booking_status,
        payment_status: b.payment_status,
        meeting_status: b.meeting_status,
        intake_completed: intakeSet.has(b.id),
        google_meet_url: b.google_meet_url,
        created_at: b.created_at,
      })), 200, true);
    }

    const apptMatch = path.match(/^\/appointments\/([^/]+)(?:\/([a-z-]+))?$/);
    if (apptMatch) {
      const bookingId = apptMatch[1];
      const sub = apptMatch[2] || '';
      const { data: booking } = await db.from('bookings').select('*, clients(*)').eq('id', bookingId).maybeSingle();
      if (!booking) return errorResponse(req, 404, 'NOT_FOUND', 'Appointment not found.', true);

      if (req.method === 'GET' && !sub) {
        const [{ data: acc }, { data: pay }, { data: intake }] = await Promise.all([
          db.from('agreement_acceptances').select('*').eq('booking_id', booking.id).maybeSingle(),
          db.from('payments').select('*').eq('booking_id', booking.id).maybeSingle(),
          db.from('health_intake_responses').select('*').eq('booking_id', booking.id).maybeSingle(),
        ]);
        return jsonResponse(req, {
          ...booking,
          client_name: booking.clients?.full_legal_name || '',
          client_email: booking.clients?.email || '',
          client_phone: booking.clients?.phone || '',
          client_dob: booking.clients?.date_of_birth || null,
          client_address: booking.clients?.residential_address || null,
          client_country: booking.clients?.country || null,
          client_country_code: booking.clients?.country_code || null,
          consultation_name: booking.consultation_name_snapshot,
          intake_completed: Boolean(intake),
          agreement_accepted_at: acc?.accepted_at_utc || null,
          agreement_legal_name: acc?.typed_legal_name || null,
          payment_provider_id: pay?.provider_payment_id || null,
          refund_amount_cents: pay?.refund_amount_cents || 0,
          cancellation_policy_preview: calcCancelPolicy(booking),
          intake_response: intake ? { ...intake, document_paths: intake.document_paths_json } : null,
        }, 200, true);
      }
      if (req.method === 'PATCH' && sub === 'notes') {
        const body = await req.json();
        await db.from('bookings').update({ practitioner_notes: String(body.practitioner_notes || '').slice(0, 5000), updated_at: nowIso }).eq('id', booking.id);
        return jsonResponse(req, { updated: true }, 200, true);
      }
      if (req.method === 'POST' && sub === 'complete') {
        await db.from('bookings').update({ booking_status: 'COMPLETED', updated_at: nowIso }).eq('id', booking.id);
        await db.from('audit_logs').insert({ id: crypto.randomUUID(), actor_type: 'ADMIN', actor_id: admin.id, action: 'BOOKING_MARKED_COMPLETED', entity_type: 'booking', entity_id: booking.id, metadata_json: {}, created_at: nowIso });
        return jsonResponse(req, { booking_status: 'COMPLETED' }, 200, true);
      }
      if (req.method === 'POST' && sub === 'no-show') {
        const body = await req.json().catch(() => ({}));
        const policy = calcCancelPolicy(booking, true);
        await db.from('bookings').update({ booking_status: 'NO_SHOW', updated_at: nowIso }).eq('id', booking.id);
        await db.from('audit_logs').insert({ id: crypto.randomUUID(), actor_type: 'ADMIN', actor_id: admin.id, action: 'BOOKING_MARKED_NO_SHOW', entity_type: 'booking', entity_id: booking.id, metadata_json: { reason: body.reason || '' }, created_at: nowIso });
        return jsonResponse(req, { booking_status: 'NO_SHOW', policy_explanation: policy.explanation, suggested_refund_cents: policy.suggested_refund_cents }, 200, true);
      }
      if (req.method === 'POST' && sub === 'reschedule') {
        const body = await req.json();
        const newStart = new Date(body.new_start_utc);
        if (Number.isNaN(newStart.getTime())) return errorResponse(req, 400, 'VALIDATION_ERROR', 'Invalid new_start_utc.', true);
        const newEnd = new Date(newStart.getTime() + Number(booking.duration_minutes) * 60000);
        const newRes = new Date(newEnd.getTime() + Number(booking.buffer_minutes) * 60000);
        const { error: updErr } = await db.from('bookings').update({
          start_utc: newStart.toISOString(),
          end_utc: newEnd.toISOString(),
          reserved_until_utc: newRes.toISOString(),
          updated_at: nowIso,
        }).eq('id', booking.id);
        if (updErr) return errorResponse(req, 409, 'SLOT_UNAVAILABLE', 'Selected slot conflicts with another booking.', true);
        if (booking.google_calendar_event_id) {
          await db.from('outbox_tasks').insert({ id: crypto.randomUUID(), task_type: 'UPDATE_GOOGLE_CALENDAR_EVENT', payload_json: { booking_id: booking.id, event_id: booking.google_calendar_event_id }, status: 'PENDING', attempts: 0, max_attempts: 5, run_after_utc: nowIso, created_at: nowIso, updated_at: nowIso });
        }
        await db.from('audit_logs').insert({ id: crypto.randomUUID(), actor_type: 'ADMIN', actor_id: admin.id, action: 'BOOKING_RESCHEDULED', entity_type: 'booking', entity_id: booking.id, metadata_json: { new_start_utc: newStart.toISOString() }, created_at: nowIso });
        return jsonResponse(req, { start_utc: newStart.toISOString(), end_utc: newEnd.toISOString() }, 200, true);
      }
      if (req.method === 'POST' && sub === 'approve-refund') {
        const body = await req.json();
        if (!body.confirm_refund) return errorResponse(req, 400, 'VALIDATION_ERROR', 'Explicit confirmation required.', true);
        const { data: pay } = await db.from('payments').select('*').eq('booking_id', booking.id).maybeSingle();
        if (!pay || !['SUCCEEDED', 'PARTIALLY_REFUNDED'].includes(pay.status)) {
          return errorResponse(req, 400, 'VALIDATION_ERROR', 'No refundable payment exists.', true);
        }
        const refundCents = Number(body.approved_refund_cents || 0);
        const remaining = Number(pay.amount_cents) - Number(pay.refund_amount_cents || 0);
        if (refundCents < 0 || refundCents > remaining) {
          return errorResponse(req, 400, 'VALIDATION_ERROR', `Refund must be between 0 and ${remaining} cents.`, true);
        }
        let nextPayStatus = pay.status;
        if (refundCents > 0) {
          await createStripeRefund({
            paymentIntentId: pay.provider_payment_id,
            amountCents: refundCents,
            reason: String(body.reason || 'Admin refund'),
            idempotencyKey: `refund:${booking.id}:${pay.refund_amount_cents || 0}:${refundCents}`,
          });
          const totalRefunded = Number(pay.refund_amount_cents || 0) + refundCents;
          nextPayStatus = totalRefunded >= Number(pay.amount_cents) ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
          await db.from('payments').update({ refund_amount_cents: totalRefunded, status: nextPayStatus, updated_at: nowIso }).eq('id', pay.id);
        }
        await db.from('bookings').update({ booking_status: 'CANCELLED', payment_status: nextPayStatus, updated_at: nowIso }).eq('id', booking.id);
        if (booking.google_calendar_event_id) {
          await db.from('outbox_tasks').insert({ id: crypto.randomUUID(), task_type: 'DELETE_GOOGLE_CALENDAR_EVENT', payload_json: { event_id: booking.google_calendar_event_id }, status: 'PENDING', attempts: 0, max_attempts: 5, run_after_utc: nowIso, created_at: nowIso, updated_at: nowIso });
        }
        if (booking.clients?.email) {
          await enqueueNotificationOnce(db, {
            taskType: 'SEND_CANCELLATION_OUTCOME_EMAIL',
            notificationKey: `cancel-approved:${booking.id}:${refundCents}`,
            payload: {
              booking_id: booking.id,
              client_email: booking.clients.email,
              outcome: 'APPROVED',
              refund_amount_cents: refundCents,
              refund_status: refundCents > 0 ? 'INITIATED' : 'NONE',
            },
            nowIso,
          });
        }
        await db.from('audit_logs').insert({ id: crypto.randomUUID(), actor_type: 'ADMIN', actor_id: admin.id, action: 'CANCELLATION_AND_REFUND_APPROVED', entity_type: 'booking', entity_id: booking.id, metadata_json: { approved_refund_cents: refundCents }, created_at: nowIso });
        return jsonResponse(req, { booking_status: 'CANCELLED', payment_status: nextPayStatus }, 200, true);
      }
      if (req.method === 'POST' && sub === 'reissue-intake-link') {
        const rawTok = generateSecureToken(32);
        const tokHash = await sha256Hex(rawTok);
        const expIso = new Date(Date.now() + 7 * 86400_000).toISOString();
        await db.from('intake_tokens').update({ revoked_at_utc: nowIso }).eq('booking_id', booking.id).is('submitted_at_utc', null).is('revoked_at_utc', null);
        await db.from('intake_tokens').insert({ id: crypto.randomUUID(), booking_id: booking.id, token_hash: tokHash, expires_at_utc: expIso, created_at: nowIso });
        const frontendBase = (Deno.env.get('FRONTEND_BASE_URL') || 'https://www.jjnutrition.com.au').replace(/\/$/, '');
        return jsonResponse(req, { intake_url: `${frontendBase}/intake/${rawTok}`, expires_at_utc: expIso }, 200, true);
      }
    }

    if (req.method === 'GET' && path === '/intake-document-url') {
      const objPath = url.searchParams.get('object_path') || '';
      if (!objPath.startsWith('bookings/') || objPath.includes('..') || objPath.includes('\\')) {
        return errorResponse(req, 400, 'INVALID_PATH', 'Invalid private document path.', true);
      }
      const { data, error } = await db.storage.from('patient-intake-documents').createSignedUrl(objPath, 300);
      if (error || !data?.signedUrl) throw error || new Error('Failed to sign URL');
      return jsonResponse(req, { signed_url: data.signedUrl }, 200, true);
    }

    // --- 4. Availability ---
    if (path === '/availability/rules') {
      if (req.method === 'GET') {
        const { data } = await db.from('availability_rules').select('*').order('day_of_week');
        return jsonResponse(req, data || [], 200, true);
      }
      if (req.method === 'POST') {
        const b = await req.json();
        if (!b.start_time || !b.end_time || String(b.start_time) >= String(b.end_time)) {
          return errorResponse(req, 400, 'VALIDATION_ERROR', 'end_time must be after start_time.', true);
        }
        const { data, error } = await db.from('availability_rules').insert({ id: crypto.randomUUID(), day_of_week: b.day_of_week, start_time: b.start_time, end_time: b.end_time, is_active: b.is_active ?? true, created_at: nowIso }).select().single();
        if (error) return errorResponse(req, 400, 'VALIDATION_ERROR', error.message, true);
        return jsonResponse(req, data, 200, true);
      }
    }
    const ruleMatch = path.match(/^\/availability\/rules\/([^/]+)$/);
    if (ruleMatch) {
      if (req.method === 'PATCH') {
        const b = await req.json();
        if (b.start_time && b.end_time && String(b.start_time) >= String(b.end_time)) {
          return errorResponse(req, 400, 'VALIDATION_ERROR', 'end_time must be after start_time.', true);
        }
        const { data, error } = await db.from('availability_rules').update({ day_of_week: b.day_of_week, start_time: b.start_time, end_time: b.end_time, is_active: b.is_active }).eq('id', ruleMatch[1]).select().single();
        if (error) return errorResponse(req, 400, 'VALIDATION_ERROR', error.message, true);
        return jsonResponse(req, data, 200, true);
      }
      if (req.method === 'DELETE') {
        await db.from('availability_rules').delete().eq('id', ruleMatch[1]);
        return jsonResponse(req, { deleted: true }, 200, true);
      }
    }

    if (path === '/availability/overrides') {
      if (req.method === 'GET') {
        const { data } = await db.from('availability_overrides').select('*').order('override_date');
        return jsonResponse(req, data || [], 200, true);
      }
      if (req.method === 'POST') {
        const b = await req.json();
        const { data, error } = await db.from('availability_overrides').insert({ id: crypto.randomUUID(), override_date: b.override_date, is_available: b.is_available, start_time: b.start_time || null, end_time: b.end_time || null, note: b.note || null, created_at: nowIso }).select().single();
        if (error) return errorResponse(req, 400, 'VALIDATION_ERROR', error.message, true);
        return jsonResponse(req, data, 200, true);
      }
    }
    const ovMatch = path.match(/^\/availability\/overrides\/([^/]+)$/);
    if (ovMatch && req.method === 'DELETE') {
      await db.from('availability_overrides').delete().eq('id', ovMatch[1]);
      return jsonResponse(req, { deleted: true }, 200, true);
    }

    if (path === '/availability/blocked-periods') {
      if (req.method === 'GET') {
        const { data } = await db.from('blocked_periods').select('*').order('start_utc');
        return jsonResponse(req, data || [], 200, true);
      }
      if (req.method === 'POST') {
        const b = await req.json();
        const { data, error } = await db.from('blocked_periods').insert({ id: crypto.randomUUID(), start_utc: b.start_utc, end_utc: b.end_utc, reason_type: b.reason_type || 'MANUAL_BLOCK', note: b.note || null, created_at: nowIso }).select().single();
        if (error) return errorResponse(req, 400, 'VALIDATION_ERROR', error.message, true);
        return jsonResponse(req, data, 200, true);
      }
    }
    const bpMatch = path.match(/^\/availability\/blocked-periods\/([^/]+)$/);
    if (bpMatch && req.method === 'DELETE') {
      await db.from('blocked_periods').delete().eq('id', bpMatch[1]);
      return jsonResponse(req, { deleted: true }, 200, true);
    }

    // --- 5. Centralized Duration Pricing & Consultation Types ---
    if (req.method === 'GET' && path === '/pricing') {
      const results = [];
      for (const [dur, label] of [[30, '30-Minute Consultation'], [60, '60-Minute Consultation']] as const) {
        const { data } = await db.from('consultation_types').select('price_aud_cents, currency').eq('duration_minutes', dur).order('is_active', { ascending: false }).limit(1).maybeSingle();
        if (data) results.push({ duration_minutes: dur, label, price_aud_cents: data.price_aud_cents, currency: data.currency });
      }
      return jsonResponse(req, results, 200, true);
    }
    const prMatch = path.match(/^\/pricing\/(30|60)$/);
    if (prMatch && req.method === 'PATCH') {
      const dur = Number(prMatch[1]);
      const b = await req.json();
      const cents = Number(b.price_aud_cents);
      if (!Number.isInteger(cents) || cents < 100 || cents > 500000) {
        return errorResponse(req, 400, 'VALIDATION_ERROR', 'price_aud_cents must be between 100 and 500000.', true);
      }
      await db.from('consultation_types').update({ price_aud_cents: cents, updated_at: nowIso }).eq('duration_minutes', dur);
      await db.from('audit_logs').insert({ id: crypto.randomUUID(), actor_type: 'ADMIN', actor_id: admin.id, action: 'DURATION_PRICING_UPDATED', entity_type: 'consultation_pricing', entity_id: String(dur), metadata_json: { price_aud_cents: cents }, created_at: nowIso });
      return jsonResponse(req, { duration_minutes: dur, label: dur === 30 ? '30-Minute Consultation' : '60-Minute Consultation', price_aud_cents: cents, currency: 'AUD' }, 200, true);
    }
    if (req.method === 'GET' && path === '/consultation-types') {
      const { data } = await db.from('consultation_types').select('*').order('sort_order');
      return jsonResponse(req, data || [], 200, true);
    }
    const ctMatch = path.match(/^\/consultation-types\/([^/]+)$/);
    if (ctMatch && req.method === 'PATCH') {
      // Resolves audit finding F-1: price_aud_cents cannot be overridden per type!
      const b = await req.json();
      const patch: Record<string, unknown> = { updated_at: nowIso };
      if (b.display_name !== undefined) patch.display_name = b.display_name;
      if (b.is_active !== undefined) patch.is_active = Boolean(b.is_active);
      if (b.description !== undefined) patch.description = b.description;
      await db.from('consultation_types').update(patch).eq('id', ctMatch[1]);
      return jsonResponse(req, { updated: true }, 200, true);
    }

    // --- 6. Practice Settings ---
    if (path === '/settings') {
      if (req.method === 'GET') {
        const { data } = await db.from('practitioner_settings').select('practitioner_name, practice_timezone, default_buffer_minutes, min_notice_hours, max_horizon_days, slot_interval_minutes, hold_duration_minutes, public_booking_enabled, business_email, business_phone, whatsapp_number, atms_membership_number, google_calendar_connected, google_calendar_id, google_calendar_email, google_last_sync_at, google_sync_error').eq('id', 1).maybeSingle();
        return jsonResponse(req, data, 200, true);
      }
      if (req.method === 'PATCH') {
        const b = await req.json();
        const allowed = ['practitioner_name', 'practice_timezone', 'default_buffer_minutes', 'min_notice_hours', 'max_horizon_days', 'slot_interval_minutes', 'hold_duration_minutes', 'public_booking_enabled', 'business_email', 'business_phone', 'whatsapp_number', 'atms_membership_number'];
        const patch: Record<string, unknown> = { updated_at: nowIso };
        for (const k of allowed) if (b[k] !== undefined) patch[k] = b[k];
        await db.from('practitioner_settings').update(patch).eq('id', 1);
        const { data } = await db.from('practitioner_settings').select('practitioner_name, practice_timezone, default_buffer_minutes, min_notice_hours, max_horizon_days, slot_interval_minutes, hold_duration_minutes, public_booking_enabled, business_email, business_phone, whatsapp_number, atms_membership_number, google_calendar_connected, google_calendar_id, google_calendar_email, google_last_sync_at, google_sync_error').eq('id', 1).maybeSingle();
        return jsonResponse(req, data, 200, true);
      }
    }

    // --- 7. Google Calendar OAuth (DB-backed CSRF + PKCE) ---
    if (req.method === 'GET' && path === '/integrations/google-calendar/connect') {
      const state = generateSecureToken(24);
      const { authUrl, codeVerifier } = await buildGoogleAuthUrl(state);
      await db.from('oauth_states').insert({
        state_hash: await sha256Hex(state),
        code_verifier: codeVerifier,
        expires_at_utc: new Date(Date.now() + 10 * 60_000).toISOString(),
      });
      return jsonResponse(req, { auth_url: authUrl }, 200, true);
    }
    if (req.method === 'POST' && path === '/integrations/google-calendar/disconnect') {
      const { data: prac } = await db.from('practitioner_settings').select('google_refresh_token_encrypted').eq('id', 1).maybeSingle();
      if (prac?.google_refresh_token_encrypted) await revokeGoogleToken(prac.google_refresh_token_encrypted);
      await db.from('practitioner_settings').update({
        google_calendar_connected: false,
        google_refresh_token_encrypted: null,
        google_calendar_id: null,
        google_calendar_email: null,
        google_last_sync_at: null,
        updated_at: nowIso,
      }).eq('id', 1);
      return jsonResponse(req, { connected: false }, 200, true);
    }
    if (req.method === 'POST' && path === '/integrations/google-calendar/sync') {
      const { data: prac } = await db.from('practitioner_settings').select('*').eq('id', 1).maybeSingle();
      if (!prac?.google_calendar_connected || !prac.google_refresh_token_encrypted) {
        return jsonResponse(req, { busy_intervals_cached: 0 }, 200, true);
      }
      const now = new Date();
      const horizon = new Date(now.getTime() + (Number(prac.max_horizon_days || 60) + 2) * 86400_000);
      const busy = await fetchGoogleFreeBusy(prac.google_refresh_token_encrypted, prac.google_calendar_id || 'primary', now.toISOString(), horizon.toISOString());
      await db.from('calendar_busy_cache').delete().neq('id', '');
      if (busy.length > 0) {
        await db.from('calendar_busy_cache').insert(busy.map(([s, e]) => ({ id: crypto.randomUUID(), start_utc: s, end_utc: e, synced_at_utc: nowIso })));
      }
      await db.from('practitioner_settings').update({ google_last_sync_at: nowIso, google_sync_error: null }).eq('id', 1);
      return jsonResponse(req, { busy_intervals_cached: busy.length }, 200, true);
    }

    // --- 8. Outbox Tasks ---
    if (req.method === 'GET' && path === '/outbox-tasks') {
      const { data } = await db.from('outbox_tasks').select('id, task_type, status, attempts, max_attempts, last_error, run_after_utc, created_at').order('created_at', { ascending: false }).limit(50);
      return jsonResponse(req, data || [], 200, true);
    }
    const obRetry = path.match(/^\/outbox-tasks\/([^/]+)\/retry$/);
    if (obRetry && req.method === 'POST') {
      await db.from('outbox_tasks').update({ status: 'PENDING', attempts: 0, run_after_utc: nowIso, locked_until_utc: null, updated_at: nowIso }).eq('id', obRetry[1]);
      return jsonResponse(req, { task_id: obRetry[1], status: 'PENDING' }, 200, true);
    }

    // --- 9. Blogs & Education CMS ---
    if (req.method === 'POST' && path === '/blogs/upload-cover') {
      const form = await req.formData();
      const file = form.get('file');
      if (!(file instanceof File)) return errorResponse(req, 400, 'VALIDATION_ERROR', 'Image file required.', true);
      if (file.size === 0 || file.size > 5 * 1024 * 1024) return errorResponse(req, 400, 'VALIDATION_ERROR', 'Image must be <= 5 MB.', true);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const detected = detectImageFormat(bytes);
      if (!detected) return errorResponse(req, 400, 'VALIDATION_ERROR', 'Only valid JPEG, PNG, and WebP images are supported.', true);
      const objectPath = `covers/${crypto.randomUUID()}.${detected.ext}`;
      const { error: upErr } = await db.storage.from('blog-covers').upload(objectPath, bytes, { contentType: detected.contentType, upsert: false });
      if (upErr) throw upErr;
      const { data: pub } = db.storage.from('blog-covers').getPublicUrl(objectPath);
      return jsonResponse(req, { image_url: pub.publicUrl, object_path: objectPath }, 200, true);
    }
    if (req.method === 'GET' && path === '/blogs') {
      const { data } = await db.from('blog_posts').select('*').order('is_featured', { ascending: false }).order('created_at', { ascending: false });
      return jsonResponse(req, (data || []).map((r) => ({ ...r, content: r.content_json || [], key_takeaways: r.key_takeaways_json || [] })), 200, true);
    }
    if (req.method === 'POST' && path === '/blogs') {
      const b = await req.json();
      const content = (Array.isArray(b.content) ? b.content : []).map(stripHtml).filter(Boolean);
      if (!content.length) return errorResponse(req, 400, 'VALIDATION_ERROR', 'Article content required.', true);
      const { data, error } = await db.from('blog_posts').insert({
        id: crypto.randomUUID(),
        slug: `${slugify(b.slug || b.title)}-${crypto.randomUUID().slice(0, 4)}`,
        post_type: b.post_type === 'education' ? 'education' : 'blog',
        category: stripHtml(b.category),
        title: stripHtml(b.title),
        date_label: stripHtml(b.date_label) || new Date().toLocaleString('en-US', { month: 'short', year: 'numeric' }).toUpperCase(),
        read_time: stripHtml(b.read_time || '5 min read'),
        summary: stripHtml(b.summary),
        author: stripHtml(b.author || 'Selvi Vijayalakshmi Subramanian'),
        author_role: stripHtml(b.author_role || 'Nutritional Medicine Practitioner'),
        image_url: validateImageUrlScheme(b.image_url),
        content_json: content,
        key_takeaways_json: (Array.isArray(b.key_takeaways) ? b.key_takeaways : []).map(stripHtml).filter(Boolean),
        is_published: b.is_published !== false,
        is_featured: false,
        created_at: nowIso,
        updated_at: nowIso,
      }).select().single();
      if (error) return errorResponse(req, 400, 'VALIDATION_ERROR', error.message, true);
      return jsonResponse(req, { ...data, content: data.content_json, key_takeaways: data.key_takeaways_json }, 200, true);
    }
    const blogMatch = path.match(/^\/blogs\/([^/]+)(?:\/(pin|unpin))?$/);
    if (blogMatch) {
      const postId = blogMatch[1];
      const action = blogMatch[2] || '';
      if (req.method === 'PATCH' && !action) {
        const b = await req.json();
        const patch: Record<string, unknown> = { updated_at: nowIso };
        if (b.category !== undefined) patch.category = stripHtml(b.category);
        if (b.title !== undefined) patch.title = stripHtml(b.title);
        if (b.date_label !== undefined) patch.date_label = stripHtml(b.date_label);
        if (b.read_time !== undefined) patch.read_time = stripHtml(b.read_time);
        if (b.summary !== undefined) patch.summary = stripHtml(b.summary);
        if (b.author !== undefined) patch.author = stripHtml(b.author);
        if (b.author_role !== undefined) patch.author_role = stripHtml(b.author_role);
        if (b.image_url !== undefined) patch.image_url = validateImageUrlScheme(b.image_url);
        if (Array.isArray(b.content)) patch.content_json = b.content.map(stripHtml).filter(Boolean);
        if (Array.isArray(b.key_takeaways)) patch.key_takeaways_json = b.key_takeaways.map(stripHtml).filter(Boolean);
        if (b.is_published !== undefined) {
          patch.is_published = Boolean(b.is_published);
          if (!patch.is_published) patch.is_featured = false;
        }
        const { data, error } = await db.from('blog_posts').update(patch).eq('id', postId).select().single();
        if (error) return errorResponse(req, 400, 'VALIDATION_ERROR', error.message, true);
        return jsonResponse(req, { ...data, content: data.content_json, key_takeaways: data.key_takeaways_json }, 200, true);
      }
      if (req.method === 'POST' && action === 'pin') {
        const { data: post } = await db.from('blog_posts').select('*').eq('id', postId).maybeSingle();
        if (!post) return errorResponse(req, 404, 'NOT_FOUND', 'Article not found.', true);
        if (!post.is_published) return errorResponse(req, 400, 'VALIDATION_ERROR', 'Only published articles can be pinned.', true);
        await db.from('blog_posts').update({ is_featured: false, updated_at: nowIso }).eq('post_type', post.post_type).eq('is_featured', true).neq('id', post.id);
        const { data } = await db.from('blog_posts').update({ is_featured: true, updated_at: nowIso }).eq('id', post.id).select().single();
        return jsonResponse(req, { ...data, content: data.content_json, key_takeaways: data.key_takeaways_json }, 200, true);
      }
      if (req.method === 'POST' && action === 'unpin') {
        const { data } = await db.from('blog_posts').update({ is_featured: false, updated_at: nowIso }).eq('id', postId).select().single();
        return jsonResponse(req, { ...data, content: data.content_json, key_takeaways: data.key_takeaways_json }, 200, true);
      }
      if (req.method === 'DELETE' && !action) {
        await db.from('blog_posts').delete().eq('id', postId);
        return jsonResponse(req, { deleted: true, id: postId }, 200, true);
      }
    }

    // --- 10. Google Reviews Visibility & Manual Review Management ---
    if (req.method === 'GET' && path === '/reviews') {
      const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit') || 50)));
      const offset = Math.max(0, Number(url.searchParams.get('offset') || 0));
      const { data, count } = await db
        .from('google_reviews')
        .select('*', { count: 'exact' })
        .order('reviewed_at_utc', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);
      return jsonResponse(req, { items: data || [], total: count || 0, limit, offset }, 200, true);
    }

    if (req.method === 'POST' && path === '/reviews') {
      const b = await req.json();
      const reviewerName = String(b.reviewer_name || '').trim();
      const rating = Number(b.rating);
      const reviewText = String(b.review_text || '').trim();
      const dateLabelRaw = b.review_date_label !== undefined && b.review_date_label !== null
        ? String(b.review_date_label).trim()
        : '';
      const reviewDateLabel = dateLabelRaw.length > 0 ? dateLabelRaw.slice(0, 60) : null;
      const isVisible = b.is_visible === undefined ? true : Boolean(b.is_visible);

      if (!reviewerName || reviewerName.length > 120) {
        return errorResponse(req, 400, 'VALIDATION_ERROR', 'Reviewer name is required (max 120 characters).', true);
      }
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return errorResponse(req, 400, 'VALIDATION_ERROR', 'Star rating must be a whole number from 1 to 5.', true);
      }
      if (!reviewText || reviewText.length > 5000) {
        return errorResponse(req, 400, 'VALIDATION_ERROR', 'Review content is required (max 5000 characters).', true);
      }

      // Guard against accidental duplicate manual entries
      const { data: existingRows } = await db
        .from('google_reviews')
        .select('id, reviewer_name, review_text');
      const normName = reviewerName.toLowerCase();
      const normText = reviewText.replace(/\s+/g, ' ').toLowerCase();
      const duplicate = (existingRows || []).find(
        (r) =>
          String(r.reviewer_name || '').trim().toLowerCase() === normName &&
          String(r.review_text || '').replace(/\s+/g, ' ').trim().toLowerCase() === normText
      );
      if (duplicate) {
        return errorResponse(req, 409, 'DUPLICATE_REVIEW', 'This review already exists in Google Reviews.', true);
      }

      const id = crypto.randomUUID();
      const googleReviewId = `manual:google:${slugify(reviewerName).slice(0, 48)}-${id.slice(0, 8)}`;
      const { data, error } = await db
        .from('google_reviews')
        .insert({
          id,
          google_review_id: googleReviewId,
          source: 'GOOGLE',
          reviewer_name: reviewerName,
          location: 'Google Review',
          rating,
          quote_title: null,
          review_text: reviewText,
          review_date_label: reviewDateLabel,
          reviewed_at_utc: null,
          is_visible: isVisible,
          created_at: nowIso,
          updated_at: nowIso,
        })
        .select()
        .single();
      if (error) throw error;
      await db.from('audit_logs').insert({
        id: crypto.randomUUID(),
        actor_type: 'ADMIN',
        actor_id: admin.id,
        action: 'review.manual_created',
        entity_type: 'google_review',
        entity_id: data.id,
        metadata_json: { rating: data.rating, is_visible: data.is_visible, source: 'manual' },
        created_at: nowIso,
      });
      return jsonResponse(req, data, 201, true);
    }

    const revMatch = path.match(/^\/reviews\/([^/]+)\/visibility$/);
    if (revMatch && req.method === 'PATCH') {
      const b = await req.json();
      const { data, error } = await db.from('google_reviews').update({ is_visible: Boolean(b.is_visible), updated_at: nowIso }).eq('id', revMatch[1]).select().single();
      if (error || !data) return errorResponse(req, 404, 'NOT_FOUND', 'Review not found.', true);
      await db.from('audit_logs').insert({ id: crypto.randomUUID(), actor_type: 'ADMIN', actor_id: admin.id, action: 'review.visibility_updated', entity_type: 'google_review', entity_id: data.id, metadata_json: { is_visible: data.is_visible }, created_at: nowIso });
      return jsonResponse(req, data, 200, true);
    }

    const revIdMatch = path.match(/^\/reviews\/([^/]+)$/);
    if (revIdMatch && (req.method === 'PATCH' || req.method === 'DELETE')) {
      const reviewId = decodeURIComponent(revIdMatch[1]);
      const { data: existing } = await db.from('google_reviews').select('*').eq('id', reviewId).maybeSingle();
      if (!existing) return errorResponse(req, 404, 'NOT_FOUND', 'Review not found.', true);
      if (!String(existing.google_review_id || '').startsWith('manual:')) {
        return errorResponse(req, 403, 'FORBIDDEN', 'Only manually imported reviews can be edited or deleted.', true);
      }

      if (req.method === 'PATCH') {
        const b = await req.json();
        const reviewerName = b.reviewer_name !== undefined ? String(b.reviewer_name).trim() : String(existing.reviewer_name);
        const rating = b.rating !== undefined ? Number(b.rating) : Number(existing.rating);
        const reviewText = b.review_text !== undefined ? String(b.review_text).trim() : String(existing.review_text);
        const reviewDateLabel = b.review_date_label !== undefined
          ? (b.review_date_label && String(b.review_date_label).trim() ? String(b.review_date_label).trim().slice(0, 60) : null)
          : existing.review_date_label;
        const isVisible = b.is_visible !== undefined ? Boolean(b.is_visible) : Boolean(existing.is_visible);

        if (!reviewerName || reviewerName.length > 120) {
          return errorResponse(req, 400, 'VALIDATION_ERROR', 'Reviewer name is required (max 120 characters).', true);
        }
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
          return errorResponse(req, 400, 'VALIDATION_ERROR', 'Star rating must be a whole number from 1 to 5.', true);
        }
        if (!reviewText || reviewText.length > 5000) {
          return errorResponse(req, 400, 'VALIDATION_ERROR', 'Review content is required (max 5000 characters).', true);
        }

        const { data, error } = await db
          .from('google_reviews')
          .update({
            reviewer_name: reviewerName,
            rating,
            review_text: reviewText,
            review_date_label: reviewDateLabel,
            is_visible: isVisible,
            updated_at: nowIso,
          })
          .eq('id', reviewId)
          .select()
          .single();
        if (error) throw error;
        await db.from('audit_logs').insert({
          id: crypto.randomUUID(),
          actor_type: 'ADMIN',
          actor_id: admin.id,
          action: 'review.manual_updated',
          entity_type: 'google_review',
          entity_id: data.id,
          metadata_json: { rating: data.rating, is_visible: data.is_visible },
          created_at: nowIso,
        });
        return jsonResponse(req, data, 200, true);
      }

      if (req.method === 'DELETE') {
        const { error } = await db.from('google_reviews').delete().eq('id', reviewId);
        if (error) throw error;
        await db.from('audit_logs').insert({
          id: crypto.randomUUID(),
          actor_type: 'ADMIN',
          actor_id: admin.id,
          action: 'review.manual_deleted',
          entity_type: 'google_review',
          entity_id: reviewId,
          metadata_json: { source: 'manual' },
          created_at: nowIso,
        });
        return jsonResponse(req, { deleted: true, id: reviewId }, 200, true);
      }
    }

    return errorResponse(req, 404, 'NOT_FOUND', `Admin route not found: ${req.method} ${path}`, true);
  } catch (err) {
    const e = err as { status?: number; code?: string; message?: string };
    return errorResponse(req, e.status || 500, e.code || 'INTERNAL_ERROR', e.message || 'Admin error', true);
  }
});
