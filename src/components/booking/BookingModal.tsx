import React, { useState, useEffect, useMemo } from 'react';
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
  Video,
  ArrowUpRight,
  Lock,
  Loader2,
  Sparkles,
  FileText,
  Download,
  AlertCircle,
  PenTool,
  Globe,
  Smartphone,
} from 'lucide-react';
import { CLINICAL_SERVICES, CONSULTATION_TIERS } from '../../data/clinicalData';
import {
  AGREEMENT_VERSION,
  AGREEMENT_TITLE,
  AGREEMENT_ACKNOWLEDGEMENT_STATEMENTS,
  buildAgreementSections,
  saveSignedAgreementRecord,
  downloadSignedAgreementCopy,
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

export const BookingModal: React.FC<BookingModalProps> = ({
  isOpen,
  onClose,
  initialServiceId,
  initialTierId = '30-min-consult',
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7>(1);
  const [direction, setDirection] = useState<1 | -1>(1);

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
    dateOfBirth: '',
    residentialAddress: '',
    email: '',
    phone: '',
    country: 'Australia',
  });

  // Backend integration state
  const [publicConfig, setPublicConfig] = useState<PublicConfigResponse | null>(null);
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

  // Agreement & E-Signature state (Step 5)
  const [acknowledgedIds, setAcknowledgedIds] = useState<number[]>([]);
  const [legalName, setLegalName] = useState('');
  const [electronicSignature, setElectronicSignature] = useState('');
  const [signatureConfirmed, setSignatureConfirmed] = useState(false);
  const [agreementErrorAttempted, setAgreementErrorAttempted] = useState(false);
  const [signedAgreementRecord, setSignedAgreementRecord] = useState<SignedAgreementRecord | null>(
    null
  );
  const [isViewingSignedAgreement, setIsViewingSignedAgreement] = useState(false);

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
        // Backend offline or not yet deployed — publicConfig stays null so UI safely disables live checkout
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  // Synchronize initial selections when modal opens with specific props
  useEffect(() => {
    if (isOpen) {
      if (initialServiceId) setSelectedServiceId(initialServiceId);
      if (initialTierId) setSelectedTierId(initialTierId);
    }
  }, [isOpen, initialServiceId, initialTierId]);

  // Sync patient name to legal name as convenient default
  useEffect(() => {
    if (patientDetails.fullName && !legalName) {
      setLegalName(patientDetails.fullName);
    }
  }, [patientDetails.fullName, legalName]);

  // Lock body scroll while modal is active
  useEffect(() => {
    if (isOpen) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [isOpen]);

  // Handle Escape key to close modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPaying) {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isPaying]);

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

  // Fetch dynamic availability when entering Step 3
  useEffect(() => {
    if (!isOpen || step !== 3 || !activeBackendType) return;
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
        if (res.slots.length > 0 && !res.slots.some((s) => s.start_utc === selectedSlotUtc)) {
          setSelectedDate(res.slots[0].local_date);
          setSelectedTime(res.slots[0].local_start_time);
          setSelectedSlotUtc(res.slots[0].start_utc);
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
  }, [isOpen, step, activeBackendType?.id]);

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

  const acceptedDateLabel = new Date().toLocaleDateString('en-AU', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const activeAgreementSections =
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
        typedLegalName: legalName,
        electronicSignature,
        acceptedDateLabel,
      });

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
            date_of_birth: patientDetails.dateOfBirth,
            residential_address: patientDetails.residentialAddress.trim(),
            email: patientDetails.email.trim(),
            phone: patientDetails.phone.trim(),
          },
          agreement: {
            agreement_version_id: publicConfig.active_agreement.id,
            typed_legal_name: legalName.trim(),
            electronic_signature: electronicSignature.trim(),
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
            legalName: legalName.trim(),
            electronicSignature: electronicSignature.trim(),
            signatureConfirmed,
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
          setSignedAgreementRecord(record);
          setIsVerifyingPayment(false);
          setDirection(1);
          setStep(7);
          return;
        }
        if (statusRes.payment_status === 'FAILED' || statusRes.booking_status === 'EXPIRED') {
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
      setLegalName('');
      setElectronicSignature('');
      setSignatureConfirmed(false);
      setAgreementErrorAttempted(false);
      setSignedAgreementRecord(null);
      setIsViewingSignedAgreement(false);
    }, 300);
  };

  // Step 4 (Details) validation check
  const isStep4Valid =
    patientDetails.fullName.trim().length > 1 &&
    Boolean(patientDetails.dateOfBirth) &&
    patientDetails.residentialAddress.trim().length >= 5 &&
    patientDetails.email.trim().includes('@') &&
    patientDetails.phone.trim().length > 5;

  // Step 5 (Mandatory Disclosure & Consent Agreement) validation check
  const isStep5Valid =
    acknowledgedIds.length === activeStatements.length &&
    legalName.trim().length > 1 &&
    electronicSignature.trim().length > 1 &&
    signatureConfirmed;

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
          {/* ============================================================== */}
          {/* 1. CLEAN COMPACT HEADER (Fixed ~64-72px)                      */}
          {/* ============================================================== */}
          <div className="h-16 sm:h-[72px] px-4 sm:px-6 md:px-8 flex items-center justify-between border-b border-[#CDE0F3] bg-white flex-shrink-0 z-20">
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
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                <span className="font-montserrat text-[15.5px] sm:text-[17px] font-normal text-[#111827] whitespace-nowrap truncate">
                  JJ Nutrition
                </span>
                <span className="hidden md:inline-block w-px h-3.5 bg-[#CDE0F3] flex-shrink-0" />
                <span className="hidden md:inline-block font-montserrat text-xs text-[#555555] whitespace-nowrap truncate">
                  Clinical Telehealth Booking
                </span>
              </div>
            </div>

            {/* Right: Minimal Close Icon aligned to far right */}
            <button
              type="button"
              disabled={isPaying}
              onClick={handleClose}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#F4F8FC] hover:bg-[#E6EEF8] text-[#555555] hover:text-[#111827] flex items-center justify-center transition-colors cursor-pointer border border-[#CDE0F3] flex-shrink-0 ml-auto focus:outline-none focus:ring-2 focus:ring-accent/40 disabled:opacity-40"
              aria-label="Close booking modal"
            >
              <X className="w-4 h-4 sm:w-4.5 sm:h-4.5" strokeWidth={2} />
            </button>
          </div>

          {/* ============================================================== */}
          {/* 2. REFINED 6-STEP PROGRESS INDICATOR                           */}
          {/* ============================================================== */}
          {/* Desktop & iPad Horizontal Stepper */}
          <div className="hidden sm:flex items-center justify-between px-6 sm:px-8 py-2.5 sm:py-3 bg-[#F4F8FC]/70 border-b border-[#CDE0F3] flex-shrink-0">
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
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 lg:p-7 relative overscroll-contain">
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
                        className="font-heading font-medium text-xl sm:text-2xl text-[#111827] leading-tight mb-1.5"
                      >
                        Choose Your Clinical Focus
                      </h3>
                      <p className="font-montserrat text-sm text-[#555555] font-normal leading-relaxed">
                        Select the targeted health protocol you would like to address with Practitioner Selvi.
                      </p>
                    </div>

                    {/* 10 Clinical Protocol Cards in Clean 2-Column Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {CLINICAL_SERVICES.map((service) => {
                        const isSelected = selectedServiceId === service.id;

                        return (
                          <button
                            key={service.id}
                            type="button"
                            onClick={() => setSelectedServiceId(service.id)}
                            className={`group p-4 rounded-2xl border text-left transition-all duration-200 cursor-pointer flex flex-col justify-between relative ${
                              isSelected
                                ? 'border-accent bg-[#EBF2FA] shadow-2xs ring-1 ring-accent'
                                : 'border-[#CDE0F3] bg-white hover:border-accent/50 hover:bg-[#F4F8FC]/50'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 mb-1.5">
                              <span
                                className={`font-mono text-xs font-semibold px-2 py-0.5 rounded-md transition-colors ${
                                  isSelected
                                    ? 'bg-accent/15 text-accent'
                                    : 'bg-[#F4F8FC] text-[#555555] group-hover:text-accent'
                                }`}
                              >
                                {service.number}
                              </span>

                              <div
                                className={`w-5 h-5 rounded-full flex items-center justify-center transition-all ${
                                  isSelected
                                    ? 'bg-accent text-white scale-100'
                                    : 'border border-[#CDE0F3] opacity-0 group-hover:opacity-100 scale-90'
                                }`}
                              >
                                <Check className="w-3 h-3" strokeWidth={2.5} />
                              </div>
                            </div>

                            <h4 className="font-montserrat text-sm sm:text-[15px] font-medium text-[#111827] mb-1 leading-snug">
                              {service.title}
                            </h4>

                            <p className="font-montserrat text-xs text-[#555555] leading-relaxed line-clamp-2">
                              {service.tagline}
                            </p>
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
                      <h3 className="font-heading font-medium text-xl sm:text-2xl text-[#111827] leading-tight mb-1.5">
                        Choose Your Consultation Time
                      </h3>
                      <p className="font-montserrat text-sm text-[#555555] font-normal leading-relaxed">
                        Select a convenient date and time for your telehealth consultation.
                      </p>
                    </div>

                    {/* Date Selector */}
                    <div className="mb-6">
                      <span className="font-montserrat text-sm sm:text-xs font-medium uppercase tracking-wider text-[#111827] block mb-2.5 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-accent" />
                        Available Dates
                      </span>
                      {loadingAvailability ? (
                        <div className="p-6 rounded-2xl border border-[#CDE0F3] bg-white flex items-center justify-center gap-2 text-sm font-montserrat text-[#555555]">
                          <Loader2 className="w-4 h-4 animate-spin text-accent" />
                          <span>Loading live practitioner availability...</span>
                        </div>
                      ) : availabilityError ? (
                        <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50 flex items-start gap-2.5 text-xs font-montserrat text-amber-900">
                          <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                          <span>{availabilityError}</span>
                        </div>
                      ) : availableDateKeys.length === 0 ? (
                        <div className="p-5 rounded-2xl border border-[#CDE0F3] bg-white text-center text-xs sm:text-sm font-montserrat text-[#555555]">
                          No available consultation dates in the next 14 days. Please check back soon or contact JJ Nutrition.
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                          {availableDateKeys.slice(0, 10).map((dateKey) => {
                            const isSelected = selectedDate === dateKey;
                            const parsed = new Date(`${dateKey}T00:00:00`);
                            const weekday = parsed.toLocaleDateString('en-AU', { weekday: 'short' });
                            const dayMonth = parsed.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });

                            return (
                              <button
                                key={dateKey}
                                type="button"
                                onClick={() => {
                                  setSelectedDate(dateKey);
                                  const firstSlot = groupedDates.get(dateKey)?.[0];
                                  if (firstSlot) {
                                    setSelectedTime(firstSlot.local_start_time);
                                    setSelectedSlotUtc(firstSlot.start_utc);
                                  }
                                }}
                                className={`p-3 rounded-2xl border text-center transition-all duration-200 cursor-pointer ${
                                  isSelected
                                    ? 'border-accent bg-accent text-white shadow-xs'
                                    : 'border-[#CDE0F3] bg-white text-[#111827] hover:border-accent/50 hover:bg-[#F4F8FC]/60'
                                }`}
                              >
                                <span
                                  className={`block font-montserrat text-xs font-normal mb-0.5 ${
                                    isSelected ? 'text-white/80' : 'text-[#555555]'
                                  }`}
                                >
                                  {weekday}
                                </span>
                                <span className="block font-montserrat text-sm font-semibold">
                                  {dayMonth}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Time Slot Selection */}
                    <div className="mb-6">
                      <span className="font-montserrat text-sm sm:text-xs font-medium uppercase tracking-wider text-[#111827] block mb-2.5 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-accent" />
                        Available Time Slots ({publicConfig?.practice_timezone || 'Practice Time'})
                      </span>
                      {slotsForSelectedDate.length > 0 ? (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {slotsForSelectedDate.map((slot) => {
                            const isSelected = selectedSlotUtc === slot.start_utc;

                            return (
                              <button
                                key={slot.start_utc}
                                type="button"
                                onClick={() => {
                                  setSelectedTime(slot.local_start_time);
                                  setSelectedSlotUtc(slot.start_utc);
                                }}
                                className={`py-3 px-4 rounded-2xl border text-center font-montserrat text-sm font-medium transition-all duration-200 cursor-pointer flex items-center justify-center gap-1.5 ${
                                  isSelected
                                    ? 'border-accent bg-[#EBF2FA] text-accent ring-1 ring-accent font-semibold shadow-2xs'
                                    : 'border-[#CDE0F3] bg-white text-[#111827] hover:border-accent/50 hover:bg-[#F4F8FC]/60'
                                }`}
                              >
                                {slot.local_start_time}
                                {isSelected && <Check className="w-3.5 h-3.5 text-accent" strokeWidth={2.5} />}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="font-montserrat text-xs text-[#555555]">
                          Select an available date above to view open consultation times.
                        </p>
                      )}
                      <p className="font-montserrat text-xs text-[#555555] mt-2.5 leading-relaxed">
                        Times are shown in the practice timezone ({publicConfig?.practice_timezone || 'Australia'}). Your confirmation email and calendar invite include automatic local time conversion.
                      </p>
                    </div>

                    {/* Telehealth Format */}
                    <div>
                      <span className="font-montserrat text-sm sm:text-xs font-medium uppercase tracking-wider text-[#111827] block mb-2.5 flex items-center gap-1.5">
                        <Video className="w-3.5 h-3.5 text-accent" />
                        Consultation Method
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setPreferredMethod('GOOGLE_MEET')}
                          className={`p-4 rounded-2xl border text-left flex items-start gap-3.5 transition-all duration-200 cursor-pointer ${
                            preferredMethod === 'GOOGLE_MEET'
                              ? 'border-accent bg-[#EBF2FA] shadow-2xs ring-1 ring-accent'
                              : 'border-[#CDE0F3] bg-white hover:border-accent/50 hover:bg-[#F4F8FC]/60'
                          }`}
                        >
                          <div className="w-9 h-9 rounded-xl bg-white border border-[#CDE0F3] flex items-center justify-center flex-shrink-0 text-accent">
                            <Video className="w-4 h-4 text-accent" strokeWidth={1.85} />
                          </div>
                          <div>
                            <div className="font-montserrat text-sm font-medium text-[#111827] mb-0.5">
                              Google Meet Video Call
                            </div>
                            <div className="font-montserrat text-xs text-[#555555]">
                              Private Google Meet link generated automatically upon payment
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setPreferredMethod('FACETIME_REQUEST')}
                          className={`p-4 rounded-2xl border text-left flex items-start gap-3.5 transition-all duration-200 cursor-pointer ${
                            preferredMethod === 'FACETIME_REQUEST'
                              ? 'border-accent bg-[#EBF2FA] shadow-2xs ring-1 ring-accent'
                              : 'border-[#CDE0F3] bg-white hover:border-accent/50 hover:bg-[#F4F8FC]/60'
                          }`}
                        >
                          <div className="w-9 h-9 rounded-xl bg-white border border-[#CDE0F3] flex items-center justify-center flex-shrink-0 text-accent">
                            <Smartphone className="w-4 h-4 text-accent" strokeWidth={1.85} />
                          </div>
                          <div>
                            <div className="font-montserrat text-sm font-medium text-[#111827] mb-0.5">
                              FaceTime (iPhone / Apple Users)
                            </div>
                            <div className="font-montserrat text-xs text-[#555555]">
                              Available by request for iPhone, iPad, or Mac users
                            </div>
                          </div>
                        </button>
                      </div>
                      <p className="font-montserrat text-[11px] text-[#555555] mt-2">
                        Note: WhatsApp is available for general enquiries only; all clinical consultations take place via Google Meet or FaceTime (for iPhone users).
                      </p>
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
                      <h3 className="font-heading font-medium text-xl sm:text-2xl text-[#111827] leading-tight mb-1.5">
                        Tell Us About Yourself
                      </h3>
                      <p className="font-montserrat text-sm text-[#555555] font-normal leading-relaxed">
                        Please provide the details needed for Practitioner Selvi to prepare for your clinical consultation.
                      </p>
                    </div>

                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block font-montserrat text-sm sm:text-xs font-medium text-[#111827] mb-1.5">
                            Full Legal Name <span className="text-accent">*</span>
                          </label>
                          <div className="relative">
                            <User className="w-4 h-4 text-[#555555] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              required
                              placeholder="e.g. Sarah Jenkins"
                              value={patientDetails.fullName}
                              onChange={(e) =>
                                setPatientDetails({ ...patientDetails, fullName: e.target.value })
                              }
                              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CDE0F3] text-base sm:text-sm text-[#111827] font-montserrat placeholder:text-[#555555]/40 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition-all bg-white"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block font-montserrat text-sm sm:text-xs font-medium text-[#111827] mb-1.5">
                            Email Address <span className="text-accent">*</span>
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-[#555555] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="email"
                              required
                              placeholder="e.g. sarah@example.com"
                              value={patientDetails.email}
                              onChange={(e) =>
                                setPatientDetails({ ...patientDetails, email: e.target.value })
                              }
                              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CDE0F3] text-base sm:text-sm text-[#111827] font-montserrat placeholder:text-[#555555]/40 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition-all bg-white"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block font-montserrat text-sm sm:text-xs font-medium text-[#111827] mb-1.5">
                            Contact Phone Number <span className="text-accent">*</span>
                          </label>
                          <div className="relative">
                            <Phone className="w-4 h-4 text-[#555555] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="tel"
                              required
                              placeholder="e.g. 0416 177 347 or +61..."
                              value={patientDetails.phone}
                              onChange={(e) =>
                                setPatientDetails({ ...patientDetails, phone: e.target.value })
                              }
                              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CDE0F3] text-base sm:text-sm text-[#111827] font-montserrat placeholder:text-[#555555]/40 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition-all bg-white"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block font-montserrat text-sm sm:text-xs font-medium text-[#111827] mb-1.5">
                            Date of Birth <span className="text-accent">*</span>
                          </label>
                          <input
                            type="date"
                            required
                            value={patientDetails.dateOfBirth}
                            onChange={(e) =>
                              setPatientDetails({ ...patientDetails, dateOfBirth: e.target.value })
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#CDE0F3] text-base sm:text-sm text-[#111827] font-montserrat focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition-all bg-white"
                          />
                        </div>

                        <div>
                          <label className="block font-montserrat text-sm sm:text-xs font-medium text-[#111827] mb-1.5">
                            Country / Region
                          </label>
                          <div className="relative">
                            <Globe className="w-4 h-4 text-[#555555] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              readOnly
                              value={patientDetails.country}
                              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CDE0F3] text-base sm:text-sm text-[#111827] font-montserrat bg-[#F4F8FC]/60"
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block font-montserrat text-sm sm:text-xs font-medium text-[#111827] mb-1.5">
                          Residential Address (Australia) <span className="text-accent">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. 12 Example St, Suburb NSW 2000"
                          value={patientDetails.residentialAddress}
                          onChange={(e) =>
                            setPatientDetails({ ...patientDetails, residentialAddress: e.target.value })
                          }
                          className="w-full px-4 py-2.5 rounded-xl border border-[#CDE0F3] text-base sm:text-sm text-[#111827] font-montserrat placeholder:text-[#555555]/40 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition-all bg-white"
                        />
                      </div>

                      <div className="rounded-xl border border-[#CDE0F3] bg-[#F4F8FC]/70 p-3.5 text-xs font-montserrat text-[#334155] leading-relaxed">
                        <strong>Post-Booking Health Questionnaire:</strong> Immediately after payment is confirmed, you will receive a private, expiring link to complete your confidential health history (medications, supplements, allergies, health goals, and pathology uploads).
                      </div>
                    </div>
                  </div>
                )}

                {/* -------------------------------------------------------- */}
                {/* STEP 5: MANDATORY DISCLOSURE & CONSENT AGREEMENT         */}
                {/* -------------------------------------------------------- */}
                {step === 5 && (
                  <div className="space-y-5">
                    {/* Section Heading */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <h3 className="font-heading font-medium text-xl sm:text-2xl text-[#111827] leading-tight">
                          Disclosure &amp; Consent Agreement
                        </h3>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EBF2FA] text-accent font-mono text-[11px] font-semibold">
                          <FileText className="w-3.5 h-3.5" />
                          v{activeAgreementVersion}
                        </span>
                      </div>
                      <p className="font-montserrat text-sm text-[#555555] font-normal leading-relaxed">
                        Please review the complete 14-section practice agreement, confirm all {activeStatements.length} acknowledgement statements, and sign electronically before proceeding to payment.
                      </p>
                    </div>

                    {/* Full 14-Section Scrollable Agreement Container */}
                    <div className="max-h-[380px] sm:max-h-[440px] overflow-y-auto rounded-2xl border border-slate-200 bg-white/95 p-5 sm:p-6 text-slate-900 shadow-inner space-y-5">
                      <div className="pb-3 border-b border-slate-200">
                        <h4 className="font-heading font-semibold text-lg sm:text-xl text-[#10243D]">
                          {activeAgreementTitle}
                        </h4>
                        <p className="font-mono text-xs text-slate-500 mt-1">
                          Agreement Version: {activeAgreementVersion}
                        </p>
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

                    {/* Section 13: 11 Required Client Acknowledgement Checkboxes */}
                    <div className="rounded-2xl border border-[#CDE0F3] bg-[#F4F8FC]/70 p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#CDE0F3]">
                        <div>
                          <h4 className="font-montserrat font-bold text-sm sm:text-base text-[#10243D]">
                            Section 13 — Client Acknowledgements ({acknowledgedIds.length}/11)
                          </h4>
                          <p className="font-montserrat text-xs text-[#555555]">
                            Every individual statement below must be checked to continue.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleAcknowledgeAll}
                          className="px-3.5 py-1.5 rounded-full bg-white hover:bg-[#EBF2FA] border border-[#CDE0F3] text-xs font-montserrat font-semibold text-accent transition-colors cursor-pointer"
                        >
                          {acknowledgedIds.length === AGREEMENT_ACKNOWLEDGEMENT_STATEMENTS.length
                            ? 'Uncheck All'
                            : 'Acknowledge All Required Statements'}
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        {AGREEMENT_ACKNOWLEDGEMENT_STATEMENTS.map((stmt) => {
                          const checked = acknowledgedIds.includes(stmt.id);
                          return (
                            <label
                              key={stmt.id}
                              className={`flex items-start gap-3 p-2.5 rounded-xl border transition-colors cursor-pointer select-none ${
                                checked
                                  ? 'bg-white border-accent/40'
                                  : 'bg-white/70 border-slate-200 hover:border-accent/30'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleAcknowledgement(stmt.id)}
                                className="mt-1 w-4 h-4 rounded text-accent focus:ring-accent border-[#CDE0F3] cursor-pointer flex-shrink-0"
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

                    {/* Section 14: Full Legal Name & Electronic Signature */}
                    <div className="rounded-2xl border border-[#CDE0F3] bg-white p-4 sm:p-5 space-y-4">
                      <div className="flex items-center gap-2 text-[#10243D]">
                        <PenTool className="w-4 h-4 text-accent" />
                        <h4 className="font-montserrat font-bold text-sm sm:text-base">
                          Section 14 — Electronic Signature &amp; Acceptance
                        </h4>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block font-montserrat text-xs sm:text-sm font-medium text-[#111827] mb-1">
                            Full Legal Name *
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="Type your full legal name"
                            value={legalName}
                            onChange={(e) => setLegalName(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#CDE0F3] text-sm text-[#111827] font-montserrat placeholder:text-[#555555]/40 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 bg-white"
                          />
                        </div>

                        <div>
                          <label className="block font-montserrat text-xs sm:text-sm font-medium text-[#111827] mb-1">
                            Electronic Signature (Type Full Name) *
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="Type name as e-signature"
                            value={electronicSignature}
                            onChange={(e) => setElectronicSignature(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#CDE0F3] text-base text-[#044AA3] font-heading placeholder:font-montserrat placeholder:not-italic placeholder:text-sm placeholder:text-[#555555]/40 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 bg-white"
                          />
                        </div>
                      </div>

                      <label className="flex items-start gap-3 cursor-pointer select-none pt-1">
                        <input
                          type="checkbox"
                          checked={signatureConfirmed}
                          onChange={(e) => setSignatureConfirmed(e.target.checked)}
                          className="mt-0.5 w-4 h-4 rounded text-accent focus:ring-accent border-[#CDE0F3] cursor-pointer flex-shrink-0"
                        />
                        <span className="font-montserrat text-xs sm:text-sm text-[#334155] leading-relaxed">
                          I confirm that typing my name above constitutes my binding electronic
                          signature and acceptance of{' '}
                          <strong>{activeAgreementTitle}</strong> (v{activeAgreementVersion}) on{' '}
                          <strong>{acceptedDateLabel}</strong> for the agreed fee of{' '}
                          <strong>AUD ${selectedTier.priceAUD}.00</strong>.
                        </span>
                      </label>

                      {bookingError && (
                        <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 flex flex-wrap items-center justify-between gap-2 text-red-900">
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
                            className="px-3 py-1 rounded-full bg-white border border-red-200 text-xs font-semibold text-red-800 hover:bg-red-100 cursor-pointer"
                          >
                            Choose Another Time
                          </button>
                        </div>
                      )}

                      {/* Inline Validation Feedback */}
                      {agreementErrorAttempted && !isStep5Valid && (
                        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2.5 text-amber-900">
                          <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                          <div className="font-montserrat text-xs leading-relaxed">
                            <strong>Required before proceeding to payment:</strong>{' '}
                            {acknowledgedIds.length < activeStatements.length &&
                              `${activeStatements.length - acknowledgedIds.length} acknowledgement statement(s) remaining. `}
                            {legalName.trim().length <= 1 && 'Full legal name required. '}
                            {electronicSignature.trim().length <= 1 && 'Electronic signature required. '}
                            {!signatureConfirmed && 'Signature confirmation checkbox required.'}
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
                      <h3 className="font-heading font-medium text-xl sm:text-2xl text-[#111827] leading-tight mb-1.5">
                        Secure Payment & Checkout
                      </h3>
                      <p className="font-montserrat text-sm text-[#555555] font-normal leading-relaxed">
                        Review your consultation details and complete payment to confirm your appointment.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                      {/* Left: Summary Card (5 cols) */}
                      <div className="lg:col-span-5 bg-[#F4F8FC]/80 border border-[#CDE0F3] rounded-2xl p-4 sm:p-5 space-y-3.5">
                        <div className="flex items-center justify-between pb-2.5 border-b border-[#CDE0F3]">
                          <span className="font-montserrat text-xs font-semibold uppercase tracking-wider text-[#111827]">
                            Booking Summary
                          </span>
                          <span className="font-montserrat text-[11px] text-accent font-medium px-2 py-0.5 rounded-full bg-accent/10">
                            Verified Practitioner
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
                {/* STEP 7: RECEIPT (Custom ReceiptPrinter Integration)      */}
                {/* -------------------------------------------------------- */}
                {step === 7 && (
                  <div className="py-2 sm:py-4 flex flex-col items-center justify-center">
                    <div className="text-center max-w-md mx-auto mb-5">
                      <h3 className="font-heading font-medium text-2xl sm:text-3xl text-[#111827] leading-tight mb-1">
                        Booking & Payment Receipt
                      </h3>
                      <p className="font-montserrat text-xs sm:text-sm text-[#555555]">
                        Your clinical consultation appointment has been received and verified.
                      </p>
                    </div>

                    {/* Custom Compound ReceiptPrinter Component */}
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
                          {/* Receipt Paper Content */}
                          <div className="space-y-3.5 text-xs text-neutral-800">
                            {/* Brand Header */}
                            <div className="text-center pb-2.5 border-b border-dashed border-neutral-400">
                              <div className="font-serif font-semibold text-base text-neutral-900 tracking-wide">
                                JJ Nutrition Practice
                              </div>
                              <div className="text-[10px] uppercase tracking-wider text-neutral-500 mt-0.5">
                                Practitioner Selvi, RDN • Sydney NSW
                              </div>
                              <div className="text-[10px] text-neutral-500">
                                ABN: 84 920 183 291 • Telehealth
                              </div>
                            </div>

                            {/* Metadata */}
                            <div className="space-y-1 text-[11px]">
                              <div className="flex justify-between">
                                <span className="text-neutral-500">Receipt Ref:</span>
                                <span className="font-bold text-neutral-900">{receiptId}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-neutral-500">Transaction Date:</span>
                                <span>{selectedDate}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-neutral-500">Appointment Slot:</span>
                                <span>{selectedTime}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-neutral-500">Format:</span>
                                <span>{preferredMethod === 'GOOGLE_MEET' ? 'Google Meet' : 'FaceTime Request'}</span>
                              </div>
                            </div>

                            {/* Patient & Clinical Protocol */}
                            <div className="pt-2 border-t border-dashed border-neutral-400 space-y-1 text-[11px]">
                              <div className="flex justify-between">
                                <span className="text-neutral-500">Patient:</span>
                                <span className="font-medium text-neutral-900 truncate max-w-[170px]">
                                  {patientDetails.fullName || 'Patient'}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-neutral-500">Protocol:</span>
                                <span className="font-medium text-neutral-900 truncate max-w-[170px]">
                                  {selectedService.title}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-neutral-500">Package:</span>
                                <span className="text-neutral-900">
                                  {selectedTier.name} ({selectedTier.duration})
                                </span>
                              </div>
                            </div>

                            {/* Financial Total */}
                            <div className="pt-2.5 border-t border-dashed border-neutral-400 flex items-baseline justify-between">
                              <span className="font-bold text-neutral-900 uppercase">Total Paid:</span>
                              <span className="font-bold text-base text-neutral-900">
                                AUD ${selectedTier.priceAUD}.00
                              </span>
                            </div>

                            <div className="text-[10px] text-emerald-700 bg-emerald-50 rounded p-1.5 border border-emerald-200 text-center font-medium">
                              ✓ PAYMENT RECEIVED & ESCROW CLEARED
                            </div>

                            {/* Clinical Next Steps */}
                            <div className="pt-2 border-t border-dashed border-neutral-400 text-[10px] text-neutral-600 leading-relaxed text-center space-y-1">
                              {verifiedBookingStatus?.google_meet_url ? (
                                <div>
                                  <strong>Google Meet:</strong>{' '}
                                  <a
                                    href={verifiedBookingStatus.google_meet_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[#044AA3] underline"
                                  >
                                    Join Consultation Link
                                  </a>
                                </div>
                              ) : (
                                <div>
                                  Your Google Meet link is being generated and will be emailed to {patientDetails.email || 'your email'}.
                                </div>
                              )}
                              <div>
                                Please complete your confidential post-booking health questionnaire using the button below or the link in your email.
                              </div>
                            </div>

                            <div className="pt-1 text-center text-[9px] text-neutral-400">
                              *** THANK YOU FOR CHOOSING JJ NUTRITION ***
                            </div>
                          </div>
                        </ReceiptPrinter.Paper>
                      </ReceiptPrinter.Output>
                    </ReceiptPrinter.Root>

                    {/* Done, Questionnaire & Signed Agreement Actions under printer */}
                    {printerStage === 'complete' && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35 }}
                        className="mt-6 flex flex-wrap items-center justify-center gap-3"
                      >
                        {verifiedBookingStatus?.intake_url && (
                          <a
                            href={verifiedBookingStatus.intake_url}
                            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-emerald-600 text-white hover:bg-emerald-700 text-xs sm:text-sm font-montserrat font-semibold transition-all shadow-sm"
                          >
                            <span>Complete Health Questionnaire</span>
                            <ArrowUpRight className="w-4 h-4" />
                          </a>
                        )}
                        {holdResponse?.management_token && (
                          <a
                            href={`/manage-booking/${holdResponse.management_token}`}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white border border-[#CDE0F3] text-[#10243D] hover:bg-[#F4F8FC] text-xs sm:text-sm font-montserrat font-semibold transition-all"
                          >
                            <span>Manage / Reschedule</span>
                          </a>
                        )}
                        {signedAgreementRecord && (
                          <>
                            <button
                              type="button"
                              onClick={() => setIsViewingSignedAgreement(true)}
                              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white border border-[#CDE0F3] text-[#044AA3] hover:bg-[#F4F8FC] text-xs sm:text-sm font-montserrat font-semibold transition-all cursor-pointer"
                            >
                              <FileText className="w-4 h-4" />
                              <span>View Signed Agreement</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadSignedAgreementCopy(signedAgreementRecord)}
                              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white border border-[#CDE0F3] text-[#10243D] hover:bg-[#F4F8FC] text-xs sm:text-sm font-montserrat font-semibold transition-all cursor-pointer"
                            >
                              <Download className="w-4 h-4" />
                              <span>Download / Print Copy</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={handleClose}
                          className="inline-flex items-center gap-2 px-8 py-3 rounded-full bg-accent text-white hover:bg-accent-strong text-xs sm:text-sm font-montserrat font-medium transition-all shadow-[0_4px_14px_rgba(4,74,163,0.28)] hover:shadow-[0_6px_20px_rgba(3,59,133,0.36)] cursor-pointer active:scale-[0.98]"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>Done & Return to Website</span>
                        </button>
                      </motion.div>
                    )}

                    {/* Signed Agreement Snapshot Viewer Overlay */}
                    {isViewingSignedAgreement && signedAgreementRecord && (
                      <div className="fixed inset-0 z-[100] bg-[#10243D]/45 backdrop-blur-xs flex items-center justify-center p-4">
                        <div className="w-full max-w-2xl bg-white rounded-3xl border border-[#CDE0F3] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
                          <div className="px-6 py-4 border-b border-[#CDE0F3] flex items-center justify-between bg-[#F4F8FC]">
                            <div>
                              <h4 className="font-heading font-medium text-lg text-[#10243D]">
                                Signed Agreement Record
                              </h4>
                              <p className="font-mono text-[11px] text-[#555555]">
                                Ref: {signedAgreementRecord.receiptId} • v{signedAgreementRecord.agreementVersion}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setIsViewingSignedAgreement(false)}
                              className="w-8 h-8 rounded-full bg-white border border-[#CDE0F3] flex items-center justify-center text-[#555555] hover:text-[#111827] cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="p-6 overflow-y-auto space-y-4 text-sm font-montserrat text-[#1A1A1A]">
                            <div className="rounded-xl bg-[#F4F8FC] border border-[#CDE0F3] p-4 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                              <div><strong>Legal Name:</strong> {signedAgreementRecord.legalName}</div>
                              <div><strong>E-Signature:</strong> <span className="italic">{signedAgreementRecord.electronicSignature}</span></div>
                              <div><strong>Accepted (UTC):</strong> {signedAgreementRecord.acceptedAtIso}</div>
                              <div><strong>Agreed Fee:</strong> AUD ${signedAgreementRecord.bookingDetails.agreedFeeAUD}.00</div>
                            </div>

                            {signedAgreementRecord.sectionsSnapshot.map((sec) => (
                              <div key={sec.number} className="space-y-1">
                                <h5 className="font-bold text-[#044AA3]">
                                  {sec.number}. {sec.title}
                                </h5>
                                {sec.paragraphs.map((p, idx) => (
                                  <p key={idx} className="text-xs sm:text-sm leading-relaxed text-[#334155]">
                                    {p}
                                  </p>
                                ))}
                              </div>
                            ))}
                          </div>

                          <div className="px-6 py-3.5 border-t border-[#CDE0F3] bg-white flex items-center justify-end gap-3">
                            <button
                              type="button"
                              onClick={() => downloadSignedAgreementCopy(signedAgreementRecord)}
                              className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#044AA3] text-white text-xs font-semibold cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download Copy</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsViewingSignedAgreement(false)}
                              className="px-5 py-2 rounded-full border border-[#CDE0F3] text-xs font-semibold text-[#10243D] cursor-pointer"
                            >
                              Close
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* ============================================================== */}
          {/* 4. REFINED FOOTER CONTROLS                                     */}
          {/* ============================================================== */}
          <div className="px-4 sm:px-8 py-3.5 sm:py-4 bg-white border-t border-[#CDE0F3] flex items-center justify-between flex-shrink-0">
            {step > 1 && step < 7 ? (
              <button
                type="button"
                disabled={isPaying}
                onClick={handleBack}
                className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 rounded-full border border-[#CDE0F3] text-xs sm:text-sm font-montserrat font-medium text-[#555555] hover:text-[#111827] hover:bg-[#F4F8FC] transition-all cursor-pointer disabled:opacity-40"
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
                className="group inline-flex items-center gap-2 px-6 sm:px-7 py-2.5 rounded-full bg-accent text-white text-xs sm:text-sm font-montserrat font-medium hover:bg-accent-strong transition-all duration-300 shadow-[0_4px_14px_rgba(4,74,163,0.28)] hover:shadow-[0_6px_20px_rgba(3,59,133,0.36)] cursor-pointer ml-auto active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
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
                className={`group inline-flex items-center gap-2 px-6 sm:px-8 py-2.5 rounded-full text-xs sm:text-sm font-montserrat font-medium transition-all duration-300 shadow-[0_4px_14px_rgba(4,74,163,0.28)] ml-auto ${
                  !isStep4Valid
                    ? 'bg-[#60748A]/30 text-white cursor-not-allowed shadow-none'
                    : 'bg-accent text-white hover:bg-accent-strong hover:shadow-[0_6px_20px_rgba(3,59,133,0.36)] cursor-pointer active:scale-[0.98]'
                }`}
              >
                <span>Review Disclosure &amp; Consent</span>
                <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </button>
            )}

            {/* Step 5: Mandatory Agreement Acceptance -> Proceed to Payment */}
            {step === 5 && (
              <button
                type="button"
                disabled={isCreatingHold}
                onClick={handleNext}
                className={`group inline-flex items-center gap-2 px-6 sm:px-8 py-2.5 rounded-full text-xs sm:text-sm font-montserrat font-medium transition-all duration-300 shadow-[0_4px_14px_rgba(4,74,163,0.28)] ml-auto cursor-pointer disabled:opacity-60 ${
                  !isStep5Valid
                    ? 'bg-[#60748A]/50 text-white hover:bg-[#60748A]/65'
                    : 'bg-accent text-white hover:bg-accent-strong hover:shadow-[0_6px_20px_rgba(3,59,133,0.36)] active:scale-[0.98]'
                }`}
              >
                <span>{isCreatingHold ? 'Reserving Slot...' : 'Accept & Proceed to Payment'}</span>
                <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </button>
            )}

            {/* Step 6: Payment submission is handled by StripePaymentForm */}
            {step === 6 && (
              <div className="ml-auto font-montserrat text-xs text-[#555555] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-emerald-600" />
                <span>Complete checkout above to confirm</span>
              </div>
            )}

            {/* Step 7: Done CTA */}
            {step === 7 && (
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex items-center gap-2 px-8 py-2.5 rounded-full bg-accent text-white hover:bg-accent-strong text-xs sm:text-sm font-montserrat font-medium transition-all duration-300 shadow-[0_4px_14px_rgba(4,74,163,0.28)] cursor-pointer mx-auto active:scale-[0.98]"
              >
                Done & Return to Website
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
