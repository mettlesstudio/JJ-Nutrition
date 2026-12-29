import { base64UrlEncode, decryptSecretAesGcm, encryptSecretAesGcm, generateSecureToken } from './crypto.ts';

const SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.events',
];

export type ConferenceStatus = 'SUCCESS' | 'PENDING' | 'FAILURE' | 'NOT_REQUESTED';

export interface CalendarEventResult {
  eventId: string;
  meetUrl: string | null;
  conferenceStatus: ConferenceStatus;
  recoveredFromConflict: boolean;
}

// Google Calendar API accepts base32hex IDs matching ^[a-v0-9]{5,1024}$.
// Using lowercase hex from UUID prefixed with 'jjn' (all chars in [a-v0-9])
// guarantees deterministic, retry-safe event IDs across worker crashes.
export function buildDeterministicEventId(bookingId: string): string {
  const cleaned = String(bookingId || '').toLowerCase().replace(/[^a-f0-9]/g, '');
  if (cleaned.length < 8) {
    throw new Error('Invalid bookingId for deterministic Google Calendar event ID.');
  }
  return `jjn${cleaned}`;
}

function parseConferenceData(
  event: Record<string, unknown>,
  createMeet: boolean
): { meetUrl: string | null; conferenceStatus: ConferenceStatus } {
  if (!createMeet) {
    return { meetUrl: null, conferenceStatus: 'NOT_REQUESTED' };
  }
  const hangoutLink = typeof event.hangoutLink === 'string' && event.hangoutLink ? event.hangoutLink : null;
  const conf = (event.conferenceData || {}) as {
    entryPoints?: Array<{ entryPointType?: string; uri?: string }>;
    createRequest?: { status?: { statusCode?: string } };
  };
  let meetUrl: string | null = hangoutLink;
  if (!meetUrl && Array.isArray(conf.entryPoints)) {
    const video = conf.entryPoints.find((ep) => ep.entryPointType === 'video' && ep.uri);
    meetUrl = video?.uri || null;
  }
  const rawStatus = String(conf.createRequest?.status?.statusCode || '').toLowerCase();
  if (rawStatus === 'pending') {
    // Never treat a pending Meet conference as completed even if partial fields exist
    return { meetUrl: null, conferenceStatus: 'PENDING' };
  }
  if (rawStatus === 'failure') {
    return { meetUrl: null, conferenceStatus: 'FAILURE' };
  }
  if (meetUrl) {
    return { meetUrl, conferenceStatus: 'SUCCESS' };
  }
  if (rawStatus === 'success') {
    return { meetUrl: null, conferenceStatus: 'FAILURE' };
  }
  return { meetUrl: null, conferenceStatus: 'PENDING' };
}

function getOAuthConfig() {
  const clientId = Deno.env.get('GOOGLE_CLIENT_ID') || '';
  const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET') || '';
  const redirectUri = Deno.env.get('GOOGLE_OAUTH_REDIRECT_URI') || '';
  if (!clientId || !clientSecret || !redirectUri) {
    throw { status: 503, code: 'GOOGLE_NOT_CONFIGURED', message: 'Google Calendar OAuth credentials are not configured.' };
  }
  return { clientId, clientSecret, redirectUri };
}

