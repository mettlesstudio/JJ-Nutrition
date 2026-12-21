import React, { useRef } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  useSpring,
} from 'framer-motion';
import { AboutDNAAnimation } from '../decorative/AboutDNAAnimation';
import { EdgeDecorItem } from '../decorative/FloatingDecorItem';

export const EpigeneticsSection: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const shouldReduceMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 88%', 'end 22%'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 24,
    mass: 0.5,
    restDelta: 0.001,
  });

  // Scroll-drawn thick DNA helix animation
  const dnaProgress = useTransform(smoothProgress, [0.05, 0.85], [0, 1]);

  return (
    <section
      ref={sectionRef}
      id="epigenetics"
      className="relative z-30 bg-[#E0F2FE] border-y border-sky-200 py-16 sm:py-20 lg:py-24 overflow-x-clip select-none"
      aria-label="Empowering Healthier Gene Expression"
    >
      {/* Bounded DNA Background Wrapper (Clips DNA top/bottom without clipping section's bottom-right PNG) */}
      <div
        className="absolute inset-0 overflow-hidden pointer-events-none select-none z-[1]"
        aria-hidden="true"
      >
        <div
          className="absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0 md:right-[8%] lg:right-[12%] xl:right-[15%] w-full md:w-[38%] lg:w-[36%] h-[540px] sm:h-[620px] md:h-[680px] scale-[1.35] md:scale-125 lg:scale-[1.35] opacity-35 md:opacity-90 saturate-100 brightness-110 md:saturate-150 md:brightness-90"
        >
          <AboutDNAAnimation
            targetRef={sectionRef}
            externalProgress={shouldReduceMotion ? undefined : dnaProgress}
            variant="bold"
            className="w-full h-full inset-0"
          />
        </div>
      </div>

      {/* Bottom-Right Floating Botanical Edge Accent (Topmost layer across section boundary) */}
      <EdgeDecorItem
        side="right"
        top="-bottom-10 sm:-bottom-12 md:-bottom-14"
        src="/images/floating/cluster-berries-seeds.png"
        alt="Wild berries, seeds, and pomegranate cluster"
        initialRotate={14}
        sizeClass="w-28 sm:w-36 md:w-44 lg:w-52"
        zIndexClass="z-50"
        duration={5.6}
        delay={0.6}
      />

      {/* Foreground Content: Centered on Mobile, Centered Two-Column Left-Aligned on Tablet & Desktop */}
      <div className="max-w-7xl md:max-w-4xl lg:max-w-5xl max-w-full mx-auto px-6 sm:px-8 md:px-10 lg:px-12 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-8 md:gap-8 lg:gap-10">
          <motion.div
            initial={shouldReduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="md:col-span-7 text-center md:text-left"
          >
            <h2 className="font-heading font-medium text-2xl xs:text-3xl sm:text-4xl md:text-5xl text-slate-900 leading-tight tracking-tight mb-5 sm:mb-6">
              EMPOWERING HEALTHIER{' '}
              <span className="text-[#044AA3]">GENE EXPRESSION</span>
            </h2>

            <div className="space-y-4 sm:space-y-5 font-montserrat text-base sm:text-lg md:text-xl font-medium text-[#10243D] leading-relaxed max-w-2xl mx-auto md:mx-0">
              <p>
                Epigenetics explores how nutrition, lifestyle and environmental factors influence
                gene activity without altering the underlying DNA sequence.
              </p>
              <p>
                At JJ Nutrition, we recognise the important relationship between nutrition,
                lifestyle and gene expression, incorporating these principles into our personalised
                approach to nutritional wellbeing.
              </p>
            </div>
          </motion.div>

          {/* Right Spacer Column on Tablet & Desktop for Clean Separation from DNA */}
          <div className="hidden md:block md:col-span-5" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
};
