import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Link2,
  Loader2,
  Pencil,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Phone,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Star,
  Trash2,
  User,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import '../styles/admin.css';
import { AdminActionMenu } from '../components/admin/AdminActionMenu';
import { AdminDatePicker, AdminTimePicker } from '../components/admin/AdminDateTimePickers';
import { AdminSelect } from '../components/admin/AdminSelect';
import { BlogCoverUploader } from '../components/admin/BlogCoverUploader';
import {
  CardSkeleton,
  CircularSpinner,
  ErrorState,
  PageSkeleton,
  SlowNetworkNotice,
} from '../components/admin/AdminLoading';
import {
  adminApi,
  AdminAppointmentDetailDTO,
  refreshSupabaseSession,
  requestSupabasePasswordRecovery,
  signOutSupabaseSession,
  updateSupabaseUserPassword,
  verifySupabaseAccessToken,
  AdminAppointmentSummaryDTO,
  AdminDashboardDTO,
  AdminGoogleReviewDTO,
  ApiRequestError,
  AvailabilityRuleDTO,
  BlockedPeriodDTO,
  BlogPostDTO,
  DateOverrideDTO,
  DurationPricingDTO,
  OutboxTaskDTO,
  PractitionerSettingsDTO,
  signInWithSupabasePassword,
} from '../lib/apiClient';

interface AdminPageProps {
  onNavigateHome: () => void;
}

type AdminTab = 'appointments' | 'availability' | 'pricing' | 'integrations' | 'blog' | 'reviews';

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

const TAB_META: Record<AdminTab, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  appointments: { label: 'Appointments', icon: Calendar },
  availability: { label: 'Availability', icon: Clock },
  pricing: { label: 'Pricing & Setup', icon: Settings },
  integrations: { label: 'Calendar & Outbox', icon: Link2 },
  blog: { label: 'Blogs & Education', icon: BookOpen },
  reviews: { label: 'Google Reviews', icon: Star },
};

const INTAKE_FIELD_LABELS: Record<string, string> = {
  medical_conditions: 'Medical Conditions',
  prescription_medications: 'Prescription Medications',
  non_prescription_medications: 'Non-Prescription Medications',
  allergies_sensitivities: 'Allergies & Sensitivities',
  supplements_herbs: 'Supplements & Herbs',
  pathology_investigations: 'Pathology & Investigations',
  pregnancy_breastfeeding_procedures: 'Pregnancy / Breastfeeding / Procedures',
  additional_notes: 'Additional Notes',
  document_paths: 'Documents',
  submitted_at_utc: 'Submitted At',
};

