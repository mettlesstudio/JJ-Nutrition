import {
  buildResendPayload,
  enqueueNotificationOnce,
  formatAustraliaTime,
  resolveRefundTransition,
  sendCancellationOutcomeEmail,
  sendClientConfirmationEmail,
  sendPractitionerNotificationEmail,
} from './email.ts';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

Deno.test('Australian DST formatting (AEDT summer vs AEST winter)', () => {
  const summer = formatAustraliaTime('2026-12-28T00:00:00Z', 'Australia/Sydney');
  const winter = formatAustraliaTime('2027-07-15T00:00:00Z', 'Australia/Sydney');
  assert(summer.includes('11:00 am') && summer.includes('AEDT'), `Unexpected summer label: ${summer}`);
  assert(winter.includes('10:00 am') && winter.includes('AEST'), `Unexpected winter label: ${winter}`);
});

Deno.test('EMAIL_REPLY_TO_ADDRESS defaults and overrides cleanly', () => {
  Deno.env.delete('EMAIL_REPLY_TO_ADDRESS');
  const def = buildResendPayload({ to: 'a@example.test', subject: 'S', text: 'T', html: '<p>H</p>' });
  assert(def.reply_to === 'info@jjnutrition.com.au', `Expected default reply_to, got ${def.reply_to}`);

  Deno.env.set('EMAIL_REPLY_TO_ADDRESS', 'support@jjnutrition.com.au');
  const custom = buildResendPayload({ to: 'a@example.test', subject: 'S', text: 'T', html: '<p>H</p>' });
  assert(custom.reply_to === 'support@jjnutrition.com.au', `Expected custom reply_to, got ${custom.reply_to}`);
  Deno.env.delete('EMAIL_REPLY_TO_ADDRESS');
});

Deno.test('Confirmation email includes verified Fee Paid, branding, reply_to, and Idempotency-Key', async () => {
  const originalFetch = globalThis.fetch;
  const captured: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
  Deno.env.set('EMAIL_PROVIDER', 'resend');
  Deno.env.set('RESEND_API_KEY', 're_mock_test_only');
  Deno.env.set('EMAIL_FROM_ADDRESS', 'bookings@jjnutrition.com.au');
  Deno.env.set('EMAIL_FROM_NAME', 'JJ Nutrition');
  Deno.env.set('EMAIL_REPLY_TO_ADDRESS', 'info@jjnutrition.com.au');

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    captured.push({
      url: String(input),
      headers: (init?.headers || {}) as Record<string, string>,
      body: JSON.parse(String(init?.body || '{}')),
    });
    return new Response(JSON.stringify({ id: 'mock_email_1' }), { status: 200 });
  }) as typeof fetch;

  try {
    const localTime = formatAustraliaTime('2026-12-28T00:00:00Z', 'Australia/Sydney');
    await sendClientConfirmationEmail({
      toEmail: 'synthetic@example.test',
      bookingReference: 'JJN-2026-TEST01',
      consultationName: 'Initial Consultation (30 Minutes)',
      durationMinutes: 30,
      localTimeLabel: localTime,
      timezoneName: 'Australia/Sydney',
      feePaidCents: 10000,
      feePaidVerified: true,
      currency: 'AUD',
      intakeUrl: 'https://www.jjnutrition.com.au/intake/synthetic-token',
      meetUrl: 'https://meet.google.com/abc-defg-hij',
      idempotencyKey: 'confirm-client:task-123',
    });

    assert(captured.length === 1, 'Expected 1 mocked Resend call');
    assert(captured[0].headers['Idempotency-Key'] === 'confirm-client:task-123', 'Missing Idempotency-Key header');
    const p = captured[0].body;
    assert(p.reply_to === 'info@jjnutrition.com.au', 'Missing reply_to');
    const html = String(p.html);
    const text = String(p.text);
    for (const expected of ['JJN-2026-TEST01', '30 minutes', '11:00 am', 'Fee Paid', 'AUD $100.00', 'https://meet.google.com/abc-defg-hij']) {
      assert(html.includes(expected) && text.includes(expected), `Missing: ${expected}`);
    }

    // Unverified payment must NOT label anything as "Fee Paid"
    await sendClientConfirmationEmail({
      toEmail: 'synthetic@example.test',
      bookingReference: 'JJN-2026-UNVERIFIED',
      consultationName: 'Initial Consultation (30 Minutes)',
      durationMinutes: 30,
      localTimeLabel: localTime,
      timezoneName: 'Australia/Sydney',
      feePaidCents: null,
      feePaidVerified: false,
      currency: 'AUD',
      intakeUrl: 'https://www.jjnutrition.com.au/intake/synthetic-token',
      idempotencyKey: 'confirm-client:task-456',
    });
    assert(!String(captured[1].body.text).includes('Fee Paid'), 'Unverified email must NOT claim Fee Paid!');
    assert(String(captured[1].body.text).includes('Verification pending'), 'Missing pending verification label');

    // Practitioner notification escapes HTML XSS
    await sendPractitionerNotificationEmail('New Confirmed Booking — JJN-2026-TEST01', [
      'Reference: JJN-2026-TEST01',
      'Note: <script>alert(1)</script>',
    ], 'confirm-prac:task-123');
    assert(!String(captured[2].body.html).includes('<script>'), 'XSS not escaped');
    assert(captured[2].headers['Idempotency-Key'] === 'confirm-prac:task-123', 'Missing practitioner Idempotency-Key');
  } finally {
    globalThis.fetch = originalFetch;
    Deno.env.set('EMAIL_PROVIDER', 'log');
    Deno.env.delete('RESEND_API_KEY');
  }
});

