import React, { useRef, useState, useEffect } from 'react';
import { motion, useMotionValue, useAnimationFrame, useReducedMotion } from 'framer-motion';
import { AUTHENTIC_PARTNERS } from '../../data/clinicalData';

/**
 * Optically calibrated metrics for tightly trimmed monochrome partner logos:
 * Each logo's max-width and height are proportioned to its exact artwork aspect ratio,
 * guaranteeing equal visual weight, crisp legibility (especially on mobile), and zero distortion.
 */
interface LogoMetric {
  maxW: string;
  hClass: string;
}

const PARTNER_METRICS: Record<string, LogoMetric> = {
  'Australian Natural Therapists Association': {
    maxW: 'max-w-[200px] sm:max-w-[240px] md:max-w-[230px] lg:max-w-[280px]',
    hClass: 'h-14 sm:h-16 md:h-16 lg:h-20',
  },
  'Complementary Medicine Association': {
    // Visual asset: Designs for Health
    maxW: 'max-w-[140px] sm:max-w-[160px] md:max-w-[150px] lg:max-w-[180px]',
    hClass: 'h-16 sm:h-20 md:h-[76px] lg:h-24',
  },
  'Metagenics Clinical Range': {
    // Visual asset: Paragon Healthcare
    maxW: 'max-w-[140px] sm:max-w-[160px] md:max-w-[150px] lg:max-w-[180px]',
    hClass: 'h-16 sm:h-20 md:h-[76px] lg:h-24',
  },
  'BioCeuticals Practitioner Support': {
    maxW: 'max-w-[220px] sm:max-w-[260px] md:max-w-[240px] lg:max-w-[300px]',
    hClass: 'h-14 sm:h-16 md:h-16 lg:h-20',
  },
  'Orthoplex Clinical Research': {
    maxW: 'max-w-[260px] sm:max-w-[300px] md:max-w-[275px] lg:max-w-[340px]',
    hClass: 'h-14 sm:h-16 md:h-16 lg:h-20',
  },
  'Nutrition Care Pharmaceuticals': {
    maxW: 'max-w-[240px] sm:max-w-[280px] md:max-w-[260px] lg:max-w-[320px]',
    hClass: 'h-14 sm:h-16 md:h-16 lg:h-20',
  },
  'Eagle Natural Health': {
    maxW: 'max-w-[84px] sm:max-w-[96px] md:max-w-[92px] lg:max-w-[112px]',
    hClass: 'h-14 sm:h-16 md:h-16 lg:h-20',
  },
  'MediHerb Herbal Formulations': {
    maxW: 'max-w-[220px] sm:max-w-[260px] md:max-w-[240px] lg:max-w-[300px]',
    hClass: 'h-14 sm:h-16 md:h-16 lg:h-20',
  },
  'Designs for Health Science': {
    // Visual asset: Integria Healthcare
    maxW: 'max-w-[140px] sm:max-w-[160px] md:max-w-[150px] lg:max-w-[180px]',
    hClass: 'h-16 sm:h-20 md:h-[76px] lg:h-24',
  },
  'RN Labs Functional Medicine': {
    maxW: 'max-w-[260px] sm:max-w-[310px] md:max-w-[290px] lg:max-w-[360px]',
    hClass: 'h-14 sm:h-16 md:h-16 lg:h-20',
  },
  'Flordis Integrative Health': {
    maxW: 'max-w-[240px] sm:max-w-[280px] md:max-w-[260px] lg:max-w-[320px]',
    hClass: 'h-14 sm:h-16 md:h-16 lg:h-20',
  },
};

