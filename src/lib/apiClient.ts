const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://localhost:8000/api/v1';

const ADMIN_API_BASE = (import.meta.env.VITE_ADMIN_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';
const RECEIPT_PDF_URL = (import.meta.env.VITE_RECEIPT_PDF_URL as string | undefined)?.replace(/\/$/, '') || '';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') || '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.replace(/\/$/, '') || '';

// Direct routing to Supabase Edge Functions (no Worker proxy required).
// Local FastAPI URLs (e.g. http://localhost:8000/api/v1) pass through unchanged.
const EDGE_FUNCTIONS_ROOT = API_BASE.includes('/functions/v1')
  ? API_BASE.replace(/\/(api|admin|receipt-pdf)$/, '')
  : '';

export function resolveApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;

  if (normalized === '/bookings/receipt.pdf' || normalized.startsWith('/bookings/receipt.pdf?')) {
    const query = normalized.includes('?') ? normalized.slice(normalized.indexOf('?')) : '';
    if (RECEIPT_PDF_URL) return `${RECEIPT_PDF_URL}${query}`;
    if (EDGE_FUNCTIONS_ROOT) return `${EDGE_FUNCTIONS_ROOT}/receipt-pdf${query}`;
    return `${API_BASE}${normalized}`;
  }

  if (normalized === '/admin' || normalized.startsWith('/admin/') || normalized.startsWith('/admin?')) {
    const adminPath = normalized.replace(/^\/admin/, '') || '/';
    if (ADMIN_API_BASE) return `${ADMIN_API_BASE}${adminPath}`;
    if (EDGE_FUNCTIONS_ROOT) return `${EDGE_FUNCTIONS_ROOT}/admin${adminPath}`;
    return `${API_BASE}${normalized}`;
  }

  if (EDGE_FUNCTIONS_ROOT && API_BASE === EDGE_FUNCTIONS_ROOT) {
    return `${EDGE_FUNCTIONS_ROOT}/api${normalized}`;
  }

  return `${API_BASE}${normalized}`;
}

export interface ApiErrorDetail {
  code?: string;
  message?: string;
}

export class ApiRequestError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const DEFAULT_REQUEST_TIMEOUT_MS = 25000;

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const controller = new AbortController();
  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(resolveApiUrl(path), {
      ...options,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (externalSignal?.aborted) {
        throw new ApiRequestError(0, 'ABORTED', 'Request was cancelled.');
      }
      throw new ApiRequestError(
        408,
        'TIMEOUT',
        'Request timed out. The server took too long to respond—please try again.'
      );
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new ApiRequestError(
        0,
        'OFFLINE',
        'You appear to be offline. Please check your internet connection and retry.'
      );
    }
    throw new ApiRequestError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the server. Please check your connection and try again.'
    );
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }

  if (!response.ok) {
    let code = 'API_ERROR';
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      const detail: ApiErrorDetail | string | undefined = data?.detail;
      if (typeof detail === 'string') {
        message = detail;
      } else if (detail && typeof detail === 'object') {
        code = detail.code || code;
        message = detail.message || message;
      }
    } catch {
      // ignore json parse error
    }
    throw new ApiRequestError(response.status, code, message);
  }

  return (await response.json()) as T;
}

// --- Supabase Owner Auth (No service-role keys in frontend) ---
export interface SupabaseSession {
  access_token: string;
  refresh_token?: string;
  user: {
    id: string;
    email?: string;
  };
}

export async function signInWithSupabasePassword(
  email: string,
  password: string
): Promise<SupabaseSession> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || SUPABASE_URL.includes('YOUR_PROJECT_REF')) {
    throw new ApiRequestError(
      503,
      'AUTH_NOT_CONFIGURED',
      'Supabase Auth environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) are not configured.'
    );
  }

  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new ApiRequestError(
      resp.status,
      'AUTH_FAILED',
      err?.error_description || err?.msg || 'Invalid email or password.'
    );
  }

  return (await resp.json()) as SupabaseSession;
}