Deno.test('Cancellation & refund emails clearly distinguish PENDING, APPROVED (initiated vs none), COMPLETED, DECLINED', async () => {
  const originalFetch = globalThis.fetch;
  const sent: Record<string, unknown>[] = [];
  Deno.env.set('EMAIL_PROVIDER', 'resend');
  Deno.env.set('RESEND_API_KEY', 're_mock_test_only');
  Deno.env.set('EMAIL_REPLY_TO_ADDRESS', 'info@jjnutrition.com.au');

  globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body || '{}')));
    return new Response(JSON.stringify({ id: 'mock' }), { status: 200 });
  }) as typeof fetch;

  try {
    await sendCancellationOutcomeEmail({ toEmail: 's@example.test', bookingReference: 'JJN-1', consultationName: 'Init 30', outcome: 'PENDING' });
    await sendCancellationOutcomeEmail({ toEmail: 's@example.test', bookingReference: 'JJN-2', consultationName: 'Init 30', outcome: 'APPROVED', refundAmountCents: 10000 });
    await sendCancellationOutcomeEmail({ toEmail: 's@example.test', bookingReference: 'JJN-3', consultationName: 'Init 30', outcome: 'APPROVED', refundAmountCents: 0 });
    await sendCancellationOutcomeEmail({ toEmail: 's@example.test', bookingReference: 'JJN-4', consultationName: 'Init 30', outcome: 'COMPLETED', refundAmountCents: 5000 });
    await sendCancellationOutcomeEmail({ toEmail: 's@example.test', bookingReference: 'JJN-5', consultationName: 'Init 30', outcome: 'DECLINED' });

    assert(String(sent[0].text).includes('Pending Review'), 'PENDING wrong');
    assert(String(sent[1].text).includes('Initiated') && !String(sent[1].text).includes('Refund Completed'), 'APPROVED initiated wrong');
    assert(String(sent[2].text).includes('No refund is applicable'), 'APPROVED zero wrong');
    assert(String(sent[3].text).includes('Refund Completed') && String(sent[3].text).includes('AUD $50.00'), 'COMPLETED wrong');
    assert(String(sent[4].text).includes('Remains Scheduled'), 'DECLINED wrong');
  } finally {
    globalThis.fetch = originalFetch;
    Deno.env.set('EMAIL_PROVIDER', 'log');
    Deno.env.delete('RESEND_API_KEY');
  }
});

