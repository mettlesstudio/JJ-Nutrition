import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpRight,
  Award,
  X,
  ZoomIn,
} from 'lucide-react';
import { EdgeDecorItem } from '../components/decorative/FloatingDecorItem';

interface PractitionerPageProps {
  onBookNow: () => void;
  onNavigateHome?: () => void;
}

interface SupplierItem {
  name: string;
  role: string;
  logo?: string;
}

const PRACTITIONER_SUPPLIERS: SupplierItem[] = [
  {
    name: 'Biomedica Nutraceuticals',
    role: 'Practitioner-Only Clinical Formulations',
    logo: '/partners/trimmed/anta.png',
  },
  {
    name: 'vital.ly',
    role: 'Practitioner Dispensing & Patient Care Platform',
    logo: '/partners/trimmed/mediherb.png',
  },
  {
    name: 'Ariyahealth',
    role: 'Practitioner Integrative Nutraceuticals',
  },
  {
    name: 'BioCeuticals',
    role: 'Evidence-Based Clinical Supplements',
    logo: '/partners/trimmed/nutrition-care.png',
  },
  {
    name: 'Designs for Health',
    role: 'Research-Driven Nutritional Medicine',
    logo: '/partners/trimmed/cma.png',
  },
  {
    name: 'Integria',
    role: 'Healthcare & Herbal Medicine Range',
    logo: '/partners/trimmed/designs-for-health.png',
  },
  {
    name: 'Paragon Health',
    role: 'Clinical Nutraceutical & Therapeutic Support',
    logo: '/partners/trimmed/metagenics.png',
  },
  {
    name: 'InterClinical Laboratories',
    role: 'Functional Pathology & Mineral Analysis',
  },
];

