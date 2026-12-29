import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import GradientASCII from './GradientASCII';
import { EdgeDecorItem, FloatingScienceNode } from '../decorative/FloatingDecorItem';

/* Minimal monotone SF-inspired Apple-style icons */
const ApplePhoneIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.57.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.24.2 2.45.57 3.57a1 1 0 0 1-.25 1.02l-2.2 2.2z" />
  </svg>
);

const AppleMailIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="M4.5 7.5 12 13l7.5-5.5" />
  </svg>
);

const AppleClockIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5V12l3 2" />
  </svg>
);

const AppleArrowUpRightIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M7 17 17 7" />
    <path d="M8 7h9v9" />
  </svg>
);

interface ContactSectionProps {
  onBookNow: () => void;
}

export const ContactSection: React.FC<ContactSectionProps> = ({ onBookNow }) => {
  const shouldReduceMotion = useReducedMotion();

  return (
    <section
      id="contact"
      className="bg-transparent pt-16 sm:pt-20 md:pt-24 pb-20 sm:pb-28 md:pb-36 relative overflow-x-clip scroll-mt-20 md:scroll-mt-28"
      aria-label="Contact Practitioner Selvi"
    >
      {/* Strict outer-edge 1/4 cropped nutrition graphics */}
      <EdgeDecorItem
        side="left"
        top="top-12 sm:top-16"
        src="/images/floating/cluster-roots-citrus.png"
        alt="Ginger, turmeric, star anise and citrus cluster"
        initialRotate={14}
        duration={5.2}
      />
      <EdgeDecorItem
        side="right"
        top="top-24 sm:top-32"
        src="/images/floating/walnut.png"
        alt="Raw walnut half"
        initialRotate={-18}
        duration={4.8}
        delay={0.7}
      />

      {/* Subtle scientific molecular & DNA nodes */}
      <FloatingScienceNode
        type="molecule"
        size={44}
        className="absolute top-36 left-1/4"
        initialRotate={20}
        opacity={0.16}
        duration={6.0}
        hideOnMobile
      />
      <FloatingScienceNode
        type="dna"
        size={42}
        className="absolute top-44 right-1/4"
        initialRotate={-25}
        opacity={0.15}
        duration={5.5}
        delay={1.1}
        hideOnMobile
      />

      {/* ============================================================== */}
      {/* GRADIENT ASCII ANIMATED BACKGROUND LAYER (Preserved intact)    */}
      {/* Sits at the bottom of the Contact section, leading to footer  */}
      {/* ============================================================== */}
      <div
        className="absolute bottom-0 left-0 right-0 h-[600px] pointer-events-none overflow-hidden z-0"
        aria-hidden="true"
      >
        <div style={{ width: '100%', height: '600px', position: 'relative' }}>
          <GradientASCII
            colors={["#3580ff", "#ffffff", "#3b82f6", "#6366f1"]}
            shape="rise"
            characters=" ░▒▓█"
            cellSize={22}
            density={0.8}
            glyphOpacity={0.85}
            glow={0.2}
            depthOfField={0}
            flicker={0.2}
            softness={0.5}
            scale={1}
            flow={0.5}
            speed={1}
            gradientOpacity={0.9}
            grain={0.08}
            variation={0}
            mouseInteraction={false}
            scrambleRadius={0.1}
            clickEffect="wave"
            intro
            lightMode={false}
          />
        </div>
      </div>

      {/* Subtle bottom gradient veil that blends into the #044AA3 footer */}
      <div
        className="absolute bottom-0 left-0 right-0 h-28 pointer-events-none z-0"
        style={{
          background: 'linear-gradient(to bottom, transparent 0%, rgba(4, 74, 163, 0.75) 85%, #044AA3 100%)',
        }}
        aria-hidden="true"
      />

      {/* ============================================================== */}
      {/* FOREGROUND CONTENT LAYER                                       */}
      {/* ============================================================== */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">

        {/* Section Heading */}
        <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-14">
          <motion.h2
            initial={shouldReduceMotion ? {} : { opacity: 0, y: 16 }}
            whileInView={shouldReduceMotion ? {} : { opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-15% 0px -20% 0px' }}
            transition={{ duration: 0.6 }}
            className="font-heading font-medium text-3xl sm:text-4xl md:text-5xl lg:text-[54px] text-[#111827] normal-case leading-tight"
          >
            Get in <span className="text-accent font-medium">Touch</span>
          </motion.h2>
        </div>

        {/* ============================================================== */}
        {/* UNIFIED SINGLE WHITE CONTAINER (Pill-like, Generous Radius)    */}
        {/* Three Contact Info Groups -> Centered 3-Button Action Row      */}
        {/* ============================================================== */}
        <motion.div
          initial={shouldReduceMotion ? {} : { opacity: 0, y: 24 }}
          whileInView={shouldReduceMotion ? {} : { opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-15% 0px -20% 0px' }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-[32px] sm:rounded-[40px] md:rounded-[48px] bg-white border border-[#CDE0F3] shadow-[0_16px_50px_rgba(16,36,61,0.07)] p-7 sm:p-10 md:p-14 text-center relative z-10"
        >
          {/* 1. FIRST — Contact information (Desktop: 3 columns with dividers | Mobile: Stacked with dividers) */}
          {/* DESKTOP & IPAD (md+) */}
          <div className="hidden md:grid grid-cols-3 divide-x divide-[#CDE0F3] items-start text-center">
            {/* Group 1: Telehealth Phone */}
            <div className="px-4 lg:px-6 flex flex-col items-center">
              <div className="mb-3 flex items-center justify-center text-black">
                <ApplePhoneIcon className="w-5 h-5" />
              </div>
              <h4 className="font-montserrat text-xs font-medium uppercase tracking-wider text-[#555555] mb-1.5">
                TELEHEALTH PHONE
              </h4>
              <a
                href="tel:0416177347"
                className="font-sans text-lg lg:text-xl font-bold text-[#111827] hover:text-accent transition-colors block mb-1"
              >
                0416 177 347
              </a>
              <p className="text-xs text-[#555555] font-montserrat">
                +61 416 177 347 (International)
              </p>
            </div>

            {/* Group 2: Clinical Inquiries */}
            <div className="px-4 lg:px-6 flex flex-col items-center">
              <div className="mb-3 flex items-center justify-center text-black">
                <AppleMailIcon className="w-5 h-5" />
              </div>
              <h4 className="font-montserrat text-xs font-medium uppercase tracking-wider text-[#555555] mb-1.5">
                CLINICAL INQUIRIES
              </h4>
              <a
                href="mailto:info@jjnutrition.com.au"
                className="font-sans text-lg lg:text-xl font-bold text-[#111827] hover:text-accent transition-colors block mb-1"
              >
                info@jjnutrition.com.au
              </a>
              <p className="text-xs text-[#555555] font-montserrat">
                Direct practitioner inbox
              </p>
            </div>

            {/* Group 3: Consultation Hours */}
            <div className="px-4 lg:px-6 flex flex-col items-center">
              <div className="mb-3 flex items-center justify-center text-black">
                <AppleClockIcon className="w-5 h-5" />
              </div>
              <h4 className="font-montserrat text-xs font-medium uppercase tracking-wider text-[#555555] mb-1.5">
                CONSULTATION HOURS
              </h4>
              <p className="font-sans text-lg lg:text-xl font-bold text-[#111827] mb-1">
                Mon – Fri: 9am – 5pm
              </p>
              <p className="text-xs text-[#555555] font-montserrat">
                Sat: 9am – 5pm (Australia/Sydney)
              </p>
            </div>
          </div>

          {/* MOBILE (< md) — Stacked Vertically with Subtle Separators */}
          <div className="flex md:hidden flex-col divide-y divide-[#CDE0F3] text-center">
            {/* Group 1: Telehealth Phone */}
            <div className="pb-6 flex flex-col items-center">
              <div className="mb-2.5 flex items-center justify-center text-black">
                <ApplePhoneIcon className="w-5 h-5" />
              </div>
              <h4 className="font-montserrat text-xs sm:text-xs font-medium uppercase tracking-wider text-[#555555] mb-1">
                TELEHEALTH PHONE
              </h4>
              <a
                href="tel:0416177347"
                className="font-sans text-xl sm:text-lg font-bold text-[#111827] hover:text-accent transition-colors block mb-0.5"
              >
                0416 177 347
              </a>
              <p className="text-sm sm:text-xs text-[#555555] font-montserrat">
                +61 416 177 347 (International)
              </p>
            </div>

            {/* Group 2: Clinical Inquiries */}
            <div className="py-6 flex flex-col items-center">
              <div className="mb-2.5 flex items-center justify-center text-black">
                <AppleMailIcon className="w-5 h-5" />
              </div>
              <h4 className="font-montserrat text-xs sm:text-xs font-medium uppercase tracking-wider text-[#555555] mb-1">
                CLINICAL INQUIRIES
              </h4>
              <a
                href="mailto:info@jjnutrition.com.au"
                className="font-sans text-xl sm:text-lg font-bold text-[#111827] hover:text-accent transition-colors block mb-0.5"
              >
                info@jjnutrition.com.au
              </a>
              <p className="text-sm sm:text-xs text-[#555555] font-montserrat">
                Direct practitioner inbox
              </p>
            </div>

            {/* Group 3: Consultation Hours */}
            <div className="pt-6 flex flex-col items-center">
              <div className="mb-2.5 flex items-center justify-center text-black">
                <AppleClockIcon className="w-5 h-5" />
              </div>
              <h4 className="font-montserrat text-xs sm:text-xs font-medium uppercase tracking-wider text-[#555555] mb-1">
                CONSULTATION HOURS
              </h4>
              <p className="font-sans text-xl sm:text-lg font-bold text-[#111827] mb-0.5">
                Mon – Fri: 9am – 5pm
              </p>
              <p className="text-sm sm:text-xs text-[#555555] font-montserrat">
                Sat: 9am – 5pm (Australia/Sydney)
              </p>
            </div>
          </div>

          {/* 2. SECOND — Centered 3-Button Action Row: Whatsapp — Book a Consultation — Facetime */}
          <div className="mt-8 sm:mt-10 pt-7 sm:pt-8 border-t border-slate-200/70">
            <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
              {/* WhatsApp Pill Button (Left) */}
              <a
                href="https://wa.me/61452616863?text=Hello%20Selvi%2C%20I%20would%20like%20to%20enquire%20about%20a%20JJ%20Nutrition%20consultation."
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-slate-900 hover:bg-[#044AA3] text-white font-montserrat font-semibold text-sm tracking-wide transition-all duration-200 shadow-sm hover:shadow-md active:scale-[0.98]"
              >
                Whatsapp
              </a>

              {/* Book a Consultation Button (Center) */}
              <motion.button
                type="button"
                onClick={onBookNow}
                whileHover={shouldReduceMotion ? {} : { y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="group relative h-[52px] inline-flex items-center justify-between gap-4 rounded-full bg-[#044AA3] hover:bg-[#033A82] pl-6 pr-1.5 py-1.5 shadow-[0_4px_16px_rgba(4,74,163,0.30)] hover:shadow-[0_6px_22px_rgba(3,58,130,0.40)] cursor-pointer select-none transition-all duration-200"
              >
                <span className="font-montserrat text-sm font-semibold tracking-tight text-white whitespace-nowrap">
                  Book a Consultation
                </span>
                <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center flex-shrink-0 transition-transform duration-200 group-hover:scale-105 shadow-xs">
                  <AppleArrowUpRightIcon className="w-4 h-4 text-[#044AA3] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </span>
              </motion.button>

              {/* Google Review Pill Button (Right — replaces FaceTime) */}
              <a
                href="https://g.page/r/CZR3O1rWv1aTEBM/review"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[#044AA3] hover:bg-[#0789D2] text-white font-montserrat font-semibold text-sm tracking-wide transition-all duration-200 shadow-[0_4px_14px_rgba(4,74,163,0.22)] hover:shadow-[0_6px_18px_rgba(7,137,210,0.28)] active:scale-[0.98]"
              >
                Google Review
              </a>
            </div>
          </div>
        </motion.div>

      </div>
    </section>
  );
};