export async function verifySupabaseAccessToken(
  accessToken: string
): Promise<{ id: string; email?: string }> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new ApiRequestError(
      503,
      'AUTH_NOT_CONFIGURED',
      'Supabase Auth environment variables are not configured.'
    );
  }
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    method: 'GET',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!resp.ok) {
    throw new ApiRequestError(
      resp.status,
      'INVALID_AUTH_LINK',
      'This invitation or password reset link is invalid or has expired. Please request a new link.'
    );
  }
  return (await resp.json()) as { id: string; email?: string };
}

export async function updateSupabaseUserPassword(
  accessToken: string,
  newPassword: string
): Promise<{ id: string; email?: string }> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new ApiRequestError(
      503,
      'AUTH_NOT_CONFIGURED',
      'Supabase Auth environment variables are not configured.'
    );
  }
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    method: 'PUT',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ password: newPassword }),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new ApiRequestError(
      resp.status,
      'PASSWORD_UPDATE_FAILED',
      err?.msg || err?.error_description || 'Unable to set password. Please try again or request a fresh link.'
    );
  }
  return (await resp.json()) as { id: string; email?: string };
}

export async function requestSupabasePasswordRecovery(
  email: string,
  redirectTo: string
): Promise<void> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new ApiRequestError(
      503,
      'AUTH_NOT_CONFIGURED',
      'Supabase Auth environment variables are not configured.'
    );
  }
  const resp = await fetch(
    `${SUPABASE_URL}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`,
    {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email }),
    }
  );
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new ApiRequestError(
      resp.status,
      'RECOVERY_FAILED',
      err?.msg || err?.error_description || 'Unable to send password reset email.'
    );
  }
}

export async function refreshSupabaseSession(refreshToken: string): Promise<SupabaseSession> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new ApiRequestError(
      503,
      'AUTH_NOT_CONFIGURED',
      'Supabase Auth environment variables are not configured.'
    );
  }
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!resp.ok) {
    throw new ApiRequestError(resp.status, 'REFRESH_FAILED', 'Your session has expired. Please sign in again.');
  }
  return (await resp.json()) as SupabaseSession;
}

export async function signOutSupabaseSession(accessToken: string): Promise<void> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !accessToken) return;
  try {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch {
    // Best-effort server-side revocation; local session is always cleared
  }
}

// --- Public Booking APIs ---
export interface PublicConfigResponse {
  public_booking_enabled: boolean;
  booking_disabled_reason: string | null;
  practice_timezone: string | null;
  practitioner_name: string;
  stripe_configured: boolean;
  stripe_publishable_key: string | null;
  google_calendar_connected: boolean;
  min_notice_hours: number;
  max_horizon_days: number;
  slot_interval_minutes: number;
  default_buffer_minutes: number;
  hold_duration_minutes: number;
  business_email: string;
  business_phone: string | null;
  whatsapp_number: string | null;
  active_agreement: {
    id: string;
    version: string;
    title: string;
    sections: { number: number; title: string; paragraphs: string[] }[];
    acknowledgement_statements: { id: number; text: string }[];
    published_at_utc: string | null;
  } | null;
}

export interface ConsultationTypeDTO {
  id: string;
  slug: string;
  category: 'INITIAL' | 'FOLLOW_UP' | 'ALCOHOL_COUNSELLING';
  display_name: string;
  duration_minutes: number;
  price_aud_cents: number;
  currency: string;
  description: string;
  sort_order: number;
  is_active?: boolean;
}

export interface AdminDashboardDTO {
  today_appointments_count: number;
  upcoming_appointments_count: number;
  awaiting_action_count: number;
  pending_cancellations_count: number;
  pending_intakes_count: number;
  failed_calendar_tasks_count: number;
  google_calendar_connected: boolean;
  stripe_configured: boolean;
  timezone_configured: boolean;
  active_agreement_configured: boolean;
  public_booking_enabled: boolean;
}

