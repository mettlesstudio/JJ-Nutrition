import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { loadStripe } from '@stripe/stripe-js';
import { Elements } from '@stripe/react-stripe-js';
import {
  X,
  Calendar,
  Clock,
  User,
  Mail,
  Phone,
  Check,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Search,
  Video,
  ArrowUpRight,
  Lock,
  Loader2,
  Download,
  AlertCircle,
  Globe,
} from 'lucide-react';
import { CLINICAL_SERVICES, CONSULTATION_TIERS } from '../../data/clinicalData';
import { COUNTRIES } from '../../data/countries';
import {
  AGREEMENT_VERSION,
  AGREEMENT_TITLE,
  AGREEMENT_ACKNOWLEDGEMENT_STATEMENTS,
  buildAgreementSections,
  saveSignedAgreementRecord,
  type SignedAgreementRecord,
} from '../../data/clientAgreement';
import {
  publicApi,
  ApiRequestError,
  type PublicConfigResponse,
  type ConsultationTypeDTO,
  type AvailabilitySlotDTO,
  type CreateHoldResponse,
  type BookingStatusResponse,
} from '../../lib/apiClient';
import { StripePaymentForm, PaymentSetupNotice } from './StripePaymentForm';
import { IMAGES } from '../../assets/images';
import { ReceiptPrinter, type ReceiptPrinterStage } from '../ReceiptPrinter';

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialServiceId?: string;
  initialTierId?: string;
  variant?: 'modal' | 'page';
}

const GoogleMeetLogo: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 87.5 72" className={className} aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <path
      fill="#00832d"
      d="M49.5 36l8.53 9.75 11.47 7.33 2-17.02-2-16.64-11.69 6.44z"
    />
    <path
      fill="#0066da"
      d="M0 51.5V66c0 3.315 2.685 6 6 6h14.5l3-10.96-3-9.54-9.95-3z"
    />
    <path
      fill="#e94235"
      d="M20.5 0L0 20.5l10.55 3 9.95-3 2.95-9.41z"
    />
    <path
      fill="#2684fc"
      d="M20.5 20.5H0v31h20.5z"
    />
    <path
      fill="#00ac47"
      d="M82.6 8.68L69.5 19.42v33.66l13.16 10.79c1.97 1.54 4.85.135 4.85-2.37V11c0-2.535-2.945-3.925-4.91-2.32zM49.5 36v15.5h-29V72h43c3.315 0 6-2.685 6-6V53.08z"
    />
    <path
      fill="#ffba00"
      d="M63.5 0h-43v20.5h29V36l20-16.57V6c0-3.315-2.685-6-6-6z"
    />
  </svg>
);

const FaceTimeLogo: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="facetimeGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#5BF675" />
        <stop offset="100%" stopColor="#08B827" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="15" fill="url(#facetimeGrad)" />
    <path
      d="M14 23.5c0-2.76 2.24-5 5-5h17.5c2.76 0 5 2.24 5 5v17c0 2.76-2.24 5-5 5H19c-2.76 0-5-2.24-5-5v-17z"
      fill="#fff"
    />
    <path
      d="M44 27.6l9.1-6.5c1.15-.82 2.9 0 2.9 1.42v18.96c0 1.42-1.75 2.24-2.9 1.42L44 36.4v-8.8z"
      fill="#fff"
    />
  </svg>
);

function formatDobInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function parseDobValidation(value: string): { valid: boolean; iso: string | null; error: string | null } {
  const trimmed = value.trim();
  if (!trimmed) return { valid: false, iso: null, error: 'Date of birth is required (DD/MM/YYYY).' };
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (!match) return { valid: false, iso: null, error: 'Enter date as DD/MM/YYYY (e.g. 15/08/1998).' };

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12) return { valid: false, iso: null, error: 'Month must be between 01 and 12.' };
  if (day < 1 || day > 31) return { valid: false, iso: null, error: 'Day must be between 01 and 31.' };
  if (year < 1900) return { valid: false, iso: null, error: 'Please enter a valid birth year.' };

  const candidate = new Date(year, month - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return { valid: false, iso: null, error: 'Please enter a valid calendar date.' };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (candidate >= today) {
    return { valid: false, iso: null, error: 'Date of birth must be in the past.' };
  }

  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { valid: true, iso, error: null };
}

const STEPS = [
  { num: 1, label: 'Service' },
  { num: 2, label: 'Package' },
  { num: 3, label: 'Schedule' },
  { num: 4, label: 'Details' },
  { num: 5, label: 'Agreement' },
  { num: 6, label: 'Payment' },
  { num: 7, label: 'Receipt' },
];

const SERVICE_IMAGES: Record<string, string> = {
  'cardiovascular-combo':
    'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=1200&q=80',
  'detox-weight-loss':
    'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=1200&q=80',
  'bone-health':
    'https://images.unsplash.com/photo-1498837167922-ddd27525d352?auto=format&fit=crop&w=1200&q=80',
  'energy-enhancement':
    'https://images.unsplash.com/photo-1582979512210-99b6a53386f9?auto=format&fit=crop&w=1200&q=80',
  'insomnia-support':
    'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=1200&q=80',
  'anxiety-support':
    'https://images.unsplash.com/photo-1514733670139-4d87a1941d55?auto=format&fit=crop&w=1200&q=80',
  'ulcer-healing':
    'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=1200&q=80',
  'alcohol-weaning':
    'https://images.unsplash.com/photo-1621263764928-df1444c5e859?auto=format&fit=crop&w=1200&q=80',
  'iron-deficiency':
    'https://images.unsplash.com/photo-1541344999736-83eca272f6fc?auto=format&fit=crop&w=1200&q=80',
  'prostate-health':
    'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=1200&q=80',
  'enhanced-immunity': '/images/floating/cluster-berries-seeds.png',
};

