import { buildCorsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { generateSecureToken, sha256Hex, verifyStripeWebhookSignature } from '../_shared/crypto.ts';
import { getAdminDb } from '../_shared/db.ts';
import { enqueueNotificationOnce, resolveRefundTransition } from '../_shared/email.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return errorResponse(req, 405, 'METHOD_NOT_ALLOWED', 'Only POST is supported.');
  }

  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET') || '';
  if (!webhookSecret) {
    return errorResponse(req, 503, 'WEBHOOK_NOT_CONFIGURED', 'Stripe webhook secret is not configured.');
  }
  const sigHeader = req.headers.get('stripe-signature') || '';
  const payloadText = await req.text();
  const valid = await verifyStripeWebhookSignature(payloadText, sigHeader, webhookSecret);
  if (!valid) {
    return errorResponse(req, 400, 'INVALID_SIGNATURE', 'Invalid Stripe webhook signature.');
  }

  let event: { id: string; type: string; data?: { object?: Record<string, unknown> } };
  try {
    event = JSON.parse(payloadText);
  } catch {
    return errorResponse(req, 400, 'INVALID_PAYLOAD', 'Malformed JSON payload.');
  }

  const db = getAdminDb();

  // Idempotency deduplication via UNIQUE webhook_events.provider_event_id
  const nowIsoEarly = new Date().toISOString();
  const { error: evtErr } = await db.from('webhook_events').insert({
    id: crypto.randomUUID(),
    provider: 'stripe',
    provider_event_id: event.id,
    event_type: event.type,
    payload_json: { id: event.id, type: event.type },
    processed_at_utc: nowIsoEarly,
  });
  if (evtErr) {
    if (evtErr.code === '23505') {
      return jsonResponse(req, { received: true, duplicate: true });
    }
    throw evtErr;
  }

  const obj = event.data?.object || {};
  const paymentIntentId = String(
    event.type === 'charge.refunded' ? obj.payment_intent || '' : obj.id || ''
  );
  if (!paymentIntentId) {
    return jsonResponse(req, { received: true, ignored: true });
  }

  const { data: payment } = await db
    .from('payments')
    .select('*')
    .eq('provider_payment_id', paymentIntentId)
    .maybeSingle();
  if (!payment) return jsonResponse(req, { received: true, unmatched: true });

  const { data: booking } = await db
    .from('bookings')
    .select('*')
    .eq('id', payment.booking_id)
    .maybeSingle();
  if (!booking) return jsonResponse(req, { received: true, unmatched: true });

  const nowIso = new Date().toISOString();

  if (event.type === 'payment_intent.succeeded' && payment.status !== 'SUCCEEDED') {
    // Defense-in-depth amount & currency verification (fixes audit finding F-4)
    const receivedAmount = Number(obj.amount_received ?? obj.amount);
    const receivedCurrency = String(obj.currency || '').toLowerCase();
    const expectedCurrency = String(payment.currency || 'AUD').toLowerCase();
    if (receivedAmount !== Number(payment.amount_cents) || receivedCurrency !== expectedCurrency) {
      await db.from('payment_incidents').insert({
        id: crypto.randomUUID(),
        booking_id: booking.id,
        provider_payment_id: payment.provider_payment_id,
        incident_type: 'AMOUNT_OR_CURRENCY_MISMATCH',
        amount_cents: Number.isFinite(receivedAmount) ? receivedAmount : 0,
        resolution_status: 'OPEN',
        notes: `Expected ${payment.amount_cents} ${expectedCurrency}, got ${receivedAmount} ${receivedCurrency}`,
        created_at: nowIso,
      });
      return jsonResponse(req, { received: true, mismatch: true });
    }

    // Check late payment conflict
    const { data: conflicts } = await db
      .from('bookings')
      .select('id')
      .neq('id', booking.id)
      .in('booking_status', ['HELD', 'CONFIRMED', 'CANCELLATION_REQUESTED'])
      .lt('start_utc', booking.reserved_until_utc)
      .gt('reserved_until_utc', booking.start_utc)
      .limit(1);

    if ((conflicts && conflicts.length > 0) || ['EXPIRED', 'CANCELLED'].includes(booking.booking_status)) {
      await db.from('payments').update({ status: 'SUCCEEDED', paid_at_utc: nowIso, updated_at: nowIso }).eq('id', payment.id);
      await db.from('bookings').update({ payment_status: 'SUCCEEDED', updated_at: nowIso }).eq('id', booking.id);
      await db.from('payment_incidents').insert({
        id: crypto.randomUUID(),
        booking_id: booking.id,
        provider_payment_id: payment.provider_payment_id,
        incident_type: 'LATE_PAYMENT_CONFLICT',
        amount_cents: payment.amount_cents,
        resolution_status: 'OPEN',
        notes: 'Payment succeeded after hold expired or slot was claimed by another booking.',
        created_at: nowIso,
      });
      await db.from('outbox_tasks').insert({
        id: crypto.randomUUID(),
        task_type: 'HANDLE_LATE_PAYMENT_CONFLICT',
        payload_json: { booking_id: booking.id, payment_id: payment.id, provider_payment_id: payment.provider_payment_id },
        status: 'PENDING',
        attempts: 0,
        max_attempts: 5,
        run_after_utc: nowIso,
        created_at: nowIso,
        updated_at: nowIso,
      });
      return jsonResponse(req, { received: true, conflict: true });
    }

    // Confirm booking atomically + create intake token + enqueue ordered outbox tasks
    await db.from('payments').update({ status: 'SUCCEEDED', paid_at_utc: nowIso, updated_at: nowIso }).eq('id', payment.id);
    await db
      .from('bookings')
      .update({
        payment_status: 'SUCCEEDED',
        booking_status: 'CONFIRMED',
        hold_expires_at_utc: null,
        meeting_status: booking.preferred_method === 'GOOGLE_MEET' ? 'PENDING' : 'NOT_REQUESTED',
        updated_at: nowIso,
      })
      .eq('id', booking.id);

    const rawIntakeToken = generateSecureToken(32);
    const intakeHash = await sha256Hex(rawIntakeToken);
    const frontendBase = (Deno.env.get('FRONTEND_BASE_URL') || 'https://www.jjnutrition.com.au').replace(/\/$/, '');
    const ttlDays = Number(Deno.env.get('INTAKE_TOKEN_TTL_DAYS') || 7);
    await db.from('intake_tokens').insert({
      id: crypto.randomUUID(),
      booking_id: booking.id,
      token_hash: intakeHash,
      expires_at_utc: new Date(Date.now() + ttlDays * 86400_000).toISOString(),
      created_at: nowIso,
    });

    const { data: client } = await db.from('clients').select('email').eq('id', booking.client_id).maybeSingle();
    const tasksToInsert = [];
    if (booking.preferred_method === 'GOOGLE_MEET') {
      tasksToInsert.push({
        id: crypto.randomUUID(),
        task_type: 'CREATE_GOOGLE_CALENDAR_EVENT',
        payload_json: { booking_id: booking.id },
        status: 'PENDING',
        attempts: 0,
        max_attempts: 5,
        run_after_utc: nowIso,
        created_at: nowIso,
        updated_at: nowIso,
      });
    }
    tasksToInsert.push({
      id: crypto.randomUUID(),
      task_type: 'SEND_BOOKING_CONFIRMATION_EMAILS',
      payload_json: {
        booking_id: booking.id,
        client_email: client?.email || '',
        intake_url: `${frontendBase}/intake/${rawIntakeToken}`,
      },
      status: 'PENDING',
      attempts: 0,
      max_attempts: 5,
      run_after_utc: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    });
    await db.from('outbox_tasks').insert(tasksToInsert);

    await db.from('audit_logs').insert({
      id: crypto.randomUUID(),
      actor_type: 'WEBHOOK',
      actor_id: payment.provider_payment_id,
      action: 'BOOKING_CONFIRMED',
      entity_type: 'booking',
      entity_id: booking.id,
      metadata_json: { booking_reference: booking.booking_reference },
      created_at: nowIso,
    });
  } else if (event.type === 'payment_intent.payment_failed') {
    // Keep booking HELD for card retry within the hold window
    if (!['SUCCEEDED', 'REFUNDED'].includes(payment.status)) {
      const reason = String((obj.last_payment_error as { message?: string } | undefined)?.message || '');
      await db.from('payments').update({ status: 'FAILED', failure_reason: reason, updated_at: nowIso }).eq('id', payment.id);
      await db.from('bookings').update({ payment_status: 'FAILED', updated_at: nowIso }).eq('id', booking.id);
    }
  } else if (event.type === 'payment_intent.canceled') {
    if (booking.booking_status === 'HELD' && !['SUCCEEDED', 'REFUNDED'].includes(payment.status)) {
      await db.from('payments').update({ status: 'CANCELLED', updated_at: nowIso }).eq('id', payment.id);
      await db.from('bookings').update({ payment_status: 'CANCELLED', booking_status: 'EXPIRED', updated_at: nowIso }).eq('id', booking.id);
    }
  } else if (event.type === 'charge.refunded') {
    // Reconcile dashboard-issued Stripe refunds monotonically (handles duplicate & out-of-order events)
    const transition = resolveRefundTransition({
      existingRefundedCents: Number(payment.refund_amount_cents || 0),
      existingStatus: String(payment.status || ''),
      paymentAmountCents: Number(payment.amount_cents || 0),
      incomingRefundedCents: Number(obj.amount_refunded ?? 0),
    });
    if (transition.action === 'IGNORE_STALE_OR_ZERO') {
      return jsonResponse(req, { received: true, stale_or_zero: true, event_type: event.type });
    }
    await db
      .from('payments')
      .update({
        refund_amount_cents: transition.nextRefundedCents,
        status: transition.nextStatus,
        updated_at: nowIso,
      })
      .eq('id', payment.id);
    await db.from('bookings').update({ payment_status: transition.nextStatus, updated_at: nowIso }).eq('id', booking.id);
    if (transition.shouldNotifyCompleted) {
      const { data: client } = await db.from('clients').select('email').eq('id', booking.client_id).maybeSingle();
      if (client?.email) {
        await enqueueNotificationOnce(db, {
          taskType: 'SEND_CANCELLATION_OUTCOME_EMAIL',
          notificationKey: `refund-completed:${booking.id}:${transition.nextRefundedCents}`,
          payload: {
            booking_id: booking.id,
            client_email: client.email,
            outcome: 'COMPLETED',
            refund_amount_cents: transition.nextRefundedCents,
            refund_status: transition.nextStatus,
          },
          nowIso,
        });
      }
    }
  }

  return jsonResponse(req, { received: true, duplicate: false, event_type: event.type });
});
