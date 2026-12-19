import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Globe,
  Link2,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Video,
  XCircle,
} from 'lucide-react';
import {
  AGREEMENT_ACKNOWLEDGEMENT_STATEMENTS,
  buildAgreementSections,
} from '../data/clientAgreement';
import {
  CLINICAL_BLOGS,
  CLINICAL_EDUCATION,
  ClinicalArticle,
} from '../data/clinicalData';
import {
  adminApi,
  AdminAppointmentDetailDTO,
  AdminAppointmentSummaryDTO,
  AdminDashboardDTO,
  AgreementVersionDTO,
  ApiRequestError,
  AvailabilityRuleDTO,
  BlockedPeriodDTO,
  BlogPostDTO,
  ConsultationTypeDTO,
  DateOverrideDTO,
  OutboxTaskDTO,
  PractitionerSettingsDTO,
  signInWithSupabasePassword,
} from '../lib/apiClient';

interface AdminPageProps {
  onNavigateHome: () => void;
}

type AdminTab = 'appointments' | 'availability' | 'pricing' | 'agreements' | 'integrations' | 'blog';

const AU_TIMEZONES = [
  'Australia/Sydney',
  'Australia/Melbourne',
  'Australia/Brisbane',
  'Australia/Perth',
  'Australia/Adelaide',
  'Australia/Hobart',
  'Australia/Darwin',
];

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const AdminPage: React.FC<AdminPageProps> = ({ onNavigateHome }) => {
  const [token, setToken] = useState<string>(() => sessionStorage.getItem('jjn_admin_token') || '');
  const [adminEmail, setAdminEmail] = useState<string>(() => sessionStorage.getItem('jjn_admin_email') || '');

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('appointments');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [dashboard, setDashboard] = useState<AdminDashboardDTO | null>(null);
  const [appointments, setAppointments] = useState<AdminAppointmentSummaryDTO[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<AdminAppointmentDetailDTO | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Appointment actions state
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [refundAmountAud, setRefundAmountAud] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [rescheduleUtc, setRescheduleUtc] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  // Availability state
  const [rules, setRules] = useState<AvailabilityRuleDTO[]>([]);
  const [overrides, setOverrides] = useState<DateOverrideDTO[]>([]);
  const [blockedPeriods, setBlockedPeriods] = useState<BlockedPeriodDTO[]>([]);
  const [newRuleDay, setNewRuleDay] = useState(0);
  const [newRuleStart, setNewRuleStart] = useState('09:00');
  const [newRuleEnd, setNewRuleEnd] = useState('17:00');
  const [newOverrideDate, setNewOverrideDate] = useState('');
  const [newOverrideStart, setNewOverrideStart] = useState('10:00');
  const [newOverrideEnd, setNewOverrideEnd] = useState('14:00');
  const [newOverrideClosed, setNewOverrideClosed] = useState(false);
  const [newBlockTitle, setNewBlockTitle] = useState('');
  const [newBlockStart, setNewBlockStart] = useState('');
  const [newBlockEnd, setNewBlockEnd] = useState('');

  // Pricing & Settings state
  const [consultationTypes, setConsultationTypes] = useState<ConsultationTypeDTO[]>([]);
  const [settings, setSettings] = useState<PractitionerSettingsDTO | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<Partial<PractitionerSettingsDTO>>({});
  const [priceEdits, setPriceEdits] = useState<Record<string, { priceAud: string; duration: string; active: boolean }>>({});

  // Agreements & Outbox state
  const [agreements, setAgreements] = useState<AgreementVersionDTO[]>([]);
  const [newAgreementVersion, setNewAgreementVersion] = useState('');
  const [newAgreementTitle, setNewAgreementTitle] = useState(
    'JJ Nutrition — Client Disclosure, Informed Consent & Practice Agreement'
  );
  const [outboxTasks, setOutboxTasks] = useState<OutboxTaskDTO[]>([]);
  const [adminBlogs, setAdminBlogs] = useState<BlogPostDTO[]>([]);
  const [blogFilter, setBlogFilter] = useState<'blogs' | 'education'>('blogs');
  const [blogPanelMode, setBlogPanelMode] = useState<'create' | 'preview'>('create');
  const [selectedBlogArticle, setSelectedBlogArticle] = useState<ClinicalArticle | null>(
    CLINICAL_BLOGS[0] ?? null
  );
  const [blogPostType, setBlogPostType] = useState<'blog' | 'education'>('blog');
  const [blogTitle, setBlogTitle] = useState('');
  const [blogCategory, setBlogCategory] = useState('');
  const [blogReadTime, setBlogReadTime] = useState('5 min read');
  const [blogDateLabel, setBlogDateLabel] = useState('');
  const [blogImageUrl, setBlogImageUrl] = useState('');
  const [blogSummary, setBlogSummary] = useState('');
  const [blogContentText, setBlogContentText] = useState('');
  const [blogTakeawaysText, setBlogTakeawaysText] = useState('');

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const loadAllAdminData = useCallback(
    async (authToken: string) => {
      if (!authToken) return;
      setLoading(true);
      try {
        const dash = await adminApi.getDashboard(authToken);
        const [appts, r, ov, bp, cts, st, ag, ob, blogs] = await Promise.all([
          adminApi.listAppointments(authToken),
          adminApi.listRules(authToken),
          adminApi.listOverrides(authToken),
          adminApi.listBlockedPeriods(authToken),
          adminApi.listConsultationTypes(authToken),
          adminApi.getSettings(authToken),
          adminApi.listAgreements(authToken),
          adminApi.listOutboxTasks(authToken),
          adminApi.listBlogs(authToken).catch(() => [] as BlogPostDTO[]),
        ]);
        setDashboard(dash);
        setAppointments(appts);
        setRules(r);
        setOverrides(ov);
        setBlockedPeriods(bp);
        setConsultationTypes(cts);
        setSettings(st);
        setSettingsDraft(st);
        setAgreements(ag);
        setOutboxTasks(ob);
        setAdminBlogs(blogs);

        const nextPrices: Record<string, { priceAud: string; duration: string; active: boolean }> = {};
        for (const ct of cts) {
          nextPrices[ct.id] = {
            priceAud: String(Math.round(ct.price_aud_cents / 100)),
            duration: String(ct.duration_minutes),
            active: ct.is_active ?? true,
          };
        }
        setPriceEdits(nextPrices);

        if (appts.length > 0 && !selectedId) {
          setSelectedId(appts[0].id);
        }
      } catch (err) {
        if (err instanceof ApiRequestError && (err.status === 401 || err.status === 403)) {
          sessionStorage.removeItem('jjn_admin_token');
          setToken('');
          setLoginError(err.message);
        } else {
          showToast('error', err instanceof Error ? err.message : 'Failed to load admin data');
        }
      } finally {
        setLoading(false);
      }
    },
    [selectedId, showToast]
  );

  useEffect(() => {
    if (token) {
      loadAllAdminData(token);
    }
  }, [token, loadAllAdminData]);

  useEffect(() => {
    if (!token || !selectedId) {
      setSelectedDetail(null);
      return;
    }
    let active = true;
    adminApi
      .getAppointmentDetail(token, selectedId)
      .then((detail) => {
        if (!active) return;
        setSelectedDetail(detail);
        setNotesDraft(detail.practitioner_notes || '');
        setRefundAmountAud(
          String(
            Math.round(
              (detail.cancellation_policy_preview?.recommended_refund_cents ?? detail.price_snapshot_cents) / 100
            )
          )
        );
      })
      .catch((err) => {
        if (active) showToast('error', err instanceof Error ? err.message : 'Failed to load booking detail');
      });
    return () => {
      active = false;
    };
  }, [token, selectedId, showToast]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setIsLoggingIn(true);
    try {
      const session = await signInWithSupabasePassword(loginEmail.trim(), loginPassword);
      // Verify against backend admin endpoint before accepting
      await adminApi.getDashboard(session.access_token);
      sessionStorage.setItem('jjn_admin_token', session.access_token);
      sessionStorage.setItem('jjn_admin_email', session.user.email || loginEmail.trim());
      setAdminEmail(session.user.email || loginEmail.trim());
      setToken(session.access_token);
      showToast('success', 'Signed in to JJ Nutrition Admin');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = () => {
    sessionStorage.removeItem('jjn_admin_token');
    sessionStorage.removeItem('jjn_admin_email');
    setToken('');
    setDashboard(null);
    setAppointments([]);
    setSelectedDetail(null);
  };

  const filteredAppointments = useMemo(() => {
    return appointments.filter((a) => {
      const matchesStatus = statusFilter === 'ALL' || a.booking_status === statusFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesQ =
        !q ||
        a.client_name.toLowerCase().includes(q) ||
        a.client_email.toLowerCase().includes(q) ||
        a.booking_reference.toLowerCase().includes(q) ||
        a.consultation_name.toLowerCase().includes(q);
      return matchesStatus && matchesQ;
    });
  }, [appointments, statusFilter, searchQuery]);

  const handleExportCsv = () => {
    const header = 'Reference,Client,Email,Consultation,Status,StartUTC,PriceAUD\n';
    const rows = filteredAppointments.map(
      (a) =>
        `"${a.booking_reference}","${a.client_name}","${a.client_email}","${a.consultation_name}","${a.booking_status}","${a.start_utc}","${(
          a.price_snapshot_cents / 100
        ).toFixed(2)}"\n`
    );
    const blob = new Blob([header, ...rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `jj-nutrition-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const runAction = async (fn: () => Promise<void>, successMessage: string) => {
    setActionBusy(true);
    try {
      await fn();
      await loadAllAdminData(token);
      if (selectedId) {
        const refreshed = await adminApi.getAppointmentDetail(token, selectedId);
        setSelectedDetail(refreshed);
      }
      showToast('success', successMessage);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Action failed');
    } finally {
      setActionBusy(false);
    }
  };

  if (!token) {
    return (
      <div className="min-h-screen bg-[#F9F7F2] text-[#111827] flex flex-col justify-center items-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#CDE0F3] shadow-sm p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 text-xs font-montserrat font-medium text-[#044AA3] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Website
            </button>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#044AA3] bg-[#EBF2FA] px-2.5 py-0.5 rounded-full">
              <ShieldCheck className="w-3 h-3" />
              Owner Portal
            </span>
          </div>

          <div>
            <h1 className="font-heading text-2xl sm:text-3xl text-[#111827]">
              Practitioner Admin Sign-In
            </h1>
            <p className="font-montserrat text-xs sm:text-sm text-[#555555] mt-1">
              Sign in with your Supabase practitioner account to manage bookings, availability, pricing, and refunds.
            </p>
          </div>

          {loginError && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 flex items-start gap-2 text-xs font-montserrat text-red-900">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-login-email" className="block font-montserrat text-xs font-medium text-[#111827] mb-1">
                Practitioner Email
              </label>
              <input
                id="admin-login-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="selvi@jjnutrition.com.au"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#CDE0F3] font-montserrat text-sm focus:outline-none focus:border-[#044AA3]"
              />
            </div>

            <div>
              <label htmlFor="admin-login-password" className="block font-montserrat text-xs font-medium text-[#111827] mb-1">
                Password
              </label>
              <input
                id="admin-login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter your Supabase password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#CDE0F3] font-montserrat text-sm focus:outline-none focus:border-[#044AA3]"
              />
            </div>

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full py-2.5 rounded-full bg-[#044AA3] text-white font-montserrat text-sm font-medium hover:bg-[#033b85] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isLoggingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              <span>{isLoggingIn ? 'Signing In...' : 'Sign In'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F9F7F2] text-[#111827] font-montserrat">
      {/* Top Bar */}
      <header className="bg-white border-b border-[#CDE0F3] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#CDE0F3] text-xs font-medium text-[#111827] hover:bg-[#F4F8FC] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Website
            </button>
            <div>
              <h1 className="font-heading text-xl sm:text-2xl text-[#111827]">
                JJ Nutrition — Practice Admin
              </h1>
              <p className="text-[11px] text-[#555555]">
                Signed in as {adminEmail || 'Practitioner'} • Australia (AUD)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadAllAdminData(token)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#CDE0F3] text-xs font-medium text-[#044AA3] hover:bg-[#EBF2FA] cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#CDE0F3] text-xs font-medium text-[#555555] hover:text-red-700 hover:border-red-200 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto pb-2">
          {(
            [
              { id: 'appointments', label: 'Appointments', icon: Calendar },
              { id: 'availability', label: 'Availability', icon: Clock },
              { id: 'pricing', label: 'Pricing & Setup', icon: Settings },
              { id: 'agreements', label: 'Agreements', icon: FileText },
              { id: 'integrations', label: 'Calendar & Outbox', icon: Link2 },
              { id: 'blog', label: 'Blog', icon: BookOpen },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === id
                  ? 'bg-[#044AA3] text-white'
                  : 'text-[#555555] hover:bg-[#EBF2FA] hover:text-[#044AA3]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div
            className={`px-4 py-3 rounded-2xl shadow-lg border text-xs font-medium flex items-center gap-2 ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Setup Warnings Banner */}
        {dashboard && (!dashboard.timezone_configured || !dashboard.active_agreement_configured || !dashboard.public_booking_enabled) && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <strong>Practice Onboarding Checklist:</strong>{' '}
                {!dashboard.timezone_configured && 'Select your Australian practice timezone. '}
                {!dashboard.active_agreement_configured && 'Publish an active disclosure & consent agreement. '}
                {!dashboard.public_booking_enabled && 'Enable public booking when ready.'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('pricing')}
              className="px-3.5 py-1.5 rounded-full bg-amber-900 text-white text-xs font-medium cursor-pointer"
            >
              Complete Setup
            </button>
          </div>
        )}

        {/* KPI Row */}
        {dashboard && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl border border-[#CDE0F3] p-4">
              <div className="text-[11px] uppercase tracking-wider text-[#555555]">Today / Upcoming</div>
              <div className="text-2xl font-bold text-[#044AA3] mt-1">
                {dashboard.today_appointments_count} / {dashboard.upcoming_appointments_count}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-[#CDE0F3] p-4">
              <div className="text-[11px] uppercase tracking-wider text-[#555555]">Awaiting Action / Intakes</div>
              <div className="text-2xl font-bold text-[#111827] mt-1">
                {dashboard.awaiting_action_count} / {dashboard.pending_intakes_count}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-[#CDE0F3] p-4">
              <div className="text-[11px] uppercase tracking-wider text-[#555555]">Stripe &amp; Types</div>
              <div className="text-sm font-semibold mt-2 flex items-center gap-2">
                <span className={dashboard.stripe_configured ? 'text-emerald-700' : 'text-amber-700'}>
                  {dashboard.stripe_configured ? 'Stripe Ready' : 'Stripe Not Set'}
                </span>
                <span className="text-[#555555]">• {consultationTypes.filter((c) => c.is_active ?? true).length} active</span>
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-[#CDE0F3] p-4">
              <div className="text-[11px] uppercase tracking-wider text-[#555555]">Google Calendar</div>
              <div className="text-sm font-semibold mt-2 flex items-center gap-1.5">
                {dashboard.google_calendar_connected ? (
                  <span className="text-emerald-700">Connected</span>
                ) : (
                  <span className="text-amber-700">Not Connected</span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 1: APPOINTMENTS */}
        {activeTab === 'appointments' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left List */}
            <div className="lg:col-span-5 bg-white rounded-3xl border border-[#CDE0F3] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#555555] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search reference, name, email..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#CDE0F3] text-xs focus:outline-none focus:border-[#044AA3]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#CDE0F3] text-xs font-medium hover:bg-[#F4F8FC] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {['ALL', 'CONFIRMED', 'PENDING_PAYMENT', 'COMPLETED', 'CANCELLED', 'NO_SHOW'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer ${
                      statusFilter === st
                        ? 'bg-[#044AA3] text-white'
                        : 'bg-[#F4F8FC] text-[#555555] hover:text-[#111827]'
                    }`}
                  >
                    {st.replace('_', ' ')}
                  </button>
                ))}
              </div>

              <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                {filteredAppointments.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#555555]">
                    No appointments match the current filter.
                  </div>
                ) : (
                  filteredAppointments.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSelectedId(a.id)}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                        selectedId === a.id
                          ? 'border-[#044AA3] bg-[#EBF2FA]'
                          : 'border-[#CDE0F3] bg-white hover:bg-[#F4F8FC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs text-[#111827]">{a.client_name}</span>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-white border border-[#CDE0F3] text-[#044AA3]">
                          {a.booking_status}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#555555] mt-1">{a.consultation_name}</div>
                      <div className="flex items-center justify-between text-[11px] text-[#555555] mt-1.5">
                        <span>{new Date(a.start_utc).toLocaleString('en-AU')}</span>
                        <span className="font-semibold text-[#111827]">
                          AUD ${(a.price_snapshot_cents / 100).toFixed(0)}
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Right Detail */}
            <div className="lg:col-span-7 bg-white rounded-3xl border border-[#CDE0F3] p-5 sm:p-6 space-y-5">
              {!selectedDetail ? (
                <div className="p-12 text-center text-sm text-[#555555]">
                  Select an appointment from the list to view client details, health questionnaire, notes, and refund options.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#CDE0F3]">
                    <div>
                      <div className="font-mono text-xs text-[#044AA3]">{selectedDetail.booking_reference}</div>
                      <h2 className="font-heading text-2xl text-[#111827]">
                        {selectedDetail.client_name}
                      </h2>
                      <p className="text-xs text-[#555555]">
                        {selectedDetail.client_email} • {selectedDetail.client_phone}
                      </p>
                      <p className="text-xs text-[#555555] mt-0.5">
                        DOB: {selectedDetail.client_dob || '—'} • {selectedDetail.client_address || '—'}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="inline-block px-3 py-1 rounded-full bg-[#EBF2FA] text-[#044AA3] text-xs font-semibold">
                        {selectedDetail.booking_status} • {selectedDetail.payment_status}
                      </span>
                      <div className="text-lg font-bold text-[#111827] mt-1">
                        AUD ${(selectedDetail.price_snapshot_cents / 100).toFixed(2)}
                      </div>
                      {selectedDetail.refund_amount_cents > 0 && (
                        <div className="text-[11px] text-red-700 font-medium">
                          Refunded: AUD ${(selectedDetail.refund_amount_cents / 100).toFixed(2)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Schedule & Meet */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-2xl bg-[#F4F8FC] border border-[#CDE0F3]">
                      <div className="text-[#555555]">Consultation & Time</div>
                      <div className="font-semibold text-[#111827] mt-0.5">
                        {selectedDetail.consultation_name} ({selectedDetail.duration_minutes}m)
                      </div>
                      <div className="mt-0.5">{new Date(selectedDetail.start_utc).toLocaleString('en-AU')}</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#F4F8FC] border border-[#CDE0F3]">
                      <div className="text-[#555555]">Telehealth & Consent</div>
                      <div className="font-semibold text-[#111827] mt-0.5">{selectedDetail.preferred_method}</div>
                      {selectedDetail.google_meet_url ? (
                        <a
                          href={selectedDetail.google_meet_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#044AA3] underline mt-0.5"
                        >
                          <Video className="w-3.5 h-3.5" />
                          Open Google Meet
                        </a>
                      ) : (
                        <div className="text-[#555555] mt-0.5">No Meet URL attached</div>
                      )}
                    </div>
                  </div>

                  {/* Quick Status Actions */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        runAction(
                          () => adminApi.markCompleted(token, selectedDetail.id),
                          'Appointment marked completed'
                        )
                      }
                      className="px-3.5 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                    >
                      Mark Completed
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        runAction(
                          () => adminApi.markNoShow(token, selectedDetail.id),
                          'Appointment marked as No-Show'
                        )
                      }
                      className="px-3.5 py-1.5 rounded-full bg-amber-600 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                    >
                      Mark No-Show
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        runAction(
                          () => adminApi.reissueIntakeLink(token, selectedDetail.id),
                          'New 7-day intake questionnaire link issued'
                        )
                      }
                      className="px-3.5 py-1.5 rounded-full border border-[#CDE0F3] text-xs font-medium text-[#044AA3] hover:bg-[#EBF2FA] cursor-pointer"
                    >
                      Reissue Intake Link
                    </button>
                  </div>

                  {/* Intake Questionnaire Data */}
                  <div className="rounded-2xl border border-[#CDE0F3] p-4 space-y-2 text-xs">
                    <div className="font-semibold text-[#111827] flex items-center justify-between">
                      <span>Post-Booking Health Questionnaire</span>
                      <span className="text-[#555555]">
                        {selectedDetail.intake_completed ? 'Submitted' : 'Pending client completion'}
                      </span>
                    </div>
                    {selectedDetail.intake_response ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[#334155]">
                        {Object.entries(selectedDetail.intake_response).map(([k, v]) => (
                          <div key={k} className="bg-[#F9F7F2] p-2 rounded-xl">
                            <span className="font-semibold capitalize">{k.replace(/_/g, ' ')}:</span>{' '}
                            <span>{typeof v === 'string' ? v || '—' : JSON.stringify(v)}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[#555555]">Client has not submitted their questionnaire yet.</p>
                    )}
                  </div>

                  {/* Clinical Notes */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[#111827]">
                      Practitioner Clinical Notes (Private)
                    </label>
                    <textarea
                      rows={4}
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      className="w-full p-3 rounded-2xl border border-[#CDE0F3] text-xs focus:outline-none focus:border-[#044AA3]"
                      placeholder="Enter consultation notes..."
                    />
                    <button
                      type="button"
                      disabled={savingNotes}
                      onClick={async () => {
                        setSavingNotes(true);
                        try {
                          await adminApi.updateNotes(token, selectedDetail.id, notesDraft);
                          showToast('success', 'Clinical notes saved');
                        } catch (err) {
                          showToast('error', err instanceof Error ? err.message : 'Failed to save notes');
                        } finally {
                          setSavingNotes(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#044AA3] text-white text-xs font-medium cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savingNotes ? 'Saving...' : 'Save Notes'}
                    </button>
                  </div>

                  {/* Reschedule & Manual Refund Approval */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#CDE0F3]">
                    <div className="p-3.5 rounded-2xl bg-[#F4F8FC] border border-[#CDE0F3] space-y-2">
                      <div className="text-xs font-semibold text-[#111827]">Admin Reschedule (UTC ISO)</div>
                      <input
                        type="text"
                        value={rescheduleUtc}
                        onChange={(e) => setRescheduleUtc(e.target.value)}
                        placeholder="2026-12-15T00:00:00Z"
                        className="w-full px-3 py-1.5 rounded-xl border border-[#CDE0F3] bg-white text-xs font-mono"
                      />
                      <button
                        type="button"
                        disabled={actionBusy || !rescheduleUtc.trim()}
                        onClick={() =>
                          runAction(
                            () => adminApi.rescheduleAppointment(token, selectedDetail.id, rescheduleUtc.trim()),
                            'Appointment rescheduled'
                          )
                        }
                        className="px-3.5 py-1.5 rounded-full bg-[#111827] text-white text-xs font-medium cursor-pointer disabled:opacity-40"
                      >
                        Apply Reschedule
                      </button>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-red-50/60 border border-red-200 space-y-2">
                      <div className="text-xs font-semibold text-red-900">
                        Manual Stripe Refund Approval (AUD)
                      </div>
                      {selectedDetail.cancellation_policy_preview?.note && (
                        <p className="text-[11px] text-red-800">
                          Policy: {selectedDetail.cancellation_policy_preview.note}
                        </p>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={refundAmountAud}
                          onChange={(e) => setRefundAmountAud(e.target.value)}
                          placeholder="Amount AUD"
                          className="w-28 px-3 py-1.5 rounded-xl border border-red-200 bg-white text-xs"
                        />
                        <input
                          type="text"
                          value={refundReason}
                          onChange={(e) => setRefundReason(e.target.value)}
                          placeholder="Reason / policy note"
                          className="flex-1 px-3 py-1.5 rounded-xl border border-red-200 bg-white text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() =>
                          runAction(
                            () =>
                              adminApi.approveRefund(token, selectedDetail.id, {
                                approved_refund_cents: Math.round(Number(refundAmountAud || '0') * 100),
                                reason: refundReason || 'Practitioner approved refund',
                                confirm_refund: true,
                              }),
                            'Refund processed via Stripe'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-red-700 text-white text-xs font-medium cursor-pointer disabled:opacity-40"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Approve & Issue Refund
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: AVAILABILITY */}
        {activeTab === 'availability' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Weekly Rules */}
            <div className="bg-white rounded-3xl border border-[#CDE0F3] p-5 space-y-4">
              <h2 className="font-heading text-xl">Weekly Availability Rules</h2>
              <div className="space-y-2">
                <select
                  value={newRuleDay}
                  onChange={(e) => setNewRuleDay(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3] text-xs"
                >
                  {WEEKDAYS.map((d, i) => (
                    <option key={d} value={i}>
                      {d}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="time"
                    value={newRuleStart}
                    onChange={(e) => setNewRuleStart(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[#CDE0F3] text-xs"
                  />
                  <input
                    type="time"
                    value={newRuleEnd}
                    onChange={(e) => setNewRuleEnd(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[#CDE0F3] text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      () =>
                        adminApi.createRule(token, {
                          day_of_week: newRuleDay,
                          start_time: newRuleStart,
                          end_time: newRuleEnd,
                          is_active: true,
                        }),
                      'Weekly rule added'
                    )
                  }
                  className="w-full py-2 rounded-full bg-[#044AA3] text-white text-xs font-medium cursor-pointer"
                >
                  Add Weekly Window
                </button>
              </div>
              <div className="space-y-2 pt-2 border-t border-[#CDE0F3]">
                {rules.map((r) => (
                  <div key={r.id} className="flex items-center justify-between p-2.5 rounded-xl bg-[#F4F8FC] text-xs">
                    <span>
                      <strong>{WEEKDAYS[r.day_of_week]}</strong> {r.start_time.slice(0, 5)} – {r.end_time.slice(0, 5)}
                    </span>
                    <button
                      type="button"
                      onClick={() => runAction(() => adminApi.deleteRule(token, r.id), 'Rule removed')}
                      className="text-red-600 hover:text-red-800 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Date Overrides */}
            <div className="bg-white rounded-3xl border border-[#CDE0F3] p-5 space-y-4">
              <h2 className="font-heading text-xl">Date Overrides</h2>
              <div className="space-y-2">
                <input
                  type="date"
                  value={newOverrideDate}
                  onChange={(e) => setNewOverrideDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3] text-xs"
                />
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={newOverrideClosed}
                    onChange={(e) => setNewOverrideClosed(e.target.checked)}
                  />
                  Mark entire date closed
                </label>
                {!newOverrideClosed && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="time"
                      value={newOverrideStart}
                      onChange={(e) => setNewOverrideStart(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-[#CDE0F3] text-xs"
                    />
                    <input
                      type="time"
                      value={newOverrideEnd}
                      onChange={(e) => setNewOverrideEnd(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-[#CDE0F3] text-xs"
                    />
                  </div>
                )}
                <button
                  type="button"
                  disabled={!newOverrideDate}
                  onClick={() =>
                    runAction(
                      () =>
                        adminApi.createOverride(token, {
                          override_date: newOverrideDate,
                          is_available: !newOverrideClosed,
                          start_time: newOverrideClosed ? null : newOverrideStart,
                          end_time: newOverrideClosed ? null : newOverrideEnd,
                        }),
                      'Date override saved'
                    )
                  }
                  className="w-full py-2 rounded-full bg-[#044AA3] text-white text-xs font-medium cursor-pointer disabled:opacity-40"
                >
                  Save Date Override
                </button>
              </div>
              <div className="space-y-2 pt-2 border-t border-[#CDE0F3]">
                {overrides.map((ov) => (
                  <div key={ov.id} className="flex items-center justify-between p-2.5 rounded-xl bg-[#F4F8FC] text-xs">
                    <span>
                      <strong>{ov.override_date}</strong>{' '}
                      {!ov.is_available ? 'CLOSED' : `${ov.start_time?.slice(0, 5) || ''} – ${ov.end_time?.slice(0, 5) || ''}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => runAction(() => adminApi.deleteOverride(token, ov.id), 'Override removed')}
                      className="text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Blocked Periods */}
            <div className="bg-white rounded-3xl border border-[#CDE0F3] p-5 space-y-4">
              <h2 className="font-heading text-xl">Blocked Periods / Holidays</h2>
              <div className="space-y-2">
                <input
                  type="text"
                  value={newBlockTitle}
                  onChange={(e) => setNewBlockTitle(e.target.value)}
                  placeholder="Title (e.g. Public Holiday)"
                  className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3] text-xs"
                />
                <input
                  type="datetime-local"
                  value={newBlockStart}
                  onChange={(e) => setNewBlockStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3] text-xs"
                />
                <input
                  type="datetime-local"
                  value={newBlockEnd}
                  onChange={(e) => setNewBlockEnd(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3] text-xs"
                />
                <button
                  type="button"
                  disabled={!newBlockTitle || !newBlockStart || !newBlockEnd}
                  onClick={() =>
                    runAction(
                      () =>
                        adminApi.createBlockedPeriod(token, {
                          reason_type: 'MANUAL_BLOCK',
                          note: newBlockTitle,
                          start_utc: new Date(newBlockStart).toISOString(),
                          end_utc: new Date(newBlockEnd).toISOString(),
                        }),
                      'Blocked period added'
                    )
                  }
                  className="w-full py-2 rounded-full bg-[#044AA3] text-white text-xs font-medium cursor-pointer disabled:opacity-40"
                >
                  Block Period
                </button>
              </div>
              <div className="space-y-2 pt-2 border-t border-[#CDE0F3]">
                {blockedPeriods.map((bp) => (
                  <div key={bp.id} className="flex items-center justify-between p-2.5 rounded-xl bg-[#F4F8FC] text-xs">
                    <div>
                      <div className="font-semibold">{bp.note || bp.reason_type}</div>
                      <div className="text-[11px] text-[#555555]">
                        {new Date(bp.start_utc).toLocaleDateString('en-AU')} –{' '}
                        {new Date(bp.end_utc).toLocaleDateString('en-AU')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => runAction(() => adminApi.deleteBlockedPeriod(token, bp.id), 'Block removed')}
                      className="text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PRICING & SETUP */}
        {activeTab === 'pricing' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Practice Settings */}
            <div className="lg:col-span-5 bg-white rounded-3xl border border-[#CDE0F3] p-5 space-y-4">
              <h2 className="font-heading text-xl flex items-center gap-2">
                <Globe className="w-5 h-5 text-[#044AA3]" />
                Practice Onboarding & Settings
              </h2>
              {settings && (
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-medium mb-1">Practice Timezone (Australia)</label>
                    <select
                      value={settingsDraft.practice_timezone || ''}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, practice_timezone: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3]"
                    >
                      <option value="">-- Select Australian Timezone --</option>
                      {AU_TIMEZONES.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium mb-1">Buffer (10–15 min)</label>
                      <input
                        type="number"
                        min={10}
                        max={15}
                        value={settingsDraft.default_buffer_minutes ?? 15}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, default_buffer_minutes: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3]"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Min Notice (Hours)</label>
                      <input
                        type="number"
                        min={1}
                        max={72}
                        value={settingsDraft.min_notice_hours ?? 12}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, min_notice_hours: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium mb-1">Business Notification Email</label>
                    <input
                      type="email"
                      value={settingsDraft.business_email || ''}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, business_email: e.target.value })
                      }
                      placeholder="info@jjnutrition.com.au"
                      className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3]"
                    />
                  </div>

                  <label className="flex items-center gap-2 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsDraft.public_booking_enabled)}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, public_booking_enabled: e.target.checked })
                      }
                    />
                    <span className="font-semibold">Enable Public Consultation Booking</span>
                  </label>

                  <button
                    type="button"
                    onClick={() =>
                      runAction(
                        () => adminApi.updateSettings(token, settingsDraft),
                        'Practice settings updated'
                      )
                    }
                    className="w-full py-2.5 rounded-full bg-[#044AA3] text-white font-medium cursor-pointer"
                  >
                    Save Practice Settings
                  </button>
                </div>
              )}
            </div>

            {/* Consultation Types & Pricing */}
            <div className="lg:col-span-7 bg-white rounded-3xl border border-[#CDE0F3] p-5 space-y-4">
              <h2 className="font-heading text-xl">Consultation Types & AUD Pricing</h2>
              <div className="space-y-3">
                {consultationTypes.map((ct) => {
                  const edit = priceEdits[ct.id] || {
                    priceAud: String(Math.round(ct.price_aud_cents / 100)),
                    duration: String(ct.duration_minutes),
                    active: ct.is_active ?? true,
                  };
                  return (
                    <div
                      key={ct.id}
                      className="p-3.5 rounded-2xl border border-[#CDE0F3] bg-[#F4F8FC]/60 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-[180px]">
                        <div className="font-semibold text-[#111827]">{ct.display_name}</div>
                        <div className="text-[11px] text-[#555555]">
                          {ct.category} • slug: {ct.slug}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="text-[11px]">AUD $</label>
                        <input
                          type="number"
                          value={edit.priceAud}
                          onChange={(e) =>
                            setPriceEdits({
                              ...priceEdits,
                              [ct.id]: { ...edit, priceAud: e.target.value },
                            })
                          }
                          className="w-20 px-2.5 py-1.5 rounded-xl border border-[#CDE0F3] bg-white"
                        />
                        <label className="text-[11px]">Min</label>
                        <input
                          type="number"
                          value={edit.duration}
                          onChange={(e) =>
                            setPriceEdits({
                              ...priceEdits,
                              [ct.id]: { ...edit, duration: e.target.value },
                            })
                          }
                          className="w-16 px-2.5 py-1.5 rounded-xl border border-[#CDE0F3] bg-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              () =>
                                adminApi.updateConsultationType(token, ct.id, {
                                  price_aud_cents: Math.round(Number(edit.priceAud) * 100),
                                  is_active: edit.active,
                                }),
                              `Updated ${ct.display_name}`
                            )
                          }
                          className="px-3.5 py-1.5 rounded-full bg-[#044AA3] text-white font-medium cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: AGREEMENTS */}
        {activeTab === 'agreements' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-white rounded-3xl border border-[#CDE0F3] p-5 space-y-3 text-xs">
              <h2 className="font-heading text-xl">Create Agreement Version</h2>
              <input
                type="text"
                value={newAgreementVersion}
                onChange={(e) => setNewAgreementVersion(e.target.value)}
                placeholder="Version (e.g. 2026.2)"
                className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3]"
              />
              <input
                type="text"
                value={newAgreementTitle}
                onChange={(e) => setNewAgreementTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3]"
              />
              <button
                type="button"
                disabled={!newAgreementVersion.trim()}
                onClick={() =>
                  runAction(
                    () =>
                      adminApi.createAgreement(token, {
                        version: newAgreementVersion.trim(),
                        title: newAgreementTitle.trim(),
                        sections_json: buildAgreementSections({
                          receiptId: 'TEMPLATE',
                          serviceTitle: 'Clinical Nutrition Consultation',
                          tierName: 'Standard Consultation',
                          duration: '30 or 60 Minutes',
                          priceAUD: 100,
                          selectedDate: 'As Scheduled',
                          selectedTime: 'As Scheduled',
                          consultFormat: 'video',
                          clientName: '[Client Full Legal Name]',
                          clientEmail: '[Client Email]',
                          clientPhone: '[Client Phone]',
                          clientCountry: 'Australia',
                          typedLegalName: '[Typed Legal Name]',
                          electronicSignature: '[Electronic Signature]',
                          acceptedDateLabel: '[Acceptance Date]',
                        }),
                        acknowledgement_statements_json: AGREEMENT_ACKNOWLEDGEMENT_STATEMENTS,
                      }),
                    'Draft agreement created'
                  )
                }
                className="w-full py-2 rounded-full bg-[#044AA3] text-white font-medium cursor-pointer disabled:opacity-40"
              >
                Create Draft Version
              </button>
            </div>

            <div className="lg:col-span-7 bg-white rounded-3xl border border-[#CDE0F3] p-5 space-y-3 text-xs">
              <h2 className="font-heading text-xl">Agreement Versions</h2>
              {agreements.map((ag) => (
                <div
                  key={ag.id}
                  className="p-3.5 rounded-2xl border border-[#CDE0F3] flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold">
                      v{ag.version} — {ag.title}
                    </div>
                    <div className="text-[#555555]">
                      Status: {ag.is_active ? 'ACTIVE (Used for all bookings)' : 'Draft / Archived'}
                    </div>
                  </div>
                  {!ag.is_active && (
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () => adminApi.publishAgreement(token, ag.id),
                          `Published agreement v${ag.version}`
                        )
                      }
                      className="px-4 py-1.5 rounded-full bg-emerald-600 text-white font-medium cursor-pointer"
                    >
                      Publish Active
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: INTEGRATIONS & OUTBOX */}
        {activeTab === 'integrations' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-white rounded-3xl border border-[#CDE0F3] p-5 space-y-4 text-xs">
              <h2 className="font-heading text-xl">Google Calendar & Integrations</h2>
              <div className="p-3.5 rounded-2xl bg-[#F4F8FC] border border-[#CDE0F3] space-y-2">
                <div className="font-semibold">Google Calendar OAuth2</div>
                <div className="text-[#555555]">
                  Status:{' '}
                  {dashboard?.google_calendar_connected
                    ? 'Connected (FreeBusy + Meet links active)'
                    : 'Not connected yet'}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await adminApi.getGoogleCalendarConnectUrl(token);
                        window.location.href = res.auth_url;
                      } catch (err) {
                        showToast('error', err instanceof Error ? err.message : 'OAuth start failed');
                      }
                    }}
                    className="px-4 py-1.5 rounded-full bg-[#044AA3] text-white font-medium cursor-pointer"
                  >
                    Connect Google Calendar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runAction(() => adminApi.syncGoogleCalendar(token), 'Calendar synced')
                    }
                    className="px-3.5 py-1.5 rounded-full border border-[#CDE0F3] font-medium cursor-pointer"
                  >
                    Sync Now
                  </button>
                  {dashboard?.google_calendar_connected && (
                    <button
                      type="button"
                      onClick={() =>
                        runAction(() => adminApi.disconnectGoogleCalendar(token), 'Calendar disconnected')
                      }
                      className="px-3.5 py-1.5 rounded-full border border-red-200 text-red-700 font-medium cursor-pointer"
                    >
                      Disconnect
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white rounded-3xl border border-[#CDE0F3] p-5 space-y-3 text-xs">
              <h2 className="font-heading text-xl flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#044AA3]" />
                Async Outbox Queue ({outboxTasks.length})
              </h2>
              <div className="space-y-2 max-h-[420px] overflow-y-auto">
                {outboxTasks.length === 0 ? (
                  <p className="text-[#555555]">No background tasks queued yet.</p>
                ) : (
                  outboxTasks.map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-2xl border border-[#CDE0F3] flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold">
                          {t.task_type} • <span className="font-mono">{t.status}</span>
                        </div>
                        <div className="text-[11px] text-[#555555]">
                          Attempts: {t.attempts} {t.last_error ? `• Error: ${t.last_error}` : ''}
                        </div>
                      </div>
                      {t.status === 'FAILED' && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(() => adminApi.retryOutboxTask(token, t.id), 'Task re-queued')
                          }
                          className="px-3 py-1 rounded-full bg-[#044AA3] text-white font-medium cursor-pointer"
                        >
                          Retry
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: BLOG */}
        {activeTab === 'blog' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white rounded-3xl border border-[#CDE0F3] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-xl text-[#111827] flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#044AA3]" />
                  Blog Articles
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBlogPanelMode('create')}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#044AA3] text-white text-[11px] font-medium hover:bg-[#033A82] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Blog
                  </button>
                  <a
                    href="/blogs"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1 rounded-full border border-[#CDE0F3] text-[11px] font-medium text-[#044AA3] hover:bg-[#EBF2FA]"
                  >
                    View Live
                  </a>
                </div>
              </div>

              {(() => {
                const customArticles: ClinicalArticle[] = adminBlogs.map((row) => ({
                  id: row.id,
                  type: row.post_type,
                  category: row.category,
                  title: row.title,
                  date: row.date_label,
                  readTime: row.read_time,
                  summary: row.summary,
                  author: row.author,
                  authorRole: row.author_role,
                  image: row.image_url || undefined,
                  content: row.content,
                  keyTakeaways: row.key_takeaways,
                }));
                const customBlogCount = customArticles.filter((a) => a.type !== 'education').length;
                const customEduCount = customArticles.filter((a) => a.type === 'education').length;
                const customIds = new Set(customArticles.map((a) => a.id));
                const list =
                  blogFilter === 'blogs'
                    ? [...customArticles.filter((a) => a.type !== 'education'), ...CLINICAL_BLOGS]
                    : [...customArticles.filter((a) => a.type === 'education'), ...CLINICAL_EDUCATION];

                return (
                  <>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setBlogFilter('blogs')}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                          blogFilter === 'blogs'
                            ? 'bg-[#044AA3] text-white'
                            : 'border border-[#CDE0F3] text-[#555555] hover:bg-[#EBF2FA]'
                        }`}
                      >
                        Clinical Blogs ({CLINICAL_BLOGS.length + customBlogCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setBlogFilter('education')}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                          blogFilter === 'education'
                            ? 'bg-[#044AA3] text-white'
                            : 'border border-[#CDE0F3] text-[#555555] hover:bg-[#EBF2FA]'
                        }`}
                      >
                        Clinical Education ({CLINICAL_EDUCATION.length + customEduCount})
                      </button>
                    </div>

                    <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                      {list.map((article) => {
                        const isSelected =
                          blogPanelMode === 'preview' && selectedBlogArticle?.id === article.id;
                        const isCustom = customIds.has(article.id);
                        return (
                          <div
                            key={article.id}
                            className={`p-3.5 rounded-2xl border transition-colors ${
                              isSelected
                                ? 'bg-[#EBF2FA] border-[#044AA3]'
                                : 'bg-white border-[#CDE0F3] hover:bg-[#F4F8FC]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedBlogArticle(article);
                                  setBlogPanelMode('preview');
                                }}
                                className="flex-1 text-left cursor-pointer"
                              >
                                <div className="flex items-center justify-between gap-2 text-[11px] text-[#044AA3] font-medium mb-1">
                                  <span className="inline-flex items-center gap-1.5">
                                    {article.category}
                                    {isCustom && (
                                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                                        Admin Added
                                      </span>
                                    )}
                                  </span>
                                  <span className="text-[#555555]">
                                    {article.date} • {article.readTime}
                                  </span>
                                </div>
                                <div className="font-semibold text-xs text-[#111827] leading-snug">
                                  {article.title}
                                </div>
                                <p className="text-[11px] text-[#555555] mt-1 line-clamp-2">
                                  {article.summary}
                                </p>
                              </button>
                              {isCustom && (
                                <button
                                  type="button"
                                  title="Delete article"
                                  onClick={() =>
                                    runAction(async () => {
                                      await adminApi.deleteBlog(token, article.id);
                                      if (selectedBlogArticle?.id === article.id) {
                                        setSelectedBlogArticle(null);
                                        setBlogPanelMode('create');
                                      }
                                    }, 'Blog post deleted')
                                  }
                                  className="p-1.5 rounded-full text-red-600 hover:bg-red-50 cursor-pointer flex-shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                );
              })()}
            </div>

            <div className="lg:col-span-7 bg-white rounded-3xl border border-[#CDE0F3] p-6">
              {blogPanelMode === 'create' ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const paragraphs = blogContentText
                      .split(/\n\s*\n/)
                      .map((p) => p.trim())
                      .filter(Boolean);
                    const takeaways = blogTakeawaysText
                      .split('\n')
                      .map((t) => t.trim())
                      .filter(Boolean);
                    if (paragraphs.length === 0) {
                      showToast('error', 'Please enter at least one paragraph of article content.');
                      return;
                    }
                    runAction(async () => {
                      const created = await adminApi.createBlog(token, {
                        post_type: blogPostType,
                        category: blogCategory.trim(),
                        title: blogTitle.trim(),
                        date_label: blogDateLabel.trim() || undefined,
                        read_time: blogReadTime.trim() || '5 min read',
                        summary: blogSummary.trim(),
                        author: 'Practitioner Selvi, RDN',
                        author_role: 'Clinical Nutritionist & Supplement Specialist',
                        image_url: blogImageUrl.trim() || undefined,
                        content: paragraphs,
                        key_takeaways: takeaways,
                        is_published: true,
                      });
                      setBlogTitle('');
                      setBlogCategory('');
                      setBlogReadTime('5 min read');
                      setBlogDateLabel('');
                      setBlogImageUrl('');
                      setBlogSummary('');
                      setBlogContentText('');
                      setBlogTakeawaysText('');
                      setBlogFilter(created.post_type === 'education' ? 'education' : 'blogs');
                      setSelectedBlogArticle({
                        id: created.id,
                        type: created.post_type,
                        category: created.category,
                        title: created.title,
                        date: created.date_label,
                        readTime: created.read_time,
                        summary: created.summary,
                        author: created.author,
                        authorRole: created.author_role,
                        image: created.image_url || undefined,
                        content: created.content,
                        keyTakeaways: created.key_takeaways,
                      });
                      setBlogPanelMode('preview');
                    }, 'Blog post published');
                  }}
                  className="space-y-4 text-xs"
                >
                  <div className="flex items-center justify-between border-b border-[#CDE0F3] pb-3">
                    <div>
                      <h3 className="font-heading text-2xl text-[#111827]">Add New Blog Post</h3>
                      <p className="text-[11px] text-[#555555]">
                        Published articles appear immediately on the public /blogs page.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-medium text-[#111827] mb-1">Section</label>
                      <select
                        value={blogPostType}
                        onChange={(e) => setBlogPostType(e.target.value as 'blog' | 'education')}
                        className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3] bg-white focus:outline-none focus:border-[#044AA3]"
                      >
                        <option value="blog">Clinical Blog</option>
                        <option value="education">Clinical Education</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-[#111827] mb-1">Category *</label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={blogCategory}
                        onChange={(e) => setBlogCategory(e.target.value)}
                        placeholder="e.g. Gut Health"
                        className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3] focus:outline-none focus:border-[#044AA3]"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-[#111827] mb-1">Read Time</label>
                      <input
                        type="text"
                        required
                        value={blogReadTime}
                        onChange={(e) => setBlogReadTime(e.target.value)}
                        placeholder="5 min read"
                        className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3] focus:outline-none focus:border-[#044AA3]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium text-[#111827] mb-1">Title *</label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={blogTitle}
                      onChange={(e) => setBlogTitle(e.target.value)}
                      placeholder="Enter article headline"
                      className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3] focus:outline-none focus:border-[#044AA3]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-[#111827] mb-1">
                        Date Label (optional)
                      </label>
                      <input
                        type="text"
                        value={blogDateLabel}
                        onChange={(e) => setBlogDateLabel(e.target.value)}
                        placeholder="e.g. DEC 2026 (auto if blank)"
                        className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3] focus:outline-none focus:border-[#044AA3]"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-[#111827] mb-1">
                        Cover Image URL (optional)
                      </label>
                      <input
                        type="url"
                        value={blogImageUrl}
                        onChange={(e) => setBlogImageUrl(e.target.value)}
                        placeholder="https://..."
                        className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3] focus:outline-none focus:border-[#044AA3]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium text-[#111827] mb-1">Summary *</label>
                    <textarea
                      required
                      minLength={10}
                      rows={2}
                      value={blogSummary}
                      onChange={(e) => setBlogSummary(e.target.value)}
                      placeholder="Short clinical summary shown on the blog card..."
                      className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3] focus:outline-none focus:border-[#044AA3]"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-[#111827] mb-1">
                      Article Content * (separate paragraphs with a blank line)
                    </label>
                    <textarea
                      required
                      rows={6}
                      value={blogContentText}
                      onChange={(e) => setBlogContentText(e.target.value)}
                      placeholder="Write the full article paragraphs here..."
                      className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3] focus:outline-none focus:border-[#044AA3]"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-[#111827] mb-1">
                      Key Takeaways (optional, one per line)
                    </label>
                    <textarea
                      rows={3}
                      value={blogTakeawaysText}
                      onChange={(e) => setBlogTakeawaysText(e.target.value)}
                      placeholder="First clinical takeaway&#10;Second clinical takeaway"
                      className="w-full px-3 py-2 rounded-xl border border-[#CDE0F3] focus:outline-none focus:border-[#044AA3]"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="submit"
                      disabled={actionBusy}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#044AA3] hover:bg-[#033A82] disabled:opacity-60 text-white font-semibold cursor-pointer"
                    >
                      {actionBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      Publish Blog Post
                    </button>
                  </div>
                </form>
              ) : selectedBlogArticle ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CDE0F3] pb-3">
                    <div>
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#EBF2FA] text-[#044AA3] text-[11px] font-medium mb-1.5">
                        {selectedBlogArticle.category}
                      </span>
                      <h3 className="font-heading text-2xl text-[#111827]">
                        {selectedBlogArticle.title}
                      </h3>
                      <p className="text-xs text-[#555555] mt-1">
                        {selectedBlogArticle.author} ({selectedBlogArticle.authorRole}) •{' '}
                        {selectedBlogArticle.date} • {selectedBlogArticle.readTime}
                      </p>
                    </div>
                  </div>

                  {selectedBlogArticle.image && (
                    <img
                      src={selectedBlogArticle.image}
                      alt={selectedBlogArticle.title}
                      className="w-full h-48 object-cover rounded-2xl border border-[#CDE0F3]"
                    />
                  )}

                  <div className="space-y-3 text-xs text-[#111827] leading-relaxed">
                    {selectedBlogArticle.content.map((para, idx) => (
                      <p key={idx}>{para}</p>
                    ))}
                  </div>

                  {selectedBlogArticle.keyTakeaways.length > 0 && (
                    <div className="p-4 rounded-2xl bg-[#F4F8FC] border border-[#CDE0F3] space-y-2">
                      <div className="text-xs font-semibold text-[#044AA3]">Key Takeaways</div>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[#111827]">
                        {selectedBlogArticle.keyTakeaways.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[#555555]">
                  Click <strong>New Blog</strong> to write an article or select an existing article to preview.
                </p>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
