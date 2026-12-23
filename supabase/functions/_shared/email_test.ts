import {
  buildResendPayload,
  enqueueNotificationOnce,
  formatAustraliaTime,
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

Deno.test('Confirmation email payload contains all required fields, branding, reply_to, and escapes HTML', async () => {
  const originalFetch = globalThis.fetch;
  const captured: Array<{ url: string; body: Record<string, unknown> }> = [];
  Deno.env.set('EMAIL_PROVIDER', 'resend');
  Deno.env.set('RESEND_API_KEY', 're_mock_test_only');
  Deno.env.set('EMAIL_FROM_ADDRESS', 'bookings@jjnutrition.com.au');
  Deno.env.set('EMAIL_FROM_NAME', 'JJ Nutrition');
  Deno.env.set('EMAIL_REPLY_TO_ADDRESS', 'info@jjnutrition.com.au');

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    captured.push({
      url: String(input),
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
      currency: 'AUD',
      intakeUrl: 'https://www.jjnutrition.com.au/intake/synthetic-token',
      meetUrl: 'https://meet.google.com/abc-defg-hij',
    });

    assert(captured.length === 1, 'Expected 1 mocked Resend call');
    assert(captured[0].url === 'https://api.resend.com/emails', 'Wrong Resend URL');
    const p = captured[0].body;
    assert(p.reply_to === 'info@jjnutrition.com.au', 'Missing reply_to');
    assert(p.from === 'JJ Nutrition <bookings@jjnutrition.com.au>', 'Wrong from header');
    const html = String(p.html);
    const text = String(p.text);
    for (const expected of [
      'JJN-2026-TEST01',
      'Initial Consultation (30 Minutes)',
      '30 minutes',
      '11:00 am',
      'Australia/Sydney',
      'AUD $100.00',
      'https://meet.google.com/abc-defg-hij',
      'info@jjnutrition.com.au',
      'Selvi Vijayalakshmi Subramanian',
    ]) {
      assert(html.includes(expected), `HTML missing: ${expected}`);
      assert(text.includes(expected), `Text missing: ${expected}`);
    }
    assert(html.includes('#044AA3') && html.includes('max-width:600px'), 'Missing responsive branding');

    // Practitioner notification uses same branded layout & escapes HTML
    await sendPractitionerNotificationEmail('New Confirmed Booking — JJN-2026-TEST01', [
      'Reference: JJN-2026-TEST01',
      'Note: <script>alert(1)</script>',
      'Fee Paid: AUD $100.00',
    ]);
    assert(captured.length === 2, 'Expected practitioner email');
    assert(!String(captured[1].body.html).includes('<script>'), 'XSS not escaped in practitioner email');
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
    await sendCancellationOutcomeEmail({
      toEmail: 's@example.test',
      bookingReference: 'JJN-1',
      consultationName: 'Initial Consultation (30 Minutes)',
      outcome: 'PENDING',
    });
    assert(String(sent[0].subject).includes('Received'), 'PENDING subject wrong');
    assert(String(sent[0].text).includes('Pending Review'), 'PENDING text wrong');

    await sendCancellationOutcomeEmail({
      toEmail: 's@example.test',
      bookingReference: 'JJN-2',
      consultationName: 'Initial Consultation (30 Minutes)',
      outcome: 'APPROVED',
      refundAmountCents: 10000,
    });
    assert(String(sent[1].text).includes('Initiated'), 'APPROVED refund must say Initiated');
    assert(String(sent[1].text).includes('AUD $100.00'), 'APPROVED refund missing amount');
    assert(!String(sent[1].text).includes('Refund Completed'), 'APPROVED refund must NOT claim completed!');

    await sendCancellationOutcomeEmail({
      toEmail: 's@example.test',
      bookingReference: 'JJN-3',
      consultationName: 'Initial Consultation (30 Minutes)',
      outcome: 'APPROVED',
      refundAmountCents: 0,
    });
    assert(String(sent[2].text).includes('No refund is applicable'), 'Zero refund copy wrong');

    await sendCancellationOutcomeEmail({
      toEmail: 's@example.test',
      bookingReference: 'JJN-4',
      consultationName: 'Initial Consultation (30 Minutes)',
      outcome: 'COMPLETED',
      refundAmountCents: 5000,
    });
    assert(String(sent[3].text).includes('Refund Completed'), 'COMPLETED must say Refund Completed');
    assert(String(sent[3].text).includes('AUD $50.00'), 'COMPLETED missing verified amount');

    await sendCancellationOutcomeEmail({
      toEmail: 's@example.test',
      bookingReference: 'JJN-5',
      consultationName: 'Initial Consultation (30 Minutes)',
      outcome: 'DECLINED',
    });
    assert(String(sent[4].text).includes('Remains Scheduled'), 'DECLINED copy wrong');
  } finally {
    globalThis.fetch = originalFetch;
    Deno.env.set('EMAIL_PROVIDER', 'log');
    Deno.env.delete('RESEND_API_KEY');
  }
});

Deno.test('Retry error propagation and enqueueNotificationOnce idempotency', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  Deno.env.set('EMAIL_PROVIDER', 'resend');
  Deno.env.set('RESEND_API_KEY', 're_mock_test_only');
  globalThis.fetch = (async () => {
    calls++;
    return new Response('rate_limited', { status: 500 });
  }) as typeof fetch;

  try {
    let threw = false;
    try {
      await sendPractitionerNotificationEmail('Retry test', ['Line: 1']);
    } catch {
      threw = true;
    }
    assert(threw && calls === 1, 'Expected Resend 500 to throw for outbox retry');
  } finally {
    globalThis.fetch = originalFetch;
    Deno.env.set('EMAIL_PROVIDER', 'log');
    Deno.env.delete('RESEND_API_KEY');
  }

  // Mock DB for enqueueNotificationOnce idempotency
  const rows: Array<{ task_type: string; payload_json: Record<string, unknown> }> = [];
  const mockDb = {
    from: (_tbl: string) => ({
      select: (_cols: string) => ({
        eq: (_k: string, taskType: string) => ({
          contains: (_col: string, filter: { notification_key: string }) => ({
            limit: async (_n: number) => ({
              data: rows.filter(
                (r) => r.task_type === taskType && r.payload_json.notification_key === filter.notification_key
              ),
            }),
          }),
        }),
      }),
      insert: async (row: { task_type: string; payload_json: Record<string, unknown> }) => {
        rows.push(row);
        return { error: null };
      },
    }),
  };

  const first = await enqueueNotificationOnce(mockDb, {
    taskType: 'SEND_CANCELLATION_OUTCOME_EMAIL',
    notificationKey: 'cancel-approved:b1:10000',
    payload: { booking_id: 'b1' },
    nowIso: new Date().toISOString(),
  });
  const second = await enqueueNotificationOnce(mockDb, {
    taskType: 'SEND_CANCELLATION_OUTCOME_EMAIL',
    notificationKey: 'cancel-approved:b1:10000',
    payload: { booking_id: 'b1' },
    nowIso: new Date().toISOString(),
  });
  assert(first === true && second === false && rows.length === 1, 'Idempotency check failed');
});
