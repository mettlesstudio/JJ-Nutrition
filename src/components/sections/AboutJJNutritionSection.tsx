import React, { useRef, useMemo } from 'react';
import { motion, useInView, useReducedMotion, Variants } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { FloatingScienceNode, EdgeDecorItem } from '../decorative/FloatingDecorItem';

interface AboutJJNutritionSectionProps {
  onExploreServices?: () => void;
  onBookNow?: () => void;
  onNavigatePractitioner?: () => void;
}

const ABOUT_PARAGRAPHS = [
  'At JJ Nutrition, we believe in nourishing the body, supporting efficient nutrient absorption and promoting healthy adaptation to lifestyle and environmental influences.',
  'Through personalised nutritional guidance and appropriate supplement recommendations, we aim to support cellular health, normal immune function and overall wellbeing.',
];

// Deterministic pseudo-random tilt generator (±2.2 deg) for organic word pop
function getWordTilt(index: number): number {
  const t = Math.sin(index * 13.37) * 43758.5453;
  const val = (t - Math.floor(t)) * 2 - 1;
  return Number((val * 2.2).toFixed(1));
}

export const AboutJJNutritionSection: React.FC<AboutJJNutritionSectionProps> = ({
  onNavigatePractitioner,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const isInView = useInView(sectionRef, { once: true, amount: 0.25 });

  const paragraphWords = useMemo(
    () => ABOUT_PARAGRAPHS.map((p) => p.trim().split(/\s+/)),
    []
  );

  // Word-by-word reveal variants mimicking two26.studio GSAP scrub/reveal
  const wordVariants: Variants = {
    hidden: {
      color: 'rgba(16, 36, 61, 0.22)',
      scale: 1,
      y: 0,
      rotate: 0,
    },
    visible: (custom: { index: number; tilt: number; shouldReduceMotion: boolean }) => {
      if (custom.shouldReduceMotion) {
        return {
          color: '#10243D',
          scale: 1,
          y: 0,
          rotate: 0,
          transition: { duration: 0 },
        };
      }
      const delay = custom.index * 0.042;
      return {
        color: ['rgba(16, 36, 61, 0.22)', '#044AA3', '#10243D'],
        scale: [1, 1.07, 1],
        y: [0, -2, 0],
        rotate: [0, custom.tilt, 0],
        transition: {
          duration: 0.52,
          delay,
          ease: [0.25, 1, 0.5, 1] as [number, number, number, number],
        },
      };
    },
  };

  return (
    <section
      id="about"
      ref={sectionRef}
      aria-label="About JJ Nutrition"
      className="relative w-full min-h-[60vh] sm:min-h-[70vh] lg:min-h-[80vh] flex items-center justify-center select-none scroll-mt-0 py-20 sm:py-24 md:py-28 lg:py-32 bg-transparent overflow-x-clip"
    >
      {/* ============================================================== */}
      {/* LAYER 2: TRANSPARENT DNA PATTERN BACKGROUND (UPSIDE DOWN)       */}
      {/* Flipped vertically so circular arch curves upward from bottom  */}
      {/* Mobile (< md): scaled down subtly; Tablet/Desktop: exact cover */}
      {/* ============================================================== */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none select-none z-[1] opacity-100 scale-y-[-1] bg-[length:145%_auto] sm:bg-[length:125%_auto] md:bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: `url('/dnapattern.webp')`,
        }}
      />

      {/* ============================================================== */}
      {/* STRICT OUTER-EDGE FLUSH CROPPED NUTRITION GRAPHICS (~1/4 OUT) */}
      {/* ============================================================== */}
      <EdgeDecorItem
        side="left"
        top="top-2 sm:top-4 md:top-6 lg:top-8"
        src="/images/floating/cluster-avocado-greens.png"
        alt="Fresh avocado and microgreens cluster"
        initialRotate={-16}
        duration={5.2}
      />

      {/* Subtle scientific molecular & DNA nodes */}
      <FloatingScienceNode
        type="molecule"
        size={46}
        className="absolute top-24 right-12 sm:right-20 md:right-28"
        initialRotate={20}
        opacity={0.18}
        duration={6.0}
        hideOnMobile
      />
      <FloatingScienceNode
        type="dna"
        size={50}
        className="absolute bottom-28 left-10 sm:left-16 md:left-24"
        initialRotate={-25}
        opacity={0.16}
        duration={6.5}
        delay={1.2}
        hideOnMobile
      />

      {/* ============================================================== */}
      {/* LAYER 3: FOREGROUND EDITORIAL CONTENT (relative z-10)          */}
      {/* ============================================================== */}
      <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 md:px-10 flex flex-col items-center justify-center text-center">
        {/* Small Heading Above Main About Paragraph */}
        <motion.h2
          initial={{ opacity: shouldReduceMotion ? 1 : 0, y: shouldReduceMotion ? 0 : 12 }}
          animate={isInView ? { opacity: 1, y: 0 } : { opacity: shouldReduceMotion ? 1 : 0, y: shouldReduceMotion ? 0 : 12 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="font-montserrat text-xs sm:text-sm md:text-[15px] font-semibold tracking-wide text-[#044AA3] mb-5 sm:mb-6 md:mb-8 text-center"
        >
          Our Philosophy
        </motion.h2>

        {/* 1. Large Centered Statement Typography (Clean Upright Sans-Serif, Zero Italics) */}
        <div className="relative w-full max-w-4xl md:max-w-5xl mx-auto space-y-5 sm:space-y-6">
          {paragraphWords.map((pWords, pIdx) => {
            const wordOffset = pIdx === 0 ? 0 : paragraphWords[0].length;
            return (
              <p
                key={pIdx}
                className="font-montserrat font-bold not-italic [font-style:normal] tracking-tight text-center text-2xl xs:text-3xl sm:text-4xl md:text-[44px] lg:text-[48px] xl:text-[52px] leading-[1.18] sm:leading-[1.15] md:leading-[1.12] select-text"
              >
                {pWords.map((word, index) => {
                  const globalIdx = wordOffset + index;
                  return (
                    <motion.span
                      key={`${word}-${globalIdx}`}
                      variants={wordVariants}
                      initial="hidden"
                      animate={isInView ? 'visible' : 'hidden'}
                      custom={{
                        index: globalIdx,
                        tilt: getWordTilt(globalIdx),
                        shouldReduceMotion,
                      }}
                      className="inline-block mr-[0.24em] last:mr-0 origin-center not-italic [font-style:normal]"
                    >
                      {word}
                    </motion.span>
                  );
                })}
              </p>
            );
          })}
        </div>

        {/* 2. Link to Dedicated About the Practitioner Page */}
        {onNavigatePractitioner && (
          <motion.div
            initial={{ opacity: shouldReduceMotion ? 1 : 0, y: shouldReduceMotion ? 0 : 12 }}
            animate={
              isInView
                ? { opacity: 1, y: 0 }
                : { opacity: shouldReduceMotion ? 1 : 0, y: shouldReduceMotion ? 0 : 12 }
            }
            transition={{ duration: shouldReduceMotion ? 0 : 0.55, delay: shouldReduceMotion ? 0 : 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="mt-10 sm:mt-12"
          >
            <button
              type="button"
              onClick={onNavigatePractitioner}
              className="group relative h-[50px] sm:h-[52px] inline-flex items-center justify-between gap-3.5 sm:gap-4 rounded-full bg-[#044AA3] hover:bg-[#033a82] text-white pl-6 pr-1.5 py-1.5 shadow-[0_4px_16px_rgba(4,74,163,0.30)] hover:shadow-[0_6px_22px_rgba(3,58,130,0.40)] font-montserrat text-sm sm:text-[15px] font-semibold tracking-tight transition-all duration-200 cursor-pointer select-none active:scale-[0.98]"
            >
              <span>Meet Practitioner</span>
              <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center flex-shrink-0 transition-transform duration-200 group-hover:scale-105 shadow-xs">
                <ArrowUpRight className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-[#044AA3] stroke-[2.4] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </span>
            </button>
          </motion.div>
        )}
      </div>
    </section>
  );
};
