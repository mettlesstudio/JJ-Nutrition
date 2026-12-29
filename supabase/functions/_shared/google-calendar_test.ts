import { encryptSecretAesGcm } from './crypto.ts';
import {
  buildDeterministicEventId,
  createPrivateEventWithMeet,
  deleteGoogleEvent,
  getGoogleEvent,
} from './google-calendar.ts';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

Deno.test('buildDeterministicEventId produces stable, Google base32hex-compatible IDs', () => {
  const id1 = buildDeterministicEventId('11111111-2222-4333-8444-555555555555');
  const id2 = buildDeterministicEventId('11111111-2222-4333-8444-555555555555');
  assert(id1 === id2, 'Event ID must be deterministic');
  assert(/^[a-v0-9]{5,1024}$/.test(id1), `Event ID not valid base32hex: ${id1}`);
});

Deno.test('createPrivateEventWithMeet handles success, HTTP 409 crash recovery, async pending Meet, and reminders disabled', async () => {
  const originalFetch = globalThis.fetch;
  Deno.env.set('APP_ENCRYPTION_KEY', 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=');
  Deno.env.set('GOOGLE_CLIENT_ID', 'mock-client-id');
  Deno.env.set('GOOGLE_CLIENT_SECRET', 'mock-client-secret');
  Deno.env.set('GOOGLE_OAUTH_REDIRECT_URI', 'https://example.test/callback');
  const encRefresh = await encryptSecretAesGcm('mock-refresh-token');

  const bookingId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const expectedEventId = buildDeterministicEventId(bookingId);
  let lastInsertBody: Record<string, unknown> | null = null;
  let mode: 'SUCCESS' | 'CONFLICT_409' | 'PENDING_MEET' | 'TIMEOUT' = 'SUCCESS';
  let getCalls = 0;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('oauth2.googleapis.com/token')) {
      return new Response(JSON.stringify({ access_token: 'mock-access-token' }), { status: 200 });
    }
    if (mode === 'TIMEOUT') {
      throw new DOMException('Request timed out', 'AbortError');
    }
    if (init?.method === 'POST' && url.includes('/events')) {
      lastInsertBody = JSON.parse(String(init.body || '{}'));
      if (mode === 'CONFLICT_409') {
        return new Response(JSON.stringify({ error: { code: 409, message: 'Duplicate event ID' } }), { status: 409 });
      }
      if (mode === 'PENDING_MEET') {
        return new Response(
          JSON.stringify({
            id: expectedEventId,
            conferenceData: { createRequest: { status: { statusCode: 'pending' } } },
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          id: expectedEventId,
          hangoutLink: 'https://meet.google.com/mock-ok-link',
          conferenceData: { createRequest: { status: { statusCode: 'success' } } },
        }),
        { status: 200 }
      );
    }
    if (!init?.method || init.method === 'GET') {
      getCalls++;
      return new Response(
        JSON.stringify({
          id: expectedEventId,
          extendedProperties: { private: { jjn_source: 'jjnutrition', jjn_booking_ref: 'JJN-TEST-1' } },
          hangoutLink: 'https://meet.google.com/mock-recovered-link',
          conferenceData: { createRequest: { status: { statusCode: 'success' } } },
        }),
        { status: 200 }
      );
    }
    return new Response('{}', { status: 200 });
  }) as typeof fetch;

  try {
    // 1. Normal creation
    const okRes = await createPrivateEventWithMeet({
      encryptedRefresh: encRefresh,
      calendarId: 'primary',
      startIso: '2026-12-29T00:00:00Z',
      reservedUntilIso: '2026-12-29T00:45:00Z',
      requestId: `jjn-${bookingId}`,
      bookingReference: 'JJN-TEST-1',
      createMeet: true,
      timeZone: 'Australia/Sydney',
      disableReminders: true,
    });
    assert(okRes.eventId === expectedEventId && okRes.conferenceStatus === 'SUCCESS', 'Normal create failed');
    assert(okRes.meetUrl === 'https://meet.google.com/mock-ok-link', 'Wrong Meet URL');
    const bodySnap = lastInsertBody as unknown as Record<string, unknown> | null;
    if (!bodySnap) throw new Error('Expected POST body to be captured');
    assert(bodySnap.id === expectedEventId, 'Must send deterministic event id');
    assert(JSON.stringify(bodySnap.reminders) === '{"useDefault":false,"overrides":[]}', 'Must disable reminders when requested');

    // 2. Concurrent / crash recovery via HTTP 409 Conflict -> events.get
    mode = 'CONFLICT_409';
    const recRes = await createPrivateEventWithMeet({
      encryptedRefresh: encRefresh,
      calendarId: 'primary',
      startIso: '2026-12-29T00:00:00Z',
      reservedUntilIso: '2026-12-29T00:45:00Z',
      requestId: `jjn-${bookingId}`,
      bookingReference: 'JJN-TEST-1',
      createMeet: true,
    });
    assert(recRes.recoveredFromConflict === true && recRes.eventId === expectedEventId, '409 recovery failed');
    assert(recRes.meetUrl === 'https://meet.google.com/mock-recovered-link' && getCalls === 1, 'Expected events.get recovery');

    // 2b. HTTP 409 recovery MUST reject unrelated event owned by a different booking
    let rejectedMismatch = false;
    try {
      await createPrivateEventWithMeet({
        encryptedRefresh: encRefresh,
        calendarId: 'primary',
        startIso: '2026-12-29T00:00:00Z',
        reservedUntilIso: '2026-12-29T00:45:00Z',
        requestId: `jjn-${bookingId}`,
        bookingReference: 'JJN-DIFFERENT-REF',
        createMeet: true,
      });
    } catch {
      rejectedMismatch = true;
    }
    assert(rejectedMismatch, '409 recovery MUST reject event belonging to a different booking');

    // 3. Async Meet pending state MUST NOT be treated as completed or failed
    mode = 'PENDING_MEET';
    const pendRes = await createPrivateEventWithMeet({
      encryptedRefresh: encRefresh,
      calendarId: 'primary',
      startIso: '2026-12-29T00:00:00Z',
      reservedUntilIso: '2026-12-29T00:45:00Z',
      requestId: `jjn-${bookingId}`,
      bookingReference: 'JJN-TEST-1',
      createMeet: true,
    });
    assert(pendRes.conferenceStatus === 'PENDING' && pendRes.meetUrl === null, 'Pending Meet must stay PENDING with null meetUrl');

    // 4. Subsequent poll via getGoogleEvent succeeds without re-inserting
    mode = 'SUCCESS';
    const polled = await getGoogleEvent(encRefresh, 'primary', expectedEventId, true);
    assert(polled.conferenceStatus === 'SUCCESS' && polled.meetUrl === 'https://meet.google.com/mock-recovered-link', 'Polling failed');

    // 5. Timeout propagates cleanly for outbox retry
    mode = 'TIMEOUT';
    let timedOut = false;
    try {
      await createPrivateEventWithMeet({
        encryptedRefresh: encRefresh,
        calendarId: 'primary',
        startIso: '2026-12-29T00:00:00Z',
        reservedUntilIso: '2026-12-29T00:45:00Z',
        requestId: `jjn-${bookingId}`,
        bookingReference: 'JJN-TEST-1',
        createMeet: true,
      });
    } catch {
      timedOut = true;
    }
    assert(timedOut, 'Timeout must propagate cleanly');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test('deleteGoogleEvent is idempotent for 200, 404, and 410, and throws on 500', async () => {
  const originalFetch = globalThis.fetch;
  Deno.env.set('APP_ENCRYPTION_KEY', 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=');
  Deno.env.set('GOOGLE_CLIENT_ID', 'mock-client-id');
  Deno.env.set('GOOGLE_CLIENT_SECRET', 'mock-client-secret');
  const encRefresh = await encryptSecretAesGcm('mock-refresh-token');

  let statusToReturn = 200;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    if (String(input).includes('oauth2.googleapis.com/token')) {
      return new Response(JSON.stringify({ access_token: 'mock-access-token' }), { status: 200 });
    }
    return new Response('', { status: statusToReturn });
  }) as typeof fetch;

  try {
    for (const okStatus of [200, 404, 410]) {
      statusToReturn = okStatus;
      await deleteGoogleEvent(encRefresh, 'primary', 'jjntestevent123');
    }
    statusToReturn = 500;
    let threw = false;
    try {
      await deleteGoogleEvent(encRefresh, 'primary', 'jjntestevent123');
    } catch {
      threw = true;
    }
    assert(threw, 'HTTP 500 on delete must throw for outbox retry');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
