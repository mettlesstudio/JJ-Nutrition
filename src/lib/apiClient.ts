const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://localhost:8000/api/v1';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') || '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '';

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

async function apiFetch<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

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
    email: string;
    phone: string;
  };
  agreement: {
    agreement_version_id: string;
    typed_legal_name: string;
    electronic_signature: string;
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
};

export interface BlogPostDTO {
  id: string;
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
  created_at: string;
  updated_at?: string;
}

export interface BlogPostCreateInput {
  post_type: 'blog' | 'education';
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
  deleteBlog: (token: string, id: string) =>
    apiFetch<{ deleted: boolean; id: string }>(
      `/admin/blogs/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),
};