export async function buildGoogleAuthUrl(state: string): Promise<{ authUrl: string; codeVerifier: string }> {
  const { clientId, redirectUri } = getOAuthConfig();
  const codeVerifier = generateSecureToken(48);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codeVerifier));
  const codeChallenge = base64UrlEncode(new Uint8Array(digest));

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    include_granted_scopes: 'true',
    prompt: 'consent',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });
  return { authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`, codeVerifier };
}

export async function exchangeGoogleCode(
  code: string,
  codeVerifier: string | null
): Promise<{ encryptedRefresh: string; calendarId: string; calendarEmail: string | null }> {
  const { clientId, clientSecret, redirectUri } = getOAuthConfig();
  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });
  if (codeVerifier) body.set('code_verifier', codeVerifier);

  const tokResp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const tokData = await tokResp.json();
  if (!tokResp.ok || !tokData.refresh_token) {
    throw new Error(tokData.error_description || 'Google did not return a refresh token.');
  }

  const calResp = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary', {
    headers: { Authorization: `Bearer ${tokData.access_token}` },
  });
  const primary = await calResp.json();
  if (!calResp.ok) throw new Error('Unable to read primary Google Calendar.');

  const encryptedRefresh = await encryptSecretAesGcm(tokData.refresh_token);
  return {
    encryptedRefresh,
    calendarId: primary.id || 'primary',
    calendarEmail: primary.summary || primary.id || null,
  };
}

async function getAccessToken(encryptedRefresh: string): Promise<string> {
  const { clientId, clientSecret } = getOAuthConfig();
  const refreshToken = await decryptSecretAesGcm(encryptedRefresh);
  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
    }).toString(),
  });
  const data = await resp.json();
  if (!resp.ok || !data.access_token) {
    throw new Error(`Google token refresh failed (${data.error || resp.status})`);
  }
  return data.access_token;
}

export async function fetchGoogleFreeBusy(
  encryptedRefresh: string,
  calendarId: string,
  timeMinIso: string,
  timeMaxIso: string
): Promise<[string, string][]> {
  const accessToken = await getAccessToken(encryptedRefresh);
  const resp = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      timeMin: timeMinIso,
      timeMax: timeMaxIso,
      items: [{ id: calendarId || 'primary' }],
    }),
  });
  const data = await resp.json();
  if (!resp.ok) throw new Error(`FreeBusy error: HTTP ${resp.status}`);
  const busy = data?.calendars?.[calendarId || 'primary']?.busy || [];
  return busy.map((item: { start: string; end: string }) => [item.start, item.end]);
}

export async function getGoogleEventWithToken(
  accessToken: string,
  calendarId: string,
  eventId: string,
  createMeet: boolean,
  expectedBookingReference?: string
): Promise<CalendarEventResult> {
  const cal = encodeURIComponent(calendarId || 'primary');
  const resp = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${cal}/events/${encodeURIComponent(eventId)}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!resp.ok) {
    throw new Error(`Calendar event fetch failed: HTTP ${resp.status}`);
  }
  const existing = (await resp.json()) as Record<string, unknown>;
  if (expectedBookingReference) {
    const ext = (existing.extendedProperties || {}) as { private?: Record<string, string> };
    const foundRef = ext.private?.jjn_booking_ref;
    if (foundRef && foundRef !== expectedBookingReference) {
      throw new Error('Calendar event ID conflict: recovered event belongs to a different booking.');
    }
    if (!foundRef) {
      throw new Error('Calendar event ID conflict: recovered event is missing ownership metadata.');
    }
  }
  const { meetUrl, conferenceStatus } = parseConferenceData(existing, createMeet);
  return {
    eventId: String(existing.id || eventId),
    meetUrl,
    conferenceStatus,
    recoveredFromConflict: false,
  };
}

export async function getGoogleEvent(
  encryptedRefresh: string,
  calendarId: string,
  eventId: string,
  createMeet: boolean
): Promise<CalendarEventResult> {
  const accessToken = await getAccessToken(encryptedRefresh);
  return await getGoogleEventWithToken(accessToken, calendarId, eventId, createMeet);
}

export async function createPrivateEventWithMeet(params: {
  encryptedRefresh: string;
  calendarId: string;
  startIso: string;
  reservedUntilIso: string;
  requestId: string;
  bookingReference: string;
  createMeet: boolean;
  eventId?: string;
  timeZone?: string;
  summaryOverride?: string;
  disableReminders?: boolean;
}): Promise<CalendarEventResult> {
  const accessToken = await getAccessToken(params.encryptedRefresh);
  const eventId = params.eventId || buildDeterministicEventId(params.requestId.replace(/^jjn-/, ''));
  const eventBody: Record<string, unknown> = {
    id: eventId,
    summary: params.summaryOverride || `JJ Nutrition Consultation (${params.bookingReference})`,
    description:
      'Private clinical telehealth consultation. Refer to the JJ Nutrition admin portal for details.',
    visibility: 'private',
    extendedProperties: {
      private: {
        jjn_source: 'jjnutrition',
        jjn_booking_ref: params.bookingReference,
      },
    },
    start: params.timeZone
      ? { dateTime: params.startIso, timeZone: params.timeZone }
      : { dateTime: params.startIso },
    end: params.timeZone
      ? { dateTime: params.reservedUntilIso, timeZone: params.timeZone }
      : { dateTime: params.reservedUntilIso },
  };
  if (params.disableReminders) {
    eventBody.reminders = { useDefault: false, overrides: [] };
  }
  if (params.createMeet) {
    eventBody.conferenceData = {
      createRequest: {
        requestId: params.requestId,
        conferenceSolutionKey: { type: 'hangoutsMeet' },
      },
    };
  }
  const cal = encodeURIComponent(params.calendarId || 'primary');
  const cdv = params.createMeet ? 1 : 0;
  const resp = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${cal}/events?conferenceDataVersion=${cdv}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(eventBody),
    }
  );

  // Safe HTTP 409 recovery: verify ownership via private extendedProperties metadata
  if (resp.status === 409) {
    const recovered = await getGoogleEventWithToken(
      accessToken,
      params.calendarId,
      eventId,
      params.createMeet,
      params.bookingReference
    );
    return { ...recovered, recoveredFromConflict: true };
  }

  const created = (await resp.json()) as Record<string, unknown>;
  if (!resp.ok || !created.id) {
    throw new Error(`Calendar event create failed: HTTP ${resp.status}`);
  }
  const { meetUrl, conferenceStatus } = parseConferenceData(created, params.createMeet);
  return {
    eventId: String(created.id),
    meetUrl,
    conferenceStatus,
    recoveredFromConflict: false,
  };
}

export async function updateGoogleEventTimes(
  encryptedRefresh: string,
  calendarId: string,
  eventId: string,
  startIso: string,
  reservedUntilIso: string
): Promise<void> {
  const accessToken = await getAccessToken(encryptedRefresh);
  const cal = encodeURIComponent(calendarId || 'primary');
  const resp = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${cal}/events/${encodeURIComponent(eventId)}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        start: { dateTime: startIso },
        end: { dateTime: reservedUntilIso },
      }),
    }
  );
  if (!resp.ok) throw new Error(`Calendar event patch failed: HTTP ${resp.status}`);
}

export async function deleteGoogleEvent(
  encryptedRefresh: string,
  calendarId: string,
  eventId: string
): Promise<void> {
  const accessToken = await getAccessToken(encryptedRefresh);
  const cal = encodeURIComponent(calendarId || 'primary');
  const resp = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${cal}/events/${encodeURIComponent(eventId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!resp.ok && resp.status !== 404 && resp.status !== 410) {
    throw new Error(`Calendar event delete failed: HTTP ${resp.status}`);
  }
}

export async function verifyAndDeleteGoogleEvent(
  encryptedRefresh: string,
  calendarId: string,
  eventId: string,
  expectedBookingReference: string
): Promise<{ ownershipVerified: boolean; deleted: boolean }> {
  const accessToken = await getAccessToken(encryptedRefresh);
  try {
    await getGoogleEventWithToken(accessToken, calendarId, eventId, false, expectedBookingReference);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('HTTP 404') || msg.includes('HTTP 410')) {
      return { ownershipVerified: false, deleted: true };
    }
    throw err;
  }
  const cal = encodeURIComponent(calendarId || 'primary');
  const resp = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${cal}/events/${encodeURIComponent(eventId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!resp.ok && resp.status !== 404 && resp.status !== 410) {
    throw new Error(`Calendar event delete failed: HTTP ${resp.status}`);
  }
  return { ownershipVerified: true, deleted: true };
}

export async function revokeGoogleToken(encryptedRefresh: string): Promise<void> {
  try {
    const refreshToken = await decryptSecretAesGcm(encryptedRefresh);
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refreshToken)}`, {
      method: 'POST',
    });
  } catch {
    // Best-effort revocation; local DB token is always cleared
  }
}
