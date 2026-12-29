import { requireWorkerAuth } from '../_shared/auth.ts';
import { buildCorsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { getAdminDb } from '../_shared/db.ts';
import {
  formatAud,
  formatAustraliaTime,
  sendCancellationOutcomeEmail,
  sendClientConfirmationEmail,
  sendPractitionerNotificationEmail,
  type CancellationEmailOutcome,
} from '../_shared/email.ts';
import {
  buildDeterministicEventId,
  createPrivateEventWithMeet,
  deleteGoogleEvent,
  fetchGoogleFreeBusy,
  getGoogleEvent,
  updateGoogleEventTimes,
} from '../_shared/google-calendar.ts';
import {
  cancelStripePaymentIntent,
  createStripeRefund,
  retrieveStripePaymentIntent,
} from '../_shared/stripe.ts';

async function executeTask(task: Record<string, unknown>): Promise<void> {
  const db = getAdminDb();
  const payload = (task.payload_json || {}) as Record<string, unknown>;
  const taskId = String(task.id);
  const taskType = String(task.task_type);
  const attempts = Number(task.attempts || 1);
  const maxAttempts = Number(task.max_attempts || 5);
  const nowIso = new Date().toISOString();

  const { data: prac } = await db.from('practitioner_settings').select('*').eq('id', 1).maybeSingle();
  if (!prac) throw new Error('Practitioner settings missing');

  try {
    if (taskType === 'CREATE_GOOGLE_CALENDAR_EVENT') {
      const { data: booking } = await db
        .from('bookings')
        .select('*')
        .eq('id', String(payload.booking_id || ''))
        .maybeSingle();
      if (booking) {
        // Cancellation race guard: never create or recreate events for cancelled/expired bookings
        if (['CANCELLED', 'EXPIRED'].includes(booking.booking_status)) {
          // Intentionally no-op; task completes cleanly
        } else {
          const createMeet = booking.preferred_method === 'GOOGLE_MEET';
          if (booking.google_calendar_event_id && (!createMeet || booking.google_meet_url)) {
            const { error: updErr } = await db
              .from('bookings')
              .update({ meeting_status: 'CREATED', updated_at: nowIso })
              .eq('id', booking.id);
            if (updErr) throw updErr;
          } else {
            if (!prac.google_calendar_connected || !prac.google_refresh_token_encrypted) {
              await db.from('bookings').update({ meeting_status: 'FAILED', updated_at: nowIso }).eq('id', booking.id);
              throw new Error('Google Calendar is not connected.');
            }
            // If eventId is already persisted, poll existing event instead of calling events.insert again
            const result = booking.google_calendar_event_id
              ? await getGoogleEvent(
                  prac.google_refresh_token_encrypted,
                  prac.google_calendar_id || 'primary',
                  booking.google_calendar_event_id,
                  createMeet
                )
              : await createPrivateEventWithMeet({
                  encryptedRefresh: prac.google_refresh_token_encrypted,
                  calendarId: prac.google_calendar_id || 'primary',
                  startIso: booking.start_utc,
                  reservedUntilIso: booking.reserved_until_utc,
                  requestId: `jjn-${booking.id}`,
                  eventId: buildDeterministicEventId(booking.id),
                  bookingReference: booking.booking_reference,
                  createMeet,
                  timeZone: booking.local_timezone || 'Australia/Sydney',
                });

            // Persist eventId immediately and verify DB write before leaving PENDING state
            if (createMeet && result.conferenceStatus === 'PENDING') {
              const { error: pendErr } = await db
                .from('bookings')
                .update({
                  google_calendar_event_id: result.eventId,
                  google_meet_url: null,
                  meeting_status: 'PENDING',
                  updated_at: nowIso,
                })
                .eq('id', booking.id);
              if (pendErr) throw pendErr;
              throw new Error('Google Meet conference is still pending; retrying.');
            }

            const { error: saveErr } = await db
              .from('bookings')
              .update({
                google_calendar_event_id: result.eventId,
                google_meet_url: result.meetUrl,
                meeting_status: !createMeet || result.meetUrl ? 'CREATED' : 'FAILED',
                updated_at: nowIso,
              })
              .eq('id', booking.id);
            if (saveErr) throw saveErr;

            // Post-insert cancellation race guard: if booking was cancelled/expired while
            // Google Calendar API call was in flight, delete the newly created event immediately.
            const { data: recheck } = await db
              .from('bookings')
              .select('booking_status')
              .eq('id', booking.id)
              .maybeSingle();
            if (recheck && ['CANCELLED', 'EXPIRED'].includes(recheck.booking_status)) {
              await deleteGoogleEvent(
                prac.google_refresh_token_encrypted,
                prac.google_calendar_id || 'primary',
                result.eventId
              );
              return;
            }
            if (createMeet && !result.meetUrl) {
              throw new Error('Google Meet conference creation failed.');
            }
          }
        }
      }
    } else if (taskType === 'UPDATE_GOOGLE_CALENDAR_EVENT') {
      const { data: booking } = await db.from('bookings').select('*').eq('id', String(payload.booking_id || '')).maybeSingle();
      if (booking && payload.event_id && prac.google_calendar_connected && prac.google_refresh_token_encrypted) {
        await updateGoogleEventTimes(
          prac.google_refresh_token_encrypted,
          prac.google_calendar_id || 'primary',
          String(payload.event_id),
          booking.start_utc,
          booking.reserved_until_utc
        );
      }
    } else if (taskType === 'DELETE_GOOGLE_CALENDAR_EVENT') {
      if (payload.event_id && prac.google_calendar_connected && prac.google_refresh_token_encrypted) {
        await deleteGoogleEvent(
          prac.google_refresh_token_encrypted,
          prac.google_calendar_id || 'primary',
          String(payload.event_id)
        );
      }
    } else if (taskType === 'SEND_BOOKING_CONFIRMATION_EMAILS') {
      const { data: booking } = await db.from('bookings').select('*').eq('id', String(payload.booking_id || '')).maybeSingle();
      if (booking) {
        const tz = booking.local_timezone || 'Australia/Sydney';
        const localLabel = formatAustraliaTime(booking.start_utc, tz);
        const { data: pay } = await db.from('payments').select('status, amount_cents, currency').eq('booking_id', booking.id).maybeSingle();
        const isVerifiedPaid = Boolean(
          pay && ['SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(pay.status)
        );
        const verifiedFeeCents = isVerifiedPaid && pay ? Number(pay.amount_cents) : null;
        const verifiedCurrency = String(pay?.currency || booking.currency_snapshot || 'AUD');

        if (payload.client_email) {
          await sendClientConfirmationEmail({
            toEmail: String(payload.client_email),
            bookingReference: booking.booking_reference,
            consultationName: booking.consultation_name_snapshot,
            durationMinutes: Number(booking.duration_minutes),
            localTimeLabel: localLabel,
            timezoneName: tz,
            feePaidCents: verifiedFeeCents,
            feePaidVerified: isVerifiedPaid,
            currency: verifiedCurrency,
            intakeUrl: String(payload.intake_url || ''),
            meetUrl: booking.google_meet_url,
            idempotencyKey: `confirm-client:${taskId}`,
          });
        }
        await sendPractitionerNotificationEmail(
          `New Confirmed Booking — ${booking.booking_reference}`,
          [
            `Reference: ${booking.booking_reference}`,
            `Consultation: ${booking.consultation_name_snapshot}`,
            `Duration: ${booking.duration_minutes} minutes`,
            `When: ${localLabel} (${tz})`,
            isVerifiedPaid && verifiedFeeCents !== null
              ? `Fee Paid: ${formatAud(verifiedFeeCents, verifiedCurrency)}`
              : 'Payment Status: Verification pending',
          ],
          `confirm-prac:${taskId}`
        );
      }
    } else if (taskType === 'HANDLE_LATE_PAYMENT_CONFLICT') {
      const { data: booking } = await db.from('bookings').select('*').eq('id', String(payload.booking_id || '')).maybeSingle();
      if (booking && payload.provider_payment_id) {
        await createStripeRefund({
          paymentIntentId: String(payload.provider_payment_id),
          amountCents: Number(booking.price_snapshot_cents),
          reason: 'Late payment after reservation hold expired',
          idempotencyKey: `late-refund:${booking.id}`,
        });
        await sendPractitionerNotificationEmail(
          `URGENT: Late Payment Conflict — ${booking.booking_reference}`,
          [
            `Booking ${booking.booking_reference} received a late payment after hold expiry.`,
            'Automatic refund & incident logged for review.',
          ],
          `late-conflict:${taskId}`
        );
      }
    } else if (taskType === 'SEND_CANCELLATION_REQUEST_EMAILS') {
      const { data: booking } = await db.from('bookings').select('*').eq('id', String(payload.booking_id || '')).maybeSingle();
      if (booking && payload.client_email) {
        const notifKey = String(payload.notification_key || taskId);
        await sendCancellationOutcomeEmail({
          toEmail: String(payload.client_email),
          bookingReference: booking.booking_reference,
          consultationName: booking.consultation_name_snapshot,
          outcome: 'PENDING',
          currency: String(booking.currency_snapshot || 'AUD'),
          note: payload.note ? String(payload.note) : null,
          idempotencyKey: `cancel-req:${notifKey}`,
        });
      }
    } else if (taskType === 'SEND_CANCELLATION_OUTCOME_EMAIL') {
      const { data: booking } = await db.from('bookings').select('*').eq('id', String(payload.booking_id || '')).maybeSingle();
      if (booking && payload.client_email) {
        const notifKey = String(payload.notification_key || taskId);
        const rawOutcome = String(payload.outcome || 'APPROVED').toUpperCase();
        const outcome: CancellationEmailOutcome =
          rawOutcome === 'COMPLETED' || rawOutcome === 'DECLINED' || rawOutcome === 'PENDING'
            ? rawOutcome
            : 'APPROVED';
        const { data: pay } = await db.from('payments').select('refund_amount_cents, currency').eq('booking_id', booking.id).maybeSingle();
        const verifiedRefundCents =
          payload.refund_amount_cents !== undefined
            ? Number(payload.refund_amount_cents)
            : Number(pay?.refund_amount_cents || 0);
        await sendCancellationOutcomeEmail({
          toEmail: String(payload.client_email),
          bookingReference: booking.booking_reference,
          consultationName: booking.consultation_name_snapshot,
          outcome,
          refundAmountCents: verifiedRefundCents,
          currency: String(pay?.currency || booking.currency_snapshot || 'AUD'),
          note: payload.note ? String(payload.note) : null,
          idempotencyKey: `cancel-outcome:${notifKey}`,
        });
      }
    } else if (taskType === 'SEND_RESCHEDULE_EMAIL') {
      const { data: booking } = await db.from('bookings').select('*').eq('id', String(payload.booking_id || '')).maybeSingle();
      if (booking && payload.client_email) {
        const tz = booking.local_timezone || 'Australia/Sydney';
        const { data: pay } = await db.from('payments').select('status, amount_cents, currency').eq('booking_id', booking.id).maybeSingle();
        const isVerifiedPaid = Boolean(
          pay && ['SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(pay.status)
        );
        await sendClientConfirmationEmail({
          toEmail: String(payload.client_email),
          bookingReference: booking.booking_reference,
          consultationName: booking.consultation_name_snapshot,
          durationMinutes: Number(booking.duration_minutes),
          localTimeLabel: formatAustraliaTime(booking.start_utc, tz),
          timezoneName: tz,
          feePaidCents: isVerifiedPaid && pay ? Number(pay.amount_cents) : null,
          feePaidVerified: isVerifiedPaid,
          currency: String(pay?.currency || booking.currency_snapshot || 'AUD'),
          intakeUrl: String(payload.intake_url || ''),
          meetUrl: booking.google_meet_url,
          idempotencyKey: `reschedule:${taskId}`,
        });
      }
    }

    await db
      .from('outbox_tasks')
      .update({ status: 'SUCCEEDED', last_error: null, locked_until_utc: null, updated_at: nowIso })
      .eq('id', taskId);
  } catch (err) {
    const msg = (err instanceof Error ? err.message : String(err)).slice(0, 1000);
    const nextStatus = attempts >= maxAttempts ? 'FAILED' : 'PENDING';
    const nextRunAfter = new Date(Date.now() + attempts * 2 * 60_000).toISOString();
    await db
      .from('outbox_tasks')
      .update({
        status: nextStatus,
        last_error: msg,
        locked_until_utc: null,
        run_after_utc: nextRunAfter,
        updated_at: nowIso,
      })
      .eq('id', taskId);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req) });
  }
  try {
    requireWorkerAuth(req);
    const path = new URL(req.url).pathname
      .replace(/^\/functions\/v1\/worker/, '')
      .replace(/^\/worker/, '') || '/';
    const db = getAdminDb();

    if (req.method === 'POST' && path === '/process-pending-outbox') {
      const { data: claimed, error } = await db.rpc('claim_outbox_tasks', {
        p_limit: 10,
        p_lease_seconds: 120,
      });
      if (error) throw error;
      for (const t of claimed || []) await executeTask(t);
      return jsonResponse(req, { processed: (claimed || []).length });
    }

    if (req.method === 'POST' && path === '/process-outbox-task') {
      const body = await req.json().catch(() => ({}));
      if (!body.task_id) return errorResponse(req, 400, 'VALIDATION_ERROR', 'task_id required.');
      const { data: task } = await db.from('outbox_tasks').select('*').eq('id', body.task_id).maybeSingle();
      if (!task) return errorResponse(req, 404, 'NOT_FOUND', 'Task not found.');
      await executeTask({ ...task, attempts: Number(task.attempts || 0) + 1 });
      const { data: updated } = await db.from('outbox_tasks').select('id, status, attempts, last_error').eq('id', body.task_id).maybeSingle();
      return jsonResponse(req, updated);
    }

    if (req.method === 'POST' && path === '/reconcile-holds') {
      const nowIso = new Date().toISOString();
      const { data: expired } = await db
        .from('bookings')
        .select('id, booking_status, payment_status')
        .eq('booking_status', 'HELD')
        .neq('payment_status', 'PROCESSING')
        .lte('hold_expires_at_utc', nowIso);

      let count = 0;
      for (const b of expired || []) {
        const { data: pay } = await db.from('payments').select('*').eq('booking_id', b.id).maybeSingle();
        if (pay?.provider_payment_id && Deno.env.get('STRIPE_SECRET_KEY')) {
          const pi = await retrieveStripePaymentIntent(pay.provider_payment_id).catch(() => null);
          if (pi?.status === 'succeeded' || pi?.status === 'processing') continue;
          await cancelStripePaymentIntent(pay.provider_payment_id).catch(() => {});
        }
        if (pay) await db.from('payments').update({ status: 'CANCELLED', updated_at: nowIso }).eq('id', pay.id);
        await db.from('bookings').update({ booking_status: 'EXPIRED', payment_status: 'CANCELLED', updated_at: nowIso }).eq('id', b.id);
        count++;
      }
      return jsonResponse(req, { reconciled: count });
    }

    if (req.method === 'POST' && path === '/sync-calendar-busy') {
      const { data: prac } = await db.from('practitioner_settings').select('*').eq('id', 1).maybeSingle();
      if (!prac?.google_calendar_connected || !prac.google_refresh_token_encrypted) {
        return jsonResponse(req, { busy_intervals_cached: 0, skipped: true });
      }
      const now = new Date();
      const horizon = new Date(now.getTime() + (Number(prac.max_horizon_days || 60) + 2) * 86400_000);
      const busy = await fetchGoogleFreeBusy(
        prac.google_refresh_token_encrypted,
        prac.google_calendar_id || 'primary',
        now.toISOString(),
        horizon.toISOString()
      );
      await db.from('calendar_busy_cache').delete().neq('id', '');
      if (busy.length > 0) {
        await db.from('calendar_busy_cache').insert(
          busy.map(([s, e]) => ({
            id: crypto.randomUUID(),
            start_utc: s,
            end_utc: e,
            synced_at_utc: now.toISOString(),
          }))
        );
      }
      await db
        .from('practitioner_settings')
        .update({ google_last_sync_at: now.toISOString(), google_sync_error: null })
        .eq('id', 1);
      return jsonResponse(req, { busy_intervals_cached: busy.length });
    }

    return errorResponse(req, 404, 'NOT_FOUND', `Worker route not found: ${path}`);
  } catch (err) {
    const e = err as { status?: number; code?: string; message?: string };
    return errorResponse(req, e.status || 500, e.code || 'INTERNAL_ERROR', e.message || 'Worker error');
  }
});