export const PractitionerPage: React.FC<PractitionerPageProps> = ({
  onBookNow,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [certificateZoomed, setCertificateZoomed] = useState(false);

  useEffect(() => {
    if (!certificateZoomed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCertificateZoomed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [certificateZoomed]);

  return (
    <main className="relative min-h-screen bg-transparent pt-24 sm:pt-28 md:pt-32 pb-20 sm:pb-24 overflow-x-clip">
      {/* Subtle Top & Bottom DNA Pattern Watermarks (Cleanly visible across all viewports) */}
      <div
        aria-hidden="true"
        className="absolute top-0 inset-x-0 pointer-events-none select-none z-0 flex justify-center overflow-hidden"
        style={{
          maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.65) 65%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.65) 65%, transparent 100%)',
        }}
      >
        <img
          src="/dnapattern.webp"
          alt=""
          className="w-full max-w-[1440px] min-h-[340px] sm:min-h-[440px] h-auto object-cover sm:object-contain object-top opacity-75"
        />
      </div>

      <div
        aria-hidden="true"
        className="absolute bottom-0 inset-x-0 pointer-events-none select-none z-0 flex justify-center overflow-hidden"
        style={{
          maskImage: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.6) 65%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.6) 65%, transparent 100%)',
        }}
      >
        <img
          src="/dnapattern.webp"
          alt=""
          className="w-full max-w-[1440px] min-h-[340px] sm:min-h-[440px] h-auto object-cover sm:object-contain object-bottom rotate-180 opacity-65"
        />
      </div>

      {/* Outer-Edge 1/4 Cropped Nutrition & Botanical PNGs (Above topmost content layer) */}
      <div
        className="absolute inset-0 z-30 pointer-events-none select-none overflow-hidden"
        aria-hidden="true"
      >
        <EdgeDecorItem
          side="right"
          top="top-20 sm:top-28"
          src="/images/floating/cluster-apothecary-herbs.png"
          alt="Botanical apothecary herbs cluster"
          initialRotate={-14}
          duration={5.4}
        />
        <EdgeDecorItem
          side="left"
          top="top-[42%]"
          src="/images/floating/cluster-avocado-greens.png"
          alt="Fresh avocado and microgreens cluster"
          initialRotate={16}
          duration={5.2}
          delay={0.5}
        />
        <EdgeDecorItem
          side="right"
          top="top-[72%]"
          src="/images/floating/cluster-berries-seeds.png"
          alt="Berries and seeds cluster"
          initialRotate={-18}
          duration={5.0}
          delay={0.9}
        />
        <EdgeDecorItem
          side="left"
          top="bottom-16"
          src="/images/floating/cluster-roots-citrus.png"
          alt="Ginger, turmeric, star anise and citrus cluster"
          initialRotate={12}
          duration={5.6}
          delay={0.4}
        />
      </div>

      <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-16 xl:px-20 relative z-10">
        {/* ================================================================ */}
        {/* 1. PRACTITIONER HERO (Left Bio · Right Blue Portrait Frame)      */}
        {/* ================================================================ */}
        <motion.section
          initial={shouldReduceMotion ? {} : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="py-4 sm:py-6 mb-12 sm:mb-16"
          aria-label="About Selvi Vijayalakshmi Subramanian"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 md:gap-x-10 lg:gap-x-16 gap-y-6 md:gap-y-0 items-stretch">
            {/* 1. Heading (Mobile: 1st · Tablet/Desktop: Left Column Top) */}
            <div className="order-1 md:col-span-7 md:col-start-1 md:row-start-1 text-center lg:text-left">
              <h1 className="font-heading font-medium text-4xl sm:text-5xl md:text-6xl text-[#10243D] leading-[1.08] tracking-tight md:mb-4">
                The Practitioner
              </h1>
            </div>

            {/* 2. Blue Vertical Portrait Frame (Mobile: 2nd · Tablet/Desktop: Right Full Height) */}
            <div className="order-2 md:col-span-5 md:col-start-8 md:row-start-1 md:row-span-2 flex justify-center md:justify-stretch">
              <figure className="w-full max-w-[360px] md:max-w-none md:self-start md:h-auto lg:self-stretch lg:h-full rounded-[28px] bg-[#044AA3] border-2 border-[#033A82]/30 shadow-[0_18px_42px_rgba(4,74,163,0.22)] p-3 sm:p-4 flex flex-col overflow-hidden">
                <div className="relative aspect-[4/5] md:flex-none lg:flex-1 lg:aspect-auto w-full min-h-[300px] sm:min-h-[340px] md:min-h-0 lg:min-h-[420px] rounded-[20px] overflow-hidden bg-[#033A82]">
                  <img
                    src="/selviarms.webp"
                    alt="Selvi Vijayalakshmi Subramanian"
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <figcaption className="pt-4 pb-1.5 px-2 text-center">
                  <span className="font-heading font-medium text-lg sm:text-xl md:text-[22px] text-white leading-snug tracking-tight block">
                    Selvi Vijayalakshmi Subramanian
                  </span>
                </figcaption>
              </figure>
            </div>

            {/* 3. Qualification, Bio & CTA (Mobile: 3rd · Tablet/Desktop: Left Column Bottom) */}
            <div className="order-3 md:col-span-7 md:col-start-1 md:row-start-2 text-center items-center lg:text-left lg:items-start flex flex-col justify-between">
              <div className="w-full">
                <p className="font-montserrat text-base sm:text-lg md:text-xl font-semibold text-[#044AA3] mb-6">
                  Qualification: Advanced Diploma of Nutritional Medicine
                </p>

                <div className="space-y-5 font-montserrat text-lg sm:text-xl text-[#1A1A1A] leading-relaxed max-w-2xl mx-auto lg:mx-0 mb-8">
                  <p>
                    Selvi Vijayalakshmi Subramanian leads JJ Nutrition with an individualised,
                    food-as-medicine approach grounded in cellular physiology, nutritional
                    biochemistry, and epigenetic lifestyle support. Rather than applying
                    one-size-fits-all templates, every consultation considers your health history,
                    current pathology, medications, and daily habits.
                  </p>
                  <p>
                    Through 1-on-1 clinical telehealth, Selvi Vijayalakshmi Subramanian works
                    collaboratively alongside your existing GP and healthcare team to build
                    practical, sustainable nutrition and lifestyle strategies—pairing targeted
                    therapeutic foods with practitioner-only supplementation only when clinically
                    appropriate.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onBookNow}
                className="group relative h-[52px] inline-flex items-center justify-between gap-4 rounded-full bg-[#044AA3] hover:bg-[#033A82] pl-6 pr-1.5 py-1.5 shadow-[0_4px_16px_rgba(4,74,163,0.30)] hover:shadow-[0_6px_22px_rgba(3,58,130,0.40)] cursor-pointer select-none active:scale-[0.98] transition-all duration-200"
              >
                <span className="font-montserrat text-sm font-semibold tracking-tight text-white whitespace-nowrap">
                  Book Consultation
                </span>
                <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center flex-shrink-0 transition-transform duration-200 group-hover:scale-105 shadow-xs">
                  <ArrowUpRight className="w-4.5 h-4.5 text-[#044AA3] stroke-[2.4] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </span>
              </button>
            </div>
          </div>
        </motion.section>

        {/* ================================================================ */}
        {/* 2. CERTIFICATE SECTION (Below Main Content Across All Viewports) */}
        {/* ================================================================ */}
        <motion.section
          initial={shouldReduceMotion ? {} : { opacity: 0, y: 20 }}
          whileInView={shouldReduceMotion ? {} : { opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="mb-14 sm:mb-20"
          aria-label="Practitioner Certificate"
        >
          <div className="rounded-[28px] sm:rounded-[36px] bg-white/95 backdrop-blur-md border border-[#CDE0F3] shadow-[0_16px_46px_rgba(4,74,163,0.08)] p-5 sm:p-8 md:p-10 max-w-4xl mx-auto">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mb-5 sm:mb-6">
              <div className="flex items-center gap-2.5 text-center sm:text-left">
                <Award className="w-5 h-5 text-[#044AA3] flex-shrink-0" />
                <h2 className="font-heading font-medium text-2xl sm:text-3xl text-[#10243D] leading-tight">
                  Qualification &amp; Membership Certificate
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCertificateZoomed(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F3F9FD] hover:bg-[#E0F2FE] border border-[#CDE0F3] text-[#044AA3] font-montserrat text-xs font-semibold transition-colors cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
                <span>View Full Size</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setCertificateZoomed(true)}
              className="group relative block w-full rounded-2xl overflow-hidden border border-[#CDE0F3] bg-[#F8FBFF] shadow-2xs cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-[#044AA3]/40"
              aria-label="Click to view certificate full size"
            >
              <img
                src="/certificate_selvi.webp"
                alt="Certificate for Selvi Vijayalakshmi Subramanian"
                className="w-full h-auto object-contain transition-transform duration-300 group-hover:scale-[1.01]"
              />
            </button>

            <p className="mt-4 text-center font-montserrat text-xs sm:text-sm text-[#475569]">
              Advanced Diploma of Nutritional Medicine · Selvi Vijayalakshmi Subramanian
            </p>
          </div>
        </motion.section>

        {/* Full-size Certificate Lightbox Modal */}
        <AnimatePresence>
          {certificateZoomed && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-sm p-4 sm:p-8 flex items-center justify-center"
              onClick={() => setCertificateZoomed(false)}
              role="dialog"
              aria-modal="true"
              aria-label="Full-size Certificate"
            >
              <motion.div
                initial={{ scale: 0.96, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.96, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="relative max-w-5xl w-full max-h-[90vh] bg-white rounded-2xl p-3 sm:p-4 shadow-2xl overflow-auto"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setCertificateZoomed(false)}
                  className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-white/95 hover:bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shadow-sm cursor-pointer"
                  aria-label="Close certificate preview"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
                <img
                  src="/certificate_selvi.webp"
                  alt="Full-size certificate for Selvi Vijayalakshmi Subramanian"
                  className="w-full h-auto object-contain rounded-xl"
                />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ================================================================ */}
        {/* 2. PRACTITIONER-ONLY SUPPLEMENT & DIAGNOSTIC SUPPLIERS (8)       */}
        {/* ================================================================ */}
        <motion.section
          initial={shouldReduceMotion ? {} : { opacity: 0, y: 20 }}
          whileInView={shouldReduceMotion ? {} : { opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-[32px] sm:rounded-[40px] bg-white/95 backdrop-blur-md border border-[#CDE0F3] shadow-[0_16px_50px_rgba(4,74,163,0.07)] p-7 sm:p-10 md:p-12"
          aria-label="Clinical Supplement & Diagnostic Partners"
        >
          <div className="max-w-3xl mx-auto text-center mb-8 sm:mb-10">
            <h2 className="font-heading font-medium text-3xl sm:text-4xl md:text-5xl text-[#10243D] leading-tight mb-4">
              Clinical Supplement &amp; Diagnostic Partners
            </h2>
            <p className="font-montserrat text-lg sm:text-xl text-black leading-relaxed">
              Where clinically indicated, Selvi accesses practitioner-only nutraceuticals and
              functional pathology testing through trusted Australian and international clinical
              suppliers.
            </p>
          </div>

          {/* 8 Suppliers Spacious Grid (Logo + Name Only) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6 mb-8 sm:mb-10">
            {PRACTITIONER_SUPPLIERS.map((supplier) => (
              <div
                key={supplier.name}
                className="rounded-3xl bg-[#F8FBFF] border border-[#CDE0F3] p-6 flex flex-col items-center justify-center text-center min-h-[165px] shadow-2xs hover:shadow-md hover:border-[#044AA3]/40 transition-all"
              >
                <div className="w-full h-20 flex items-center justify-center mb-4 px-2">
                  {supplier.logo ? (
                    <img
                      src={supplier.logo}
                      alt={supplier.name}
                      className="max-h-16 sm:max-h-20 max-w-full w-auto h-auto object-contain"
                    />
                  ) : (
                    <span className="font-heading font-medium text-2xl sm:text-[26px] text-[#10243D] leading-tight tracking-tight">
                      {supplier.name}
                    </span>
                  )}
                </div>

                <h3 className="font-montserrat font-bold text-base sm:text-lg text-[#10243D]">
                  {supplier.name}
                </h3>
              </div>
            ))}
          </div>

          {/* Responsible Clinical Prescribing Note with Minimal Monochrome Black Animated Icon */}
          <div className="rounded-2xl bg-[#F3F9FD] border border-[#CDE0F3] p-5 sm:p-6 flex items-start gap-3.5">
            <motion.svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-6 h-6 text-black flex-shrink-0 mt-0.5"
              aria-hidden="true"
              initial={shouldReduceMotion ? undefined : { scale: 0.92, opacity: 0.85 }}
              whileInView={shouldReduceMotion ? undefined : { scale: [0.92, 1.04, 1], opacity: 1 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            >
              <motion.circle
                cx="12"
                cy="12"
                r="9.25"
                stroke="currentColor"
                strokeWidth="1.75"
                initial={shouldReduceMotion ? undefined : { pathLength: 0 }}
                whileInView={shouldReduceMotion ? undefined : { pathLength: 1 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
              />
              <motion.path
                d="M8.5 12.25L10.85 14.6L15.75 9.5"
                stroke="currentColor"
                strokeWidth="1.85"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={shouldReduceMotion ? undefined : { pathLength: 0 }}
                whileInView={shouldReduceMotion ? undefined : { pathLength: 1 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.45, delay: 0.35, ease: 'easeOut' }}
              />
            </motion.svg>
            <p className="font-montserrat text-base sm:text-lg text-[#1A1A1A] leading-relaxed">
              <strong className="font-semibold text-[#10243D]">Individual Assessment Required: </strong>
              Practitioner-only formulations are never recommended generically. Every supplement or
              diagnostic test is prescribed strictly following an individual consultation, review
              of relevant pathology, and screening for medication-nutrient interactions.
            </p>
          </div>
        </motion.section>
      </div>
    </main>
  );
};
