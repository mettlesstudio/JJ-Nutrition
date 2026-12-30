import React, { useState, useRef, useEffect } from 'react';
import {
  motion,
  useReducedMotion,
  useMotionValue,
  useAnimationFrame,
  useScroll,
  useTransform,
  useSpring,
} from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { CONSULTATION_TIERS } from '../../data/clinicalData';

interface ConsultationPricingSectionProps {
  onSelectTier: (tierId: string) => void;
}

const PRICING_MARQUEE_ITEMS = [
  '30-Minute Consultation · AUD $100',
  '60-Minute Consultation · AUD $200',
  '1-on-1 Telehealth with Practitioner Selvi',
  'Personalised Biochemical & Nutritional Protocol',
];

export const ConsultationPricingSection: React.FC<ConsultationPricingSectionProps> = ({
  onSelectTier,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const shouldReduceMotion = useReducedMotion();

  // Choreographed 4-stage scroll timeline
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 65%', 'end end'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 110,
    damping: 26,
    restDelta: 0.001,
  });

  // Stage 1 (0.15 -> 0.40): Main editorial heading above marquee
  const headingOpacity = useTransform(smoothProgress, [0.15, 0.40], [0, 1]);
  const headingY = useTransform(smoothProgress, [0.15, 0.40], [24, 0]);

  // Stage 2 (0.32 -> 0.55): Slow-scrolling pricing marquee strip
  const marqueeOpacity = useTransform(smoothProgress, [0.32, 0.55], [0, 1]);
  const marqueeY = useTransform(smoothProgress, [0.32, 0.55], [-14, 0]);

  // Stage 3 (0.50 -> 0.78): Two consultation cards
  const cardsOpacity = useTransform(smoothProgress, [0.50, 0.78], [0, 1]);
  const cardsY = useTransform(smoothProgress, [0.50, 0.78], [32, 0]);
  const cardsScale = useTransform(smoothProgress, [0.50, 0.78], [0.96, 1]);

  // Slow-scrolling marquee state (matches MarqueeSection physics)
  const [isMarqueeHovered, setIsMarqueeHovered] = useState(false);
  const groupRef = useRef<HTMLDivElement>(null);
  const [groupWidth, setGroupWidth] = useState<number>(0);
  const x = useMotionValue(0);

  useEffect(() => {
    if (!groupRef.current) return;
    const observer = new ResizeObserver(() => {
      if (groupRef.current) {
        const w = groupRef.current.offsetWidth;
        if (w > 0) setGroupWidth(w);
      }
    });
    observer.observe(groupRef.current);
    return () => observer.disconnect();
  }, []);

  useAnimationFrame((_, delta) => {
    if (shouldReduceMotion || isMarqueeHovered || groupWidth <= 0) return;
    const speedPxPerMs = 0.035;
    let nextX = x.get() - delta * speedPxPerMs;
    if (nextX <= -groupWidth) {
      nextX += groupWidth;
    }
    x.set(nextX);
  });

  const renderMarqueeGroup = (groupIdx: number, isMeasuring = false) => (
    <div
      key={`pricing-marquee-group-${groupIdx}`}
      ref={isMeasuring ? groupRef : undefined}
      className="flex items-center gap-8 sm:gap-12 flex-shrink-0 pr-8 sm:pr-12"
      aria-hidden={!isMeasuring}
    >
      {PRICING_MARQUEE_ITEMS.map((item, idx) => (
        <div key={idx} className="flex items-center gap-8 sm:gap-12 flex-shrink-0">
          <span className="font-montserrat text-base sm:text-lg font-bold tracking-wide text-white whitespace-nowrap">
            {item}
          </span>
          <span className="w-2 h-2 rounded-full bg-white/60 flex-shrink-0" />
        </div>
      ))}
    </div>
  );

  return (
    <section
      ref={sectionRef}
      id="consultations"
      className="relative min-h-[185vh] sm:min-h-[195vh] bg-transparent overflow-x-clip scroll-mt-20 md:scroll-mt-28"
      aria-label="Clinical Consultation Packages"
    >
      {/* Sticky Viewport Frame for Sequential Reveal */}
      <div className="sticky top-0 min-h-[100dvh] w-full flex flex-col justify-center py-12 sm:py-16 md:py-20 overflow-hidden">
        {/* Mobile-only subtle top-left decorative cluster confined to Consultations */}
        <motion.img
          src="/images/floating/cluster-roots-citrus.png"
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          draggable={false}
          animate={
            shouldReduceMotion
              ? { rotate: -12 }
              : { y: [-4, 4, -4], rotate: [-14, -10, -14] }
          }
          transition={{ repeat: Infinity, duration: 5.2, ease: 'easeInOut' }}
          className="md:hidden pointer-events-none select-none absolute top-2 -left-4 w-20 h-auto object-contain opacity-75 z-0"
        />

        {/* Stage 1: Section Heading Above Marquee */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 w-full">
          <div className="text-center max-w-3xl mx-auto mb-8 sm:mb-10 lg:mb-12">
            <motion.h2
              style={shouldReduceMotion ? { opacity: 1, y: 0 } : { opacity: headingOpacity, y: headingY }}
              className="font-heading font-medium text-3xl sm:text-4xl md:text-5xl lg:text-[56px] text-[#10243D] normal-case leading-tight"
            >
              Select Your Consultation{' '}
              <span className="text-[#044AA3] font-medium">&amp; Begin Your Recovery</span>
            </motion.h2>
          </div>
        </div>

        {/* Stage 3: Slow-Scrolling Pricing Marquee Strip */}
        <motion.div
          style={shouldReduceMotion ? { opacity: 1, y: 0 } : { opacity: marqueeOpacity, y: marqueeY }}
          className="relative z-10 w-full py-5 sm:py-6 mb-10 sm:mb-12 bg-[#044AA3] border-y border-[#033B85] overflow-x-clip select-none"
          onMouseEnter={() => setIsMarqueeHovered(true)}
          onMouseLeave={() => setIsMarqueeHovered(false)}
        >
          <div className="relative flex overflow-hidden">
            <motion.div style={{ x }} className="flex items-center will-change-transform">
              {renderMarqueeGroup(0, true)}
              {renderMarqueeGroup(1)}
              {renderMarqueeGroup(2)}
            </motion.div>
          </div>
        </motion.div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 w-full">
          {/* ============================================================== */}
          {/* Stage 4: Two Consultation Cards (30-Min AUD $100 & 60-Min $200)*/}
          {/* ============================================================== */}
          <motion.div
            style={
              shouldReduceMotion
                ? { opacity: 1, y: 0, scale: 1 }
                : { opacity: cardsOpacity, y: cardsY, scale: cardsScale }
            }
            className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 lg:gap-10 max-w-4xl mx-auto items-stretch"
          >
            {CONSULTATION_TIERS.map((tier) => {
              const isThirtyMin = tier.id === '30-min-consult';

              return (
                <motion.div
                  key={tier.id}
                  whileHover={shouldReduceMotion ? {} : { y: -3 }}
                  transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                  className={`rounded-3xl min-h-[300px] sm:min-h-[340px] md:min-h-[360px] py-8 px-7 sm:py-9 sm:px-8 lg:py-10 lg:px-9 bg-white border shadow-[0_14px_34px_rgba(4,74,163,0.14)] hover:shadow-[0_20px_44px_rgba(4,74,163,0.20)] transition-all duration-300 flex flex-col items-start text-left relative justify-between ${
                    tier.isPopular ? 'border-[#044AA3]/40 ring-1 ring-[#044AA3]/15' : 'border-sky-200'
                  }`}
                >
                  {/* Top Block: Left-Aligned Simple Card Typography */}
                  <div className="w-full flex flex-col items-start text-left">
                    {/* 1. Plan Name */}
                    <h3 className="font-montserrat font-semibold text-xl sm:text-2xl text-[#10243D] leading-tight mb-3 [font-synthesis-style:none]">
                      {tier.name}
                    </h3>

                    {/* 2. Price */}
                    <div className="mb-4 flex items-baseline justify-start">
                      <span className="font-montserrat text-4xl sm:text-5xl lg:text-[52px] font-bold text-[#044AA3] tracking-tight">
                        AUD ${tier.priceAUD}
                      </span>
                    </div>

                    {/* 3. Concise Sub-Paragraph */}
                    <p className="font-montserrat text-[15px] sm:text-[15.5px] text-[#334155] font-normal leading-relaxed mb-7 lg:mb-8">
                      {isThirtyMin
                        ? 'Focused 1-on-1 clinical check-in, targeted nutrition guidance, and practical next steps.'
                        : 'In-depth clinical assessment, personalised nutritional & lifestyle protocol, and tailored guidance.'}
                    </p>
                  </div>

                  {/* 3. Book Now CTA Button */}
                  <div className="w-full mt-auto">
                    <motion.button
                      type="button"
                      onClick={() => onSelectTier(tier.id)}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.98 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className={
                        isThirtyMin
                          ? 'w-full group inline-flex items-center justify-between gap-3 pl-6 pr-2 py-2.5 rounded-full bg-white hover:bg-[#F3F9FD] text-[#044AA3] border border-[#044AA3]/30 hover:border-[#044AA3]/60 transition-all duration-300 shadow-[0_8px_20px_rgba(4,74,163,0.16)] hover:shadow-[0_12px_26px_rgba(4,74,163,0.24)] cursor-pointer select-none min-h-[54px]'
                          : 'w-full group inline-flex items-center justify-between gap-3 pl-6 pr-2 py-2.5 rounded-full bg-[#044AA3] text-white hover:bg-[#0789D2] transition-all duration-300 shadow-[0_8px_22px_rgba(4,74,163,0.32)] hover:shadow-[0_12px_28px_rgba(7,137,210,0.40)] cursor-pointer select-none min-h-[54px]'
                      }
                    >
                      <span className="font-montserrat text-base sm:text-lg font-semibold tracking-wide mx-auto">
                        Book Now
                      </span>
                      <span
                        className={
                          isThirtyMin
                            ? 'w-9 h-9 rounded-full bg-[#044AA3] flex items-center justify-center transition-all duration-300 flex-shrink-0 group-hover:scale-105'
                            : 'w-9 h-9 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-300 flex-shrink-0'
                        }
                      >
                        <ArrowUpRight className="w-5 h-5 text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                      </span>
                    </motion.button>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        </div>
      </div>
    </section>
  );
};