export const MarqueeSection: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();
  const [isHovered, setIsHovered] = useState(false);
  const groupRef = useRef<HTMLDivElement>(null);
  const [groupWidth, setGroupWidth] = useState<number>(0);
  const x = useMotionValue(0);

  // ResizeObserver guarantees exact subpixel rendered width even after images load or screen resizes
  useEffect(() => {
    if (!groupRef.current) return;
    const observer = new ResizeObserver(() => {
      if (groupRef.current) {
        const w = groupRef.current.offsetWidth;
        if (w > 0) {
          setGroupWidth(w);
        }
      }
    });
    observer.observe(groupRef.current);
    return () => observer.disconnect();
  }, []);

  // Frame-by-frame continuous linear movement (no CSS keyframe restarts or boundary gaps)
  useAnimationFrame((_, delta) => {
    if (shouldReduceMotion || isHovered || groupWidth <= 0) return;

    // Refined constant editorial velocity (~35px per second)
    const speedPxPerMs = 0.035;
    const moveBy = delta * speedPxPerMs;

    let nextX = x.get() - moveBy;
    // Seamless mathematical modulo wrap: when shifted by exactly 1 complete group width, wrap cleanly
    if (nextX <= -groupWidth) {
      nextX += groupWidth;
    }
    x.set(nextX);
  });

  const renderLogoGroup = (groupIdx: number, isMeasuringGroup = false) => (
    <div
      key={`group-${groupIdx}`}
      ref={isMeasuringGroup ? groupRef : undefined}
      className="flex items-center gap-20 sm:gap-28 md:gap-20 lg:gap-32 flex-shrink-0 pr-20 sm:pr-28 md:pr-20 lg:pr-32"
      aria-hidden={!isMeasuringGroup}
    >
      {AUTHENTIC_PARTNERS.map((partner) => {
        const metric = PARTNER_METRICS[partner.name] || {
          maxW: 'max-w-[240px] sm:max-w-[280px] md:max-w-[260px] lg:max-w-[320px]',
          hClass: 'h-14 sm:h-16 md:h-16 lg:h-20',
        };

        return (
          <div
            key={`${groupIdx}-${partner.name}`}
            className="flex items-center justify-center flex-shrink-0 transition-opacity duration-300 opacity-70 hover:opacity-100"
            title={partner.name}
          >
            <div className={`flex items-center justify-center ${metric.hClass} ${metric.maxW} w-auto`}>
              <img
                src={partner.src}
                alt={partner.name}
                loading="eager"
                decoding="sync"
                className="max-h-full max-w-full w-auto h-auto object-contain select-none pointer-events-none"
                onError={(e) => {
                  const target = e.target as HTMLElement;
                  target.style.display = 'none';
                  if (target.parentElement) {
                    const textSpan = document.createElement('span');
                    textSpan.className = 'font-montserrat text-xs font-normal tracking-wide text-navy/70 whitespace-nowrap';
                    textSpan.innerText = partner.name;
                    target.parentElement.appendChild(textSpan);
                  }
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <section className="bg-transparent border-y border-border-blue/60 py-12 sm:py-14 md:py-8 lg:py-14 select-none relative overflow-hidden">
      {/* Refined Understated Heading: "Partners" in Montserrat Regular */}
      <div className="max-w-7xl mx-auto px-4 mb-6 sm:mb-8 md:mb-5 lg:mb-8 text-center">
        <h3 className="font-subheading font-normal text-xs sm:text-[13px] tracking-[0.06em] text-slate/85 uppercase">
          Partners
        </h3>
      </div>

      {/* Horizontal Continuous Marquee Track */}
      <div
        className="relative flex overflow-hidden w-full"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {/* Soft edge masks for smooth lateral gradient fade */}
        <div className="absolute left-0 top-0 bottom-0 w-12 sm:w-20 md:w-28 bg-gradient-to-r from-[#F7FAFD] to-transparent z-10 pointer-events-none" />
        <div className="absolute right-0 top-0 bottom-0 w-12 sm:w-20 md:w-28 bg-gradient-to-l from-[#F7FAFD] to-transparent z-10 pointer-events-none" />

        {/* Seamless Multi-Group Continuous Animation */}
        <motion.div
          style={{ x }}
          className="flex items-center whitespace-nowrap will-change-transform py-1.5"
        >
          {/* 4 Identical Consecutive Groups: Guarantees 100% gapless coverage on all viewports up to 4K displays */}
          {[0, 1, 2, 3].map((idx) => renderLogoGroup(idx, idx === 0))}
        </motion.div>
      </div>
    </section>
  );
};
