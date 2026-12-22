import React, { useRef, useState } from 'react';
import {
  motion,
  useScroll,
  useMotionValueEvent,
  useReducedMotion,
} from 'framer-motion';

interface PrincipleStep {
  number: number;
  title: string;
  description: string;
}

const PRINCIPLES: PrincipleStep[] = [
  {
    number: 1,
    title: 'Nourish',
    description:
      'Provide the body with essential nutrients to support cellular function, nutritional balance and normal immune function.',
  },
  {
    number: 2,
    title: 'Absorb',
    description:
      'Support healthy digestion, nutrient absorption and assimilation, enabling the body to utilise essential nutrients effectively.',
  },
  {
    number: 3,
    title: 'Adapt',
    description:
      'Encourage positive lifestyle and environmental influences that support healthy physiological responses and gene expression.',
  },
  {
    number: 4,
    title: 'Thrive',
    description:
      'Empower individuals to pursue better health, resilience and overall wellbeing through personalised nutrition and lifestyle guidance.',
  },
];

// Scroll progress thresholds for each step (0 -> 1)
const STEP_THRESHOLDS = [0.14, 0.35, 0.57, 0.78];

export const FourPrinciplesSection: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const shouldReduceMotion = useReducedMotion();
  const [activeCount, setActiveCount] = useState<number>(shouldReduceMotion ? 4 : 0);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 82%', 'center 42%'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    if (shouldReduceMotion) {
      setActiveCount(4);
      return;
    }
    let count = 0;
    for (const threshold of STEP_THRESHOLDS) {
      if (latest >= threshold) {
        count += 1;
      }
    }
    setActiveCount(count);
  });

  return (
    <section
      ref={sectionRef}
      id="four-principles"
      aria-label="Our Four Principles"
      className="relative w-full py-10 md:py-12 lg:py-10 lg:min-h-0 bg-transparent overflow-x-clip select-none"
    >
      {/* Tablet-Only Static Upside-Down DNA Pattern Layer (Hidden on mobile & desktop) */}
      <div
        aria-hidden="true"
        className="hidden md:flex lg:hidden absolute inset-0 z-0 overflow-hidden pointer-events-none select-none items-center justify-center"
      >
        <img
          src="/dnapattern.webp"
          alt=""
          loading="lazy"
          decoding="async"
          style={{ transform: 'rotate(180deg) translateZ(0)' }}
          className="w-[82%] max-w-[300px] sm:w-[90%] md:w-full md:max-w-3xl mx-auto h-auto object-contain opacity-90 sm:opacity-95 mix-blend-multiply pointer-events-none select-none"
        />
      </div>

      {/* Overlapping Top-Left Floating Botanical PNG bridging with About section above */}
      <img
        src="/images/floating/ginger-turmeric.png"
        alt=""
        aria-hidden="true"
        className="absolute -top-10 sm:-top-14 lg:-top-16 -left-4 sm:-left-6 w-24 sm:w-32 md:w-36 lg:w-44 h-auto object-contain z-20 pointer-events-none select-none rotate-12"
      />

      <div className="w-full flex flex-col justify-center">
        <div className="max-w-7xl max-w-full mx-auto px-4 sm:px-6 lg:px-10 w-full relative z-10">
          {/* Small Heading Above Timeline */}
          <h2 className="relative z-10 font-montserrat text-xs sm:text-sm md:text-[15px] font-semibold tracking-wide text-[#044AA3] text-center mb-8 sm:mb-10">
            Our Four Principles
          </h2>

          {/* ============================================================== */}
          {/* 1. MOBILE (< md / < 768px): Center Vertical Line + Zigzag      */}
          {/* ============================================================== */}
          <div className="flex flex-col md:hidden space-y-6">
            {PRINCIPLES.map((step, idx) => {
              const isActive = shouldReduceMotion || activeCount >= idx + 1;
              const isNextActive = shouldReduceMotion || activeCount >= idx + 2;
              const isContentRight = idx % 2 === 0; // 1 (NOURISH) & 3 (ADAPT) -> right; 2 & 4 -> left

              return (
                <div
                  key={`mobile-step-${step.number}`}
                  className="relative grid grid-cols-[1fr_auto_1fr] items-start gap-3.5 sm:gap-5"
                >
                  {/* Left Column: Content for Step 2 & Step 4 */}
                  {isContentRight ? (
                    <div />
                  ) : (
                    <motion.div
                      initial={false}
                      animate={{
                        opacity: isActive ? 1 : 0,
                        x: isActive ? 0 : -12,
                      }}
                      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                      className="text-right pt-1"
                    >
                      <h3 className="font-montserrat font-bold text-base sm:text-lg tracking-wide text-[#044AA3] mb-1.5">
                        {step.title}
                      </h3>
                      <p className="font-montserrat font-medium text-base leading-relaxed text-black">
                        {step.description}
                      </p>
                    </motion.div>
                  )}

                  {/* Center Column: Disc + Vertical Connector to Next Disc */}
                  <div className="relative flex flex-col items-center self-stretch">
                    <motion.div
                      initial={false}
                      animate={{ scale: isActive ? 1 : 0.94 }}
                      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                      className={`relative z-20 w-12 h-12 rounded-full flex items-center justify-center font-montserrat font-bold text-base border-2 transition-colors duration-300 flex-shrink-0 ${
                        isActive
                          ? 'bg-[#044AA3] text-white border-[#044AA3] shadow-[0_6px_18px_rgba(4,74,163,0.30)]'
                          : 'bg-slate-100 text-slate-400 border-slate-300'
                      }`}
                    >
                      {step.number}
                    </motion.div>

                    {idx < PRINCIPLES.length - 1 && (
                      <div
                        aria-hidden="true"
                        className="w-[2px] flex-1 min-h-[44px] -mb-6 bg-slate-200 relative overflow-hidden"
                      >
                        <motion.div
                          initial={false}
                          animate={{ scaleY: isNextActive ? 1 : 0 }}
                          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                          style={{ transformOrigin: 'top center' }}
                          className="w-full h-full bg-[#044AA3]"
                        />
                      </div>
                    )}
                  </div>

                  {/* Right Column: Content for Step 1 & Step 3 */}
                  {isContentRight ? (
                    <motion.div
                      initial={false}
                      animate={{
                        opacity: isActive ? 1 : 0,
                        x: isActive ? 0 : 12,
                      }}
                      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                      className="text-left pt-1"
                    >
                      <h3 className="font-montserrat font-bold text-base sm:text-lg tracking-wide text-[#044AA3] mb-1.5">
                        {step.title}
                      </h3>
                      <p className="font-montserrat font-medium text-base leading-relaxed text-black">
                        {step.description}
                      </p>
                    </motion.div>
                  ) : (
                    <div />
                  )}
                </div>
              );
            })}
          </div>

          {/* ============================================================== */}
          {/* 2. TABLET / IPAD (md: 768px-1023px): 2x2 Grid + S-Curve        */}
          {/* ============================================================== */}
          <div className="hidden md:grid lg:hidden grid-cols-2 gap-x-10 gap-y-10 relative">
            {/* S-Curve Connector from Disc 2 (top-right) to Disc 3 (bottom-left) - Permanently muted grey */}
            <svg
              aria-hidden="true"
              viewBox="0 0 500 230"
              preserveAspectRatio="none"
              className="pointer-events-none absolute left-[25%] w-[50%] top-[68px] h-[230px] z-[1] overflow-visible"
            >
              <path
                d="M 500 0 C 500 120, 0 110, 0 230"
                fill="none"
                stroke="#CBD5E1"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>

            {PRINCIPLES.map((step, idx) => {
              const isActive = shouldReduceMotion || activeCount >= idx + 1;
              const isNextActive = shouldReduceMotion || activeCount >= idx + 2;
              const isHorizontalConnector = idx === 0 || idx === 2; // 1->2 and 3->4

              return (
                <div
                  key={`tablet-step-${step.number}`}
                  className={`relative flex flex-col items-center text-center ${
                    idx < 2 ? 'min-h-[190px]' : ''
                  }`}
                >
                  {/* Principle Title Above Disc */}
                  <motion.h3
                    initial={false}
                    animate={{
                      opacity: isActive ? 1 : 0,
                      y: isActive ? 0 : 10,
                    }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    className="relative z-10 font-montserrat font-bold text-lg tracking-wide text-[#044AA3] mb-3 min-h-[28px] flex items-center justify-center"
                  >
                    {step.title}
                  </motion.h3>

                  {/* Disc Row with Horizontal Connector for 1->2 and 3->4 */}
                  <div className="relative w-full flex items-center justify-center mb-4">
                    {isHorizontalConnector && (
                      <div
                        aria-hidden="true"
                        className="absolute left-1/2 top-1/2 -translate-y-1/2 w-[calc(100%+2.5rem)] h-[2px] bg-slate-200 z-[1]"
                      >
                        <motion.div
                          initial={false}
                          animate={{ scaleX: isNextActive ? 1 : 0 }}
                          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                          style={{ transformOrigin: 'left center' }}
                          className="w-full h-full bg-[#044AA3]"
                        />
                      </div>
                    )}

                    <motion.div
                      initial={false}
                      animate={{ scale: isActive ? 1 : 0.94 }}
                      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                      className={`relative z-20 w-14 h-14 rounded-full flex items-center justify-center font-montserrat font-bold text-lg border-2 transition-colors duration-400 ${
                        isActive
                          ? 'bg-[#044AA3] text-white border-[#044AA3] shadow-[0_8px_22px_rgba(4,74,163,0.32)]'
                          : 'bg-slate-100 text-slate-400 border-slate-300'
                      }`}
                    >
                      {step.number}
                    </motion.div>
                  </div>

                  {/* Description Below Disc */}
                  <motion.p
                    initial={false}
                    animate={{
                      opacity: isActive ? 1 : 0,
                      y: isActive ? 0 : 12,
                    }}
                    transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                    className="relative z-10 font-montserrat font-medium text-base sm:text-lg leading-relaxed text-black max-w-xs mx-auto"
                  >
                    {step.description}
                  </motion.p>
                </div>
              );
            })}
          </div>

          {/* ============================================================== */}
          {/* 3. DESKTOP (lg: >= 1024px): 4-Column Horizontal Timeline       */}
          {/* ============================================================== */}
          <div className="hidden lg:grid grid-cols-4 gap-6 items-start relative">
            {PRINCIPLES.map((step, idx) => {
              const isActive = shouldReduceMotion || activeCount >= idx + 1;
              const isNextActive = shouldReduceMotion || activeCount >= idx + 2;

              return (
                <div
                  key={`desktop-step-${step.number}`}
                  className="relative flex flex-col items-center text-center"
                >
                  {/* Principle Title Above Disc */}
                  <motion.h3
                    initial={false}
                    animate={{
                      opacity: isActive ? 1 : 0,
                      y: isActive ? 0 : 10,
                    }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    className="relative z-10 font-montserrat font-bold text-lg sm:text-xl tracking-wide text-[#044AA3] mb-4 min-h-[28px] flex items-center justify-center"
                  >
                    {step.title}
                  </motion.h3>

                  {/* Disc Row with Horizontal Connector to Next Disc */}
                  <div className="relative w-full flex items-center justify-center mb-5">
                    {idx < PRINCIPLES.length - 1 && (
                      <div
                        aria-hidden="true"
                        className="absolute left-1/2 top-1/2 -translate-y-1/2 w-[calc(100%+1.5rem)] h-[2px] bg-slate-200 z-[1]"
                      >
                        <motion.div
                          initial={false}
                          animate={{ scaleX: isNextActive ? 1 : 0 }}
                          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                          style={{ transformOrigin: 'left center' }}
                          className="w-full h-full bg-[#044AA3]"
                        />
                      </div>
                    )}

                    {/* Numbered Disc */}
                    <motion.div
                      initial={false}
                      animate={{
                        scale: isActive ? 1 : 0.94,
                      }}
                      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                      className={`relative z-20 w-16 h-16 rounded-full flex items-center justify-center font-montserrat font-bold text-xl border-2 transition-colors duration-400 ${
                        isActive
                          ? 'bg-[#044AA3] text-white border-[#044AA3] shadow-[0_8px_22px_rgba(4,74,163,0.32)]'
                          : 'bg-slate-100 text-slate-400 border-slate-300'
                      }`}
                    >
                      {step.number}
                    </motion.div>
                  </div>

                  {/* Description Below Disc */}
                  <motion.p
                    initial={false}
                    animate={{
                      opacity: isActive ? 1 : 0,
                      y: isActive ? 0 : 12,
                    }}
                    transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                    className="relative z-10 font-montserrat font-medium text-base sm:text-lg leading-relaxed text-black max-w-xs mx-auto"
                  >
                    {step.description}
                  </motion.p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