Deno.test('resolveRefundTransition handles pending/zero, partial, duplicate, completed, and out-of-order delivery', () => {
  const zero = resolveRefundTransition({ existingRefundedCents: 0, existingStatus: 'SUCCEEDED', paymentAmountCents: 10000, incomingRefundedCents: 0 });
  assert(zero.action === 'IGNORE_STALE_OR_ZERO' && !zero.shouldNotifyCompleted, 'Zero refund must be ignored');

  const partial = resolveRefundTransition({ existingRefundedCents: 0, existingStatus: 'SUCCEEDED', paymentAmountCents: 10000, incomingRefundedCents: 5000 });
  assert(partial.action === 'APPLY' && partial.nextStatus === 'PARTIALLY_REFUNDED' && partial.shouldNotifyCompleted, 'Partial refund wrong');

  const dupPartial = resolveRefundTransition({ existingRefundedCents: 5000, existingStatus: 'PARTIALLY_REFUNDED', paymentAmountCents: 10000, incomingRefundedCents: 5000 });
  assert(dupPartial.action === 'IGNORE_STALE_OR_ZERO' && !dupPartial.shouldNotifyCompleted, 'Duplicate partial must be ignored');

  const full = resolveRefundTransition({ existingRefundedCents: 5000, existingStatus: 'PARTIALLY_REFUNDED', paymentAmountCents: 10000, incomingRefundedCents: 10000 });
  assert(full.action === 'APPLY' && full.nextStatus === 'REFUNDED' && full.shouldNotifyCompleted, 'Full refund wrong');

  const outOfOrder = resolveRefundTransition({ existingRefundedCents: 10000, existingStatus: 'REFUNDED', paymentAmountCents: 10000, incomingRefundedCents: 5000 });
  assert(outOfOrder.action === 'IGNORE_STALE_OR_ZERO' && outOfOrder.nextStatus === 'REFUNDED' && !outOfOrder.shouldNotifyCompleted, 'Out-of-order partial MUST NOT downgrade REFUNDED!');
});

Deno.test('Stable Idempotency-Key across retry and atomic 23505 handling in enqueueNotificationOnce', async () => {
  const originalFetch = globalThis.fetch;
  const keysSeen: string[] = [];
  Deno.env.set('EMAIL_PROVIDER', 'resend');
  Deno.env.set('RESEND_API_KEY', 're_mock_test_only');
  globalThis.fetch = (async (_u: RequestInfo | URL, init?: RequestInit) => {
    keysSeen.push((init?.headers as Record<string, string>)['Idempotency-Key']);
    return keysSeen.length === 1
      ? new Response('timeout', { status: 500 })
      : new Response(JSON.stringify({ id: 'ok' }), { status: 200 });
  }) as typeof fetch;

  try {
    let threw = false;
    try {
      await sendPractitionerNotificationEmail('Retry test', ['Line: 1'], 'stable-key-1');
    } catch {
      threw = true;
    }
    assert(threw, 'Expected first attempt to throw on 500');
    await sendPractitionerNotificationEmail('Retry test', ['Line: 1'], 'stable-key-1');
    assert(keysSeen.length === 2 && keysSeen[0] === 'stable-key-1' && keysSeen[1] === 'stable-key-1', 'Retry key must stay identical');
  } finally {
    globalThis.fetch = originalFetch;
    Deno.env.set('EMAIL_PROVIDER', 'log');
    Deno.env.delete('RESEND_API_KEY');
  }

  // Atomic unique-index simulation (Postgres 23505)
  const seen = new Set<string>();
  const mockDb = {
    from: (_tbl: string) => ({
      insert: async (row: { task_type: string; payload_json: { notification_key: string } }) => {
        const k = `${row.task_type}:${row.payload_json.notification_key}`;
        if (seen.has(k)) return { error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
        seen.add(k);
        return { error: null };
      },
    }),
  };

  const results = await Promise.all([
    enqueueNotificationOnce(mockDb, { taskType: 'SEND_CANCELLATION_OUTCOME_EMAIL', notificationKey: 'k1', payload: {}, nowIso: new Date().toISOString() }),
    enqueueNotificationOnce(mockDb, { taskType: 'SEND_CANCELLATION_OUTCOME_EMAIL', notificationKey: 'k1', payload: {}, nowIso: new Date().toISOString() }),
  ]);
  assert(results.filter(Boolean).length === 1 && seen.size === 1, 'Atomic 23505 dedup failed');

  // Non-23505 errors must propagate
  const errDb = {
    from: () => ({ insert: async () => ({ error: { code: '42P01', message: 'relation missing' } }) }),
  };
  let errPropagated = false;
  try {
    await enqueueNotificationOnce(errDb, { taskType: 'T', notificationKey: 'k2', payload: {}, nowIso: new Date().toISOString() });
  } catch {
    errPropagated = true;
  }
  assert(errPropagated, 'Non-23505 errors must not be swallowed');
});