const STATUS_FILTERS = [
  { id: 'ALL', label: 'All' },
  { id: 'CONFIRMED', label: 'Confirmed' },
  { id: 'PENDING_PAYMENT', label: 'Pending' },
  { id: 'CANCELLATION_REQUESTED', label: 'Cancel Req' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
  { id: 'NO_SHOW', label: 'No Show' },
] as const;

function formatStatusLabel(status: string): string {
  switch (status) {
    case 'CONFIRMED':
      return 'Confirmed';
    case 'HELD':
      return 'Held';
    case 'PENDING_PAYMENT':
      return 'Pending';
    case 'CANCELLATION_REQUESTED':
      return 'Cancel Requested';
    case 'CANCELLED':
      return 'Cancelled';
    case 'COMPLETED':
      return 'Completed';
    case 'NO_SHOW':
      return 'No Show';
    case 'EXPIRED':
      return 'Expired';
    case 'SUCCEEDED':
      return 'Paid';
    case 'REFUNDED':
      return 'Refunded';
    case 'PARTIALLY_REFUNDED':
      return 'Partially Refunded';
    case 'CREATED':
      return 'Unpaid';
    case 'PROCESSING':
      return 'Processing';
    case 'FAILED':
      return 'Failed';
    case 'PENDING':
      return 'Pending';
    case 'DONE':
    case 'COMPLETED_TASK':
      return 'Done';
    default:
      return status
        .toLowerCase()
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

function formatOutboxStatusLabel(status: string, attempts: number): string {
  switch (status) {
    case 'SUCCEEDED':
    case 'COMPLETED':
    case 'DONE':
      return 'Completed';
    case 'PROCESSING':
      return 'Processing';
    case 'FAILED':
      return 'Failed';
    case 'PENDING':
      return attempts > 0 ? 'Retrying' : 'Pending';
    default:
      return formatStatusLabel(status);
  }
}

function getOutboxStatusBadgeClass(status: string, attempts: number): string {
  if (status === 'PENDING' && attempts > 0) {
    return 'bg-amber-50 text-amber-700 border border-amber-200';
  }
  return getStatusBadgeClass(status);
}

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'CONFIRMED':
    case 'SUCCEEDED':
    case 'COMPLETED':
    case 'ACTIVE':
    case 'DONE':
    case 'SENT':
      return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    case 'HELD':
    case 'PENDING':
    case 'PENDING_PAYMENT':
    case 'PROCESSING':
    case 'CANCELLATION_REQUESTED':
    case 'REQUIRES_ACTION':
      return 'bg-amber-50 text-amber-700 border border-amber-200';
    case 'CANCELLED':
    case 'REFUNDED':
    case 'PARTIALLY_REFUNDED':
    case 'FAILED':
    case 'EXPIRED':
      return 'bg-rose-50 text-rose-700 border border-rose-200';
    case 'NO_SHOW':
    default:
      return 'bg-slate-100 text-slate-600 border border-slate-200';
  }
}

function formatMethod(method: string): string {
  if (!method) return '—';
  if (method === 'GOOGLE_MEET') return 'Google Meet';
  if (method === 'FACETIME_REQUEST') return 'FaceTime (by request)';
  return method
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatConsultationTitle(name: string, durationMinutes: number): string {
  const cleaned = name
    .replace(/\s*\(\s*\d+\s*(?:Minutes?|mins?|m)\s*\)\s*/gi, '')
    .trim();
  return `${cleaned || name} · ${durationMinutes} min`;
}

function formatLocalDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-AU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatShortDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-AU', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatCurrencyAUD(cents: number): string {
  return `AUD $${(cents / 100).toFixed(2)}`;
}

function formatDob(dob: string | null | undefined): string {
  if (!dob) return '—';
  const parts = dob.split('-');
  if (parts.length !== 3) return dob;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return dob;
  return d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
}

function renderIntakeValue(key: string, value: unknown): React.ReactNode {
  if (key === 'submitted_at_utc' && typeof value === 'string') {
    return <span className="admin-num">{formatLocalDateTime(value)}</span>;
  }
  if (key === 'document_paths' || Array.isArray(value)) {
    const arr = Array.isArray(value) ? value : [];
    if (arr.length === 0) {
      return <span className="text-slate-400">No documents attached</span>;
    }
    return (
      <div className="flex flex-wrap gap-1.5">
        {arr.map((item, idx) => {
          const str = String(item);
          const label = str.split('/').pop() || str;
          if (/^https?:\/\//i.test(str)) {
            return (
              <a
                key={idx}
                href={str}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 text-xs hover:bg-teal-100"
              >
                <ExternalLink className="w-3 h-3" />
                {label}
              </a>
            );
          }
          return (
            <span
              key={idx}
              className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs"
            >
              {label}
            </span>
          );
        })}
      </div>
    );
  }
  if (value === null || value === undefined || value === '') {
    return <span className="text-slate-400">—</span>;
  }
  if (typeof value === 'string') {
    return value;
  }
  return <span className="font-mono text-xs">{JSON.stringify(value)}</span>;
}

const inputBase =
  'w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 transition-colors';
const labelBase = 'block text-xs font-medium text-slate-700 mb-1';
const btnPrimary =
  'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';
const btnSecondary =
  'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';
const cardBase = 'bg-white rounded-xl border border-slate-200';

export const AdminPage: React.FC<AdminPageProps> = ({ onNavigateHome }) => {
  const [token, setToken] = useState<string>(() => sessionStorage.getItem('jjn_admin_token') || '');
  const [refreshToken, setRefreshToken] = useState<string>(
    () => sessionStorage.getItem('jjn_admin_refresh_token') || ''
  );
  const [adminEmail, setAdminEmail] = useState<string>(() => sessionStorage.getItem('jjn_admin_email') || '');

  // Login & auth-flow state (sign-in, invite/recovery password setup, password reset request)
  const [authView, setAuthView] = useState<'signin' | 'set_password' | 'forgot'>('signin');
  const [authFlowType, setAuthFlowType] = useState<'invite' | 'recovery' | null>(null);
  const [pendingAuthToken, setPendingAuthToken] = useState<string>('');
  const [pendingAuthEmail, setPendingAuthEmail] = useState<string>('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSettingPassword, setIsSettingPassword] = useState(false);
  const [isSendingRecovery, setIsSendingRecovery] = useState(false);
  const [authSuccessMessage, setAuthSuccessMessage] = useState<string | null>(null);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Shell & Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('appointments');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [loadError, setLoadError] = useState<{ message: string; offline: boolean } | null>(null);
  const [isSlowRequest, setIsSlowRequest] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const [busyBlogActions, setBusyBlogActions] = useState<Record<string, 'delete' | 'pin' | 'publish'>>({});
  const [blogFormSubmitting, setBlogFormSubmitting] = useState(false);
  const [deleteDialogError, setDeleteDialogError] = useState<string | null>(null);
  const loadSeqRef = useRef(0);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [dashboard, setDashboard] = useState<AdminDashboardDTO | null>(null);
  const [appointments, setAppointments] = useState<AdminAppointmentSummaryDTO[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<AdminAppointmentDetailDTO | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Appointment actions state
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesSavedAt, setNotesSavedAt] = useState<string | null>(null);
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
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [savingRule, setSavingRule] = useState(false);
  const [deletingRuleId, setDeletingRuleId] = useState<string | null>(null);
  const [savingOverride, setSavingOverride] = useState(false);
  const [deletingOverrideId, setDeletingOverrideId] = useState<string | null>(null);
  const [savingBlock, setSavingBlock] = useState(false);
  const [deletingBlockId, setDeletingBlockId] = useState<string | null>(null);

  // Pricing & Settings state (centralized duration-based pricing)
  const [durationPricing, setDurationPricing] = useState<DurationPricingDTO[]>([]);
  const [durationPriceDrafts, setDurationPriceDrafts] = useState<Record<number, string>>({});
  const [savingDuration, setSavingDuration] = useState<number | null>(null);
  const [durationSavedAt, setDurationSavedAt] = useState<Record<number, boolean>>({});
  const [settings, setSettings] = useState<PractitionerSettingsDTO | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<Partial<PractitionerSettingsDTO>>({});

  // Outbox & Blog CMS state
  const [outboxTasks, setOutboxTasks] = useState<OutboxTaskDTO[]>([]);
  const [adminBlogs, setAdminBlogs] = useState<BlogPostDTO[]>([]);
  const [blogFilter, setBlogFilter] = useState<'blogs' | 'education'>('blogs');
  const [blogPanelMode, setBlogPanelMode] = useState<'create' | 'edit' | 'preview'>('preview');
  const [selectedBlogId, setSelectedBlogId] = useState<string | null>(null);
  const [editingBlogId, setEditingBlogId] = useState<string | null>(null);
  const [blogMenuOpenId, setBlogMenuOpenId] = useState<string | null>(null);
  const [deleteConfirmPost, setDeleteConfirmPost] = useState<BlogPostDTO | null>(null);
  const [blogPostType, setBlogPostType] = useState<'blog' | 'education'>('blog');
  const [blogTitle, setBlogTitle] = useState('');
  const [blogCategory, setBlogCategory] = useState('');
  const [blogReadTime, setBlogReadTime] = useState('5 min read');
  const [blogDateLabel, setBlogDateLabel] = useState('');
  const [blogImageUrl, setBlogImageUrl] = useState('');
  const [blogSummary, setBlogSummary] = useState('');
  const [blogContentText, setBlogContentText] = useState('');
  const [blogTakeawaysText, setBlogTakeawaysText] = useState('');
  const [blogPublished, setBlogPublished] = useState(true);
  const [adminReviews, setAdminReviews] = useState<AdminGoogleReviewDTO[]>([]);
  const [reviewsTotal, setReviewsTotal] = useState(0);
  const [reviewsOffset, setReviewsOffset] = useState(0);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [togglingReviewId, setTogglingReviewId] = useState<string | null>(null);
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [reviewNameInput, setReviewNameInput] = useState('');
  const [reviewRatingInput, setReviewRatingInput] = useState(5);
  const [reviewTextInput, setReviewTextInput] = useState('');
  const [reviewDateInput, setReviewDateInput] = useState('');
  const [reviewVisibleInput, setReviewVisibleInput] = useState(true);
  const [savingReview, setSavingReview] = useState(false);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);
  const REVIEWS_PAGE_SIZE = 20;

  const openNewReviewForm = () => {
    setEditingReviewId(null);
    setReviewNameInput('');
    setReviewRatingInput(5);
    setReviewTextInput('');
    setReviewDateInput('');
    setReviewVisibleInput(true);
    setReviewFormOpen(true);
  };

  const openEditReviewForm = (review: AdminGoogleReviewDTO) => {
    setEditingReviewId(review.id);
    setReviewNameInput(review.reviewer_name);
    setReviewRatingInput(review.rating);
    setReviewTextInput(review.review_text);
    setReviewDateInput(review.review_date_label || '');
    setReviewVisibleInput(review.is_visible);
    setReviewFormOpen(true);
  };

  const handleSaveManualReview = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = reviewNameInput.trim();
    const trimmedText = reviewTextInput.trim();
    if (!trimmedName || !trimmedText) {
      showToast('error', 'Reviewer name and review content are required.');
      return;
    }
    setSavingReview(true);
    try {
      const payload = {
        reviewer_name: trimmedName,
        rating: reviewRatingInput,
        review_text: trimmedText,
        review_date_label: reviewDateInput.trim() || null,
        is_visible: reviewVisibleInput,
      };
      if (editingReviewId) {
        const updated = await adminApi.updateManualReview(token, editingReviewId, payload);
        setAdminReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
        showToast('success', `Updated manual review from ${updated.reviewer_name}`);
      } else {
        const created = await adminApi.createManualReview(token, payload);
        setAdminReviews((prev) => [created, ...prev]);
        setReviewsTotal((prev) => prev + 1);
        showToast('success', `Added manual review from ${created.reviewer_name}`);
      }
      setReviewFormOpen(false);
      setEditingReviewId(null);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to save review');
    } finally {
      setSavingReview(false);
    }
  };

  const handleDeleteManualReview = async (review: AdminGoogleReviewDTO) => {
    if (!window.confirm(`Permanently delete the manually imported review by ${review.reviewer_name}?`)) {
      return;
    }
    setDeletingReviewId(review.id);
    try {
      await adminApi.deleteManualReview(token, review.id);
      setAdminReviews((prev) => prev.filter((r) => r.id !== review.id));
      setReviewsTotal((prev) => Math.max(0, prev - 1));
      if (editingReviewId === review.id) {
        setReviewFormOpen(false);
        setEditingReviewId(null);
      }
      showToast('success', `Deleted manual review from ${review.reviewer_name}`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to delete review');
    } finally {
      setDeletingReviewId(null);
    }
  };

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const fetchAdminReviews = useCallback(
    async (authToken: string, offset = 0) => {
      if (!authToken) return;
      setLoadingReviews(true);
      try {
        const res = await adminApi.listReviews(authToken, REVIEWS_PAGE_SIZE, offset);
        setAdminReviews(res.items);
        setReviewsTotal(res.total);
        setReviewsOffset(res.offset);
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Failed to load Google reviews');
      } finally {
        setLoadingReviews(false);
      }
    },
    [showToast]
  );

  const handleToggleReviewVisibility = async (review: AdminGoogleReviewDTO) => {
    const nextVisible = !review.is_visible;
    setTogglingReviewId(review.id);
    // Optimistically update UI, then roll back cleanly if backend fails
    setAdminReviews((prev) =>
      prev.map((r) => (r.id === review.id ? { ...r, is_visible: nextVisible } : r))
    );
    try {
      const updated = await adminApi.setReviewVisibility(token, review.id, nextVisible);
      setAdminReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      showToast(
        'success',
        updated.is_visible
          ? `Review by ${updated.reviewer_name} is now visible on the website`
          : `Review by ${updated.reviewer_name} is now hidden from the website`
      );
    } catch (err) {
      setAdminReviews((prev) =>
        prev.map((r) => (r.id === review.id ? { ...r, is_visible: review.is_visible } : r))
      );
      showToast(
        'error',
        err instanceof Error ? err.message : 'Could not save review visibility. Reverted to previous state.'
      );
    } finally {
      setTogglingReviewId(null);
    }
  };

  useEffect(() => {
    if (token && activeTab === 'reviews') {
      fetchAdminReviews(token, reviewsOffset);
    }
  }, [token, activeTab, reviewsOffset, fetchAdminReviews]);

  // Show gentle slow-network notice ONLY during initial page load exceeding 5s
  useEffect(() => {
    if (!loading || hasLoadedOnce) {
      setIsSlowRequest(false);
      return;
    }
    const timer = window.setTimeout(() => setIsSlowRequest(true), 5000);
    return () => window.clearTimeout(timer);
  }, [loading, hasLoadedOnce]);

  const loadAllAdminData = useCallback(
    async (authToken: string, source: 'initial' | 'manual' | 'silent' = 'initial') => {
      if (!authToken) return;
      const reqId = ++loadSeqRef.current;
      if (source === 'initial') setLoading(true);
      if (source === 'manual') setIsManualRefreshing(true);
      if (source !== 'silent') setLoadError(null);
      try {
        const dash = await adminApi.getDashboard(authToken);
        const [appts, r, ov, bp, pricing, st, ob, blogs] = await Promise.all([
          adminApi.listAppointments(authToken),
          adminApi.listRules(authToken),
          adminApi.listOverrides(authToken),
          adminApi.listBlockedPeriods(authToken),
          adminApi.getDurationPricing(authToken),
          adminApi.getSettings(authToken),
          adminApi.listOutboxTasks(authToken),
          adminApi.listBlogs(authToken).catch(() => [] as BlogPostDTO[]),
        ]);
        if (reqId !== loadSeqRef.current) return;
        setDashboard(dash);
        setAppointments(appts);
        setRules(r);
        setOverrides(ov);
        setBlockedPeriods(bp);
        setDurationPricing(pricing);
        const nextDrafts: Record<number, string> = {};
        for (const p of pricing) {
          nextDrafts[p.duration_minutes] = String(Math.round(p.price_aud_cents / 100));
        }
        setDurationPriceDrafts(nextDrafts);
        setSettings(st);
        setSettingsDraft(st);
        setOutboxTasks(ob);
        setAdminBlogs(blogs);
        if (blogs.length > 0 && !selectedBlogId) {
          setSelectedBlogId(blogs[0].id);
        }

        if (appts.length > 0 && !selectedId) {
          setSelectedId(appts[0].id);
        }
        setHasLoadedOnce(true);
      } catch (err) {
        if (reqId !== loadSeqRef.current) return;
        if (err instanceof ApiRequestError && (err.status === 401 || err.status === 403)) {
          sessionStorage.removeItem('jjn_admin_token');
          setToken('');
          setHasLoadedOnce(false);
          setLoginError(err.message);
        } else if (source !== 'silent') {
          const isOffline =
            (err instanceof ApiRequestError && err.code === 'OFFLINE') ||
            (typeof navigator !== 'undefined' && !navigator.onLine);
          const msg = err instanceof Error ? err.message : 'Failed to load admin data';
          if (!hasLoadedOnce) {
            setLoadError({ message: msg, offline: isOffline });
          } else {
            showToast('error', msg);
          }
        }
      } finally {
        if (reqId === loadSeqRef.current) {
          if (source === 'initial') setLoading(false);
          if (source === 'manual') setIsManualRefreshing(false);
        }
      }
    },
    [hasLoadedOnce, selectedBlogId, selectedId, showToast]
  );

  useEffect(() => {
    if (token) {
      loadAllAdminData(token);
    }
  }, [token, loadAllAdminData]);

  // Handle Supabase Auth redirect callbacks (invite, recovery, and expired/invalid links),
  // including when /admin is already open (via hashchange listener).
  useEffect(() => {
    const processAuthCallback = () => {
      const rawHash = window.location.hash.startsWith('#')
        ? window.location.hash.slice(1)
        : window.location.hash;
      const hashParams = new URLSearchParams(rawHash);
      const searchParams = new URLSearchParams(window.location.search);

      const authError = hashParams.get('error') || searchParams.get('error');
      const authErrorCode = hashParams.get('error_code') || searchParams.get('error_code');
      const authErrorDesc =
        hashParams.get('error_description') || searchParams.get('error_description');

      if (authError || authErrorCode) {
        const friendly =
          authErrorCode === 'otp_expired'
            ? 'This invitation or password reset link has expired. Please request a new invitation or reset email.'
            : authErrorDesc
              ? authErrorDesc.replace(/\+/g, ' ')
              : 'This authentication link is invalid or has expired.';
        setLoginError(friendly);
        setAuthView('signin');
        // Strip sensitive/error parameters from URL immediately
        window.history.replaceState({}, '', window.location.pathname);
        return;
      }

      const accessToken = hashParams.get('access_token');
      const hashRefreshToken = hashParams.get('refresh_token') || '';
      const type = hashParams.get('type');
      if (accessToken && (type === 'invite' || type === 'recovery')) {
        // Immediately strip tokens from browser URL / history before any async call
        window.history.replaceState({}, '', window.location.pathname);
        setLoginError(null);
        setAuthSuccessMessage(null);
        setAuthFlowType(type);
        setPendingAuthToken(accessToken);
        if (hashRefreshToken) {
          sessionStorage.setItem('jjn_admin_refresh_token', hashRefreshToken);
          setRefreshToken(hashRefreshToken);
        }
        setAuthView('set_password');

        verifySupabaseAccessToken(accessToken)
          .then((user) => {
            setPendingAuthEmail(user.email || '');
            if (user.email) setLoginEmail(user.email);
          })
          .catch((err) => {
            setPendingAuthToken('');
            setAuthFlowType(null);
            setAuthView('signin');
            setLoginError(
              err instanceof Error
                ? err.message
                : 'This invitation or password reset link is invalid or has expired.'
            );
          });
      }
    };

    processAuthCallback();
    window.addEventListener('hashchange', processAuthCallback);
    return () => window.removeEventListener('hashchange', processAuthCallback);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const calStatus = params.get('calendar');
    if (!calStatus) return;
    if (calStatus === 'connected') {
      setActiveTab('integrations');
      showToast('success', 'Google Calendar connected successfully.');
    } else if (calStatus === 'error') {
      const reason = params.get('reason') || 'Could not complete Google Calendar authorization.';
      setActiveTab('integrations');
      showToast('error', reason);
    }
    params.delete('calendar');
    params.delete('reason');
    const cleanSearch = params.toString();
    const nextUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', nextUrl);
  }, [showToast]);

  useEffect(() => {
    if (!token || !selectedId) {
      setSelectedDetail(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    setNotesSavedAt(null);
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
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [token, selectedId, showToast]);

  // In-flight refresh mutex prevents concurrent refresh-token rotation races
  const refreshInFlightRef = useRef<Promise<void> | null>(null);

  // Automatic JWT refresh timer (renews 2 minutes before expiry using sessionStorage refresh_token)
  useEffect(() => {
    if (!token || !refreshToken) return;
    let cancelled = false;
    let timerId: number | undefined;
    try {
      const payloadPart = token.split('.')[1];
      if (!payloadPart) return;
      const decoded = JSON.parse(atob(payloadPart.replace(/-/g, '+').replace(/_/g, '/')));
      const expMs = Number(decoded?.exp) * 1000;
      if (!Number.isFinite(expMs)) return;
      const delayMs = Math.max(5000, expMs - Date.now() - 120_000);
      timerId = window.setTimeout(async () => {
        if (refreshInFlightRef.current) {
          await refreshInFlightRef.current;
          return;
        }
        const job = (async () => {
          try {
            const next = await refreshSupabaseSession(refreshToken);
            if (cancelled) return;
            sessionStorage.setItem('jjn_admin_token', next.access_token);
            if (next.refresh_token) {
              sessionStorage.setItem('jjn_admin_refresh_token', next.refresh_token);
              setRefreshToken(next.refresh_token);
            }
            setToken(next.access_token);
          } catch {
            if (!cancelled) {
              sessionStorage.removeItem('jjn_admin_token');
              sessionStorage.removeItem('jjn_admin_refresh_token');
              sessionStorage.removeItem('jjn_admin_email');
              setToken('');
              setRefreshToken('');
              setLoginError('Your session expired. Please sign in again.');
            }
          } finally {
            refreshInFlightRef.current = null;
          }
        })();
        refreshInFlightRef.current = job;
        await job;
      }, delayMs);
    } catch {
      // Ignore malformed token locally; server will reject on next API call
    }
    return () => {
      cancelled = true;
      if (timerId) window.clearTimeout(timerId);
    };
  }, [token, refreshToken]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setIsLoggingIn(true);
    try {
      const session = await signInWithSupabasePassword(loginEmail.trim(), loginPassword);
      await adminApi.getDashboard(session.access_token);
      sessionStorage.setItem('jjn_admin_token', session.access_token);
      if (session.refresh_token) {
        sessionStorage.setItem('jjn_admin_refresh_token', session.refresh_token);
        setRefreshToken(session.refresh_token);
      }
      sessionStorage.setItem('jjn_admin_email', session.user.email || loginEmail.trim());
      setAdminEmail(session.user.email || loginEmail.trim());
      setToken(session.access_token);
      showToast('success', 'Signed in to Practice Admin');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setAuthSuccessMessage(null);
    if (!pendingAuthToken) {
      setLoginError('Authentication session expired. Please request a new invitation or reset link.');
      setAuthView('signin');
      return;
    }
    if (newPassword.length < 10) {
      setLoginError('Password must be at least 10 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setLoginError('Passwords do not match.');
      return;
    }
    setIsSettingPassword(true);
    try {
      const updated = await updateSupabaseUserPassword(pendingAuthToken, newPassword);
      const email = updated.email || pendingAuthEmail || loginEmail.trim();
      sessionStorage.setItem('jjn_admin_token', pendingAuthToken);
      sessionStorage.setItem('jjn_admin_email', email);
      setAdminEmail(email);
      setToken(pendingAuthToken);
      setPendingAuthToken('');
      setAuthFlowType(null);
      setNewPassword('');
      setConfirmPassword('');
      setAuthView('signin');
      showToast('success', 'Password set successfully. Welcome to Practice Admin.');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Unable to set password.');
    } finally {
      setIsSettingPassword(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setAuthSuccessMessage(null);
    const email = loginEmail.trim();
    if (!email) {
      setLoginError('Please enter your practitioner email address.');
      return;
    }
    setIsSendingRecovery(true);
    try {
      await requestSupabasePasswordRecovery(email, `${window.location.origin}/admin`);
      setAuthSuccessMessage(
        'If this email is registered as an authorised administrator, a password reset link has been sent.'
      );
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Unable to request password reset.');
    } finally {
      setIsSendingRecovery(false);
    }
  };

  const handleSignOut = () => {
    const activeToken = token;
    void signOutSupabaseSession(activeToken);
    sessionStorage.removeItem('jjn_admin_token');
    sessionStorage.removeItem('jjn_admin_refresh_token');
    sessionStorage.removeItem('jjn_admin_email');
    setToken('');
    setRefreshToken('');
    setHasLoadedOnce(false);
    setLoadError(null);
    setDashboard(null);
    setAppointments([]);
    setSelectedDetail(null);
    setSelectedId(null);
    setMobileShowDetail(false);
  };

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: appointments.length };
    for (const a of appointments) {
      counts[a.booking_status] = (counts[a.booking_status] || 0) + 1;
    }
    return counts;
  }, [appointments]);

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
      // Silent background sync — never spins the global Refresh button
      await loadAllAdminData(token, 'silent');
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

  const switchTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setSidebarOpen(false);
  };

  const failedOutboxCount = useMemo(
    () => outboxTasks.filter((t) => t.status === 'FAILED').length,
    [outboxTasks]
  );

  // --- SIGN-IN VIEW (Independent Clinical SaaS) ---
  if (!token) {
    return (
      <div className="admin-shell min-h-screen flex flex-col justify-center items-center px-4 py-10">
        <div className="w-full max-w-[400px] bg-white rounded-xl border border-slate-200 p-7 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center text-xs font-bold tracking-tight">
                JJ
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900 leading-tight">JJ Nutrition</div>
                <div className="text-[11px] text-slate-500 leading-tight">Practice Admin</div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium border border-slate-200">
              <ShieldCheck className="w-3 h-3 text-teal-700" />
              Owner
            </span>
          </div>

          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              {authView === 'set_password'
                ? authFlowType === 'invite'
                  ? 'Accept invitation & set password'
                  : 'Reset your password'
                : authView === 'forgot'
                  ? 'Forgot your password?'
                  : 'Sign in to your account'}
            </h1>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              {authView === 'set_password'
                ? pendingAuthEmail
                  ? `Create a strong password (min 10 characters) for ${pendingAuthEmail}.`
                  : 'Create a strong password (min 10 characters) for your authorised practitioner account.'
                : authView === 'forgot'
                  ? 'Enter your authorised practitioner email and we will send a secure password reset link.'
                  : 'Use your authorised practitioner credentials to manage appointments, availability, pricing, and blogs.'}
            </p>
          </div>

          {authSuccessMessage && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2.5 flex items-start gap-2 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <span>{authSuccessMessage}</span>
            </div>
          )}

          {loginError && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2.5 flex items-start gap-2 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              <span>{loginError}</span>
            </div>
          )}

          {authView === 'set_password' ? (
            <form onSubmit={handleSetPasswordSubmit} className="space-y-4">
              <div>
                <label htmlFor="admin-new-password" className={labelBase}>
                  New password
                </label>
                <input
                  id="admin-new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 10 characters"
                  className={inputBase}
                />
              </div>

              <div>
                <label htmlFor="admin-confirm-password" className={labelBase}>
                  Confirm password
                </label>
                <input
                  id="admin-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                  className={inputBase}
                />
              </div>

              <button type="submit" disabled={isSettingPassword} className={`${btnPrimary} w-full py-2.5 text-sm`}>
                {isSettingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>{isSettingPassword ? 'Saving password...' : 'Save Password & Continue'}</span>
              </button>
            </form>
          ) : authView === 'forgot' ? (
            <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
              <div>
                <label htmlFor="admin-forgot-email" className={labelBase}>
                  Email address
                </label>
                <input
                  id="admin-forgot-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="selvi@jjnutrition.com.au"
                  className={inputBase}
                />
              </div>

              <button type="submit" disabled={isSendingRecovery} className={`${btnPrimary} w-full py-2.5 text-sm`}>
                {isSendingRecovery ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>{isSendingRecovery ? 'Sending link...' : 'Send Reset Link'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAuthView('signin');
                  setLoginError(null);
                  setAuthSuccessMessage(null);
                }}
                className="w-full text-center text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
              >
                Back to Sign In
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label htmlFor="admin-login-email" className={labelBase}>
                  Email address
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
                  className={inputBase}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="admin-login-password" className="block text-xs font-medium text-slate-700">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthView('forgot');
                      setLoginError(null);
                      setAuthSuccessMessage(null);
                    }}
                    className="text-[11px] font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  id="admin-login-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={inputBase}
                />
              </div>

              <button type="submit" disabled={isLoggingIn} className={`${btnPrimary} w-full py-2.5 text-sm`}>
                {isLoggingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>{isLoggingIn ? 'Signing in...' : 'Sign In'}</span>
              </button>
            </form>
          )}

          <div className="pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to public website
            </button>
          </div>
        </div>
      </div>
    );
  }

  const ActiveTabIcon = TAB_META[activeTab].icon;
  const isTerminalCancelled = selectedDetail?.booking_status === 'CANCELLED';
  const isTerminalCompleted = selectedDetail?.booking_status === 'COMPLETED';
  const isRefunded =
    selectedDetail?.payment_status === 'REFUNDED' || (selectedDetail?.refund_amount_cents ?? 0) > 0;

  return (
    <div className="admin-shell min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Fixed Left Sidebar (236px on lg+, slide-out drawer on mobile) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[236px] bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 ease-out lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-teal-700 text-white flex items-center justify-center text-[11px] font-bold tracking-tight flex-shrink-0">
              JJ
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 leading-tight truncate">JJ Nutrition</div>
              <div className="text-[11px] text-slate-500 leading-tight truncate">Practice Admin</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5 admin-scroll" aria-label="Admin sections">
          {(['appointments', 'availability', 'pricing', 'integrations', 'blog', 'reviews'] as AdminTab[]).map(
            (id) => {
              const { label, icon: Icon } = TAB_META[id];
              const active = activeTab === id;
              const badgeCount =
                id === 'appointments' && dashboard && dashboard.awaiting_action_count > 0
                  ? dashboard.awaiting_action_count
                  : id === 'integrations' && failedOutboxCount > 0
                  ? failedOutboxCount
                  : 0;

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => switchTab(id)}
                  className={`relative w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-teal-50 text-teal-800'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {active && (
                    <span
                      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-teal-700"
                      aria-hidden="true"
                    />
                  )}
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 flex-shrink-0 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
                    <span className="truncate">{label}</span>
                  </span>
                  {badgeCount > 0 && (
                    <span className="admin-num px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 leading-none">
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            }
          )}
        </nav>

        {/* Bottom Utility Area */}
        <div className="border-t border-slate-200 p-3 space-y-2 flex-shrink-0 bg-slate-50/50">
          <div className="px-2 py-1">
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">Signed in</div>
            <div className="text-xs font-medium text-slate-700 truncate mt-0.5" title={adminEmail || 'Practitioner'}>
              {adminEmail || 'Practitioner'}
            </div>
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={onNavigateHome}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-white hover:text-slate-900 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-400" />
              View Website
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-400" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-[236px]">
        {/* Minimal Sticky Top Bar */}
        <header className="h-14 sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <ActiveTabIcon className="w-4 h-4 text-slate-400 hidden sm:block flex-shrink-0" />
            <h1 className="text-[15px] font-semibold text-slate-900 truncate">
              {TAB_META[activeTab].label}
            </h1>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {dashboard && (
              <button
                type="button"
                onClick={() => switchTab('integrations')}
                className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                  dashboard.google_calendar_connected
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                    : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    dashboard.google_calendar_connected ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                {dashboard.google_calendar_connected ? 'Calendar Connected' : 'Calendar Not Connected'}
              </button>
            )}

            <button
              type="button"
              onClick={() => loadAllAdminData(token, 'manual')}
              disabled={isManualRefreshing}
              className={btnSecondary}
              title="Refresh data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isManualRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isManualRefreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>

            {activeTab === 'blog' && (
              <button
                type="button"
                onClick={() => {
                  setEditingBlogId(null);
                  setBlogPostType(blogFilter === 'education' ? 'education' : 'blog');
                  setBlogTitle('');
                  setBlogCategory('');
                  setBlogReadTime('5 min read');
                  setBlogDateLabel('');
                  setBlogImageUrl('');
                  setBlogSummary('');
                  setBlogContentText('');
                  setBlogTakeawaysText('');
                  setBlogPublished(true);
                  setBlogPanelMode('create');
                }}
                className={btnPrimary}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Blog</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace Container */}
        <main className="flex-1 p-4 sm:p-5 lg:p-6 max-w-[1440px] w-full mx-auto space-y-4">
          <SlowNetworkNotice show={!hasLoadedOnce && isSlowRequest} />

          {/* Initial Page-Level Error State */}
          {!hasLoadedOnce && loadError ? (
            <div className="py-10">
              <ErrorState
                message={loadError.message}
                offline={loadError.offline}
                onRetry={() => loadAllAdminData(token, 'initial')}
                retrying={loading}
              />
            </div>
          ) : !hasLoadedOnce && loading ? (
            <>
              {activeTab === 'appointments' && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <CardSkeleton lines={2} />
                  <CardSkeleton lines={2} />
                  <CardSkeleton lines={2} />
                  <CardSkeleton lines={2} />
                </div>
              )}
              <PageSkeleton tab={activeTab} />
            </>
          ) : (
          <>
          {/* Setup Warnings Banner */}
          {dashboard &&
            (!dashboard.timezone_configured ||
              !dashboard.active_agreement_configured ||
              !dashboard.public_booking_enabled) && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">Setup incomplete:</span>{' '}
                    {!dashboard.timezone_configured && 'Select your Australian practice timezone. '}
                    {!dashboard.active_agreement_configured && 'Publish an active disclosure & consent agreement. '}
                    {!dashboard.public_booking_enabled && 'Enable public booking when ready.'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => switchTab('pricing')}
                  className="px-3 py-1.5 rounded-lg bg-amber-800 hover:bg-amber-900 text-white text-xs font-medium cursor-pointer"
                >
                  Complete Setup
                </button>
              </div>
            )}

          {/* KPI Strip (shown cleanly on Appointments tab) */}
          {activeTab === 'appointments' && dashboard && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className={`${cardBase} px-4 py-3`}>
                <div className="text-[11px] font-medium text-slate-500">Today / Upcoming</div>
                <div className="admin-num text-xl font-semibold text-slate-900 mt-1 leading-none">
                  {dashboard.today_appointments_count}{' '}
                  <span className="text-slate-300 font-normal">/</span>{' '}
                  <span className="text-slate-700">{dashboard.upcoming_appointments_count}</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1.5">Scheduled consultations</div>
              </div>

              <div className={`${cardBase} px-4 py-3`}>
                <div className="text-[11px] font-medium text-slate-500">Awaiting Action / Intakes</div>
                <div className="admin-num text-xl font-semibold text-slate-900 mt-1 leading-none">
                  {dashboard.awaiting_action_count}{' '}
                  <span className="text-slate-300 font-normal">/</span>{' '}
                  <span className="text-slate-700">{dashboard.pending_intakes_count}</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1.5">
                  {dashboard.awaiting_action_count > 0 ? 'Needs review' : 'All caught up'}
                </div>
              </div>

              <div className={`${cardBase} px-4 py-3`}>
                <div className="text-[11px] font-medium text-slate-500">Stripe &amp; Types</div>
                <div className="flex items-center gap-2 mt-1">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ${
                      dashboard.stripe_configured
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {dashboard.stripe_configured ? 'Stripe Ready' : 'Not Configured'}
                  </span>
                </div>
                <div className="admin-num text-[11px] text-slate-400 mt-1.5">
                  {durationPricing.length} duration tiers configured
                </div>
              </div>

              <button
                type="button"
                onClick={() => switchTab('integrations')}
                className={`${cardBase} px-4 py-3 text-left transition-colors ${
                  dashboard.google_calendar_connected ? 'hover:bg-slate-50' : 'hover:border-amber-300 hover:bg-amber-50/30'
                } cursor-pointer`}
              >
                <div className="text-[11px] font-medium text-slate-500">Google Calendar</div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ${
                      dashboard.google_calendar_connected
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {dashboard.google_calendar_connected ? 'Connected' : 'Not Connected'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1.5">
                  {dashboard.google_calendar_connected ? 'Sync & Meet enabled' : 'Click to connect calendar →'}
                </div>
              </button>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 1: APPOINTMENTS (Master-Detail Split Pane)                  */}
          {/* =============================================================== */}
          {activeTab === 'appointments' && (
            <div className="flex flex-col lg:flex-row gap-4 items-start">
              {/* Left Pane: Appointment Queue */}
              <section
                className={`${cardBase} w-full lg:w-[360px] xl:w-[380px] flex-shrink-0 overflow-hidden flex flex-col lg:max-h-[calc(100vh-210px)] ${
                  mobileShowDetail ? 'hidden lg:flex' : 'flex'
                }`}
              >
                {/* Sticky Search & Export Row */}
                <div className="p-3 border-b border-slate-200 space-y-2.5 bg-white flex-shrink-0">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search name, email, ref..."
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex-shrink-0 cursor-pointer"
                      title="Export filtered appointments as CSV"
                    >
                      <Download className="w-3.5 h-3.5 text-slate-500" />
                      CSV
                    </button>
                  </div>

                  {/* Wrapped status filter chips so no label clips mid-word */}
                  <div className="flex flex-wrap items-center gap-1">
                    {STATUS_FILTERS.map(({ id, label }) => {
                      const count = statusCounts[id] || 0;
                      const active = statusFilter === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setStatusFilter(id)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                            active
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                          }`}
                        >
                          <span>{label}</span>
                          <span
                            className={`admin-num text-[10px] ${
                              active ? 'text-slate-300' : 'text-slate-400'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Appointment Rows */}
                <div className="divide-y divide-slate-100 overflow-y-auto admin-scroll flex-1 max-h-[540px] lg:max-h-none">
                  {loading && appointments.length === 0 ? (
                    <div className="px-4 py-12 text-center">
                      <Loader2 className="w-5 h-5 animate-spin text-teal-700 mx-auto mb-2" />
                      <div className="text-xs font-medium text-slate-600">Loading appointments...</div>
                    </div>
                  ) : filteredAppointments.length === 0 ? (
                    <div className="px-4 py-12 text-center">
                      <Calendar className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                      <div className="text-xs font-medium text-slate-700">No appointments found</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Try adjusting your search or status filter.
                      </div>
                    </div>
                  ) : (
                    filteredAppointments.map((a) => {
                      const isSelected = selectedId === a.id;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            setSelectedId(a.id);
                            setMobileShowDetail(true);
                          }}
                          className={`relative w-full text-left px-3.5 py-3 transition-colors cursor-pointer ${
                            isSelected ? 'bg-teal-50/60' : 'bg-white hover:bg-slate-50'
                          }`}
                        >
                          {isSelected && (
                            <span
                              className="absolute left-0 top-0 bottom-0 w-[3px] bg-teal-700"
                              aria-hidden="true"
                            />
                          )}
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[13px] font-semibold text-slate-900 truncate">
                              {a.client_name}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap leading-none ${getStatusBadgeClass(
                                a.booking_status
                              )}`}
                            >
                              {formatStatusLabel(a.booking_status)}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 mt-1 truncate">
                            {formatConsultationTitle(a.consultation_name, a.duration_minutes)}
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px]">
                            <span className="admin-num text-slate-400 truncate">
                              {formatShortDateTime(a.start_utc)}
                            </span>
                            <span className="admin-num font-semibold text-slate-700 whitespace-nowrap">
                              {formatCurrencyAUD(a.price_snapshot_cents)}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </section>

              {/* Right Pane: Selected Appointment Detail */}
              <section
                className={`flex-1 min-w-0 w-full space-y-4 ${
                  mobileShowDetail ? 'block' : 'hidden lg:block'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setMobileShowDetail(false)}
                  className="lg:hidden inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Appointments
                </button>

                {loadingDetail && !selectedDetail ? (
                  <div className={`${cardBase} p-12 flex items-center justify-center gap-2 text-xs text-slate-500`}>
                    <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
                    Loading appointment details...
                  </div>
                ) : !selectedDetail ? (
                  <div className={`${cardBase} p-12 text-center`}>
                    <User className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <div className="text-sm font-medium text-slate-700">Select an appointment</div>
                    <p className="text-xs text-slate-400 mt-1">
                      Choose a booking from the queue to inspect client details, intake questionnaire, notes, and refund actions.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Header Card */}
                    <div className={`${cardBase} p-5 space-y-4`}>
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 space-y-1">
                          <div className="admin-num font-mono text-[11px] font-medium text-slate-500">
                            {selectedDetail.booking_reference}
                          </div>
                          <h2 className="text-xl font-semibold text-slate-900 leading-tight">
                            {selectedDetail.client_name}
                          </h2>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-slate-600">
                            <a
                              href={`mailto:${selectedDetail.client_email}`}
                              className="inline-flex items-center gap-1.5 text-teal-700 hover:underline"
                            >
                              <Mail className="w-3.5 h-3.5 text-slate-400" />
                              {selectedDetail.client_email}
                            </a>
                            <a
                              href={`tel:${selectedDetail.client_phone}`}
                              className="admin-num inline-flex items-center gap-1.5 hover:text-slate-900"
                            >
                              <Phone className="w-3.5 h-3.5 text-slate-400" />
                              {selectedDetail.client_phone}
                            </a>
                            <span className="admin-num inline-flex items-center gap-1.5">
                              <User className="w-3.5 h-3.5 text-slate-400" />
                              DOB {formatDob(selectedDetail.client_dob)}
                            </span>
                            {selectedDetail.client_address && (
                              <span className="inline-flex items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                                {selectedDetail.client_address}
                                {selectedDetail.client_country ? `, ${selectedDetail.client_country}` : ''}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-left sm:text-right flex-shrink-0 space-y-1.5">
                          <div className="flex flex-wrap sm:justify-end gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${getStatusBadgeClass(
                                selectedDetail.booking_status
                              )}`}
                            >
                              {formatStatusLabel(selectedDetail.booking_status)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${getStatusBadgeClass(
                                selectedDetail.payment_status
                              )}`}
                            >
                              {formatStatusLabel(selectedDetail.payment_status)}
                            </span>
                          </div>
                          <div className="admin-num text-lg font-semibold text-slate-900">
                            {formatCurrencyAUD(selectedDetail.price_snapshot_cents)}
                          </div>
                          {selectedDetail.refund_amount_cents > 0 && (
                            <div className="admin-num text-[11px] font-medium text-rose-700">
                              Refunded {formatCurrencyAUD(selectedDetail.refund_amount_cents)}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Primary Action Bar (grouped by intent with safe guardrails) */}
                      <div className="pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={actionBusy || isTerminalCancelled || isTerminalCompleted}
                            onClick={() =>
                              runAction(
                                () => adminApi.markCompleted(token, selectedDetail.id),
                                'Appointment marked completed'
                              )
                            }
                            className={btnPrimary}
                            title={
                              isTerminalCancelled
                                ? 'Cannot complete a cancelled appointment'
                                : isTerminalCompleted
                                ? 'Already marked completed'
                                : undefined
                            }
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Mark Completed
                          </button>

                          <button
                            type="button"
                            disabled={actionBusy || isTerminalCancelled || isTerminalCompleted}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Mark ${selectedDetail.client_name} (${selectedDetail.booking_reference}) as No-Show? No refund will be issued automatically.`
                                )
                              ) {
                                runAction(
                                  () => adminApi.markNoShow(token, selectedDetail.id),
                                  'Appointment marked as No-Show'
                                );
                              }
                            }}
                            className={btnSecondary}
                          >
                            Mark No-Show
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={actionBusy || isTerminalCancelled}
                          onClick={() =>
                            runAction(
                              () => adminApi.reissueIntakeLink(token, selectedDetail.id),
                              'New 7-day intake questionnaire link issued'
                            )
                          }
                          className={btnSecondary}
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                          Reissue Intake Link
                        </button>
                      </div>
                    </div>

                    {/* Appointment Metadata Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className={`${cardBase} p-4 space-y-1.5`}>
                        <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                          Consultation &amp; Schedule
                        </div>
                        <div className="text-sm font-semibold text-slate-900">
                          {formatConsultationTitle(selectedDetail.consultation_name, selectedDetail.duration_minutes)}
                        </div>
                        <div className="admin-num text-xs text-slate-600">
                          {formatLocalDateTime(selectedDetail.start_utc)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Timezone: {selectedDetail.local_timezone}
                        </div>
                      </div>

                      <div className={`${cardBase} p-4 space-y-1.5`}>
                        <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                          Telehealth &amp; Consent
                        </div>
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <Video className="w-4 h-4 text-teal-700" />
                          <span>{formatMethod(selectedDetail.preferred_method)}</span>
                        </div>
                        {selectedDetail.google_meet_url ? (
                          <a
                            href={selectedDetail.google_meet_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Open Google Meet
                          </a>
                        ) : (
                          <div className="text-xs text-slate-500">No Meet link attached</div>
                        )}
                        <div className="text-[11px] text-slate-400">
                          Agreement v{selectedDetail.agreement_version_snapshot}
                          {selectedDetail.agreement_legal_name ? ` · Signed by ${selectedDetail.agreement_legal_name}` : ''}
                        </div>
                      </div>
                    </div>

                    {/* Post-Booking Health Questionnaire */}
                    <div className={`${cardBase} overflow-hidden`}>
                      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">
                          Post-Booking Health Questionnaire
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
                            selectedDetail.intake_completed
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {selectedDetail.intake_completed ? 'Submitted' : 'Pending'}
                        </span>
                      </div>

                      {selectedDetail.intake_response ? (
                        <dl className="divide-y divide-slate-100">
                          {Object.entries(selectedDetail.intake_response).map(([k, v]) => (
                            <div
                              key={k}
                              className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 text-xs"
                            >
                              <dt className="font-medium text-slate-500">
                                {INTAKE_FIELD_LABELS[k] ||
                                  k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                              </dt>
                              <dd className="text-slate-900 break-words">{renderIntakeValue(k, v)}</dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <div className="px-4 py-6 text-xs text-slate-500">
                          The patient has not completed their confidential health questionnaire yet.
                        </div>
                      )}
                    </div>

                    {/* Private Clinical Notes */}
                    <div className={`${cardBase} p-4 space-y-2.5`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <label htmlFor="admin-clinical-notes" className="text-sm font-semibold text-slate-900">
                            Practitioner Clinical Notes
                          </label>
                          <p className="text-[11px] text-slate-500">Private — not visible to patient</p>
                        </div>
                        {notesSavedAt && (
                          <span className="admin-num text-[11px] text-emerald-700 font-medium">
                            Saved at {notesSavedAt}
                          </span>
                        )}
                      </div>
                      <textarea
                        id="admin-clinical-notes"
                        rows={4}
                        value={notesDraft}
                        onChange={(e) => setNotesDraft(e.target.value)}
                        className={`${inputBase} resize-y`}
                        placeholder="Record private consultation notes, pathology observations, or follow-up plans..."
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={savingNotes}
                          onClick={async () => {
                            setSavingNotes(true);
                            try {
                              await adminApi.updateNotes(token, selectedDetail.id, notesDraft);
                              setNotesSavedAt(
                                new Date().toLocaleTimeString('en-AU', {
                                  hour: 'numeric',
                                  minute: '2-digit',
                                })
                              );
                              showToast('success', 'Clinical notes saved');
                            } catch (err) {
                              showToast('error', err instanceof Error ? err.message : 'Failed to save notes');
                            } finally {
                              setSavingNotes(false);
                            }
                          }}
                          className={btnPrimary}
                        >
                          {savingNotes ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                          {savingNotes ? 'Saving...' : 'Save Notes'}
                        </button>
                      </div>
                    </div>

                    {/* Reschedule & Manual Stripe Refund */}
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                      <div className={`${cardBase} p-4 space-y-3`}>
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">Reschedule Appointment</h3>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Enter the new start timestamp in UTC ISO format (e.g. 2026-12-15T00:00:00Z).
                          </p>
                        </div>
                        <input
                          type="text"
                          value={rescheduleUtc}
                          onChange={(e) => setRescheduleUtc(e.target.value)}
                          placeholder="2026-12-15T00:00:00Z"
                          className={`${inputBase} font-mono text-xs admin-num`}
                        />
                        <button
                          type="button"
                          disabled={actionBusy || isTerminalCancelled || !rescheduleUtc.trim()}
                          onClick={() =>
                            runAction(
                              () => adminApi.rescheduleAppointment(token, selectedDetail.id, rescheduleUtc.trim()),
                              'Appointment rescheduled'
                            )
                          }
                          className={btnSecondary}
                        >
                          Apply Reschedule
                        </button>
                      </div>

                      <div className="bg-white rounded-xl border border-rose-200 p-4 space-y-3">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">Manual Stripe Refund</h3>
                          {selectedDetail.cancellation_policy_preview?.note ? (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Policy: {selectedDetail.cancellation_policy_preview.note}
                            </p>
                          ) : (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Refunds require explicit practitioner approval and process via Stripe Australia (AUD).
                            </p>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <div className="w-28 flex-shrink-0">
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={refundAmountAud}
                              onChange={(e) => setRefundAmountAud(e.target.value)}
                              placeholder="AUD"
                              aria-label="Refund amount in AUD"
                              className={`${inputBase} admin-num`}
                            />
                          </div>
                          <input
                            type="text"
                            value={refundReason}
                            onChange={(e) => setRefundReason(e.target.value)}
                            placeholder="Reason or policy note"
                            aria-label="Refund reason"
                            className={inputBase}
                          />
                        </div>
                        <button
                          type="button"
                          disabled={actionBusy || isRefunded || selectedDetail.payment_status !== 'SUCCEEDED'}
                          onClick={() => {
                            const amountNum = Number(refundAmountAud || '0');
                            if (amountNum <= 0) {
                              showToast('error', 'Enter a valid refund amount greater than 0.');
                              return;
                            }
                            if (
                              window.confirm(
                                `Issue a Stripe refund of AUD $${amountNum.toFixed(2)} for ${selectedDetail.booking_reference}? This cannot be undone.`
                              )
                            ) {
                              runAction(
                                () =>
                                  adminApi.approveRefund(token, selectedDetail.id, {
                                    approved_refund_cents: Math.round(amountNum * 100),
                                    reason: refundReason || 'Practitioner approved refund',
                                    confirm_refund: true,
                                  }),
                                'Refund processed via Stripe'
                              );
                            }
                          }}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          {isRefunded ? 'Already Refunded' : 'Approve & Issue Refund'}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </section>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2: AVAILABILITY                                             */}
          {/* =============================================================== */}
          {activeTab === 'availability' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              {/* Weekly Rules */}
              <div className={`${cardBase} p-5 space-y-4`}>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Weekly Availability Rules</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Recurring consultation windows per weekday.</p>
                </div>
                <div className="space-y-2.5">
                  <div>
                    <label className={labelBase}>Day of Week</label>
                    <AdminSelect
                      ariaLabel="Day of Week"
                      value={String(newRuleDay)}
                      onChange={(val) => setNewRuleDay(Number(val))}
                      options={WEEKDAYS.map((d, i) => {
                        const alreadyExists = rules.some(
                          (r) => r.day_of_week === i && r.id !== editingRuleId
                        );
                        return {
                          value: String(i),
                          label: alreadyExists ? `${d} (Configured)` : d,
                          disabled: alreadyExists,
                        };
                      })}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelBase}>Start</label>
                      <AdminTimePicker
                        ariaLabel="Weekly start time"
                        value={newRuleStart}
                        onChange={setNewRuleStart}
                      />
                    </div>
                    <div>
                      <label className={labelBase}>End</label>
                      <AdminTimePicker
                        ariaLabel="Weekly end time"
                        value={newRuleEnd}
                        onChange={setNewRuleEnd}
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {editingRuleId && (
                      <button
                        type="button"
                        disabled={savingRule}
                        onClick={() => {
                          setEditingRuleId(null);
                          setNewRuleStart('09:00');
                          setNewRuleEnd('17:00');
                        }}
                        className={`${btnSecondary} flex-shrink-0`}
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={
                        savingRule ||
                        (!editingRuleId && rules.some((r) => r.day_of_week === newRuleDay))
                      }
                      onClick={async () => {
                        setSavingRule(true);
                        try {
                          if (editingRuleId) {
                            const updated = await adminApi.updateRule(token, editingRuleId, {
                              day_of_week: newRuleDay,
                              start_time: newRuleStart,
                              end_time: newRuleEnd,
                              is_active: true,
                            });
                            setRules((prev) =>
                              prev
                                .map((r) => (r.id === updated.id ? updated : r))
                                .sort((a, b) => a.day_of_week - b.day_of_week)
                            );
                            setEditingRuleId(null);
                            showToast('success', 'Weekly availability updated');
                          } else {
                            const created = await adminApi.createRule(token, {
                              day_of_week: newRuleDay,
                              start_time: newRuleStart,
                              end_time: newRuleEnd,
                              is_active: true,
                            });
                            setRules((prev) =>
                              [...prev, created].sort((a, b) => a.day_of_week - b.day_of_week)
                            );
                            const nextFree = WEEKDAYS.findIndex(
                              (_, idx) => idx !== created.day_of_week && !rules.some((r) => r.day_of_week === idx)
                            );
                            if (nextFree >= 0) setNewRuleDay(nextFree);
                            showToast('success', 'Weekly availability added');
                          }
                        } catch (err) {
                          showToast(
                            'error',
                            err instanceof Error ? err.message : 'Failed to save weekly rule'
                          );
                        } finally {
                          setSavingRule(false);
                        }
                      }}
                      className={`${btnPrimary} w-full`}
                    >
                      {savingRule ? (
                        <>
                          <CircularSpinner size="xs" />
                          <span>{editingRuleId ? 'Updating...' : 'Adding...'}</span>
                        </>
                      ) : (
                        <>
                          {editingRuleId ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                          <span>{editingRuleId ? 'Update Window' : 'Add Weekly Window'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                  {rules.length === 0 ? (
                    <p className="text-xs text-slate-400 py-3">No recurring rules configured yet.</p>
                  ) : (
                    rules.map((r) => (
                      <div key={r.id} className="flex items-center justify-between py-2.5 text-xs gap-2">
                        <div>
                          <span className="font-medium text-slate-900">{WEEKDAYS[r.day_of_week]}</span>
                          <span className="admin-num text-slate-500 ml-2">
                            {r.start_time.slice(0, 5)} – {r.end_time.slice(0, 5)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingRuleId === r.id}
                            aria-label={`Edit ${WEEKDAYS[r.day_of_week]} rule`}
                            onClick={() => {
                              setEditingRuleId(r.id);
                              setNewRuleDay(r.day_of_week);
                              setNewRuleStart(r.start_time.slice(0, 5));
                              setNewRuleEnd(r.end_time.slice(0, 5));
                            }}
                            className="p-1.5 rounded-md text-slate-400 hover:text-teal-700 hover:bg-teal-50 cursor-pointer disabled:opacity-40"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingRuleId === r.id}
                            aria-label={`Remove ${WEEKDAYS[r.day_of_week]} rule`}
                            onClick={async () => {
                              setDeletingRuleId(r.id);
                              try {
                                await adminApi.deleteRule(token, r.id);
                                setRules((prev) => prev.filter((item) => item.id !== r.id));
                                if (editingRuleId === r.id) setEditingRuleId(null);
                                showToast('success', 'Rule removed');
                              } catch (err) {
                                showToast('error', err instanceof Error ? err.message : 'Failed to remove rule');
                              } finally {
                                setDeletingRuleId(null);
                              }
                            }}
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                          >
                            {deletingRuleId === r.id ? (
                              <CircularSpinner size="xs" className="text-rose-600" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Date Overrides */}
              <div className={`${cardBase} p-5 space-y-4`}>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Date Overrides</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Override hours or close a specific calendar date.</p>
                </div>
                <div className="space-y-2.5">
                  <div>
                    <label className={labelBase}>Date</label>
                    <AdminDatePicker
                      ariaLabel="Override date"
                      value={newOverrideDate}
                      onChange={setNewOverrideDate}
                      placeholder="Select date"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer py-0.5">
                    <input
                      type="checkbox"
                      checked={newOverrideClosed}
                      onChange={(e) => setNewOverrideClosed(e.target.checked)}
                      className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                    />
                    Mark entire date closed
                  </label>
                  {!newOverrideClosed && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className={labelBase}>Start</label>
                        <AdminTimePicker
                          ariaLabel="Override start time"
                          value={newOverrideStart}
                          onChange={setNewOverrideStart}
                        />
                      </div>
                      <div>
                        <label className={labelBase}>End</label>
                        <AdminTimePicker
                          ariaLabel="Override end time"
                          value={newOverrideEnd}
                          onChange={setNewOverrideEnd}
                        />
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={savingOverride || !newOverrideDate}
                    onClick={async () => {
                      setSavingOverride(true);
                      try {
                        const created = await adminApi.createOverride(token, {
                          override_date: newOverrideDate,
                          is_available: !newOverrideClosed,
                          start_time: newOverrideClosed ? null : newOverrideStart,
                          end_time: newOverrideClosed ? null : newOverrideEnd,
                        });
                        setOverrides((prev) =>
                          [...prev, created].sort((a, b) => a.override_date.localeCompare(b.override_date))
                        );
                        setNewOverrideDate('');
                        showToast('success', 'Date override saved');
                      } catch (err) {
                        showToast('error', err instanceof Error ? err.message : 'Failed to save override');
                      } finally {
                        setSavingOverride(false);
                      }
                    }}
                    className={`${btnPrimary} w-full`}
                  >
                    {savingOverride ? (
                      <>
                        <CircularSpinner size="xs" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <span>Save Date Override</span>
                    )}
                  </button>
                </div>
                <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                  {overrides.length === 0 ? (
                    <p className="text-xs text-slate-400 py-3">No date overrides configured.</p>
                  ) : (
                    overrides.map((ov) => (
                      <div key={ov.id} className="flex items-center justify-between py-2.5 text-xs">
                        <div>
                          <span className="admin-num font-medium text-slate-900">{ov.override_date}</span>
                          <span
                            className={`ml-2 text-[11px] font-medium ${
                              !ov.is_available ? 'text-rose-600' : 'text-slate-500 admin-num'
                            }`}
                          >
                            {!ov.is_available
                              ? 'Closed'
                              : `${ov.start_time?.slice(0, 5) || ''} – ${ov.end_time?.slice(0, 5) || ''}`}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={deletingOverrideId === ov.id}
                          aria-label="Remove override"
                          onClick={async () => {
                            setDeletingOverrideId(ov.id);
                            try {
                              await adminApi.deleteOverride(token, ov.id);
                              setOverrides((prev) => prev.filter((item) => item.id !== ov.id));
                              showToast('success', 'Override removed');
                            } catch (err) {
                              showToast('error', err instanceof Error ? err.message : 'Failed to remove override');
                            } finally {
                              setDeletingOverrideId(null);
                            }
                          }}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                        >
                          {deletingOverrideId === ov.id ? (
                            <CircularSpinner size="xs" className="text-rose-600" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Blocked Periods */}
              <div className={`${cardBase} p-5 space-y-4`}>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Blocked Periods / Holidays</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Block multi-day leave, breaks, or public holidays.</p>
                </div>
                <div className="space-y-2.5">
                  <div>
                    <label className={labelBase}>Label / Reason</label>
                    <input
                      type="text"
                      value={newBlockTitle}
                      onChange={(e) => setNewBlockTitle(e.target.value)}
                      placeholder="e.g. Public Holiday"
                      className={inputBase}
                    />
                  </div>
                  <div>
                    <label className={labelBase}>From</label>
                    <AdminDatePicker
                      ariaLabel="Block start date"
                      value={newBlockStart ? newBlockStart.slice(0, 10) : ''}
                      onChange={(d) => setNewBlockStart(d ? `${d}T00:00` : '')}
                      placeholder="Select start date"
                    />
                  </div>
                  <div>
                    <label className={labelBase}>Until</label>
                    <AdminDatePicker
                      ariaLabel="Block end date"
                      value={newBlockEnd ? newBlockEnd.slice(0, 10) : ''}
                      onChange={(d) => setNewBlockEnd(d ? `${d}T23:59` : '')}
                      placeholder="Select end date"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={savingBlock || !newBlockTitle || !newBlockStart || !newBlockEnd}
                    onClick={async () => {
                      setSavingBlock(true);
                      try {
                        const created = await adminApi.createBlockedPeriod(token, {
                          reason_type: 'MANUAL_BLOCK',
                          note: newBlockTitle,
                          start_utc: new Date(newBlockStart).toISOString(),
                          end_utc: new Date(newBlockEnd).toISOString(),
                        });
                        setBlockedPeriods((prev) => [...prev, created]);
                        setNewBlockTitle('');
                        setNewBlockStart('');
                        setNewBlockEnd('');
                        showToast('success', 'Blocked period added');
                      } catch (err) {
                        showToast('error', err instanceof Error ? err.message : 'Failed to block period');
                      } finally {
                        setSavingBlock(false);
                      }
                    }}
                    className={`${btnPrimary} w-full`}
                  >
                    {savingBlock ? (
                      <>
                        <CircularSpinner size="xs" />
                        <span>Blocking...</span>
                      </>
                    ) : (
                      <span>Block Period</span>
                    )}
                  </button>
                </div>
                <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                  {blockedPeriods.length === 0 ? (
                    <p className="text-xs text-slate-400 py-3">No blocked periods scheduled.</p>
                  ) : (
                    blockedPeriods.map((bp) => (
                      <div key={bp.id} className="flex items-center justify-between py-2.5 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">{bp.note || bp.reason_type}</div>
                          <div className="admin-num text-[11px] text-slate-500">
                            {new Date(bp.start_utc).toLocaleDateString('en-AU')} –{' '}
                            {new Date(bp.end_utc).toLocaleDateString('en-AU')}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={deletingBlockId === bp.id}
                          aria-label="Remove blocked period"
                          onClick={async () => {
                            setDeletingBlockId(bp.id);
                            try {
                              await adminApi.deleteBlockedPeriod(token, bp.id);
                              setBlockedPeriods((prev) => prev.filter((item) => item.id !== bp.id));
                              showToast('success', 'Block removed');
                            } catch (err) {
                              showToast('error', err instanceof Error ? err.message : 'Failed to remove block');
                            } finally {
                              setDeletingBlockId(null);
                            }
                          }}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer flex-shrink-0 disabled:opacity-50"
                        >
                          {deletingBlockId === bp.id ? (
                            <CircularSpinner size="xs" className="text-rose-600" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: PRICING & SETUP                                          */}
          {/* =============================================================== */}
          {activeTab === 'pricing' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className={`lg:col-span-5 ${cardBase} p-5 space-y-4`}>
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-teal-700" />
                  <h2 className="text-sm font-semibold text-slate-900">Practice Onboarding &amp; Settings</h2>
                </div>
                {settings && (
                  <div className="space-y-3">
                    <div>
                      <label className={labelBase}>Practice Timezone (Australia)</label>
                      <AdminSelect
                        ariaLabel="Practice Timezone"
                        value={settingsDraft.practice_timezone || ''}
                        onChange={(val) =>
                          setSettingsDraft({ ...settingsDraft, practice_timezone: val })
                        }
                        searchable
                        searchPlaceholder="Search timezone..."
                        placeholder="Select Australian Timezone"
                        options={AU_TIMEZONES.map((tz) => ({ value: tz, label: tz }))}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className={labelBase}>Buffer (10–15 min)</label>
                        <input
                          type="number"
                          min={10}
                          max={15}
                          value={settingsDraft.default_buffer_minutes ?? 15}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, default_buffer_minutes: Number(e.target.value) })
                          }
                          className={`${inputBase} admin-num`}
                        />
                      </div>
                      <div>
                        <label className={labelBase}>Min Notice (Hours)</label>
                        <input
                          type="number"
                          min={1}
                          max={72}
                          value={settingsDraft.min_notice_hours ?? 12}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, min_notice_hours: Number(e.target.value) })
                          }
                          className={`${inputBase} admin-num`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className={labelBase}>Business Notification Email</label>
                      <input
                        type="email"
                        value={settingsDraft.business_email || ''}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, business_email: e.target.value })
                        }
                        placeholder="info@jjnutrition.com.au"
                        className={inputBase}
                      />
                    </div>

                    <label className="flex items-center gap-2.5 pt-1 text-xs font-medium text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(settingsDraft.public_booking_enabled)}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, public_booking_enabled: e.target.checked })
                        }
                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                      />
                      <span>Enable public consultation booking</span>
                    </label>

                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        runAction(
                          () => adminApi.updateSettings(token, settingsDraft),
                          'Practice settings updated'
                        )
                      }
                      className={`${btnPrimary} w-full`}
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save Practice Settings
                    </button>
                  </div>
                )}
              </div>

              <div className={`lg:col-span-7 ${cardBase} overflow-hidden`}>
                <div className="px-5 py-4 border-b border-slate-100">
                  <h2 className="text-sm font-semibold text-slate-900">Consultation Pricing (AUD)</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Prices apply to all future bookings of each duration. Existing bookings keep their original price.
                  </p>
                </div>
                <div className="divide-y divide-slate-100">
                  {durationPricing.length === 0 ? (
                    <p className="px-5 py-6 text-xs text-slate-400">
                      Pricing tiers are loading or not yet configured.
                    </p>
                  ) : (
                    durationPricing.map((tier) => {
                      const draftVal =
                        durationPriceDrafts[tier.duration_minutes] ??
                        String(Math.round(tier.price_aud_cents / 100));
                      const isSaving = savingDuration === tier.duration_minutes;
                      const isSaved = Boolean(durationSavedAt[tier.duration_minutes]);
                      const parsedAud = Number(draftVal);
                      const isValidPrice = Number.isFinite(parsedAud) && parsedAud >= 1 && parsedAud <= 5000;

                      return (
                        <div
                          key={tier.duration_minutes}
                          className="px-5 py-5 flex flex-wrap items-center justify-between gap-4"
                        >
                          <div>
                            <div className="text-sm font-semibold text-slate-900">{tier.label}</div>
                          </div>

                          <div className="flex items-center gap-3">
                            <div className="relative flex items-center">
                              <span className="absolute left-3 text-xs font-medium text-slate-500 pointer-events-none">
                                AUD $
                              </span>
                              <input
                                type="number"
                                min={1}
                                max={5000}
                                step={1}
                                value={draftVal}
                                aria-label={`${tier.label} price in AUD`}
                                onChange={(e) => {
                                  setDurationPriceDrafts({
                                    ...durationPriceDrafts,
                                    [tier.duration_minutes]: e.target.value,
                                  });
                                  setDurationSavedAt({
                                    ...durationSavedAt,
                                    [tier.duration_minutes]: false,
                                  });
                                }}
                                className="w-32 h-10 pl-14 pr-3 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-900 admin-num focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                              />
                            </div>

                            <button
                              type="button"
                              disabled={isSaving || !isValidPrice}
                              onClick={async () => {
                                if (!isValidPrice) {
                                  showToast('error', 'Please enter a valid price between AUD $1 and $5,000.');
                                  return;
                                }
                                setSavingDuration(tier.duration_minutes);
                                try {
                                  const updated = await adminApi.updateDurationPricing(
                                    token,
                                    tier.duration_minutes,
                                    Math.round(parsedAud * 100)
                                  );
                                  setDurationPricing((prev) =>
                                    prev.map((p) =>
                                      p.duration_minutes === updated.duration_minutes ? updated : p
                                    )
                                  );
                                  setDurationPriceDrafts((prev) => ({
                                    ...prev,
                                    [updated.duration_minutes]: String(
                                      Math.round(updated.price_aud_cents / 100)
                                    ),
                                  }));
                                  setDurationSavedAt((prev) => ({
                                    ...prev,
                                    [updated.duration_minutes]: true,
                                  }));
                                  showToast('success', `${tier.label} price saved`);
                                } catch (err) {
                                  showToast(
                                    'error',
                                    err instanceof Error ? err.message : 'Failed to update price.'
                                  );
                                } finally {
                                  setSavingDuration(null);
                                }
                              }}
                              className={`${btnPrimary} min-w-[92px] h-10`}
                            >
                              {isSaving ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  Saving
                                </>
                              ) : isSaved ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Saved
                                </>
                              ) : (
                                <>
                                  <Save className="w-3.5 h-3.5" />
                                  Save
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 5: CALENDAR & OUTBOX                                        */}
          {/* =============================================================== */}
          {activeTab === 'integrations' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className={`lg:col-span-5 ${cardBase} p-5 space-y-4`}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">Google Calendar OAuth2</h2>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
                      dashboard?.google_calendar_connected
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {dashboard?.google_calendar_connected ? 'Connected' : 'Not Connected'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {dashboard?.google_calendar_connected
                    ? 'FreeBusy availability checks and automatic Google Meet conference link generation are active.'
                    : 'Connect Practitioner Selvi’s Google account to block external busy periods and generate Google Meet links automatically.'}
                </p>
                <div className="flex flex-wrap gap-2">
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
                    className={btnPrimary}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Connect Google Calendar
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => runAction(() => adminApi.syncGoogleCalendar(token), 'Calendar synced')}
                    className={btnSecondary}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Sync Now
                  </button>
                  {dashboard?.google_calendar_connected && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => {
                        if (window.confirm('Disconnect Google Calendar from JJ Nutrition?')) {
                          runAction(
                            () => adminApi.disconnectGoogleCalendar(token),
                            'Calendar disconnected'
                          );
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-medium cursor-pointer"
                    >
                      Disconnect
                    </button>
                  )}
                </div>
              </div>

              <div className={`lg:col-span-7 ${cardBase} overflow-hidden`}>
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Async Outbox Queue</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Background jobs for confirmation emails, calendar invites, and Meet links.
                    </p>
                  </div>
                  <span className="admin-num px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs font-medium">
                    {outboxTasks.length}
                  </span>
                </div>

                <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto admin-scroll">
                  {outboxTasks.length === 0 ? (
                    <p className="px-5 py-8 text-xs text-slate-400 text-center">No background tasks queued yet.</p>
                  ) : (
                    outboxTasks.map((t) => (
                      <div key={t.id} className="px-5 py-3.5 flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-medium text-slate-900">
                              {formatStatusLabel(t.task_type)}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${getOutboxStatusBadgeClass(
                                t.status,
                                t.attempts
                              )}`}
                            >
                              {formatOutboxStatusLabel(t.status, t.attempts)}
                            </span>
                          </div>
                          <div className="admin-num text-[11px] text-slate-500">
                            Attempts: {t.attempts} / {t.max_attempts}
                          </div>
                          {t.last_error && (
                            <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-100 rounded-md px-2.5 py-1.5 break-words">
                              {t.last_error}
                            </div>
                          )}
                        </div>
                        {t.status === 'FAILED' && (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => runAction(() => adminApi.retryOutboxTask(token, t.id), 'Task re-queued')}
                            className={btnPrimary}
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

          {/* =============================================================== */}
          {/* TAB 6: BLOGS & EDUCATION CMS (100% Backend-Driven)              */}
          {/* =============================================================== */}
          {activeTab === 'blog' && (() => {
            const blogPosts = adminBlogs.filter((b) => b.post_type !== 'education');
            const eduPosts = adminBlogs.filter((b) => b.post_type === 'education');
            const visibleList = blogFilter === 'blogs' ? blogPosts : eduPosts;
            const selectedPost = adminBlogs.find((b) => b.id === selectedBlogId) || visibleList[0] || null;

            const startEditPost = (post: BlogPostDTO) => {
              setEditingBlogId(post.id);
              setSelectedBlogId(post.id);
              setBlogPostType(post.post_type === 'education' ? 'education' : 'blog');
              setBlogTitle(post.title);
              setBlogCategory(post.category);
              setBlogReadTime(post.read_time);
              setBlogDateLabel(post.date_label);
              setBlogImageUrl(post.image_url || '');
              setBlogSummary(post.summary);
              setBlogContentText((post.content || []).join('\n\n'));
              setBlogTakeawaysText((post.key_takeaways || []).join('\n'));
              setBlogPublished(Boolean(post.is_published ?? true));
              setBlogMenuOpenId(null);
              setBlogPanelMode('edit');
            };

            const handleTogglePin = async (post: BlogPostDTO) => {
              if (busyBlogActions[post.id]) return;
              setBlogMenuOpenId(null);
              const wasFeatured = Boolean(post.is_featured);
              setBusyBlogActions((prev) => ({ ...prev, [post.id]: 'pin' }));
              try {
                const updated = wasFeatured
                  ? await adminApi.unpinBlog(token, post.id)
                  : await adminApi.pinBlog(token, post.id);
                setAdminBlogs((prev) =>
                  prev.map((item) => {
                    if (item.id === updated.id) return updated;
                    if (!wasFeatured && item.post_type === updated.post_type && item.is_featured) {
                      return { ...item, is_featured: false };
                    }
                    return item;
                  })
                );
                showToast('success', wasFeatured ? 'Article unpinned' : 'Pinned as featured article');
              } catch (err) {
                showToast('error', err instanceof Error ? err.message : 'Could not update featured status.');
              } finally {
                setBusyBlogActions((prev) => {
                  const next = { ...prev };
                  delete next[post.id];
                  return next;
                });
              }
            };

            const handleTogglePublish = async (post: BlogPostDTO) => {
              if (busyBlogActions[post.id]) return;
              setBlogMenuOpenId(null);
              const nextPub = !(post.is_published ?? true);
              setBusyBlogActions((prev) => ({ ...prev, [post.id]: 'publish' }));
              try {
                const updated = await adminApi.updateBlog(token, post.id, { is_published: nextPub });
                setAdminBlogs((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
                showToast('success', nextPub ? 'Article published' : 'Article moved to Draft');
              } catch (err) {
                showToast('error', err instanceof Error ? err.message : 'Could not update publication status.');
              } finally {
                setBusyBlogActions((prev) => {
                  const next = { ...prev };
                  delete next[post.id];
                  return next;
                });
              }
            };

            return (
              <div className="flex flex-col lg:flex-row gap-4 items-start">
                {/* Left Article List */}
                <div className={`${cardBase} w-full lg:w-[390px] xl:w-[410px] flex-shrink-0 overflow-visible`}>
                  <div className="p-3.5 border-b border-slate-200 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-semibold text-slate-900">Articles</h2>
                      <a
                        href="/blogs"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
                      >
                        View Live
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setBlogFilter('blogs');
                          setBlogMenuOpenId(null);
                        }}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          blogFilter === 'blogs'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Blogs <span className="admin-num text-slate-400">({blogPosts.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBlogFilter('education');
                          setBlogMenuOpenId(null);
                        }}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          blogFilter === 'education'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Education <span className="admin-num text-slate-400">({eduPosts.length})</span>
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto admin-scroll">
                    {visibleList.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No {blogFilter === 'blogs' ? 'blog articles' : 'education guides'} yet. Click <strong>New Blog</strong> to create one.
                      </div>
                    ) : (
                      visibleList.map((article) => {
                        const isSelected = blogPanelMode === 'preview' && selectedPost?.id === article.id;
                        const isPub = Boolean(article.is_published ?? true);
                        const menuOpen = blogMenuOpenId === article.id;

                        return (
                          <div
                            key={article.id}
                            className={`relative px-3 py-3 flex items-start gap-2.5 transition-colors ${
                              isSelected ? 'bg-teal-50/60' : 'bg-white hover:bg-slate-50'
                            }`}
                          >
                            {isSelected && (
                              <span
                                className="absolute left-0 top-0 bottom-0 w-[3px] bg-teal-700"
                                aria-hidden="true"
                              />
                            )}

                            {/* Cover Thumbnail */}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedBlogId(article.id);
                                setBlogPanelMode('preview');
                                setBlogMenuOpenId(null);
                              }}
                              className="w-12 h-12 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 flex-shrink-0 cursor-pointer"
                            >
                              {article.image_url ? (
                                <img
                                  src={article.image_url}
                                  alt=""
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-slate-400">
                                  <BookOpen className="w-4 h-4" />
                                </div>
                              )}
                            </button>

                            {/* Metadata */}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedBlogId(article.id);
                                setBlogPanelMode('preview');
                                setBlogMenuOpenId(null);
                              }}
                              className="flex-1 min-w-0 text-left cursor-pointer"
                            >
                              <div className="flex flex-wrap items-center gap-1 mb-0.5">
                                <span className="text-[11px] font-medium text-teal-700 truncate max-w-[140px]">
                                  {article.category}
                                </span>
                                {article.is_featured && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-medium leading-none">
                                    <Pin className="w-2.5 h-2.5" />
                                    Featured
                                  </span>
                                )}
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium leading-none border ${
                                    isPub
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-slate-100 text-slate-600 border-slate-200'
                                  }`}
                                >
                                  {isPub ? 'Published' : 'Draft'}
                                </span>
                              </div>
                              <div className="text-[13px] font-semibold text-slate-900 leading-snug line-clamp-2">
                                {article.title}
                              </div>
                              <div className="admin-num text-[11px] text-slate-400 mt-0.5">
                                {article.date_label} · {article.read_time}
                              </div>
                            </button>

                            {/* Portal-based Contextual Action Menu */}
                            <AdminActionMenu
                              open={menuOpen}
                              onOpenChange={(next) => setBlogMenuOpenId(next ? article.id : null)}
                              triggerLabel={`Actions for ${article.title}`}
                              busy={Boolean(busyBlogActions[article.id])}
                              busyLabel={`Updating ${article.title}`}
                              items={[
                                {
                                  id: 'edit',
                                  label: 'Edit',
                                  icon: <Edit3 className="w-3.5 h-3.5 text-slate-400" />,
                                  onSelect: () => startEditPost(article),
                                },
                                {
                                  id: 'pin',
                                  label: article.is_featured ? 'Unpin Featured' : 'Pin as Featured',
                                  icon: article.is_featured ? (
                                    <PinOff className="w-3.5 h-3.5 text-amber-600" />
                                  ) : (
                                    <Pin className="w-3.5 h-3.5 text-amber-600" />
                                  ),
                                  disabled: !isPub && !article.is_featured,
                                  onSelect: () => handleTogglePin(article),
                                },
                                ...(isPub
                                  ? [
                                      {
                                        id: 'view',
                                        label: 'View Live',
                                        icon: <ExternalLink className="w-3.5 h-3.5 text-slate-400" />,
                                        href: '/blogs',
                                      },
                                    ]
                                  : []),
                                {
                                  id: 'publish',
                                  label: isPub ? 'Unpublish' : 'Publish',
                                  icon: isPub ? (
                                    <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5 text-emerald-600" />
                                  ),
                                  onSelect: () => handleTogglePublish(article),
                                },
                                {
                                  id: 'delete',
                                  label: 'Delete',
                                  icon: <Trash2 className="w-3.5 h-3.5" />,
                                  danger: true,
                                  dividerBefore: true,
                                  onSelect: () => {
                                    setDeleteDialogError(null);
                                    setDeleteConfirmPost(article);
                                  },
                                },
                              ]}
                            />
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Right Editor / Preview */}
                <div className={`flex-1 min-w-0 w-full ${cardBase} p-5`}>
                  {blogPanelMode === 'create' || blogPanelMode === 'edit' ? (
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
                        if (blogFormSubmitting || coverUploading) return;
                        setBlogFormSubmitting(true);
                        if (blogPanelMode === 'edit' && editingBlogId) {
                          adminApi
                            .updateBlog(token, editingBlogId, {
                              post_type: blogPostType,
                              category: blogCategory.trim(),
                              title: blogTitle.trim(),
                              date_label: blogDateLabel.trim() || undefined,
                              read_time: blogReadTime.trim() || '5 min read',
                              summary: blogSummary.trim(),
                              image_url: blogImageUrl.trim(),
                              content: paragraphs,
                              key_takeaways: takeaways,
                              is_published: blogPublished,
                            })
                            .then((updated) => {
                              setAdminBlogs((prev) =>
                                prev.map((item) => (item.id === updated.id ? updated : item))
                              );
                              setBlogFilter(updated.post_type === 'education' ? 'education' : 'blogs');
                              setSelectedBlogId(updated.id);
                              setEditingBlogId(null);
                              setBlogPanelMode('preview');
                              showToast('success', 'Article updated');
                            })
                            .catch((err) => {
                              showToast('error', err instanceof Error ? err.message : 'Failed to update article.');
                            })
                            .finally(() => setBlogFormSubmitting(false));
                        } else {
                          adminApi
                            .createBlog(token, {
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
                              is_published: blogPublished,
                            })
                            .then((created) => {
                              setAdminBlogs((prev) => [created, ...prev]);
                              setBlogTitle('');
                              setBlogCategory('');
                              setBlogReadTime('5 min read');
                              setBlogDateLabel('');
                              setBlogImageUrl('');
                              setBlogSummary('');
                              setBlogContentText('');
                              setBlogTakeawaysText('');
                              setBlogPublished(true);
                              setBlogFilter(created.post_type === 'education' ? 'education' : 'blogs');
                              setSelectedBlogId(created.id);
                              setBlogPanelMode('preview');
                              showToast('success', blogPublished ? 'Article published' : 'Draft saved');
                            })
                            .catch((err) => {
                              showToast('error', err instanceof Error ? err.message : 'Failed to save article.');
                            })
                            .finally(() => setBlogFormSubmitting(false));
                        }
                      }}
                      className="space-y-4"
                    >
                      <div className="border-b border-slate-100 pb-3 flex items-center justify-between gap-3">
                        <div>
                          <h3 className="text-base font-semibold text-slate-900">
                            {blogPanelMode === 'edit' ? 'Edit Article' : 'Create New Article'}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Published articles appear on the public website immediately.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBlogId(null);
                            setBlogPanelMode('preview');
                          }}
                          className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className={labelBase}>Post Type</label>
                          <AdminSelect
                            ariaLabel="Post Type"
                            value={blogPostType}
                            onChange={(val) => setBlogPostType(val as 'blog' | 'education')}
                            options={[
                              { value: 'blog', label: 'Clinical Blog' },
                              { value: 'education', label: 'Clinical Education' },
                            ]}
                          />
                        </div>
                        <div>
                          <label className={labelBase}>Category *</label>
                          <input
                            type="text"
                            required
                            value={blogCategory}
                            onChange={(e) => setBlogCategory(e.target.value)}
                            placeholder="e.g. Gut Health"
                            className={inputBase}
                          />
                        </div>
                      </div>

                      <div>
                        <label className={labelBase}>Article Title *</label>
                        <input
                          type="text"
                          required
                          value={blogTitle}
                          onChange={(e) => setBlogTitle(e.target.value)}
                          placeholder="Enter a clear clinical article title"
                          className={inputBase}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className={labelBase}>Publication Date Label</label>
                          <input
                            type="text"
                            value={blogDateLabel}
                            onChange={(e) => setBlogDateLabel(e.target.value)}
                            placeholder="e.g. DEC 2026"
                            className={inputBase}
                          />
                        </div>
                        <div>
                          <label className={labelBase}>Read Time</label>
                          <input
                            type="text"
                            value={blogReadTime}
                            onChange={(e) => setBlogReadTime(e.target.value)}
                            placeholder="5 min read"
                            className={inputBase}
                          />
                        </div>
                      </div>

                      <div>
                        <label className={labelBase}>Cover Image</label>
                        <BlogCoverUploader
                          token={token}
                          imageUrl={blogImageUrl}
                          onChange={setBlogImageUrl}
                          onUploadingChange={setCoverUploading}
                        />
                      </div>

                      <div>
                        <label className={labelBase}>Summary *</label>
                        <textarea
                          required
                          rows={2}
                          value={blogSummary}
                          onChange={(e) => setBlogSummary(e.target.value)}
                          placeholder="Short summary shown on the article card..."
                          className={inputBase}
                        />
                      </div>

                      <div>
                        <label className={labelBase}>
                          Article Content * <span className="text-slate-400 font-normal">(blank line between paragraphs)</span>
                        </label>
                        <textarea
                          required
                          rows={6}
                          value={blogContentText}
                          onChange={(e) => setBlogContentText(e.target.value)}
                          placeholder="Write the full article paragraphs here..."
                          className={`${inputBase} resize-y`}
                        />
                      </div>

                      <div>
                        <label className={labelBase}>
                          Key Takeaways <span className="text-slate-400 font-normal">(optional, one per line)</span>
                        </label>
                        <textarea
                          rows={3}
                          value={blogTakeawaysText}
                          onChange={(e) => setBlogTakeawaysText(e.target.value)}
                          placeholder="First clinical takeaway&#10;Second clinical takeaway"
                          className={inputBase}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={blogPublished}
                            onChange={(e) => setBlogPublished(e.target.checked)}
                            className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                          />
                          <span>Publish immediately</span>
                        </label>

                        <button
                          type="submit"
                          disabled={blogFormSubmitting || coverUploading}
                          className={`${btnPrimary} min-w-[136px]`}
                        >
                          {blogFormSubmitting ? (
                            <CircularSpinner size="sm" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          {coverUploading
                            ? 'Uploading image...'
                            : blogFormSubmitting
                            ? blogPanelMode === 'edit'
                              ? 'Saving...'
                              : 'Publishing...'
                            : blogPanelMode === 'edit'
                            ? 'Save Changes'
                            : blogPublished
                            ? 'Publish Article'
                            : 'Save Draft'}
                        </button>
                      </div>
                    </form>
                  ) : selectedPost ? (
                    <article className="space-y-4">
                      <div className="border-b border-slate-100 pb-3 flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-block px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 border border-teal-200 text-[11px] font-medium">
                              {selectedPost.category}
                            </span>
                            {selectedPost.is_featured && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-medium">
                                <Pin className="w-3 h-3" />
                                Featured
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                                (selectedPost.is_published ?? true)
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              {(selectedPost.is_published ?? true) ? 'Published' : 'Draft'}
                            </span>
                          </div>
                          <h3 className="text-xl font-semibold text-slate-900 leading-snug">
                            {selectedPost.title}
                          </h3>
                          <p className="admin-num text-xs text-slate-500">
                            {selectedPost.author} ({selectedPost.author_role}) ·{' '}
                            {selectedPost.date_label} · {selectedPost.read_time}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditPost(selectedPost)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyBlogActions[selectedPost.id]) || (!(selectedPost.is_published ?? true) && !selectedPost.is_featured)}
                            onClick={() => handleTogglePin(selectedPost)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-medium text-amber-800 cursor-pointer disabled:opacity-40"
                          >
                            {busyBlogActions[selectedPost.id] === 'pin' ? (
                              <>
                                <CircularSpinner size="xs" />
                                {selectedPost.is_featured ? 'Unpinning...' : 'Pinning...'}
                              </>
                            ) : selectedPost.is_featured ? (
                              <>
                                <PinOff className="w-3.5 h-3.5" />
                                Unpin
                              </>
                            ) : (
                              <>
                                <Pin className="w-3.5 h-3.5" />
                                Pin
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyBlogActions[selectedPost.id])}
                            onClick={() => handleTogglePublish(selectedPost)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-40"
                          >
                            {busyBlogActions[selectedPost.id] === 'publish' ? (
                              <>
                                <CircularSpinner size="xs" />
                                {(selectedPost.is_published ?? true) ? 'Unpublishing...' : 'Publishing...'}
                              </>
                            ) : (selectedPost.is_published ?? true) ? (
                              'Unpublish'
                            ) : (
                              'Publish'
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyBlogActions[selectedPost.id])}
                            onClick={() => {
                              setDeleteDialogError(null);
                              setDeleteConfirmPost(selectedPost);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-medium text-rose-700 cursor-pointer disabled:opacity-40"
                          >
                            {busyBlogActions[selectedPost.id] === 'delete' ? (
                              <CircularSpinner size="xs" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            Delete
                          </button>
                        </div>
                      </div>

                      {selectedPost.image_url && (
                        <img
                          src={selectedPost.image_url}
                          alt={selectedPost.title}
                          className="w-full h-56 object-cover rounded-lg border border-slate-200"
                        />
                      )}

                      <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
                        {selectedPost.content.map((para, idx) => (
                          <p key={idx}>{para}</p>
                        ))}
                      </div>

                      {selectedPost.key_takeaways.length > 0 && (
                        <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                          <div className="text-xs font-semibold text-slate-900">Key Takeaways</div>
                          <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
                            {selectedPost.key_takeaways.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </article>
                  ) : (
                    <p className="text-xs text-slate-500 py-8 text-center">
                      Click <strong>New Blog</strong> to write an article or select an existing article to preview.
                    </p>
                  )}
                </div>

                {/* Delete Confirmation Dialog (localized spinner + inline error) */}
                {deleteConfirmPost && (() => {
                  const isDeleting = busyBlogActions[deleteConfirmPost.id] === 'delete';
                  return (
                  <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
                    <div
                      role="dialog"
                      aria-modal="true"
                      className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl p-5 space-y-4"
                    >
                      <div>
                        <h4 className="text-base font-semibold text-slate-900">Delete Article?</h4>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          Are you sure you want to permanently delete{' '}
                          <strong>&ldquo;{deleteConfirmPost.title}&rdquo;</strong>? This will remove it from the public website immediately.
                        </p>
                      </div>
                      {deleteDialogError && (
                        <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700" role="alert">
                          {deleteDialogError}
                        </div>
                      )}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => {
                            setDeleteDialogError(null);
                            setDeleteConfirmPost(null);
                          }}
                          className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={async () => {
                            const target = deleteConfirmPost;
                            setDeleteDialogError(null);
                            setBusyBlogActions((prev) => ({ ...prev, [target.id]: 'delete' }));
                            try {
                              await adminApi.deleteBlog(token, target.id);
                              setAdminBlogs((prev) => prev.filter((item) => item.id !== target.id));
                              if (selectedBlogId === target.id) {
                                setSelectedBlogId(null);
                              }
                              setDeleteConfirmPost(null);
                              showToast('success', 'Article deleted');
                            } catch (err) {
                              setDeleteDialogError(
                                err instanceof Error ? err.message : 'Failed to delete article. Please try again.'
                              );
                            } finally {
                              setBusyBlogActions((prev) => {
                                const next = { ...prev };
                                delete next[target.id];
                                return next;
                              });
                            }
                          }}
                          className="min-w-[144px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-medium text-white cursor-pointer disabled:opacity-70"
                        >
                          {isDeleting ? (
                            <>
                              <CircularSpinner size="sm" />
                              <span>Deleting...</span>
                            </>
                          ) : (
                            <span>Delete Permanently</span>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                  );
                })()}
              </div>
            );
          })()}

          {/* =============================================================== */}
          {/* TAB 7: GOOGLE REVIEWS VISIBILITY MANAGEMENT                     */}
          {/* =============================================================== */}
          {activeTab === 'reviews' && (
            <div className="space-y-4">
              <div className={`${cardBase} overflow-hidden`}>
                <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Google Reviews Visibility</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Control which synchronised Google reviews appear on the public website. Ratings, authors, dates, and text cannot be edited, and visibility preferences persist across future syncs. Only hide reviews for spam, off-topic content, privacy, or inappropriate language—not to selectively suppress genuine negative feedback.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="admin-num px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs font-medium">
                      {reviewsTotal} total
                    </span>
                    <button
                      type="button"
                      onClick={openNewReviewForm}
                      className={btnPrimary}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Review
                    </button>
                    <button
                      type="button"
                      disabled={loadingReviews}
                      onClick={() => fetchAdminReviews(token, reviewsOffset)}
                      className={btnSecondary}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingReviews ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                  </div>
                </div>

                {reviewFormOpen && (
                  <form
                    onSubmit={handleSaveManualReview}
                    className="px-5 py-5 bg-slate-50/80 border-b border-slate-200 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          aria-hidden="true"
                          className="w-8 h-8 rounded-full bg-[#044AA3] text-white text-xs font-semibold flex items-center justify-center flex-shrink-0"
                        >
                          {(reviewNameInput.trim() || 'G').charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <h3 className="text-xs font-semibold text-slate-900">
                            {editingReviewId ? 'Edit Manually Imported Review' : 'Add Manually Imported Google Review'}
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            Only add genuine Google reviews with reviewer permission. Changes go live immediately.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReviewFormOpen(false)}
                        className={btnSecondary}
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-1">
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Reviewer Name *
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={120}
                          value={reviewNameInput}
                          onChange={(e) => setReviewNameInput(e.target.value)}
                          placeholder="e.g. Jane Smith"
                          className={inputBase}
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Star Rating *
                        </label>
                        <div className="flex items-center gap-1 pt-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setReviewRatingInput(star)}
                              aria-label={`${star} star${star > 1 ? 's' : ''}`}
                              className="p-1 cursor-pointer focus:outline-none"
                            >
                              <Star
                                className={`w-5 h-5 transition-colors ${
                                  star <= reviewRatingInput
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-slate-300 hover:text-amber-300'
                                }`}
                              />
                            </button>
                          ))}
                          <span className="admin-num text-xs text-slate-600 ml-1">
                            {reviewRatingInput}/5
                          </span>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Review Date (optional)
                        </label>
                        <input
                          type="text"
                          maxLength={60}
                          value={reviewDateInput}
                          onChange={(e) => setReviewDateInput(e.target.value)}
                          placeholder="e.g. Dec 2026"
                          className={inputBase}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Review Content *
                      </label>
                      <textarea
                        required
                        rows={4}
                        maxLength={5000}
                        value={reviewTextInput}
                        onChange={(e) => setReviewTextInput(e.target.value)}
                        placeholder="Paste the exact genuine Google review wording..."
                        className={inputBase}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={reviewVisibleInput}
                          onChange={(e) => setReviewVisibleInput(e.target.checked)}
                          className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                        />
                        Visible on public website
                      </label>
                      <button
                        type="submit"
                        disabled={savingReview}
                        className={btnPrimary}
                      >
                        {savingReview && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        {editingReviewId ? 'Save Changes' : 'Save Review'}
                      </button>
                    </div>
                  </form>
                )}

                {loadingReviews && adminReviews.length === 0 ? (
                  <div className="px-5 py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
                    Loading reviews...
                  </div>
                ) : adminReviews.length === 0 ? (
                  <div className="px-5 py-12 text-center space-y-1.5">
                    <Star className="w-7 h-7 text-slate-300 mx-auto" />
                    <div className="text-sm font-medium text-slate-700">No Google reviews synchronised yet</div>
                    <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                      Once your Google Business Profile integration is connected, newly synchronised reviews will appear here (visible by default) so you can hide or show them individually.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {adminReviews.map((review) => {
                      const isBusy = togglingReviewId === review.id;
                      return (
                        <div
                          key={review.id}
                          className="px-5 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                        >
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                aria-hidden="true"
                                className="w-6 h-6 rounded-full bg-[#044AA3] text-white text-[11px] font-semibold flex items-center justify-center flex-shrink-0"
                              >
                                {(review.reviewer_name || 'G').trim().charAt(0).toUpperCase()}
                              </span>
                              <span className="text-sm font-semibold text-slate-900">
                                {review.reviewer_name}
                              </span>
                              <span
                                className="admin-num inline-flex items-center gap-0.5 text-amber-500"
                                aria-label={`${review.rating} out of 5 stars`}
                              >
                                {Array.from({ length: 5 }).map((_, i) => (
                                  <Star
                                    key={i}
                                    className={`w-3.5 h-3.5 ${
                                      i < review.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'
                                    }`}
                                  />
                                ))}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-medium">
                                Google
                              </span>
                              {review.google_review_id?.startsWith('manual:') && (
                                <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-medium">
                                  Manually imported
                                </span>
                              )}
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-medium ${
                                  review.is_visible
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                                }`}
                              >
                                {review.is_visible ? 'Visible on website' : 'Hidden from website'}
                              </span>
                            </div>

                            {review.quote_title && (
                              <div className="text-xs font-medium text-slate-800">
                                “{review.quote_title}”
                              </div>
                            )}

                            <p className="text-xs text-slate-600 leading-relaxed">
                              {review.review_text}
                            </p>

                            <div className="admin-num text-[11px] text-slate-400">
                              {review.review_date_label ||
                                (review.reviewed_at_utc ? formatLocalDateTime(review.reviewed_at_utc) : 'Date unavailable')}
                              {review.location ? ` · ${review.location}` : ''}
                            </div>
                          </div>

                          <div className="flex-shrink-0 flex flex-wrap items-center gap-2 sm:pt-0.5">
                            {review.google_review_id?.startsWith('manual:') && (
                              <>
                                <button
                                  type="button"
                                  disabled={deletingReviewId === review.id || isBusy}
                                  onClick={() => openEditReviewForm(review)}
                                  className={btnSecondary}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingReviewId === review.id || isBusy}
                                  onClick={() => handleDeleteManualReview(review)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-medium cursor-pointer disabled:opacity-50"
                                >
                                  {deletingReviewId === review.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                  Delete
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              role="switch"
                              aria-checked={review.is_visible}
                              disabled={isBusy}
                              onClick={() => handleToggleReviewVisibility(review)}
                              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                                review.is_visible
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <span
                                  className={`w-7 h-4 rounded-full relative transition-colors ${
                                    review.is_visible ? 'bg-emerald-600' : 'bg-slate-300'
                                  }`}
                                  aria-hidden="true"
                                >
                                  <span
                                    className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform ${
                                      review.is_visible ? 'left-3.5' : 'left-0.5'
                                    }`}
                                  />
                                </span>
                              )}
                              <span>{review.is_visible ? 'Visible on website' : 'Hidden from website'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {reviewsTotal > REVIEWS_PAGE_SIZE && (
                  <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                    <span className="admin-num">
                      Showing {reviewsOffset + 1}–{Math.min(reviewsOffset + adminReviews.length, reviewsTotal)} of{' '}
                      {reviewsTotal}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={reviewsOffset === 0 || loadingReviews}
                        onClick={() => setReviewsOffset(Math.max(0, reviewsOffset - REVIEWS_PAGE_SIZE))}
                        className={btnSecondary}
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={reviewsOffset + REVIEWS_PAGE_SIZE >= reviewsTotal || loadingReviews}
                        onClick={() => setReviewsOffset(reviewsOffset + REVIEWS_PAGE_SIZE)}
                        className={btnSecondary}
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
          </>
          )}
        </main>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-[60] max-w-sm">
          <div
            className={`px-4 py-3 rounded-lg border text-xs font-medium flex items-center gap-2 shadow-sm ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        </div>
      )}
    </div>
  );
};