export const BookingModal: React.FC<BookingModalProps> = ({
  isOpen,
  onClose,
  initialServiceId,
  initialTierId = '30-min-consult',
  variant = 'modal',
}) => {
  const isPage = variant === 'page';
  const shouldReduceMotion = useReducedMotion();
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7>(1);
  const [direction, setDirection] = useState<1 | -1>(1);

  // Ref for searchable country dropdown
  const countryDropdownRef = useRef<HTMLDivElement | null>(null);

  // Form State
  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    initialServiceId || CLINICAL_SERVICES[0]?.id || 'cardiovascular-combo'
  );
  const [selectedTierId, setSelectedTierId] = useState<string>(initialTierId);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [selectedSlotUtc, setSelectedSlotUtc] = useState<string>('');
  const [preferredMethod, setPreferredMethod] = useState<'GOOGLE_MEET' | 'FACETIME_REQUEST'>(
    'GOOGLE_MEET'
  );
  const [patientDetails, setPatientDetails] = useState({
    fullName: '',
    dateOfBirth: '', // raw DD/MM/YYYY
    residentialAddress: '',
    email: '',
    phone: '',
    country: 'Australia',
    countryCode: 'AU',
  });
  const [dobTouched, setDobTouched] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const [isCountryDropdownOpen, setIsCountryDropdownOpen] = useState(false);

  // Backend integration state
  const [publicConfig, setPublicConfig] = useState<PublicConfigResponse | null>(null);
  const [configLoading, setConfigLoading] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);
  const [configRetryNonce, setConfigRetryNonce] = useState(0);
  const [backendConsultationTypes, setBackendConsultationTypes] = useState<ConsultationTypeDTO[]>([]);
  const [availabilitySlots, setAvailabilitySlots] = useState<AvailabilitySlotDTO[]>([]);
  const [loadingAvailability, setLoadingAvailability] = useState(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [holdResponse, setHoldResponse] = useState<CreateHoldResponse | null>(null);
  const [verifiedBookingStatus, setVerifiedBookingStatus] = useState<BookingStatusResponse | null>(
    null
  );
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [isCreatingHold, setIsCreatingHold] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);

  // Agreement & Consent state (Step 5)
  const [acknowledgedIds, setAcknowledgedIds] = useState<number[]>([]);
  const [finalAccepted, setFinalAccepted] = useState(false);
  const [agreementErrorAttempted, setAgreementErrorAttempted] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfDownloadError, setPdfDownloadError] = useState<string | null>(null);

  const [isPaying, setIsPaying] = useState(false);

  // Receipt Printer state
  const [printerStage, setPrinterStage] = useState<ReceiptPrinterStage>('processing');
  const [receiptId, setReceiptId] = useState(
    () => `JJN-${Math.floor(100000 + Math.random() * 900000)}`
  );
  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `jjn-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  // Load live backend config & consultation types when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setConfigLoading(true);
    setConfigError(null);
    Promise.all([publicApi.getConfig(), publicApi.listConsultationTypes()])
      .then(([cfg, types]) => {
        if (!active) return;
        setPublicConfig(cfg);
        setBackendConsultationTypes(types);
        if (types.length > 0 && !types.some((t) => t.id === selectedTierId || t.slug === selectedTierId)) {
          setSelectedTierId(types[0].id);
        }
      })
      .catch(() => {
        if (!active) return;
        // Fail closed: never assume bookings are enabled when config fails
        setPublicConfig(null);
        setConfigError(
          'We could not verify online booking availability right now. Please try again or contact JJ Nutrition directly.'
        );
      })
      .finally(() => {
        if (active) setConfigLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, configRetryNonce]);

  const isBookingAvailable =
    !configLoading && !configError && Boolean(publicConfig?.public_booking_enabled);

  // Synchronize initial selections when modal opens with specific props
  useEffect(() => {
    if (isOpen) {
      if (initialServiceId) setSelectedServiceId(initialServiceId);
      if (initialTierId) setSelectedTierId(initialTierId);
    }
  }, [isOpen, initialServiceId, initialTierId]);

  // Close country dropdown on outside click
  useEffect(() => {
    if (!isCountryDropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (countryDropdownRef.current && !countryDropdownRef.current.contains(e.target as Node)) {
        setIsCountryDropdownOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCountryDropdownOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onEsc);
    };
  }, [isCountryDropdownOpen]);

  // Lock body scroll only when rendered as a modal overlay
  useEffect(() => {
    if (isOpen && !isPage) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [isOpen, isPage]);

  // Handle Escape key to close modal (only when rendered as modal)
  useEffect(() => {
    if (!isOpen || isPage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPaying) {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isPage, isPaying]);

  // Automatically drive ReceiptPrinter stages when entering Step 7
  useEffect(() => {
    if (step === 7) {
      setPrinterStage('processing');
      const timer1 = setTimeout(() => {
        setPrinterStage('printing');
      }, 1100);

      const timer2 = setTimeout(() => {
        setPrinterStage('complete');
      }, 3100);

      return () => {
        clearTimeout(timer1);
        clearTimeout(timer2);
      };
    }
  }, [step]);

  const selectedService = CLINICAL_SERVICES.find((s) => s.id === selectedServiceId) || CLINICAL_SERVICES[0];

  const activeBackendType =
    backendConsultationTypes.find((t) => t.id === selectedTierId || t.slug === selectedTierId) ||
    backendConsultationTypes[0] ||
    null;

  const fallbackTier = CONSULTATION_TIERS.find((t) => t.id === selectedTierId) || CONSULTATION_TIERS[0];
  const selectedTier = activeBackendType
    ? {
        id: activeBackendType.id,
        name: activeBackendType.display_name,
        duration: `${activeBackendType.duration_minutes} Minutes`,
        priceAUD: Math.round(activeBackendType.price_aud_cents / 100),
      }
    : {
        id: fallbackTier.id,
        name: fallbackTier.name,
        duration: fallbackTier.duration,
        priceAUD: fallbackTier.priceAUD,
      };

  const stripePromise = useMemo(() => {
    const pk =
      publicConfig?.stripe_publishable_key ||
      (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined) ||
      '';
    return pk ? loadStripe(pk) : null;
  }, [publicConfig?.stripe_publishable_key]);

  // Fetch dynamic availability when entering Step 3 (only when bookings are enabled)
  useEffect(() => {
    if (!isOpen || step !== 3 || !activeBackendType || !isBookingAvailable) return;
    let active = true;
    setLoadingAvailability(true);
    setAvailabilityError(null);

    const today = new Date();
    const dateFrom = today.toISOString().slice(0, 10);
    const dateTo = new Date(today.getTime() + 14 * 86400000).toISOString().slice(0, 10);

    publicApi
      .getAvailability(activeBackendType.id, dateFrom, dateTo)
      .then((res) => {
        if (!active) return;
        setAvailabilitySlots(res.slots);
        const firstOpen = res.slots.find((s) => s.status !== 'booked');
        const currentStillOpen = res.slots.some(
          (s) => s.start_utc === selectedSlotUtc && s.status !== 'booked'
        );
        if (firstOpen && !currentStillOpen) {
          setSelectedDate(firstOpen.local_date);
          setSelectedTime(firstOpen.local_start_time);
          setSelectedSlotUtc(firstOpen.start_utc);
        } else if (!firstOpen && res.slots.length > 0 && !selectedDate) {
          setSelectedDate(res.slots[0].local_date);
          setSelectedTime('');
          setSelectedSlotUtc('');
        }
      })
      .catch((err) => {
        if (!active) return;
        setAvailabilitySlots([]);
        setAvailabilityError(
          err instanceof ApiRequestError
            ? err.message
            : 'Availability cannot be loaded until practice configuration is complete.'
        );
      })
      .finally(() => {
        if (active) setLoadingAvailability(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, step, activeBackendType?.id, isBookingAvailable]);

  const groupedDates = useMemo(() => {
    const map = new Map<string, AvailabilitySlotDTO[]>();
    for (const s of availabilitySlots) {
      const list = map.get(s.local_date) || [];
      list.push(s);
      map.set(s.local_date, list);
    }
    return map;
  }, [availabilitySlots]);

  const availableDateKeys = useMemo(() => Array.from(groupedDates.keys()), [groupedDates]);
  const slotsForSelectedDate = useMemo(
    () => groupedDates.get(selectedDate) || [],
    [groupedDates, selectedDate]
  );

  const [selectedTimePeriod, setSelectedTimePeriod] = useState<'morning' | 'afternoon' | 'evening'>('morning');

  const getTimePeriod = (localStartTime: string): 'morning' | 'afternoon' | 'evening' => {
    const hour = Number(localStartTime.split(':')[0] || 0);
    if (hour < 12) return 'morning';
    if (hour < 17) return 'afternoon';
    return 'evening';
  };

  const availableTimePeriods = useMemo(() => {
    const morning: AvailabilitySlotDTO[] = [];
    const afternoon: AvailabilitySlotDTO[] = [];
    const evening: AvailabilitySlotDTO[] = [];

    for (const slot of slotsForSelectedDate) {
      const period = getTimePeriod(slot.local_start_time);
      if (period === 'morning') morning.push(slot);
      else if (period === 'afternoon') afternoon.push(slot);
      else evening.push(slot);
    }

    return [
      { id: 'morning' as const, label: 'Morning', slots: morning },
      { id: 'afternoon' as const, label: 'Afternoon', slots: afternoon },
      { id: 'evening' as const, label: 'Evening', slots: evening },
    ].filter((g) => g.slots.length > 0);
  }, [slotsForSelectedDate]);

  useEffect(() => {
    if (availableTimePeriods.length === 0) return;
    const selectedSlot = slotsForSelectedDate.find((s) => s.start_utc === selectedSlotUtc);
    if (selectedSlot) {
      const p = getTimePeriod(selectedSlot.local_start_time);
      if (availableTimePeriods.some((g) => g.id === p)) {
        setSelectedTimePeriod(p);
        return;
      }
    }
    setSelectedTimePeriod((prev) =>
      availableTimePeriods.some((g) => g.id === prev) ? prev : availableTimePeriods[0].id
    );
    // Only auto-select period when the date or its available slots change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, availableTimePeriods]);

  const activeTimePeriodGroup =
    availableTimePeriods.find((g) => g.id === selectedTimePeriod) || availableTimePeriods[0] || null;

  const acceptedDateLabel = new Date().toLocaleDateString('en-AU', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const activeAgreementSections = useMemo(() => {
    const baseSections =
      publicConfig?.active_agreement?.sections && publicConfig.active_agreement.sections.length > 0
        ? publicConfig.active_agreement.sections
        : buildAgreementSections({
            receiptId: holdResponse?.booking_reference || receiptId,
            serviceTitle: selectedService.title,
            tierName: selectedTier.name,
            duration: selectedTier.duration,
            priceAUD: selectedTier.priceAUD,
            selectedDate: selectedDate || 'Pending',
            selectedTime: selectedTime || 'Pending',
            consultFormat: preferredMethod === 'GOOGLE_MEET' ? 'video' : 'phone',
            clientName: patientDetails.fullName,
            clientEmail: patientDetails.email,
            clientPhone: patientDetails.phone,
            clientCountry: patientDetails.country,
            typedLegalName: patientDetails.fullName.trim(),
            electronicSignature: 'Accepted electronically via consent checkbox',
            acceptedDateLabel,
          });

    const nameVal = patientDetails.fullName.trim() || 'Client';
    const emailVal = patientDetails.email.trim() || 'Pending';
    const phoneVal = patientDetails.phone.trim() || 'Pending';
    const countryVal = patientDetails.country || 'Australia';

    return baseSections.map((sec) => ({
      ...sec,
      paragraphs: sec.paragraphs.map((p) =>
        p
          .replace(/\[Typed Legal Name\]/g, nameVal)
          .replace(/\[Client Email\]/g, emailVal)
          .replace(/\[Client Phone\]/g, phoneVal)
          .replace(/Region: Australia/g, `Region: ${countryVal}`)
          .replace(/\[Electronic Signature\]/g, 'Accepted electronically via consent checkbox')
          .replace(/\[Acceptance Date\]/g, acceptedDateLabel)
      ),
    }));
  }, [
    publicConfig?.active_agreement?.sections,
    holdResponse?.booking_reference,
    receiptId,
    selectedService.title,
    selectedTier.name,
    selectedTier.duration,
    selectedTier.priceAUD,
    selectedDate,
    selectedTime,
    preferredMethod,
    patientDetails.fullName,
    patientDetails.email,
    patientDetails.phone,
    patientDetails.country,
    acceptedDateLabel,
  ]);

  const activeStatements =
    publicConfig?.active_agreement?.acknowledgement_statements &&
    publicConfig.active_agreement.acknowledgement_statements.length > 0
      ? publicConfig.active_agreement.acknowledgement_statements
      : AGREEMENT_ACKNOWLEDGEMENT_STATEMENTS;
  const activeAgreementVersion = publicConfig?.active_agreement?.version || AGREEMENT_VERSION;
  const activeAgreementTitle = publicConfig?.active_agreement?.title || AGREEMENT_TITLE;

  const handleNext = async () => {
    setBookingError(null);
    if (step === 5) {
      if (!isStep5Valid) {
        setAgreementErrorAttempted(true);
        return;
      }
      if (!publicConfig?.public_booking_enabled || !activeBackendType || !selectedSlotUtc || !publicConfig.active_agreement) {
        setBookingError(
          publicConfig?.booking_disabled_reason ||
            'Online booking is not yet enabled. Please contact Practitioner Selvi directly.'
        );
        return;
      }
      const dobCheck = parseDobValidation(patientDetails.dateOfBirth);
      if (!dobCheck.valid || !dobCheck.iso) {
        setDobTouched(true);
        setBookingError(dobCheck.error || 'Please enter a valid date of birth.');
        setDirection(-1);
        setStep(4);
        return;
      }
      setIsCreatingHold(true);
      try {
        const hold = await publicApi.createHold({
          consultation_type_id: activeBackendType.id,
          start_utc: selectedSlotUtc,
          clinical_focus_slug: selectedService.id,
          clinical_focus_title: selectedService.title,
          preferred_method: preferredMethod,
          client: {
            full_legal_name: patientDetails.fullName.trim(),
            date_of_birth: dobCheck.iso,
            residential_address: patientDetails.residentialAddress.trim(),
            email: patientDetails.email.trim(),
            phone: patientDetails.phone.trim(),
            country: patientDetails.country,
            country_code: patientDetails.countryCode,
          },
          agreement: {
            agreement_version_id: publicConfig.active_agreement.id,
            typed_legal_name: patientDetails.fullName.trim(),
            final_accepted: true,
            acknowledged_statement_ids: acknowledgedIds,
          },
          idempotency_key: idempotencyKey,
        });
        setHoldResponse(hold);
        setReceiptId(hold.booking_reference);
        setDirection(1);
        setStep(6);
      } catch (err) {
        setBookingError(
          err instanceof ApiRequestError
            ? err.message
            : 'Unable to reserve this time slot. Please try another time.'
        );
      } finally {
        setIsCreatingHold(false);
      }
      return;
    }

    if (step < 7) {
      setDirection(1);
      setStep((prev) => (prev + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7);
    }
  };

  const handleBack = () => {
    if (step > 1 && !isPaying && !isVerifyingPayment) {
      setBookingError(null);
      setDirection(-1);
      setStep((prev) => (prev - 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7);
    }
  };

  const handlePaymentSubmitted = async () => {
    if (!holdResponse) return;
    setIsVerifyingPayment(true);
    setBookingError(null);

    // Poll backend until Stripe webhook confirms payment (never trust client redirect alone)
    for (let attempt = 0; attempt < 20; attempt++) {
      try {
        const statusRes = await publicApi.getBookingStatus(
          holdResponse.booking_reference,
          holdResponse.status_token
        );
        if (
          statusRes.payment_status === 'SUCCEEDED' &&
          statusRes.booking_status === 'CONFIRMED'
        ) {
          setVerifiedBookingStatus(statusRes);
          const record: SignedAgreementRecord = {
            agreementVersion: activeAgreementVersion,
            agreementTitle: activeAgreementTitle,
            receiptId: holdResponse.booking_reference,
            acceptedAtIso: new Date().toISOString(),
            legalName: patientDetails.fullName.trim(),
            electronicSignature: 'Accepted electronically via consent checkbox',
            signatureConfirmed: finalAccepted,
            acknowledgedStatementIds: [...acknowledgedIds].sort((a, b) => a - b),
            bookingDetails: {
              serviceTitle: selectedService.title,
              tierName: selectedTier.name,
              duration: selectedTier.duration,
              agreedFeeAUD: selectedTier.priceAUD,
              selectedDate,
              selectedTime,
              consultFormat: preferredMethod === 'GOOGLE_MEET' ? 'video' : 'phone',
              clientEmail: patientDetails.email,
            },
            sectionsSnapshot: activeAgreementSections,
          };
          saveSignedAgreementRecord(record);
          setIsVerifyingPayment(false);
          setDirection(1);
          setStep(7);
          return;
        }
        if (statusRes.booking_status === 'EXPIRED' || statusRes.booking_status === 'CANCELLED') {
          setIsVerifyingPayment(false);
          setBookingError('Payment was not confirmed or the 10-minute hold expired.');
          return;
        }
      } catch {
        // continue polling
      }
      await new Promise((r) => setTimeout(r, 1500));
    }

    setIsVerifyingPayment(false);
    setBookingError(
      'Payment is still being verified by the server. Please check your email shortly for confirmation.'
    );
  };

  const handleClose = () => {
    onClose();
    setTimeout(() => {
      setStep(1);
      setPrinterStage('processing');
      setIsPaying(false);
      setIsVerifyingPayment(false);
      setHoldResponse(null);
      setVerifiedBookingStatus(null);
      setBookingError(null);
      setAcknowledgedIds([]);
      setFinalAccepted(false);
      setDobTouched(false);
      setCountrySearch('');
      setIsCountryDropdownOpen(false);
      setAgreementErrorAttempted(false);
      setDownloadingPdf(false);
      setPdfDownloadError(null);
    }, 300);
  };

  // Step 4 (Details) validation check
  const dobValidation = useMemo(
    () => parseDobValidation(patientDetails.dateOfBirth),
    [patientDetails.dateOfBirth]
  );

  const isStep4Valid =
    patientDetails.fullName.trim().length > 1 &&
    dobValidation.valid &&
    patientDetails.residentialAddress.trim().length >= 5 &&
    patientDetails.email.trim().includes('@') &&
    patientDetails.phone.trim().length > 5 &&
    Boolean(patientDetails.country && patientDetails.countryCode);

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
    );
  }, [countrySearch]);

  // Step 5 (Mandatory Disclosure & Consent Agreement) validation check
  const isStep5Valid =
    acknowledgedIds.length === activeStatements.length &&
    patientDetails.fullName.trim().length > 1 &&
    finalAccepted;

  const toggleAcknowledgement = (id: number) => {
    setAcknowledgedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAcknowledgeAll = () => {
    if (acknowledgedIds.length === activeStatements.length) {
      setAcknowledgedIds([]);
    } else {
      setAcknowledgedIds(activeStatements.map((s) => s.id));
    }
  };

  // Directional step transition variants
  const stepVariants = {
    enter: (dir: number) => ({
      x: dir > 0 ? 18 : -18,
      opacity: 0,
    }),
    center: {
      x: 0,
      opacity: 1,
      transition: {
        duration: 0.28,
        ease: [0.16, 1, 0.3, 1] as [number, number, number, number],
      },
    },
    exit: (dir: number) => ({
      x: dir > 0 ? -18 : 18,
      opacity: 0,
      transition: {
        duration: 0.2,
        ease: [0.16, 1, 0.3, 1] as [number, number, number, number],
      },
    }),
  };

  if (!isOpen) return null;

  const contentInner = (
    <>
          {/* ============================================================== */}
          {/* 1. CLEAN COMPACT HEADER (Fixed ~64-72px)                      */}
          {/* ============================================================== */}
          <div className="h-16 sm:h-[72px] px-4 sm:px-6 md:px-8 flex items-center justify-between border-b border-[#CDE0F3] bg-white flex-shrink-0 z-20">
            <div className={`w-full ${isPage ? 'max-w-4xl mx-auto' : ''} flex items-center justify-between`}>
              {/* Left: JJ Nutrition Brand Lockup */}
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 mr-3">
                <img
                  src={IMAGES.brandLogo}
                  alt="JJ Nutrition Logo"
                  className="h-[30px] sm:h-[34px] md:h-[36px] w-[30px] sm:w-[34px] md:w-[36px] object-contain flex-shrink-0"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
                <span className="font-montserrat text-[15.5px] sm:text-[17px] font-medium text-[#111827] whitespace-nowrap truncate">
                  JJ Nutrition
                </span>
              </div>

              {/* Right: Clean Close / Back to Website Control */}
              <button
                type="button"
                disabled={isPaying || isVerifyingPayment}
                onClick={handleClose}
                className="inline-flex items-center gap-1.5 h-9 sm:h-10 px-3 sm:px-4 rounded-full bg-[#F4F8FC] hover:bg-[#E6EEF8] text-[#555555] hover:text-[#111827] font-montserrat text-xs font-medium transition-colors cursor-pointer border border-[#CDE0F3] flex-shrink-0 ml-auto focus:outline-none focus:ring-2 focus:ring-accent/40 disabled:opacity-40"
                aria-label="Back to website"
              >
                <span className="hidden sm:inline">Back to site</span>
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>
          </div>

          {/* ============================================================== */}
          {/* 2. REFINED 7-STEP PROGRESS INDICATOR                           */}
          {/* ============================================================== */}
          {/* Desktop & iPad Horizontal Stepper */}
          <div className="hidden sm:flex items-center justify-center px-6 sm:px-8 py-2.5 sm:py-3 bg-[#F4F8FC]/70 border-b border-[#CDE0F3] flex-shrink-0">
            <div className={`w-full ${isPage ? 'max-w-4xl mx-auto' : ''} flex items-center justify-between`}>
            {STEPS.map((s, idx) => {
              const isCompleted = step > s.num;
              const isCurrent = step === s.num;

              return (
                <React.Fragment key={s.num}>
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-montserrat transition-all duration-300 ${
                        isCompleted
                          ? 'bg-accent/15 text-accent font-semibold border border-accent/30'
                          : isCurrent
                          ? 'bg-accent text-white font-semibold shadow-xs'
                          : 'bg-white text-[#555555] border border-[#CDE0F3]'
                      }`}
                    >
                      {isCompleted ? <Check className="w-3.5 h-3.5" strokeWidth={2.2} /> : s.num}
                    </span>
                    <span
                      className={`font-montserrat text-xs transition-colors duration-200 ${
                        isCurrent
                          ? 'font-medium text-[#111827]'
                          : isCompleted
                          ? 'font-normal text-[#111827]'
                          : 'font-normal text-[#555555]'
                      }`}
                    >
                      {s.label}
                    </span>
                  </div>
                  {idx < STEPS.length - 1 && (
                    <div
                      className={`flex-1 h-px mx-2 lg:mx-3 transition-colors duration-300 ${
                        step > s.num ? 'bg-accent/40' : 'bg-[#CDE0F3]'
                      }`}
                    />
                  )}
                </React.Fragment>
              );
            })}
            </div>
          </div>

          {/* Mobile Stepper & Progress Bar */}
          <div className="flex sm:hidden flex-col bg-[#F4F8FC]/70 border-b border-[#CDE0F3] flex-shrink-0">
            <div className="flex items-center justify-between px-4 py-2">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-accent text-white flex items-center justify-center text-xs font-semibold">
                  {step}
                </span>
                <span className="font-montserrat text-sm font-medium text-[#111827]">
                  {STEPS[step - 1].label}
                </span>
              </div>
              <span className="font-montserrat text-xs text-[#555555]">
                Step {step} of 7
              </span>
            </div>
            {/* Smooth progress track */}
            <div className="w-full h-0.5 bg-[#CDE0F3]">
              <motion.div
                className="h-full bg-accent"
                initial={false}
                animate={{ width: `${(step / 7) * 100}%` }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>
          </div>

          {/* ============================================================== */}
          {/* 3. SCROLLABLE STEP CONTENT WITH DIRECTIONAL FRAMER MOTION      */}
          {/* ============================================================== */}
          <div className={`flex-1 min-h-0 ${isPage && (step === 5 || step === 6) ? '' : 'overflow-y-auto overscroll-contain'} p-4 sm:p-6 lg:p-8 relative`}>
            <div className={isPage ? 'w-full max-w-4xl mx-auto' : ''}>
            {configLoading ? (
              <div className="py-16 sm:py-24 flex flex-col items-center justify-center text-center gap-3">
                <Loader2 className="w-7 h-7 text-accent animate-spin" />
                <p className="font-montserrat text-sm text-[#555555]">
                  Checking online booking availability...
                </p>
              </div>
            ) : !isBookingAvailable ? (
              <div className="py-10 sm:py-16 max-w-2xl mx-auto">
                <div className="rounded-2xl border border-[#CDE0F3] bg-white p-6 sm:p-8 shadow-sm text-center">
                  <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center">
                    <AlertCircle className="w-6 h-6 text-amber-600" />
                  </div>
                  <h3 className="font-heading font-medium text-xl sm:text-2xl text-[#111827] mb-2">
                    {configError
                      ? 'Booking Availability Unavailable'
                      : 'Online Bookings Are Currently Paused'}
                  </h3>
                  <p className="font-montserrat text-sm text-[#555555] leading-relaxed mb-6">
                    {configError ||
                      publicConfig?.booking_disabled_reason ||
                      'Online consultation booking is currently paused by the practitioner. Please contact JJ Nutrition directly to enquire about appointments.'}
                  </p>
                  <div className="flex flex-col sm:flex-row sm:flex-wrap items-center justify-center gap-3">
                    <a
                      href={`mailto:${publicConfig?.business_email || 'info@jjnutrition.com.au'}`}
                      className="w-full sm:w-auto whitespace-nowrap inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-accent text-white text-sm font-montserrat font-medium hover:bg-accent-strong transition-colors"
                    >
                      <Mail className="w-4 h-4 flex-shrink-0" />
                      <span>Contact JJ Nutrition</span>
                    </a>
                    {configError && (
                      <button
                        type="button"
                        onClick={() => setConfigRetryNonce((n) => n + 1)}
                        className="w-full sm:w-auto whitespace-nowrap inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full border border-[#CDE0F3] text-sm font-montserrat font-medium text-[#111827] hover:bg-[#F4F8FC] transition-colors cursor-pointer"
                      >
                        Try Again
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleClose}
                      className="w-full sm:w-auto whitespace-nowrap inline-flex items-center justify-center px-6 py-2.5 rounded-full border border-[#CDE0F3] text-sm font-montserrat font-medium text-[#555555] hover:text-[#111827] hover:bg-[#F4F8FC] transition-colors cursor-pointer"
                    >
                      Back to Website
                    </button>
                  </div>
                </div>
              </div>
            ) : (
            <AnimatePresence mode="wait" custom={direction}>
              <motion.div
                key={step}
                custom={direction}
                variants={shouldReduceMotion ? undefined : stepVariants}
                initial={shouldReduceMotion ? undefined : 'enter'}
                animate={shouldReduceMotion ? undefined : 'center'}
                exit={shouldReduceMotion ? undefined : 'exit'}
                className="space-y-6"
              >
                {/* -------------------------------------------------------- */}
                {/* STEP 1: SERVICE (10 Clinical Protocols)                  */}
                {/* -------------------------------------------------------- */}
                {step === 1 && (
                  <div>
                    {/* Section Heading */}
                    <div className="mb-5 sm:mb-6">
                      <h3
                        id="modal-booking-title"
                        className="font-heading font-medium text-xl sm:text-2xl text-[#111827] leading-tight"
                      >
                        Choose Your Clinical Focus
                      </h3>
                    </div>

                    {/* 10 Clinical Protocol Pill Cards — Right-to-Left Fading Service Images */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {CLINICAL_SERVICES.map((service) => {
                        const isSelected = selectedServiceId === service.id;
                        const imageUrl = SERVICE_IMAGES[service.id] || service.image;

                        return (
                          <button
                            key={service.id}
                            type="button"
                            onClick={() => setSelectedServiceId(service.id)}
                            className={`group relative overflow-hidden min-h-[72px] pl-6 pr-5 py-3.5 rounded-full border text-left transition-all duration-200 cursor-pointer flex items-center justify-between gap-3 ${
                              isSelected
                                ? 'border-accent bg-[#EBF2FA] shadow-2xs ring-1 ring-accent'
                                : 'border-[#CDE0F3] bg-white hover:border-accent/50 hover:bg-[#F4F8FC]'
                            }`}
                          >
                            {/* Right-side service image fading smoothly right-to-left */}
                            {imageUrl && (
                              <>
                                <img
                                  src={imageUrl}
                                  alt=""
                                  aria-hidden="true"
                                  loading="lazy"
                                  decoding="async"
                                  className="pointer-events-none select-none absolute right-0 top-0 h-full w-[58%] object-cover object-center transition-transform duration-300 group-hover:scale-105"
                                  style={{
                                    maskImage:
                                      'linear-gradient(to left, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.45) 55%, transparent 100%)',
                                    WebkitMaskImage:
                                      'linear-gradient(to left, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.45) 55%, transparent 100%)',
                                  }}
                                />
                                <span
                                  aria-hidden="true"
                                  className={`pointer-events-none absolute inset-0 bg-gradient-to-r ${
                                    isSelected
                                      ? 'from-[#EBF2FA] via-[#EBF2FA]/85 to-transparent'
                                      : 'from-white via-white/85 to-transparent group-hover:from-[#F4F8FC] group-hover:via-[#F4F8FC]/85'
                                  }`}
                                />
                              </>
                            )}

                            <h4 className="relative z-10 font-montserrat text-sm sm:text-[15px] font-medium text-[#111827] leading-snug pr-2">
                              {service.title}
                            </h4>

                            <div
                              className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 transition-all shadow-xs ${
                                isSelected
                                  ? 'bg-accent text-white scale-100 ring-2 ring-white/80'
                                  : 'bg-white/90 border border-[#CDE0F3] opacity-0 group-hover:opacity-100 scale-90'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* -------------------------------------------------------- */}
                {/* STEP 2: PACKAGE (3 Consultation Packages / Tiers)        */}
                {/* -------------------------------------------------------- */}
                {step === 2 && (
                  <div>
                    {/* Section Heading */}
                    <div className="mb-5 sm:mb-6">
                      <h3 className="font-heading font-medium text-xl sm:text-2xl text-[#111827] leading-tight mb-1.5">
                        Select Consultation Package
                      </h3>
                      <p className="font-montserrat text-sm text-[#555555] font-normal leading-relaxed">
                        Choose the consultation tier that matches your clinical needs. All packages feature direct 1-on-1 access with Practitioner Selvi.
                      </p>
                    </div>

                    {/* Booking Paused Notice if practice setup incomplete */}
                    {publicConfig && !publicConfig.public_booking_enabled && (
                      <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-amber-900">
                        <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                        <p className="font-montserrat text-xs leading-relaxed">
                          {publicConfig.booking_disabled_reason ||
                            'Online booking is temporarily paused while practice configuration is being finalised.'}
                        </p>
                      </div>
                    )}

                    {/* Consultation Tier Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {(backendConsultationTypes.length > 0
                        ? backendConsultationTypes.map((bt) => ({
                            id: bt.id,
                            slug: bt.slug,
                            name: bt.display_name,
                            category: bt.category,
                            duration: `${bt.duration_minutes} Minutes`,
                            priceAUD: Math.round(bt.price_aud_cents / 100),
                            subtitle: bt.description || '1-on-1 clinical telehealth consultation with Practitioner Selvi.',
                            features: [
                              `${bt.duration_minutes}-minute private clinical consultation`,
                              'Personalised food-as-medicine strategy',
                              'Post-booking confidential health intake review',
                            ],
                            isPopular: bt.slug === 'initial-60',
                            badge: bt.slug === 'initial-60' ? 'Comprehensive' : undefined,
                          }))
                        : CONSULTATION_TIERS
                      ).map((tier) => {
                        const isSelected =
                          selectedTierId === tier.id ||
                          ('slug' in tier && selectedTierId === tier.slug) ||
                          selectedTier.id === tier.id;
                        const isPopular = Boolean(tier.isPopular);

                        return (
                          <button
                            key={tier.id}
                            type="button"
                            onClick={() => setSelectedTierId(tier.id)}
                            className={`group rounded-2xl p-5 sm:p-6 border text-left transition-all duration-200 cursor-pointer flex flex-col justify-between relative ${
                              isSelected
                                ? 'border-accent bg-[#EBF2FA] shadow-md ring-2 ring-accent'
                                : 'border-[#CDE0F3] bg-white hover:border-accent/50 hover:bg-[#F4F8FC]/60 shadow-xs'
                            }`}
                          >
                            {/* Badge Pill */}
                            {isPopular && tier.badge && (
                              <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-accent text-white text-[10px] font-montserrat font-semibold tracking-wider uppercase px-3 py-0.5 rounded-full shadow-xs whitespace-nowrap">
                                {tier.badge}
                              </div>
                            )}

                            <div>
                              {/* Header: Duration & Selection Check */}
                              <div className="flex items-center justify-between mb-2.5">
                                <span className="inline-flex items-center gap-1.5 font-montserrat text-xs sm:text-sm font-medium text-[#555555]">
                                  <Clock className="w-4 h-4 text-accent" />
                                  {tier.duration}
                                </span>
                                <div
                                  className={`w-6 h-6 rounded-full flex items-center justify-center transition-all ${
                                    isSelected
                                      ? 'bg-accent text-white scale-100'
                                      : 'border border-[#CDE0F3] opacity-0 group-hover:opacity-100'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                                </div>
                              </div>

                              {/* Title */}
                              <h4 className="font-heading font-medium text-xl sm:text-2xl text-[#111827] mb-1.5">
                                {tier.name}
                              </h4>

                              {/* Subtitle */}
                              <p className="font-montserrat text-sm text-[#555555] leading-relaxed mb-4">
                                {tier.subtitle}
                              </p>

                              {/* Price */}
                              <div className="mb-4 pb-4 border-b border-[#CDE0F3]/80 flex items-baseline gap-2">
                                <span className="font-montserrat text-3xl font-bold text-[#044AA3]">
                                  AUD ${tier.priceAUD}
                                </span>
                                <span className="font-montserrat text-xs sm:text-sm text-[#555555]">
                                  flat fee
                                </span>
                              </div>

                              {/* Full Inclusions Bullet List */}
                              <div className="space-y-2 mb-2">
                                <span className="block font-montserrat text-xs font-semibold uppercase tracking-wider text-[#111827]">
                                  Package Inclusions:
                                </span>
                                <ul className="space-y-2">
                                  {tier.features.map((feature, fIdx) => (
                                    <li
                                      key={fIdx}
                                      className="flex items-start gap-2 text-xs sm:text-sm font-montserrat text-[#555555] leading-snug"
                                    >
                                      <Check
                                        className="w-4 h-4 text-accent flex-shrink-0 mt-0.5"
                                        strokeWidth={2.2}
                                      />
                                      <span>{feature}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </div>

                            <div className="pt-3 mt-3 border-t border-[#CDE0F3]/80 text-center">
                              <span
                                className={`font-montserrat text-xs font-medium inline-block py-1 px-3 rounded-full transition-colors ${
                                  isSelected
                                    ? 'bg-accent text-white'
                                    : 'bg-[#F4F8FC] text-[#555555] group-hover:text-accent'
                                }`}
                              >
                                {isSelected ? 'Selected Package' : 'Click to Select'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* -------------------------------------------------------- */}
                {/* STEP 3: SCHEDULE (Date, Time Slot, and Telehealth Format) */}
                {/* -------------------------------------------------------- */}
                {step === 3 && (
                  <div>
                    {/* Section Heading */}
                    <div className="mb-5 sm:mb-6">
                      <h3 className="font-heading font-medium text-xl sm:text-2xl text-[#111827] leading-tight">
                        Choose Your Consultation Time
                      </h3>
                    </div>

                    {/* Date Selector */}
                    <div className="mb-6">
                      <span className="font-montserrat text-xs font-semibold uppercase tracking-wider text-[#111827] mb-3 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-accent" />
                        Available Dates
                      </span>
                      {loadingAvailability ? (
                        <div className="p-6 rounded-3xl border border-[#CDE0F3] bg-white flex items-center justify-center gap-2 text-sm font-montserrat text-[#555555]">
                          <Loader2 className="w-4 h-4 animate-spin text-accent" />
                          <span>Loading available dates...</span>
                        </div>
                      ) : availabilityError ? (
                        <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50 flex items-start gap-2.5 text-xs font-montserrat text-amber-900">
                          <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                          <span>{availabilityError}</span>
                        </div>
                      ) : availableDateKeys.length === 0 ? (
                        <div className="p-5 rounded-3xl border border-[#CDE0F3] bg-white text-center text-xs sm:text-sm font-montserrat text-[#555555]">
                          No available consultation dates in the next 14 days.
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2.5">
                          {availableDateKeys.slice(0, 10).map((dateKey) => {
                            const isSelected = selectedDate === dateKey;
                            const parsed = new Date(`${dateKey}T00:00:00`);
                            const weekday = parsed.toLocaleDateString('en-AU', { weekday: 'short' });
                            const dayMonth = parsed.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });

                            return (
                              <motion.button
                                key={dateKey}
                                type="button"
                                whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
                                onClick={() => {
                                  setSelectedDate(dateKey);
                                  const firstSlot = groupedDates.get(dateKey)?.[0];
                                  if (firstSlot) {
                                    setSelectedTime(firstSlot.local_start_time);
                                    setSelectedSlotUtc(firstSlot.start_utc);
                                  }
                                }}
                                className={`min-w-[92px] px-4 py-2.5 rounded-full border text-center transition-all duration-200 cursor-pointer flex flex-col items-center justify-center ${
                                  isSelected
                                    ? 'border-accent bg-accent text-white shadow-[0_4px_12px_rgba(4,74,163,0.22)]'
                                    : 'border-[#CDE0F3] bg-white text-[#111827] hover:border-accent/60 hover:bg-[#F4F8FC]'
                                }`}
                              >
                                <span
                                  className={`block font-montserrat text-[11px] font-normal leading-tight ${
                                    isSelected ? 'text-white/85' : 'text-[#555555]'
                                  }`}
                                >
                                  {weekday}
                                </span>
                                <span className="block font-montserrat text-xs sm:text-sm font-semibold tabular-nums leading-tight mt-0.5">
                                  {dayMonth}
                                </span>
                              </motion.button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Time Slot Selection (Grouped by Morning / Afternoon / Evening) */}
                    <div className="mb-6">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <span className="font-montserrat text-xs font-semibold uppercase tracking-wider text-[#111827] flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-accent" />
                          Available Times ({publicConfig?.practice_timezone || 'Practice Time'})
                        </span>
                        {selectedTime && (
                          <span className="font-montserrat text-xs font-semibold text-accent bg-[#EBF2FA] border border-[#CDE0F3] px-3 py-1 rounded-full tabular-nums">
                            {selectedTime}
                          </span>
                        )}
                      </div>

                      {slotsForSelectedDate.length > 0 && activeTimePeriodGroup ? (
                        <div className="space-y-4">
                          {/* Pill Time-of-Day Segmented Control (only non-empty periods) */}
                          <div
                            role="tablist"
                            aria-label="Time of day"
                            className="flex flex-nowrap w-full sm:w-auto sm:inline-flex items-center justify-between sm:justify-start gap-1 sm:gap-1.5 p-1 rounded-full bg-[#F4F8FC] border border-[#CDE0F3]"
                          >
                            {availableTimePeriods.map((group) => {
                              const isActive = activeTimePeriodGroup.id === group.id;
                              return (
                                <button
                                  key={group.id}
                                  type="button"
                                  role="tab"
                                  aria-selected={isActive}
                                  onClick={() => setSelectedTimePeriod(group.id)}
                                  className={`relative flex-1 sm:flex-initial justify-center px-2 sm:px-4 py-1.5 rounded-full font-montserrat text-[11px] sm:text-sm font-medium transition-colors cursor-pointer flex items-center gap-1 sm:gap-1.5 whitespace-nowrap ${
                                    isActive
                                      ? 'text-white'
                                      : 'text-[#334155] hover:text-[#044AA3]'
                                  }`}
                                >
                                  {isActive && (
                                    <motion.span
                                      layoutId={shouldReduceMotion ? undefined : 'activePeriodPill'}
                                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                      className="absolute inset-0 rounded-full bg-accent shadow-xs"
                                    />
                                  )}
                                  <span className="relative z-10">{group.label}</span>
                                  <span
                                    className={`relative z-10 text-[10px] sm:text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full leading-none ${
                                      isActive
                                        ? 'bg-white/20 text-white'
                                        : 'bg-white text-[#555555] border border-[#CDE0F3]/80'
                                    }`}
                                  >
                                    {group.slots.filter((s) => s.status !== 'booked').length}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          {/* Fully-booked notice when zero open slots remain for selected date */}
                          {slotsForSelectedDate.every((s) => s.status === 'booked') && (
                            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-montserrat text-slate-600">
                              This date is fully booked. Please select another available date above.
                            </div>
                          )}

                          {/* Available & Booked 15-min Slots for Selected Period */}
                          <AnimatePresence mode="wait">
                            <motion.div
                              key={`${selectedDate}-${activeTimePeriodGroup.id}`}
                              role="tabpanel"
                              aria-label={`${activeTimePeriodGroup.label} consultation times`}
                              initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
                              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                              className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5"
                            >
                              {activeTimePeriodGroup.slots.map((slot) => {
                                const isBooked = slot.status === 'booked';
                                const isSelected = !isBooked && selectedSlotUtc === slot.start_utc;

                                if (isBooked) {
                                  return (
                                    <button
                                      key={slot.start_utc}
                                      type="button"
                                      disabled
                                      aria-label={`${slot.local_start_time} Booked`}
                                      className="py-2 px-2 rounded-full border border-slate-200 bg-slate-100/90 text-center font-montserrat text-slate-400 cursor-not-allowed flex flex-col items-center justify-center leading-tight"
                                    >
                                      <span className="text-xs font-medium tabular-nums line-through">
                                        {slot.local_start_time}
                                      </span>
                                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                        Booked
                                      </span>
                                    </button>
                                  );
                                }

                                return (
                                  <motion.button
                                    key={slot.start_utc}
                                    type="button"
                                    aria-pressed={isSelected}
                                    whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
                                    onClick={() => {
                                      setSelectedTime(slot.local_start_time);
                                      setSelectedSlotUtc(slot.start_utc);
                                    }}
                                    className={`py-2.5 px-3 rounded-full border text-center font-montserrat text-sm font-medium tabular-nums transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                                      isSelected
                                        ? 'border-accent bg-accent text-white font-semibold shadow-[0_3px_10px_rgba(4,74,163,0.22)]'
                                        : 'border-[#CDE0F3] bg-white text-[#111827] hover:border-accent/60 hover:bg-[#F4F8FC]'
                                    }`}
                                  >
                                    <span>{slot.local_start_time}</span>
                                    {isSelected && <Check className="w-3.5 h-3.5 text-white flex-shrink-0" strokeWidth={2.5} />}
                                  </motion.button>
                                );
                              })}
                            </motion.div>
                          </AnimatePresence>
                        </div>
                      ) : (
                        <p className="font-montserrat text-xs text-[#555555]">
                          Select an available date above to view open times.
                        </p>
                      )}
                    </div>

                    {/* Telehealth Format */}
                    <div>
                      <span className="font-montserrat text-xs font-semibold uppercase tracking-wider text-[#111827] mb-3 flex items-center gap-1.5">
                        <Video className="w-3.5 h-3.5 text-accent" />
                        Consultation Method
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <motion.button
                          type="button"
                          whileTap={shouldReduceMotion ? undefined : { scale: 0.985 }}
                          onClick={() => setPreferredMethod('GOOGLE_MEET')}
                          className={`px-5 py-3.5 rounded-full border text-left flex items-center gap-3.5 transition-all duration-200 cursor-pointer ${
                            preferredMethod === 'GOOGLE_MEET'
                              ? 'border-accent bg-[#EBF2FA] shadow-2xs ring-1 ring-accent'
                              : 'border-[#CDE0F3] bg-white hover:border-accent/50 hover:bg-[#F4F8FC]/60'
                          }`}
                        >
                          <div className="w-9 h-9 rounded-full bg-white border border-[#CDE0F3]/80 flex items-center justify-center flex-shrink-0 p-1.5">
                            <GoogleMeetLogo className="w-5 h-5" />
                          </div>
                          <span className="font-montserrat text-sm font-medium text-[#111827] flex-1">
                            Google Meet Video Call
                          </span>
                          <div
                            className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 transition-all ${
                              preferredMethod === 'GOOGLE_MEET'
                                ? 'bg-accent text-white scale-100'
                                : 'border border-[#CDE0F3] scale-90 opacity-0'
                            }`}
                          >
                            <Check className="w-3 h-3" strokeWidth={2.5} />
                          </div>
                        </motion.button>

                        <motion.button
                          type="button"
                          whileTap={shouldReduceMotion ? undefined : { scale: 0.985 }}
                          onClick={() => setPreferredMethod('FACETIME_REQUEST')}
                          className={`px-5 py-3.5 rounded-full border text-left flex items-center gap-3.5 transition-all duration-200 cursor-pointer ${
                            preferredMethod === 'FACETIME_REQUEST'
                              ? 'border-accent bg-[#EBF2FA] shadow-2xs ring-1 ring-accent'
                              : 'border-[#CDE0F3] bg-white hover:border-accent/50 hover:bg-[#F4F8FC]/60'
                          }`}
                        >
                          <div className="w-9 h-9 rounded-full bg-white border border-[#CDE0F3]/80 flex items-center justify-center flex-shrink-0 p-1.5">
                            <FaceTimeLogo className="w-5 h-5" />
                          </div>
                          <span className="font-montserrat text-sm font-medium text-[#111827] flex-1">
                            FaceTime (iPhone / Apple Users)
                          </span>
                          <div
                            className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 transition-all ${
                              preferredMethod === 'FACETIME_REQUEST'
                                ? 'bg-accent text-white scale-100'
                                : 'border border-[#CDE0F3] scale-90 opacity-0'
                            }`}
                          >
                            <Check className="w-3 h-3" strokeWidth={2.5} />
                          </div>
                        </motion.button>
                      </div>
                    </div>
                  </div>
                )}

                {/* -------------------------------------------------------- */}
                {/* STEP 4: DETAILS (Clinical Intake & Personal Details)      */}
                {/* -------------------------------------------------------- */}
                {step === 4 && (
                  <div>
                    {/* Section Heading */}
                    <div className="mb-5 sm:mb-6">
                      <h3 className="font-heading font-medium text-xl sm:text-2xl text-[#111827] leading-tight">
                        Tell Us About Yourself
                      </h3>
                    </div>

                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor="booking-full-name"
                            className="block font-montserrat text-xs font-medium text-[#111827] mb-1.5 pl-1"
                          >
                            Full Legal Name <span className="text-accent">*</span>
                          </label>
                          <div className="relative">
                            <User className="w-4 h-4 text-[#555555] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="booking-full-name"
                              type="text"
                              autoComplete="name"
                              required
                              placeholder="e.g. Sarah Jenkins"
                              value={patientDetails.fullName}
                              onChange={(e) =>
                                setPatientDetails({ ...patientDetails, fullName: e.target.value })
                              }
                              className="w-full pl-11 pr-4 py-3 rounded-full border border-[#CDE0F3] text-base sm:text-sm text-[#111827] font-montserrat placeholder:text-[#555555]/45 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition-all bg-white"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="booking-email"
                            className="block font-montserrat text-xs font-medium text-[#111827] mb-1.5 pl-1"
                          >
                            Email Address <span className="text-accent">*</span>
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-[#555555] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="booking-email"
                              type="email"
                              autoComplete="email"
                              inputMode="email"
                              required
                              placeholder="e.g. sarah@example.com"
                              value={patientDetails.email}
                              onChange={(e) =>
                                setPatientDetails({ ...patientDetails, email: e.target.value })
                              }
                              className="w-full pl-11 pr-4 py-3 rounded-full border border-[#CDE0F3] text-base sm:text-sm text-[#111827] font-montserrat placeholder:text-[#555555]/45 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition-all bg-white"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="booking-phone"
                            className="block font-montserrat text-xs font-medium text-[#111827] mb-1.5 pl-1"
                          >
                            Contact Phone Number <span className="text-accent">*</span>
                          </label>
                          <div className="relative">
                            <Phone className="w-4 h-4 text-[#555555] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="booking-phone"
                              type="tel"
                              autoComplete="tel"
                              inputMode="tel"
                              required
                              placeholder="e.g. 0416 177 347 or +61..."
                              value={patientDetails.phone}
                              onChange={(e) =>
                                setPatientDetails({ ...patientDetails, phone: e.target.value })
                              }
                              className="w-full pl-11 pr-4 py-3 rounded-full border border-[#CDE0F3] text-base sm:text-sm text-[#111827] font-montserrat placeholder:text-[#555555]/45 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition-all bg-white"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="booking-dob"
                            className="block font-montserrat text-xs font-medium text-[#111827] mb-1.5 pl-1"
                          >
                            Date of Birth (DD/MM/YYYY) <span className="text-accent">*</span>
                          </label>
                          <input
                            id="booking-dob"
                            type="text"
                            inputMode="numeric"
                            autoComplete="bday"
                            maxLength={10}
                            required
                            placeholder="DD/MM/YYYY"
                            value={patientDetails.dateOfBirth}
                            onChange={(e) => {
                              const formatted = formatDobInput(e.target.value);
                              setPatientDetails({ ...patientDetails, dateOfBirth: formatted });
                              if (!dobTouched && formatted.length === 10) setDobTouched(true);
                            }}
                            onBlur={() => setDobTouched(true)}
                            aria-invalid={dobTouched && !dobValidation.valid}
                            className={`w-full px-4 py-3 rounded-full border text-base sm:text-sm text-[#111827] font-montserrat tabular-nums placeholder:text-[#555555]/45 focus:outline-none focus:ring-2 transition-all bg-white ${
                              dobTouched && !dobValidation.valid
                                ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                                : 'border-[#CDE0F3] focus:border-accent focus:ring-accent/15'
                            }`}
                          />
                          {dobTouched && dobValidation.error && (
                            <p className="mt-1.5 pl-2 font-montserrat text-xs text-red-600" role="alert">
                              {dobValidation.error}
                            </p>
                          )}
                        </div>

                        <div className="relative" ref={countryDropdownRef}>
                          <label
                            htmlFor="booking-country-trigger"
                            className="block font-montserrat text-xs font-medium text-[#111827] mb-1.5 pl-1"
                          >
                            Country / Region <span className="text-accent">*</span>
                          </label>
                          <div className="relative">
                            <button
                              id="booking-country-trigger"
                              type="button"
                              aria-haspopup="listbox"
                              aria-expanded={isCountryDropdownOpen}
                              onClick={() => {
                                setIsCountryDropdownOpen((prev) => !prev);
                                setCountrySearch('');
                              }}
                              className="w-full pl-11 pr-10 py-3 rounded-full border border-[#CDE0F3] text-base sm:text-sm text-[#111827] font-montserrat bg-white hover:border-accent/60 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition-all text-left flex items-center justify-between cursor-pointer"
                            >
                              <Globe className="w-4 h-4 text-[#555555] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <span className="truncate">{patientDetails.country}</span>
                              <ChevronDown
                                className={`w-4 h-4 text-[#555555] absolute right-4 top-1/2 -translate-y-1/2 transition-transform ${
                                  isCountryDropdownOpen ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                          </div>

                          {isCountryDropdownOpen && (
                            <div className="absolute left-0 right-0 mt-1.5 z-40 rounded-2xl border border-[#CDE0F3] bg-white shadow-[0_12px_32px_rgba(16,36,61,0.12)] overflow-hidden">
                              <div className="p-2 border-b border-[#CDE0F3]/70 bg-[#F8FAFC]">
                                <div className="relative">
                                  <Search className="w-3.5 h-3.5 text-[#555555] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  <input
                                    type="text"
                                    autoFocus
                                    placeholder="Search country..."
                                    value={countrySearch}
                                    onChange={(e) => setCountrySearch(e.target.value)}
                                    className="w-full pl-8 pr-3 py-2 rounded-full border border-[#CDE0F3] text-xs sm:text-sm font-montserrat text-[#111827] bg-white focus:outline-none focus:border-accent"
                                  />
                                </div>
                              </div>
                              <ul
                                role="listbox"
                                aria-label="Select country"
                                className="max-h-56 overflow-y-auto py-1 divide-y divide-slate-100"
                              >
                                {filteredCountries.length === 0 ? (
                                  <li className="px-4 py-3 text-xs font-montserrat text-[#555555]">
                                    No countries found.
                                  </li>
                                ) : (
                                  filteredCountries.map((c) => {
                                    const selected = c.code === patientDetails.countryCode;
                                    return (
                                      <li key={c.code}>
                                        <button
                                          type="button"
                                          role="option"
                                          aria-selected={selected}
                                          onClick={() => {
                                            setPatientDetails({
                                              ...patientDetails,
                                              country: c.name,
                                              countryCode: c.code,
                                            });
                                            setIsCountryDropdownOpen(false);
                                          }}
                                          className={`w-full px-4 py-2.5 text-left text-xs sm:text-sm font-montserrat flex items-center justify-between cursor-pointer transition-colors ${
                                            selected
                                              ? 'bg-[#EBF2FA] text-accent font-semibold'
                                              : 'text-[#111827] hover:bg-[#F4F8FC]'
                                          }`}
                                        >
                                          <span>{c.name}</span>
                                          <span className="text-[11px] font-mono text-[#64748B]">{c.code}</span>
                                        </button>
                                      </li>
                                    );
                                  })
                                )}
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="booking-address"
                          className="block font-montserrat text-xs font-medium text-[#111827] mb-1.5 pl-1"
                        >
                          Residential Address <span className="text-accent">*</span>
                        </label>
                        <input
                          id="booking-address"
                          type="text"
                          autoComplete="street-address"
                          required
                          placeholder="e.g. 12 Example St, Suburb, State / Postcode"
                          value={patientDetails.residentialAddress}
                          onChange={(e) =>
                            setPatientDetails({ ...patientDetails, residentialAddress: e.target.value })
                          }
                          className="w-full px-4 py-3 rounded-full border border-[#CDE0F3] text-base sm:text-sm text-[#111827] font-montserrat placeholder:text-[#555555]/45 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition-all bg-white"
                        />
                      </div>

                      {bookingError && (
                        <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 flex items-start gap-2.5 text-xs font-montserrat text-red-900">
                          <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                          <span>{bookingError}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* -------------------------------------------------------- */}
                {/* STEP 5: MANDATORY DISCLOSURE & CONSENT AGREEMENT         */}
                {/* -------------------------------------------------------- */}
                {step === 5 && (
                  <div className="space-y-5">
                    {/* Section Heading — clean, no version eyebrow pill or intro subtext */}
                    <div>
                      <h3 className="font-heading font-medium text-xl sm:text-2xl text-[#111827] leading-tight">
                        Disclosure &amp; Consent Agreement
                      </h3>
                    </div>

                    {/* Full Agreement Document — natural height in main page flow */}
                    <div className="rounded-3xl border border-slate-200 bg-white/95 p-5 sm:p-6 text-slate-900 space-y-5">
                      <div className="pb-3 border-b border-slate-200">
                        <h4 className="font-heading font-semibold text-lg sm:text-xl text-[#10243D]">
                          {activeAgreementTitle}
                        </h4>
                      </div>

                      {activeAgreementSections.map((section) => (
                        <div key={section.number} className="space-y-1.5">
                          <h5 className="font-montserrat font-bold text-base sm:text-lg text-[#044AA3]">
                            {section.number}. {section.title}
                          </h5>
                          <div className="space-y-1.5 text-base sm:text-lg leading-relaxed font-montserrat text-slate-900">
                            {section.paragraphs.map((para, pIdx) => (
                              <p key={pIdx}>{para}</p>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Required Client Acknowledgement Checkboxes */}
                    <div className="rounded-3xl border border-[#CDE0F3] bg-[#F4F8FC]/70 p-4 sm:p-6 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#CDE0F3]">
                        <h4 className="font-montserrat font-bold text-sm sm:text-base text-[#10243D]">
                          Client Acknowledgements ({acknowledgedIds.length}/{activeStatements.length})
                        </h4>
                        <button
                          type="button"
                          onClick={handleAcknowledgeAll}
                          className="px-4 py-1.5 rounded-full bg-white hover:bg-[#EBF2FA] border border-[#CDE0F3] text-xs font-montserrat font-semibold text-accent transition-colors cursor-pointer"
                        >
                          {acknowledgedIds.length === activeStatements.length ? 'Clear all' : 'Select all'}
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        {activeStatements.map((stmt) => {
                          const checked = acknowledgedIds.includes(stmt.id);
                          return (
                            <label
                              key={stmt.id}
                              className={`flex items-start gap-3 p-3 rounded-2xl border transition-colors cursor-pointer select-none ${
                                checked
                                  ? 'bg-white border-accent/40'
                                  : 'bg-white/75 border-slate-200 hover:border-accent/30'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleAcknowledgement(stmt.id)}
                                className="mt-0.5 w-4 h-4 rounded text-accent focus:ring-accent border-[#CDE0F3] cursor-pointer flex-shrink-0"
                              />
                              <span className="font-montserrat text-xs sm:text-sm text-[#10243D] leading-snug">
                                <strong className="font-semibold text-accent mr-1">{stmt.id}.</strong>
                                {stmt.text}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Single Mandatory Consent Confirmation Checkbox */}
                    <div className="rounded-3xl border border-[#CDE0F3] bg-white p-4 sm:p-6 space-y-3.5">
                      <h4 className="font-montserrat font-bold text-sm sm:text-base text-[#10243D]">
                        Consent Confirmation
                      </h4>

                      <label
                        className={`flex items-start gap-3.5 p-4 rounded-2xl border transition-colors cursor-pointer select-none ${
                          finalAccepted
                            ? 'bg-[#EBF2FA]/70 border-accent/50'
                            : 'bg-[#F8FAFC] border-[#CDE0F3] hover:border-accent/40'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={finalAccepted}
                          onChange={(e) => setFinalAccepted(e.target.checked)}
                          className="mt-1 w-4 h-4 rounded text-accent focus:ring-accent border-[#CDE0F3] cursor-pointer flex-shrink-0"
                        />
                        <span className="font-montserrat text-xs sm:text-sm text-[#10243D] leading-relaxed">
                          I, <strong>{patientDetails.fullName.trim() || 'Client'}</strong>, confirm
                          that I have read and understood this Client Agreement and Consent, that
                          the information I have provided is accurate, and that I agree to its
                          terms.
                        </span>
                      </label>

                      {bookingError && (
                        <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 flex flex-wrap items-center justify-between gap-2 text-red-900">
                          <div className="flex items-start gap-2 font-montserrat text-xs">
                            <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                            <span>{bookingError}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setBookingError(null);
                              setStep(3);
                            }}
                            className="px-3.5 py-1.5 rounded-full bg-white border border-red-200 text-xs font-semibold text-red-800 hover:bg-red-100 cursor-pointer"
                          >
                            Choose Another Time
                          </button>
                        </div>
                      )}

                      {/* Inline Validation Feedback */}
                      {agreementErrorAttempted && !isStep5Valid && (
                        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-amber-900">
                          <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                          <div className="font-montserrat text-xs leading-relaxed">
                            <strong>Required before proceeding to payment:</strong>{' '}
                            {acknowledgedIds.length < activeStatements.length &&
                              `${activeStatements.length - acknowledgedIds.length} acknowledgement statement(s) remaining. `}
                            {!finalAccepted && 'Please tick the consent confirmation checkbox.'}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* -------------------------------------------------------- */}
                {/* STEP 6: PAYMENT (Summary & Trustworthy Checkout)         */}
                {/* -------------------------------------------------------- */}
                {step === 6 && (
                  <div>
                    {/* Section Heading */}
                    <div className="mb-5 sm:mb-6">
                      <h3 className="font-heading font-medium text-xl sm:text-2xl text-[#111827] leading-tight">
                        Payment
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                      {/* Left: Summary Card (5 cols) */}
                      <div className="lg:col-span-5 bg-[#F4F8FC]/85 border border-[#CDE0F3] rounded-3xl p-5 sm:p-6 space-y-4">
                        <div className="pb-3 border-b border-[#CDE0F3]">
                          <span className="font-montserrat text-xs font-semibold uppercase tracking-wider text-[#111827]">
                            Booking Summary
                          </span>
                        </div>

                        <div>
                          <span className="block font-montserrat text-[11px] text-[#555555] uppercase">
                            Clinical Protocol
                          </span>
                          <span className="font-montserrat text-sm font-medium text-[#111827]">
                            {selectedService.title}
                          </span>
                        </div>

                        <div>
                          <span className="block font-montserrat text-[11px] text-[#555555] uppercase">
                            Package & Duration
                          </span>
                          <span className="font-montserrat text-sm font-medium text-[#111827]">
                            {selectedTier.name} ({selectedTier.duration})
                          </span>
                        </div>

                        <div>
                          <span className="block font-montserrat text-[11px] text-[#555555] uppercase">
                            Appointment Date & Time
                          </span>
                          <span className="font-montserrat text-sm font-medium text-[#111827]">
                            {selectedDate} at {selectedTime} ({publicConfig?.practice_timezone || 'Australia'})
                          </span>
                        </div>

                        <div>
                          <span className="block font-montserrat text-[11px] text-[#555555] uppercase">
                            Format & Patient
                          </span>
                          <span className="font-montserrat text-xs font-medium text-[#111827] block">
                            {preferredMethod === 'GOOGLE_MEET' ? 'Google Meet Video Call' : 'FaceTime Request (Apple)'}
                          </span>
                          <span className="font-montserrat text-xs text-[#555555] truncate block">
                            {patientDetails.fullName || 'Patient'} ({patientDetails.email || 'Email'})
                          </span>
                        </div>

                        {holdResponse?.hold_expires_at_utc && (
                          <div className="rounded-xl bg-white border border-[#CDE0F3] p-2.5 text-[11px] font-montserrat text-[#334155]">
                            Slot reserved until{' '}
                            <strong>
                              {new Date(holdResponse.hold_expires_at_utc).toLocaleTimeString('en-AU', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </strong>
                            . Reference: <span className="font-mono">{holdResponse.booking_reference}</span>
                          </div>
                        )}

                        <div className="rounded-xl bg-white/80 border border-[#CDE0F3] p-2.5 text-[11px] font-montserrat text-[#555555] leading-relaxed">
                          <strong>Cancellation Policy:</strong> 24+ hours notice is eligible for a full refund (practitioner-approved). Less than 24 hours notice is non-refundable except at practitioner discretion.
                        </div>

                        <div className="pt-3 border-t border-[#CDE0F3] flex items-baseline justify-between">
                          <span className="font-montserrat text-sm font-medium text-[#111827]">
                            Total Flat Fee
                          </span>
                          <span className="font-montserrat text-2xl font-bold text-accent">
                            AUD ${selectedTier.priceAUD}.00
                          </span>
                        </div>
                      </div>

                      {/* Right: Stripe Elements Payment Form (7 cols) */}
                      <div className="lg:col-span-7 space-y-4">
                        {bookingError && (
                          <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 flex items-start gap-2.5 text-xs font-montserrat text-red-900">
                            <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                            <span>{bookingError}</span>
                          </div>
                        )}

                        {isVerifyingPayment ? (
                          <div className="rounded-2xl border border-[#CDE0F3] bg-white p-8 text-center space-y-3">
                            <Loader2 className="w-8 h-8 animate-spin text-accent mx-auto" />
                            <h4 className="font-montserrat text-sm font-semibold text-[#111827]">
                              Verifying payment with Stripe...
                            </h4>
                            <p className="font-montserrat text-xs text-[#555555]">
                              Confirming your appointment slot and preparing your booking receipt.
                            </p>
                          </div>
                        ) : stripePromise && holdResponse?.stripe_client_secret ? (
                          <Elements
                            stripe={stripePromise}
                            options={{ clientSecret: holdResponse.stripe_client_secret }}
                          >
                            <StripePaymentForm
                              amountAUD={selectedTier.priceAUD}
                              onPaymentSubmitted={handlePaymentSubmitted}
                              onError={(msg) => setBookingError(msg)}
                            />
                          </Elements>
                        ) : (
                          <PaymentSetupNotice reason={publicConfig?.booking_disabled_reason} />
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* -------------------------------------------------------- */}
                {/* STEP 7: RECEIPT (Responsive 2-Column Layout)             */}
                {/* -------------------------------------------------------- */}
                {step === 7 && (() => {
                  const paidDateLabel = new Date().toLocaleDateString('en-AU', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  });
                  const verifiedPriceAUD = verifiedBookingStatus?.price_snapshot_cents
                    ? Math.round(verifiedBookingStatus.price_snapshot_cents / 100)
                    : selectedTier.priceAUD;
                  const cleanPackageLabel =
                    verifiedBookingStatus?.consultation_name || selectedTier.name;
                  const displayDate = selectedDate
                    ? new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-AU', {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })
                    : selectedDate;

                  return (
                  <div className="py-2 sm:py-4">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-10 items-center">
                      {/* Left Column: Animated Receipt Printer */}
                      <div className="md:col-span-6 flex justify-center">
                        <ReceiptPrinter.Root stage={printerStage} feedMotion="stepped">
                          <ReceiptPrinter.Machine>
                            <ReceiptPrinter.Header>
                              <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                <span className="font-mono text-[11px] font-semibold text-neutral-300 tracking-wider">
                                  JJ-TERMINAL // AUS
                                </span>
                              </div>
                              <span className="font-mono text-[11px] text-neutral-400">
                                {receiptId}
                              </span>
                            </ReceiptPrinter.Header>

                            <ReceiptPrinter.Screen>
                              <ReceiptPrinter.Status />
                            </ReceiptPrinter.Screen>
                          </ReceiptPrinter.Machine>

                          <ReceiptPrinter.Output>
                            <ReceiptPrinter.Paper>
                              <div className="space-y-3 text-xs text-neutral-800">
                                <div className="text-center pb-2.5 border-b border-dashed border-neutral-400">
                                  <div className="font-serif font-semibold text-base text-neutral-900 tracking-wide">
                                    JJ Nutrition Practice
                                  </div>
                                  <div className="text-[10px] uppercase tracking-wider text-neutral-500 mt-0.5">
                                    Practitioner Selvi • Telehealth
                                  </div>
                                </div>

                                <div className="space-y-1 text-[11px]">
                                  <div className="flex justify-between gap-2">
                                    <span className="text-neutral-500">Receipt Ref:</span>
                                    <span className="font-bold text-neutral-900">{receiptId}</span>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <span className="text-neutral-500">Transaction Date:</span>
                                    <span>{paidDateLabel}</span>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <span className="text-neutral-500">Appointment Date:</span>
                                    <span>{displayDate}</span>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <span className="text-neutral-500">Appointment Time:</span>
                                    <span>{selectedTime} ({publicConfig?.practice_timezone || 'Australia'})</span>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <span className="text-neutral-500">Format:</span>
                                    <span>{preferredMethod === 'GOOGLE_MEET' ? 'Google Meet' : 'FaceTime Request'}</span>
                                  </div>
                                </div>

                                <div className="pt-2 border-t border-dashed border-neutral-400 space-y-1 text-[11px]">
                                  <div className="flex justify-between gap-2">
                                    <span className="text-neutral-500">Patient:</span>
                                    <span className="font-medium text-neutral-900 truncate max-w-[170px]">
                                      {patientDetails.fullName || 'Patient'}
                                    </span>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <span className="text-neutral-500">Protocol:</span>
                                    <span className="font-medium text-neutral-900 truncate max-w-[170px]">
                                      {selectedService.title}
                                    </span>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <span className="text-neutral-500">Package:</span>
                                    <span className="text-neutral-900 text-right">
                                      {cleanPackageLabel}
                                    </span>
                                  </div>
                                </div>

                                <div className="pt-2.5 border-t border-dashed border-neutral-400 flex items-baseline justify-between">
                                  <span className="font-bold text-neutral-900 uppercase">Total Paid:</span>
                                  <span className="font-bold text-base text-neutral-900">
                                    AUD ${verifiedPriceAUD}.00
                                  </span>
                                </div>

                                <div className="text-[10px] text-emerald-700 bg-emerald-50 rounded p-1.5 border border-emerald-200 text-center font-medium">
                                  ✓ PAYMENT VERIFIED
                                </div>

                                <div className="pt-1 text-center text-[9px] text-neutral-400">
                                  *** THANK YOU FOR CHOOSING JJ NUTRITION ***
                                </div>
                              </div>
                            </ReceiptPrinter.Paper>
                          </ReceiptPrinter.Output>
                        </ReceiptPrinter.Root>
                      </div>

                      {/* Right Column: Confirmation Details & Actions */}
                      <div className="md:col-span-6 space-y-5 text-center md:text-left">
                        <div className="space-y-2">
                          <h3 className="font-heading font-medium text-2xl sm:text-3xl text-[#111827] leading-tight">
                            Booking &amp; Payment Receipt
                          </h3>
                          <p className="font-montserrat text-sm text-[#555555] leading-relaxed">
                            Your appointment is confirmed for{' '}
                            <strong className="text-[#111827]">{displayDate}</strong> at{' '}
                            <strong className="text-[#111827]">{selectedTime}</strong> (
                            {publicConfig?.practice_timezone || 'Australia'}).
                          </p>
                        </div>

                        <div className="rounded-2xl border border-[#CDE0F3] bg-[#F4F8FC]/80 p-4 text-xs sm:text-sm font-montserrat text-[#334155] leading-relaxed text-left space-y-2">
                          {verifiedBookingStatus?.google_meet_url ? (
                            <p>
                              <strong>Google Meet:</strong>{' '}
                              <a
                                href={verifiedBookingStatus.google_meet_url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#044AA3] underline font-medium"
                              >
                                Join Consultation Link
                              </a>
                            </p>
                          ) : (
                            <p>
                              Your consultation details and Google Meet link will be emailed to{' '}
                              <strong className="text-[#111827]">{patientDetails.email || 'your email'}</strong>.
                            </p>
                          )}
                          <p>
                            Please complete your confidential post-booking health questionnaire before your appointment.
                          </p>
                        </div>

                        {printerStage === 'complete' ? (
                          <motion.div
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.3 }}
                            className="flex flex-col gap-3"
                          >
                            {verifiedBookingStatus?.intake_url && (
                              <a
                                href={verifiedBookingStatus.intake_url}
                                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-emerald-600 text-white hover:bg-emerald-700 text-sm font-montserrat font-semibold transition-all shadow-sm"
                              >
                                <span>Complete Health Questionnaire</span>
                                <ArrowUpRight className="w-4 h-4" />
                              </a>
                            )}

                            <button
                              type="button"
                              disabled={downloadingPdf || !holdResponse?.status_token}
                              onClick={async () => {
                                if (!holdResponse?.booking_reference || !holdResponse?.status_token) return;
                                setDownloadingPdf(true);
                                setPdfDownloadError(null);
                                try {
                                  const blob = await publicApi.downloadReceiptPdf(
                                    holdResponse.booking_reference,
                                    holdResponse.status_token
                                  );
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement('a');
                                  a.href = url;
                                  a.download = `JJ-Nutrition-Receipt-${holdResponse.booking_reference}.pdf`;
                                  document.body.appendChild(a);
                                  a.click();
                                  a.remove();
                                  URL.revokeObjectURL(url);
                                } catch (err) {
                                  setPdfDownloadError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Could not download your PDF receipt. Please try again.'
                                  );
                                } finally {
                                  setDownloadingPdf(false);
                                }
                              }}
                              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-white border border-[#CDE0F3] text-[#10243D] hover:bg-[#F4F8FC] text-sm font-montserrat font-semibold transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                              {downloadingPdf ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin text-accent" />
                                  <span>Generating PDF...</span>
                                </>
                              ) : (
                                <>
                                  <Download className="w-4 h-4" />
                                  <span>Download Receipt (PDF)</span>
                                </>
                              )}
                            </button>

                            {pdfDownloadError && (
                              <p className="text-xs font-montserrat text-red-600 text-left" role="alert">
                                {pdfDownloadError}
                              </p>
                            )}

                            <button
                              type="button"
                              onClick={handleClose}
                              className="w-full min-h-[46px] inline-flex items-center justify-center px-6 py-3 rounded-full bg-accent text-white hover:bg-accent-strong text-sm font-montserrat font-medium transition-all shadow-[0_4px_14px_rgba(4,74,163,0.28)] cursor-pointer"
                            >
                              Done &amp; Return to Website
                            </button>
                          </motion.div>
                        ) : (
                          <div className="inline-flex items-center gap-2 text-xs font-montserrat text-[#555555]">
                            <Loader2 className="w-4 h-4 animate-spin text-accent" />
                            <span>Printing receipt...</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  );
                })()}
              </motion.div>
            </AnimatePresence>
            )}
            </div>
          </div>

          {/* ============================================================== */}
          {/* 4. REFINED FOOTER CONTROLS (hidden on Step 7 — single Done CTA) */}
          {/* ============================================================== */}
          {step !== 7 && isBookingAvailable && (
          <div className={`px-4 sm:px-8 py-3.5 sm:py-4 bg-white border-t border-[#CDE0F3] flex-shrink-0 ${isPage && step !== 5 && step !== 6 ? 'sticky bottom-0 z-20 shadow-[0_-4px_20px_rgba(16,36,61,0.04)]' : ''}`}>
            <div className={`w-full ${isPage ? 'max-w-4xl mx-auto' : ''} flex items-center justify-between gap-3`}>
            {step > 1 && step < 7 ? (
              <button
                type="button"
                disabled={isPaying || isVerifyingPayment || isCreatingHold}
                onClick={handleBack}
                className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 rounded-full border border-[#CDE0F3] text-xs sm:text-sm font-montserrat font-medium text-[#555555] hover:text-[#111827] hover:bg-[#F4F8FC] transition-all cursor-pointer disabled:opacity-40 flex-shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
                Back
              </button>
            ) : (
              <div />
            )}

            {/* Step 1 to Step 3: Next Step CTA */}
            {step < 4 && (
              <button
                type="button"
                disabled={step === 3 && !selectedSlotUtc}
                onClick={handleNext}
                className="group min-h-[42px] inline-flex items-center gap-2 px-6 sm:px-7 py-2.5 rounded-full bg-accent text-white text-xs sm:text-sm font-montserrat font-medium hover:bg-accent-strong transition-all duration-300 shadow-[0_4px_14px_rgba(4,74,163,0.28)] hover:shadow-[0_6px_20px_rgba(3,59,133,0.36)] cursor-pointer ml-auto active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span>Next Step</span>
                <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </button>
            )}

            {/* Step 4: Proceed to Mandatory Disclosure & Consent Agreement */}
            {step === 4 && (
              <button
                type="button"
                disabled={!isStep4Valid}
                onClick={handleNext}
                className={`group min-h-[42px] inline-flex items-center gap-1.5 sm:gap-2 px-4 sm:px-8 py-2.5 rounded-full text-xs sm:text-sm font-montserrat font-medium transition-all duration-300 shadow-[0_4px_14px_rgba(4,74,163,0.28)] ml-auto whitespace-nowrap ${
                  !isStep4Valid
                    ? 'bg-[#60748A]/30 text-white cursor-not-allowed shadow-none'
                    : 'bg-accent text-white hover:bg-accent-strong hover:shadow-[0_6px_20px_rgba(3,59,133,0.36)] cursor-pointer active:scale-[0.98]'
                }`}
              >
                <span className="sm:hidden">Continue to Consent</span>
                <span className="hidden sm:inline">Review Disclosure &amp; Consent</span>
                <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform flex-shrink-0" />
              </button>
            )}

            {/* Step 5: Mandatory Agreement Acceptance -> Proceed to Payment */}
            {step === 5 && (
              <button
                type="button"
                disabled={isCreatingHold}
                onClick={handleNext}
                className={`group min-h-[42px] sm:min-w-[230px] justify-center inline-flex items-center gap-1.5 sm:gap-2 px-4 sm:px-8 py-2.5 rounded-full text-xs sm:text-sm font-montserrat font-medium transition-all duration-300 shadow-[0_4px_14px_rgba(4,74,163,0.28)] ml-auto whitespace-nowrap cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed ${
                  !isStep5Valid
                    ? 'bg-[#60748A]/50 text-white hover:bg-[#60748A]/65'
                    : 'bg-accent text-white hover:bg-accent-strong hover:shadow-[0_6px_20px_rgba(3,59,133,0.36)] active:scale-[0.98]'
                }`}
              >
                {isCreatingHold ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
                    <span>Reserving Slot...</span>
                  </>
                ) : (
                  <>
                    <span className="sm:hidden">Proceed to Payment</span>
                    <span className="hidden sm:inline">Accept &amp; Proceed to Payment</span>
                    <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform flex-shrink-0" />
                  </>
                )}
              </button>
            )}

            {/* Step 6: Payment submission is handled by StripePaymentForm */}
            {step === 6 && (
              <div className="ml-auto font-montserrat text-xs text-[#555555] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-emerald-600" />
                <span>Complete checkout above</span>
              </div>
            )}
            </div>
          </div>
          )}
    </>
  );

  if (isPage) {
    return (
      <div className="min-h-screen w-full flex flex-col bg-[#FAF9F6] text-[#111827] overflow-x-clip">
        {contentInner}
      </div>
    );
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 md:p-6 overflow-hidden">
        {/* Subtle Backdrop with Smooth Blur */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          onClick={() => {
            if (!isPaying && step !== 6) handleClose();
          }}
          className="fixed inset-0 bg-[#10243D]/50 backdrop-blur-sm"
          aria-hidden="true"
        />

        {/* Modal Window Container */}
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-booking-title"
          initial={{ opacity: 0, scale: 0.97, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 12 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-4xl bg-white rounded-2xl sm:rounded-3xl shadow-[0_24px_70px_rgba(16,36,61,0.18)] border border-[#CDE0F3] overflow-hidden z-10 flex flex-col h-[94dvh] sm:h-[88vh] max-h-[94dvh] sm:max-h-[850px]"
        >
          {contentInner}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