export interface AdminAppointmentSummaryDTO {
  id: string;
  booking_reference: string;
  client_name: string;
  client_email: string;
  client_phone: string;
  consultation_name: string;
  clinical_focus_title?: string | null;
  duration_minutes: number;
  price_snapshot_cents: number;
  currency_snapshot: string;
  start_utc: string;
  end_utc: string;
  reserved_until_utc: string;
  local_timezone: string;
  booking_status: string;
  payment_status: string;
  meeting_status: string;
  intake_completed: boolean;
  google_meet_url: string | null;
  created_at: string;
}

export interface AdminAppointmentDetailDTO extends AdminAppointmentSummaryDTO {
  client_dob?: string | null;
  client_address?: string | null;
  client_country?: string | null;
  client_country_code?: string | null;
  preferred_method: string;
  agreement_version_snapshot: string;
  agreement_accepted_at?: string | null;
  agreement_legal_name?: string | null;
  practitioner_notes: string | null;
  google_calendar_event_id?: string | null;
  payment_provider_id?: string | null;
  refund_amount_cents: number;
  cancellation_policy_preview: {
    policy_category?: string;
    recommended_refund_cents?: number;
    retained_cents?: number;
    hours_until_appointment?: number;
    note?: string;
  };
  intake_response: Record<string, any> | null;
}

export interface AvailabilityRuleDTO {
  id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  is_active: boolean;
}

export interface DateOverrideDTO {
  id: string;
  override_date: string;
  is_available: boolean;
  start_time: string | null;
  end_time: string | null;
  note?: string | null;
}

export interface BlockedPeriodDTO {
  id: string;
  start_utc: string;
  end_utc: string;
  reason_type: 'MANUAL_BLOCK' | 'HOLIDAY' | 'LEAVE' | 'BREAK';
  note?: string | null;
}

export interface PractitionerSettingsDTO {
  practitioner_name: string;
  practice_timezone: string | null;
  default_buffer_minutes: number;
  min_notice_hours: number;
  max_horizon_days: number;
  slot_interval_minutes: number;
  hold_duration_minutes: number;
  public_booking_enabled: boolean;
  business_email: string;
  business_phone?: string | null;
  whatsapp_number?: string | null;
  atms_membership_number?: string | null;
  google_calendar_connected: boolean;
  google_calendar_id?: string | null;
  google_calendar_email?: string | null;
  google_last_sync_at?: string | null;
  google_sync_error?: string | null;
}

export interface AgreementVersionDTO {
  id: string;
  version: string;
  title: string;
  is_active: boolean;
  published_at_utc?: string | null;
}

export interface OutboxTaskDTO {
  id: string;
  task_type: string;
  status: string;
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  run_after_utc: string;
  created_at: string;
}

export interface AvailabilitySlotDTO {
  start_utc: string;
  end_utc: string;
  local_date: string;
  local_start_time: string;
  local_end_time: string;
  timezone: string;
  status?: 'available' | 'booked';
}

export interface AvailabilityResponseDTO {
  consultation_type_id: string;
  duration_minutes: number;
  buffer_minutes: number;
  timezone: string;
  date_from: string;
  date_to: string;
  slots: AvailabilitySlotDTO[];
}

export interface CreateHoldPayload {
  consultation_type_id: string;
  start_utc: string;
  clinical_focus_slug?: string;
  clinical_focus_title?: string;
  preferred_method: 'GOOGLE_MEET' | 'FACETIME_REQUEST';
  client: {
    full_legal_name: string;
    date_of_birth: string;
    residential_address: string;
    country: string;
    country_code: string;
    email: string;
    phone: string;
  };
  agreement: {
    agreement_version_id: string;
    typed_legal_name: string;
    electronic_signature?: string;
    final_accepted: boolean;
    acknowledged_statement_ids: number[];
  };
  idempotency_key: string;
}

export interface CreateHoldResponse {
  booking_id: string;
  booking_reference: string;
  booking_status: string;
  payment_status: string;
  hold_expires_at_utc: string;
  amount_cents: number;
  currency: string;
  stripe_client_secret: string | null;
  stripe_configured: boolean;
  management_token: string;
  status_token: string;
}

export interface BookingStatusResponse {
  booking_reference: string;
  booking_status: string;
  payment_status: string;
  meeting_status: string;
  consultation_name: string;
  duration_minutes: number;
  price_snapshot_cents: number;
  currency_snapshot: string;
  start_utc: string;
  end_utc: string;
  local_timezone: string;
  preferred_method: string;
  google_meet_url: string | null;
  intake_url: string | null;
  hold_expires_at_utc: string | null;
}

export const publicApi = {
  getConfig: () => apiFetch<PublicConfigResponse>('/public/config'),
  listConsultationTypes: () => apiFetch<ConsultationTypeDTO[]>('/consultation-types'),
  getAvailability: (consultationTypeId: string, dateFrom: string, dateTo: string) =>
    apiFetch<AvailabilityResponseDTO>(
      `/availability?consultation_type_id=${encodeURIComponent(
        consultationTypeId
      )}&date_from=${dateFrom}&date_to=${dateTo}`
    ),
  createHold: (payload: CreateHoldPayload) =>
    apiFetch<CreateHoldResponse>('/bookings/hold', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getBookingStatus: (bookingReference: string, statusToken: string) =>
    apiFetch<BookingStatusResponse>(
      `/bookings/status?booking_reference=${encodeURIComponent(
        bookingReference
      )}&status_token=${encodeURIComponent(statusToken)}`
    ),
  downloadReceiptPdf: async (bookingReference: string, statusToken: string): Promise<Blob> => {
    const resp = await fetch(
      resolveApiUrl(
        `/bookings/receipt.pdf?booking_reference=${encodeURIComponent(
          bookingReference
        )}&status_token=${encodeURIComponent(statusToken)}`
      )
    );
    if (!resp.ok) {
      let message = `Could not download receipt (${resp.status})`;
      try {
        const data = await resp.json();
        if (typeof data?.detail === 'string') message = data.detail;
        else if (data?.detail?.message) message = data.detail.message;
      } catch {
        // ignore
      }
      throw new ApiRequestError(resp.status, 'RECEIPT_DOWNLOAD_FAILED', message);
    }
    return resp.blob();
  },
  getBookingManagement: (token: string) =>
    apiFetch<any>(`/booking-management/${encodeURIComponent(token)}`),
  requestCancellation: (token: string, reason: string, isEmergency: boolean) =>
    apiFetch<any>(`/booking-management/${encodeURIComponent(token)}/cancellation-request`, {
      method: 'POST',
      body: JSON.stringify({ reason, is_emergency: isEmergency }),
    }),
  requestReschedule: (token: string, newStartUtc: string) =>
    apiFetch<any>(`/booking-management/${encodeURIComponent(token)}/reschedule-request`, {
      method: 'POST',
      body: JSON.stringify({ new_start_utc: newStartUtc }),
    }),
  getIntakeForm: (token: string) => apiFetch<any>(`/intake/${encodeURIComponent(token)}`),
  submitIntakeForm: (token: string, payload: Record<string, unknown>) =>
    apiFetch<any>(`/intake/${encodeURIComponent(token)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  uploadIntakeDocument: (token: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return apiFetch<{ object_path: string }>(`/intake/${encodeURIComponent(token)}/upload`, {
      method: 'POST',
      body: fd,
    });
  },
  getBlogs: () => apiFetch<BlogPostDTO[]>('/public/blogs'),
  getReviews: () => apiFetch<PublicGoogleReviewDTO[]>('/public/reviews'),
};

export interface PublicGoogleReviewDTO {
  id: string;
  google_review_id: string;
  source: string;
  reviewer_name: string;
  location?: string | null;
  rating: number;
  quote_title?: string | null;
  review_text: string;
  review_date_label?: string | null;
  reviewed_at_utc?: string | null;
}

export interface AdminGoogleReviewDTO extends PublicGoogleReviewDTO {
  is_visible: boolean;
  created_at: string;
  updated_at: string;
}

export interface AdminGoogleReviewListDTO {
  items: AdminGoogleReviewDTO[];
  total: number;
  limit: number;
  offset: number;
}

export interface DurationPricingDTO {
  duration_minutes: number;
  label: string;
  price_aud_cents: number;
  currency: string;
}

export interface BlogPostDTO {
  id: string;
  slug?: string | null;
  post_type: 'blog' | 'education';
  category: string;
  title: string;
  date_label: string;
  read_time: string;
  summary: string;
  author: string;
  author_role: string;
  image_url?: string | null;
  content: string[];
  key_takeaways: string[];
  is_published?: boolean;
  is_featured?: boolean;
  created_at: string;
  updated_at?: string;
}

export interface BlogPostCreateInput {
  post_type: 'blog' | 'education';
  slug?: string;
  category: string;
  title: string;
  date_label?: string;
  read_time: string;
  summary: string;
  author: string;
  author_role: string;
  image_url?: string;
  content: string[];
  key_takeaways: string[];
  is_published?: boolean;
}

export interface BlogPostUpdateInput {
  post_type?: 'blog' | 'education';
  category?: string;
  title?: string;
  date_label?: string;
  read_time?: string;
  summary?: string;
  author?: string;
  author_role?: string;
  image_url?: string;
  content?: string[];
  key_takeaways?: string[];
  is_published?: boolean;
}

export const adminApi = {
  getDashboard: (token: string) => apiFetch<any>('/admin/dashboard', {}, token),
  listAppointments: (token: string, status?: string) =>
    apiFetch<any[]>(
      `/admin/appointments${status ? `?status=${encodeURIComponent(status)}` : ''}`,
      {},
      token
    ),
  getAppointmentDetail: (token: string, id: string) =>
    apiFetch<any>(`/admin/appointments/${encodeURIComponent(id)}`, {}, token),
  updateNotes: (token: string, id: string, practitionerNotes: string) =>
    apiFetch<any>(
      `/admin/appointments/${encodeURIComponent(id)}/notes`,
      { method: 'PATCH', body: JSON.stringify({ practitioner_notes: practitionerNotes }) },
      token
    ),
  markCompleted: (token: string, id: string) =>
    apiFetch<any>(`/admin/appointments/${encodeURIComponent(id)}/complete`, { method: 'POST' }, token),
  markNoShow: (token: string, id: string, reason?: string) =>
    apiFetch<any>(
      `/admin/appointments/${encodeURIComponent(id)}/no-show`,
      { method: 'POST', body: JSON.stringify({ reason }) },
      token
    ),
  approveRefund: (
    token: string,
    id: string,
    payload: { approved_refund_cents: number; reason: string; confirm_refund: boolean }
  ) =>
    apiFetch<any>(
      `/admin/appointments/${encodeURIComponent(id)}/approve-refund`,
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  rescheduleAppointment: (token: string, id: string, newStartUtc: string) =>
    apiFetch<any>(
      `/admin/appointments/${encodeURIComponent(id)}/reschedule`,
      { method: 'POST', body: JSON.stringify({ new_start_utc: newStartUtc }) },
      token
    ),
  reissueIntakeLink: (token: string, id: string) =>
    apiFetch<any>(
      `/admin/appointments/${encodeURIComponent(id)}/reissue-intake-link`,
      { method: 'POST' },
      token
    ),
  listRules: (token: string) => apiFetch<any[]>('/admin/availability/rules', {}, token),
  createRule: (token: string, payload: any) =>
    apiFetch<any>(
      '/admin/availability/rules',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  updateRule: (token: string, id: string, payload: any) =>
    apiFetch<any>(
      `/admin/availability/rules/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),
  deleteRule: (token: string, id: string) =>
    apiFetch<any>(`/admin/availability/rules/${encodeURIComponent(id)}`, { method: 'DELETE' }, token),
  listOverrides: (token: string) => apiFetch<any[]>('/admin/availability/overrides', {}, token),
  createOverride: (token: string, payload: any) =>
    apiFetch<any>(
      '/admin/availability/overrides',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  deleteOverride: (token: string, id: string) =>
    apiFetch<any>(
      `/admin/availability/overrides/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),
  listBlockedPeriods: (token: string) =>
    apiFetch<any[]>('/admin/availability/blocked-periods', {}, token),
  createBlockedPeriod: (token: string, payload: any) =>
    apiFetch<any>(
      '/admin/availability/blocked-periods',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  deleteBlockedPeriod: (token: string, id: string) =>
    apiFetch<any>(
      `/admin/availability/blocked-periods/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),
  getDurationPricing: (token: string) =>
    apiFetch<DurationPricingDTO[]>('/admin/pricing', {}, token),
  updateDurationPricing: (token: string, durationMinutes: number, priceAudCents: number) =>
    apiFetch<DurationPricingDTO>(
      `/admin/pricing/${durationMinutes}`,
      { method: 'PATCH', body: JSON.stringify({ price_aud_cents: priceAudCents }) },
      token
    ),
  listConsultationTypes: (token: string) =>
    apiFetch<any[]>('/admin/consultation-types', {}, token),
  updateConsultationType: (token: string, id: string, payload: any) =>
    apiFetch<any>(
      `/admin/consultation-types/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),
  getSettings: (token: string) => apiFetch<any>('/admin/settings', {}, token),
  updateSettings: (token: string, payload: any) =>
    apiFetch<any>('/admin/settings', { method: 'PATCH', body: JSON.stringify(payload) }, token),
  listAgreements: (token: string) => apiFetch<any[]>('/admin/agreements', {}, token),
  createAgreement: (token: string, payload: any) =>
    apiFetch<any>('/admin/agreements', { method: 'POST', body: JSON.stringify(payload) }, token),
  publishAgreement: (token: string, id: string) =>
    apiFetch<any>(`/admin/agreements/${encodeURIComponent(id)}/publish`, { method: 'POST' }, token),
  getGoogleCalendarConnectUrl: (token: string) =>
    apiFetch<{ auth_url: string }>('/admin/integrations/google-calendar/connect', {}, token),
  disconnectGoogleCalendar: (token: string) =>
    apiFetch<any>('/admin/integrations/google-calendar/disconnect', { method: 'POST' }, token),
  syncGoogleCalendar: (token: string) =>
    apiFetch<any>('/admin/integrations/google-calendar/sync', { method: 'POST' }, token),
  listOutboxTasks: (token: string) => apiFetch<any[]>('/admin/outbox-tasks', {}, token),
  retryOutboxTask: (token: string, id: string) =>
    apiFetch<any>(`/admin/outbox-tasks/${encodeURIComponent(id)}/retry`, { method: 'POST' }, token),
  listBlogs: (token: string) => apiFetch<BlogPostDTO[]>('/admin/blogs', {}, token),
  createBlog: (token: string, payload: BlogPostCreateInput) =>
    apiFetch<BlogPostDTO>(
      '/admin/blogs',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  updateBlog: (token: string, id: string, payload: BlogPostUpdateInput) =>
    apiFetch<BlogPostDTO>(
      `/admin/blogs/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),
  uploadBlogCover: (token: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return apiFetch<{ image_url: string; object_path: string }>(
      '/admin/blogs/upload-cover',
      { method: 'POST', body: fd },
      token
    );
  },
  uploadBlogCoverWithProgress: (
    token: string,
    file: File,
    onProgress: (percent: number, phase: 'uploading' | 'processing') => void
  ): { promise: Promise<{ image_url: string; object_path: string }>; abort: () => void } => {
    const xhr = new XMLHttpRequest();
    const promise = new Promise<{ image_url: string; object_path: string }>((resolve, reject) => {
      xhr.open('POST', resolveApiUrl('/admin/blogs/upload-cover'));
      xhr.timeout = 45000;
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
          onProgress(pct, pct >= 99 ? 'processing' : 'uploading');
        }
      };
      xhr.upload.onload = () => {
        onProgress(100, 'processing');
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch {
            reject(new ApiRequestError(xhr.status, 'PARSE_ERROR', 'Invalid upload response from server.'));
          }
          return;
        }
        let message = `Upload failed (${xhr.status})`;
        try {
          const data = JSON.parse(xhr.responseText);
          if (typeof data?.detail === 'string') message = data.detail;
          else if (data?.detail?.message) message = data.detail.message;
        } catch {
          // ignore
        }
        reject(new ApiRequestError(xhr.status, 'UPLOAD_FAILED', message));
      };
      xhr.ontimeout = () =>
        reject(new ApiRequestError(408, 'TIMEOUT', 'Image upload timed out. Please try again.'));
      xhr.onerror = () =>
        reject(
          new ApiRequestError(
            0,
            'NETWORK_ERROR',
            typeof navigator !== 'undefined' && !navigator.onLine
              ? 'You appear to be offline. Check your connection and retry.'
              : 'Network error while uploading image. Please retry.'
          )
        );
      xhr.onabort = () =>
        reject(new ApiRequestError(0, 'ABORTED', 'Image upload was cancelled.'));

      const fd = new FormData();
      fd.append('file', file);
      xhr.send(fd);
    });
    return { promise, abort: () => xhr.abort() };
  },
  pinBlog: (token: string, id: string) =>
    apiFetch<BlogPostDTO>(`/admin/blogs/${encodeURIComponent(id)}/pin`, { method: 'POST' }, token),
  unpinBlog: (token: string, id: string) =>
    apiFetch<BlogPostDTO>(`/admin/blogs/${encodeURIComponent(id)}/unpin`, { method: 'POST' }, token),
  deleteBlog: (token: string, id: string) =>
    apiFetch<{ deleted: boolean; id: string }>(
      `/admin/blogs/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),
  listReviews: (token: string, limit = 50, offset = 0) =>
    apiFetch<AdminGoogleReviewListDTO>(
      `/admin/reviews?limit=${limit}&offset=${offset}`,
      {},
      token
    ),
  setReviewVisibility: (token: string, reviewId: string, isVisible: boolean) =>
    apiFetch<AdminGoogleReviewDTO>(
      `/admin/reviews/${encodeURIComponent(reviewId)}/visibility`,
      { method: 'PATCH', body: JSON.stringify({ is_visible: isVisible }) },
      token
    ),
  createManualReview: (
    token: string,
    payload: {
      reviewer_name: string;
      rating: number;
      review_text: string;
      review_date_label?: string | null;
      is_visible?: boolean;
    }
  ) =>
    apiFetch<AdminGoogleReviewDTO>(
      '/admin/reviews',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  updateManualReview: (
    token: string,
    reviewId: string,
    payload: {
      reviewer_name?: string;
      rating?: number;
      review_text?: string;
      review_date_label?: string | null;
      is_visible?: boolean;
    }
  ) =>
    apiFetch<AdminGoogleReviewDTO>(
      `/admin/reviews/${encodeURIComponent(reviewId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),
  deleteManualReview: (token: string, reviewId: string) =>
    apiFetch<{ deleted: boolean; id: string }>(
      `/admin/reviews/${encodeURIComponent(reviewId)}`,
      { method: 'DELETE' },
      token
    ),
};
