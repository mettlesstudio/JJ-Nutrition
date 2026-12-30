import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { CLINICAL_SERVICES, ClinicalService } from '../../data/clinicalData';
import { EdgeDecorItem } from '../decorative/FloatingDecorItem';

interface ServicesOverviewSectionProps {
  onSelectService?: (service: ClinicalService) => void;
  onBookService: (serviceId: string) => void;
}

// Curated botanical and nutritional artwork for the 10 clinical protocols
const PROTOCOL_IMAGES: Record<string, string> = {
  // 01 Heart Health: Mediterranean omega-3 / avocado / seeds / olive oil
  'cardiovascular-combo':
    'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=1200&q=80',
  // 02 Detox and Weight Loss: Raw rainbow metabolic detox greens & vegetables
  'detox-weight-loss':
    'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=1200&q=80',
  // 03 Bone Health: Calcium-dense dark leafy greens, legumes & mineral-rich whole foods
  'bone-health':
    'https://images.unsplash.com/photo-1498837167922-ddd27525d352?auto=format&fit=crop&w=1200&q=80',
  // 04 Energy Enhancement: Sun-drenched sliced golden citrus & oranges for mitochondrial vitality
  'energy-enhancement':
    'https://images.unsplash.com/photo-1582979512210-99b6a53386f9?auto=format&fit=crop&w=1200&q=80',
  // 05 Insomnia Support: Serene linen bedroom ambiance & peaceful evening sleep calm (no animals)
  'insomnia-support':
    'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=1200&q=80',
  // 06 Anxiety Support: Soothing herbal chamomile tea with lavender blossoms & calming botanicals
  'anxiety-support':
    'https://images.unsplash.com/photo-1514733670139-4d87a1941d55?auto=format&fit=crop&w=1200&q=80',
  // 07 Ulcer Management & Healing: Warm restorative mucosal-soothing broth with fresh herbs & seeds
  'ulcer-healing':
    'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=1200&q=80',
  // 08 Alcohol Weaning Support: Crystal glass of sparkling water infused with fresh lemon, lime & mint
  'alcohol-weaning':
    'https://images.unsplash.com/photo-1621263764928-df1444c5e859?auto=format&fit=crop&w=1200&q=80',
  // 09 Iron Deficiency / Anaemia: Sliced ruby pomegranates brimming with iron & cellular antioxidants
  'iron-deficiency':
    'https://images.unsplash.com/photo-1541344999736-83eca272f6fc?auto=format&fit=crop&w=1200&q=80',
  // 10 Prostate Health: Fresh vine-ripened red tomatoes rich in cellular protective lycopene
  'prostate-health':
    'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=1200&q=80',
  // 11 Enhanced Immunity for All: Existing antioxidant berries & botanical seeds cluster
  'enhanced-immunity': '/images/floating/cluster-berries-seeds.png',
};

// Tailored concise copy for mobile screens to eliminate in-card scrolling
interface MobileProtocolData {
  tagline: string;
  description: string;
  outcomes: string[];
  synergists: string[];
  idealFor: string;
}

const MOBILE_PROTOCOL_CONTENT: Record<string, MobileProtocolData> = {
  'cardiovascular-combo': {
    tagline: 'Cardiovascular nutrition & practitioner-guided support.',
    description:
      'Focuses on heart-supportive whole foods and practitioner-guided care designed to complement your GP and regular medical check-ups.',
    outcomes: [
      'Practical nutrition strategies to support healthy vascular habits',
      'Balanced dietary planning for steady cardiovascular wellness',
    ],
    synergists: ['Cardiovascular Nutrition', 'Practitioner-Guided Support'],
    idealFor: 'Individuals seeking structured cardiovascular nutrition alongside GP care.',
  },
  'detox-weight-loss': {
    tagline: 'Sustainable nutrition & metabolic support.',
    description:
      'Food-first metabolic support focusing on sustainable nutrition, balanced meals, and realistic habits without extreme restrictions.',
    outcomes: [
      'Sustainable nutrition habits for steady weight management',
      'Balanced meal timing to support consistent daily energy',
    ],
    synergists: ['Sustainable Nutrition', 'Metabolic Support'],
    idealFor: 'Individuals seeking realistic, practitioner-guided metabolic support.',
  },
  'bone-health': {
    tagline: 'Bone strength, collagen nutrition, massage & exercise.',
    description:
      'Supports bone strength and addresses muscle weakness and pain using specific supplementation, massage techniques, exercise suggestions, practitioner-grade collagen powder, and collagen-supporting foods.',
    outcomes: [
      'Supports bone strength with targeted nutrition & supplementation',
      'Addresses muscle weakness & pain via massage and exercise',
    ],
    synergists: ['Practitioner-Grade Collagen', 'Collagen Foods', 'Massage & Exercise'],
    idealFor: 'Supporting bone strength and easing muscle weakness or discomfort.',
  },
  'energy-enhancement': {
    tagline: 'Individualised support selected after consultation.',
    description:
      'Addresses persistent tiredness with dietary strategies and practitioner-guided supplements selected for your individual needs after consultation.',
    outcomes: [
      'Steadier daily energy through tailored nutritional habits',
      'Interventions & supplements chosen after individual consultation',
    ],
    synergists: ['Individualised Assessment', 'Practitioner-Guided Supplements'],
    idealFor: 'Ongoing tiredness or low stamina needing tailored post-consult care.',
  },
  'insomnia-support': {
    tagline: 'Practitioner-only nutraceuticals, herbal teas & stress care.',
    description:
      'Combines practitioner-only nutraceuticals, teas and herbal combinations, and stress-management techniques to support restful sleep.',
    outcomes: [
      'Calmer evening routines with herbal teas & stress management',
      'Practitioner-only nutraceuticals tailored to your sleep pattern',
    ],
    synergists: ['Practitioner-Only Nutraceuticals', 'Herbal Teas', 'Stress Management'],
    idealFor: 'Difficulty winding down or interrupted sleep seeking gentle support.',
  },
  'anxiety-support': {
    tagline: 'Food, practitioner-only supplements & mind-calming techniques.',
    description:
      'Supports positive outcomes through nourishing food, practitioner-only supplements, and techniques intended to calm a racing mind while maintaining stable energy.',
    outcomes: [
      'Food & techniques intended to help calm a racing mind',
      'Practitioner-only supplements supporting stable daily energy',
    ],
    synergists: ['Calming Food Strategies', 'Practitioner-Only Supplements'],
    idealFor: 'Those seeking food, supplement & calming support for a racing mind.',
  },
  'ulcer-healing': {
    tagline: 'GP-aligned care, food, practitioner-only supplements & probiotics.',
    description:
      'Supportive digestive protocol involving your GP, gentle soothing foods, practitioner-only supplements, and specific probiotics.',
    outcomes: [
      'Safe nutrition planning coordinated with your GP’s care',
      'Gentle foods, practitioner-only supplements & specific probiotics',
    ],
    synergists: ['GP-Coordinated Care', 'Practitioner-Only Supplements', 'Specific Probiotics'],
    idealFor: 'Upper-gut discomfort or ulcer recovery alongside GP medical care.',
  },
  'alcohol-weaning': {
    tagline: 'Counselling (separate 30-min · AUD $100), food & exercise.',
    description:
      'Includes counselling, appropriate food, practitioner-only supplements, and exercise. Counselling is a separate 30-minute session costing AUD $100.',
    outcomes: [
      'Dedicated 30-min counselling session booked separately (AUD $100)',
      'Appropriate food, exercise & practitioner-only supplements',
    ],
    synergists: ['Counselling (30 min · AUD $100)', 'Food & Exercise', 'Practitioner-Only Supplements'],
    idealFor: 'Reducing alcohol intake with transparent, separate counselling & nutrition.',
  },
  'iron-deficiency': {
    tagline: 'Addressing tiredness with appropriate iron & nutrition.',
    description:
      'Addresses tiredness and low iron through an appropriate, well-tolerated form of iron alongside iron-supporting food and nutrition.',
    outcomes: [
      'Appropriate form of iron selected to suit your tolerance',
      'Iron-supporting food & nutrition to help address tiredness',
    ],
    synergists: ['Appropriate Form of Iron', 'Iron-Rich Food & Nutrition'],
    idealFor: 'Ongoing tiredness or low iron levels needing tailored iron & food support.',
  },
  'prostate-health': {
    tagline: 'Weight-management techniques, prostate & continence support.',
    description:
      'Focuses on weight-loss and weight-management techniques alongside supporting prostate health and urinary continence. Supplementation may be prescribed where appropriate after assessment.',
    outcomes: [
      'Weight-management techniques supporting prostate & pelvic comfort',
      'Targeted support for prostate health and urinary continence',
    ],
    synergists: ['Weight Management', 'Urinary Continence Support', 'Post-Assessment Care'],
    idealFor: 'Men seeking weight management and support for prostate & urinary health.',
  },
  'enhanced-immunity': {
    tagline: 'Strengthening Immunity. Empowering Health.',
    description:
      'In an era of recurrent influenza and viral infections, JJ Nutrition supports cellular immune function and natural defences through personalised nutrition, targeted supplementation, functional foods, and lifestyle interventions.',
    outcomes: [
      'Empowers individuals to nourish, protect, and optimise health from within',
      'Supports natural defence mechanisms and cellular immune resilience',
    ],
    synergists: ['Personalised Nutrition', 'Functional Foods', 'Targeted Supplementation'],
    idealFor: 'Anyone seeking personalised support for stronger immune resilience.',
  },
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

// Cubic Hermite smoothstep for magnetic dwell on each protocol
function smoothstep(val: number): number {
  return val * val * (3 - 2 * val);
}

export const ServicesOverviewSection: React.FC<ServicesOverviewSectionProps> = ({
  onBookService,
}) => {
  const runwayRef = useRef<HTMLDivElement>(null);
  const rafIdRef = useRef<number | null>(null);
  const targetProgressRef = useRef<number>(0);
  const currentProgressRef = useRef<number>(0);
  const isIntersectingRef = useRef<boolean>(true);
  const isRunningRef = useRef<boolean>(false);

  // Viewport dimensions
  const [dimensions, setDimensions] = useState<{ W: number; H: number }>({
    W: typeof window !== 'undefined' ? window.innerWidth : 1440,
    H: typeof window !== 'undefined' ? window.innerHeight : 900,
  });

  // Animated interpolated progress (A)
  const [interpolatedProgress, setInterpolatedProgress] = useState<number>(0);

  // Clinical Services derived from clinicalData.ts (all 11 protocols)
  const services = useMemo(() => CLINICAL_SERVICES, []);
  const totalSteps = services.length;
  const isMobile = dimensions.W < 768;

  // Reduced motion preference
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mediaQuery.matches);
    const listener = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mediaQuery.addEventListener('change', listener);
    return () => mediaQuery.removeEventListener('change', listener);
  }, []);

  // Update scroll progress & dimensions
  const updateScrollProgress = useCallback(() => {
    const el = runwayRef.current;
    const W = window.innerWidth || 1440;
    const H = window.innerHeight || 900;

    if (el) {
      const rect = el.getBoundingClientRect();
      const scrollableDistance = rect.height - H;
      const progress = scrollableDistance > 0 ? -rect.top / scrollableDistance : 0;
      targetProgressRef.current = clamp(progress, 0, 1);
    }

    setDimensions((prev) => (prev.W !== W || prev.H !== H ? { W, H } : prev));
  }, []);

  // Smooth RAF update loop
  useEffect(() => {
    const onScroll = () => updateScrollProgress();
    const onResize = () => updateScrollProgress();

    const loop = () => {
      if (!isIntersectingRef.current) {
        isRunningRef.current = false;
        return;
      }

      updateScrollProgress();

      const target = targetProgressRef.current;
      const current = currentProgressRef.current;
      const scrollEase = reducedMotion ? 1 : 0.09;
      let nextProgress = current + (target - current) * scrollEase;

      if (Math.abs(target - nextProgress) < 0.0004) {
        nextProgress = target;
      }

      if (Math.abs(nextProgress - current) > 0.00005) {
        currentProgressRef.current = nextProgress;
        setInterpolatedProgress(nextProgress);
      }

      isRunningRef.current = true;
      rafIdRef.current = requestAnimationFrame(loop);
    };

    const startLoop = () => {
      if (!isRunningRef.current) {
        isRunningRef.current = true;
        rafIdRef.current = requestAnimationFrame(loop);
      }
    };

    const stopLoop = () => {
      if (isRunningRef.current && rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        isRunningRef.current = false;
      }
    };

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
          (entries) => {
            const isVisible = !!entries[0]?.isIntersecting;
            isIntersectingRef.current = isVisible;
            if (isVisible) startLoop();
            else stopLoop();
          },
          { threshold: 0 }
        )
        : null;

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);

    if (observer && runwayRef.current) {
      observer.observe(runwayRef.current);
    }

    updateScrollProgress();
    startLoop();

    return () => {
      stopLoop();
      if (observer) observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [updateScrollProgress, reducedMotion]);

  // Smooth scroll navigation to a specific protocol step
  const scrollToStep = useCallback(
    (index: number) => {
      const el = runwayRef.current;
      if (!el) return;

      const H = dimensions.H;
      const scrollableDistance = el.offsetHeight - H;
      const runwayTop = window.scrollY + el.getBoundingClientRect().top;
      const targetY = Math.round(
        runwayTop + (index / (totalSteps - 1 || 1)) * scrollableDistance
      );

      const startY = window.scrollY;
      const diff = targetY - startY;

      if (Math.abs(diff) < 2) return;

      if (reducedMotion) {
        window.scrollTo(0, targetY);
        return;
      }

      const startTime = performance.now();
      const easeInOutQuad = (t: number) =>
        t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;

      const animateScroll = (now: number) => {
        const elapsed = Math.min(1, (now - startTime) / 750);
        window.scrollTo(0, startY + diff * easeInOutQuad(elapsed));
        if (elapsed < 1) {
          requestAnimationFrame(animateScroll);
        }
      };

      requestAnimationFrame(animateScroll);
    },
    [dimensions.H, totalSteps, reducedMotion]
  );

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const el = runwayRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.top > 1 || rect.bottom < dimensions.H - 1) return;

      const currentStep = Math.round(currentProgressRef.current * (totalSteps - 1));
      let nextStep = currentStep;

      switch (e.key) {
        case 'ArrowDown':
        case 'ArrowRight':
        case 'PageDown':
          nextStep = Math.min(totalSteps - 1, currentStep + 1);
          break;
        case 'ArrowUp':
        case 'ArrowLeft':
        case 'PageUp':
          nextStep = Math.max(0, currentStep - 1);
          break;
        case 'Home':
          nextStep = 0;
          break;
        case 'End':
          nextStep = totalSteps - 1;
          break;
        default:
          return;
      }

      if (nextStep !== currentStep) {
        e.preventDefault();
        scrollToStep(nextStep);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [scrollToStep, totalSteps, dimensions.H]);

  // Compute magnetic smoothstep step coordinate A
  const At = interpolatedProgress * (totalSteps - 1);
  const jt = Math.min(Math.max(totalSteps - 2, 0), Math.floor(At));
  const Mt = At - jt;
  const Nt = Mt < 0.34 ? 0 : Mt > 0.66 ? 1 : smoothstep((Mt - 0.34) / 0.32);
  const A = jt + Nt;

  // Geometry for Rotary Arc & Wheel (Desktop/iPad)
  const { W, H } = dimensions;
  const circleLeftPct = -10;
  const circleRadiusPct = 32;
  const stepDegrees = 16.5;

  const centerX = (circleLeftPct / 100) * W;
  const centerY = H * 0.5;
  const radius = (circleRadiusPct / 100) * W;
  const circumference = 2 * Math.PI * radius;

  // Arc path progress
  const arcProgress = ((stepDegrees * A) / 360) * circumference;

  // Compute rotary button positions
  const rotaryButtons = useMemo(() => {
    const buttons = [];
    for (let i = 0; i < totalSteps; i++) {
      const angleDeg = (i - A) * stepDegrees;
      const angleRad = (angleDeg * Math.PI) / 180;
      const x = centerX + radius * Math.cos(angleRad);
      const y = centerY - radius * Math.sin(angleRad);
      const dist = Math.abs(i - A);
      const scale = clamp(1.12 - 0.11 * dist, 0.66, 1.12);
      const rot = angleDeg * 0.85;
      const bgAlpha = clamp(1.25 - 1.9 * dist, 0, 1);
      const ringAlpha = (1 - bgAlpha) * clamp(0.5 - 0.09 * dist, 0.2, 0.5);

      buttons.push({ x, y, scale, rot, bgAlpha, ringAlpha });
    }
    return buttons;
  }, [A, totalSteps, stepDegrees, centerX, centerY, radius]);

  return (
    <section
      id="services"
      className="bg-transparent relative z-10 overflow-visible"
      aria-label="Clinical Nutrition & Care"
    >
      {/* ============================================================== */}
      {/* 1. SECTION HEADER (Desktop & iPad >= 768px: Cleanly above layout) */}
      {/* ============================================================== */}
      <div className="hidden md:block max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center pt-8 pb-3 md:pt-12 md:pb-4">
        <h2 className="font-heading font-medium text-[32px] md:text-[44px] lg:text-[50px] text-[#10243D] leading-tight">
          <span>Clinical Nutrition</span>{' '}
          <span className="text-[#044AA3]">&amp; Care</span>
        </h2>
      </div>

      {/* ============================================================== */}
      {/* 2. FRAMER SCROLL SERVICES RUNWAY CONTAINER                     */}
      {/* Desktop/iPad: 540vh runway | Mobile: 380svh runway             */}
      {/* ============================================================== */}
      <div
        ref={runwayRef}
        className="relative w-full h-[380svh] md:h-[540vh]"
        style={reducedMotion ? { height: 'auto' } : undefined}
      >
        {/* ============================================================ */}
        {/* PINNED STICKY STAGE (100svh Viewport Lock)                   */}
        {/* ============================================================ */}
        <div className="sticky top-0 h-[100svh] w-full overflow-hidden select-none">
          {/* Strict outer-edge 1/4 cropped nutrition graphics (Above card content without covering buttons) */}
          <EdgeDecorItem
            side="left"
            top="bottom-8 md:bottom-10"
            src="/images/floating/cluster-roots-citrus.png"
            alt="Ginger, turmeric, star anise and citrus cluster"
            sizeClass="w-48 md:w-64 lg:w-76 xl:w-84"
            zIndexClass="z-30"
            className="hidden md:block"
            initialRotate={-15}
            duration={5.2}
          />

          {/* Subtle Ambient Background Gradient matching JJ Nutrition aesthetic */}
          <div
            className="absolute inset-0 pointer-events-none z-0"
            style={{
              background:
                'radial-gradient(circle at 18% 50%, rgba(232, 245, 252, 0.45) 0%, rgba(255, 255, 255, 0.1) 60%, transparent 100%)',
            }}
          />

          {/* ========================================================== */}
          {/* DESKTOP & IPAD ROTARY ARC & WHEEL (!isMobile >= 768px)     */}
          {/* ========================================================== */}
          {!isMobile && (
            <>
              {/* SVG Arc Track & Active Progress Stroke */}
              <svg
                style={{
                  position: 'absolute',
                  left: centerX - radius,
                  top: centerY - radius,
                  width: radius * 2,
                  height: radius * 2,
                  overflow: 'visible',
                  zIndex: 3,
                  pointerEvents: 'none',
                }}
                viewBox={`0 0 ${radius * 2} ${radius * 2}`}
                preserveAspectRatio="none"
              >
                {/* Static Faint Guide Circle */}
                <circle
                  cx={radius}
                  cy={radius}
                  r={radius}
                  fill="none"
                  stroke="rgba(4, 74, 163, 0.12)"
                  strokeWidth={1.5}
                />
                {/* Animated Active Progress Arc */}
                <circle
                  cx={radius}
                  cy={radius}
                  r={radius}
                  fill="none"
                  stroke="#044AA3"
                  strokeWidth={3.5}
                  strokeLinecap="round"
                  strokeDasharray={`${arcProgress} ${circumference}`}
                />
              </svg>

              {/* Rotary Number Buttons on the Arc */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  zIndex: 5,
                  pointerEvents: 'none',
                }}
              >
                {services.map((service, index) => {
                  const btn = rotaryButtons[index];
                  return (
                    <button
                      key={`rotary-btn-${service.id}`}
                      type="button"
                      onClick={() => scrollToStep(index)}
                      aria-label={`Go to protocol ${service.number}`}
                      onFocus={(e) => {
                        e.currentTarget.style.outline = '2px solid #044AA3';
                      }}
                      onBlur={(e) => {
                        e.currentTarget.style.outline = 'none';
                      }}
                      style={{
                        position: 'absolute',
                        left: btn.x,
                        top: btn.y,
                        width: 66,
                        height: 66,
                        transform: `translate(-50%, -50%) rotate(${btn.rot}deg) scale(${btn.scale})`,
                        transformOrigin: 'center center',
                        pointerEvents: 'auto',
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                        userSelect: 'none',
                        outline: 'none',
                      }}
                    >
                      {/* Circular Base */}
                      <div className="absolute inset-0 rounded-full bg-white shadow-xs" />
                      {/* Active Background (#044AA3 Brand Blue) */}
                      <div
                        className="absolute inset-0 rounded-full bg-[#044AA3]"
                        style={{
                          opacity: btn.bgAlpha,
                          boxShadow:
                            btn.bgAlpha > 0.5
                              ? '0 10px 28px rgba(4, 74, 163, 0.32)'
                              : 'none',
                        }}
                      />
                      {/* Inactive Pale Ring */}
                      <div
                        className="absolute inset-0 rounded-full border-[1.4px] border-[#10243D]"
                        style={{ opacity: btn.ringAlpha }}
                      />
                      {/* Inactive Dark Navy Number */}
                      <div
                        className="absolute inset-0 flex items-center justify-center font-mono text-[17px] font-semibold tracking-wider text-[#10243D]"
                        style={{ opacity: 1 - btn.bgAlpha }}
                      >
                        {service.number}
                      </div>
                      {/* Active White Number */}
                      <div
                        className="absolute inset-0 flex items-center justify-center font-mono text-[17px] font-semibold tracking-wider text-white"
                        style={{ opacity: btn.bgAlpha }}
                      >
                        {service.number}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* ========================================================== */}
          {/* DESKTOP & IPAD FULL-HEIGHT EDGE-BLEED FADING PHOTO         */}
          {/* Clean photography, full-height, dissolving seamlessly left */}
          {/* ========================================================== */}
          {!isMobile && (
            <div
              className="absolute inset-y-0 right-0 w-[46%] xl:w-[48%] pointer-events-none z-0 overflow-hidden"
              style={{
                maskImage:
                  'linear-gradient(to right, transparent 0%, rgba(0, 0, 0, 0.35) 28%, rgba(0, 0, 0, 0.85) 55%, black 100%)',
                WebkitMaskImage:
                  'linear-gradient(to right, transparent 0%, rgba(0, 0, 0, 0.35) 28%, rgba(0, 0, 0, 0.85) 55%, black 100%)',
              }}
            >
              {services.map((service, index) => {
                const dist = Math.abs(index - A);
                const opacity = clamp(1 - 1.5 * dist, 0, 1);
                return (
                  <div
                    key={`edge-bleed-photo-${service.id}`}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      opacity,
                      transition: 'opacity 0.08s linear',
                      willChange: 'opacity',
                    }}
                  >
                    <img
                      src={
                        PROTOCOL_IMAGES[service.id] ||
                        PROTOCOL_IMAGES['cardiovascular-combo']
                      }
                      alt=""
                      className="w-full h-full object-cover object-center"
                    />
                  </div>
                );
              })}
            </div>
          )}

          {/* ========================================================== */}
          {/* DESKTOP & IPAD CENTER CONTENT LAYER (Desktop >= 768px)     */}
          {/* Streamlined editorial typography & Book Consultation CTA   */}
          {/* ========================================================== */}
          {!isMobile && (
            <div
              style={{
                position: 'absolute',
                left: '28%',
                top: '50%',
                width: '42%',
                maxWidth: 660,
                zIndex: 10,
              }}
            >
              {services.map((service, index) => {
                const dist = Math.abs(index - A);
                const opacity = clamp(1 - 1.7 * dist, 0, 1);
                const translateY = (index - A) * 80;
                return (
                  <div
                    key={`content-${service.id}`}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      opacity,
                      transform: `translateY(calc(-50% + ${translateY}px))`,
                      pointerEvents: opacity > 0.6 ? 'auto' : 'none',
                      transition: 'opacity 0.05s linear',
                      willChange: 'transform, opacity',
                    }}
                    className="space-y-5 lg:space-y-6"
                  >
                    {/* Protocol Title */}
                    <h3 className="font-heading font-medium text-4xl md:text-[42px] lg:text-[54px] xl:text-[64px] text-black leading-[1.08] tracking-tight">
                      {service.title}
                    </h3>

                    {/* Clinical Subtitle / Tagline */}
                    <p className="text-[#044AA3] font-montserrat font-semibold text-lg md:text-xl lg:text-2xl leading-snug">
                      {service.tagline}
                    </p>

                    {/* Description */}
                    <p className="text-black font-montserrat text-base md:text-lg lg:text-[21px] xl:text-[22px] leading-relaxed max-w-2xl font-normal">
                      {service.description}
                    </p>

                    {/* Book Consultation CTA Button */}
                    <div className="pt-2">
                      <button
                        onClick={() => onBookService(service.id)}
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
                );
              })}
            </div>
          )}

          {/* ========================================================== */}
          {/* MOBILE RESPONSIVE SCROLL SERVICES (isMobile < 768px)       */}
          {/* Top Section Heading, Top-to-Bottom Fading Card Photo,      */}
          {/* Zero Internal Scrolling, Compact Balanced Card Density     */}
          {/* ========================================================== */}
          {isMobile && (
            <div
              className="relative w-full h-full flex flex-col justify-between px-3 xs:px-3.5 py-2 xs:py-2.5"
              style={{ height: 'calc(100svh - 16px)' }}
            >
              {/* Top: Section Heading */}
              <div className="text-center pt-1 pb-2 px-2 flex-shrink-0">
                <h2 className="font-heading font-medium text-3xl xs:text-[32px] sm:text-4xl text-[#10243D] leading-tight">
                  <span>Clinical Nutrition</span>{' '}
                  <span className="text-[#044AA3]">&amp; Care</span>
                </h2>
              </div>

              {/* Middle: Clean Mobile Protocol Card with Zero Internal Scrolling */}
              <div className="relative flex-1 w-full max-w-md mx-auto min-h-0 overflow-hidden my-1">
                {services.map((service, index) => {
                  const dist = Math.abs(index - A);
                  const opacity = clamp(1 - 1.7 * dist, 0, 1);
                  const translateY = (index - A) * 40;
                  const mobileData = MOBILE_PROTOCOL_CONTENT[service.id];
                  const mobileTagline = mobileData?.tagline || service.tagline;
                  const mobileDesc = mobileData?.description || service.description;

                  return (
                    <div
                      key={`mobile-content-${service.id}`}
                      style={{
                        position: 'absolute',
                        inset: 0,
                        opacity,
                        transform: `translateY(${translateY}px)`,
                        pointerEvents: opacity > 0.6 ? 'auto' : 'none',
                        transition: 'opacity 0.05s linear',
                        willChange: 'transform, opacity',
                      }}
                      className="relative rounded-3xl overflow-hidden border border-[#DCE8F1] shadow-lg bg-white flex flex-col justify-between p-6 xs:p-7 h-full"
                    >
                      {/* Top-to-Bottom Fading Protocol Photo flush at top edge */}
                      <div
                        className="absolute top-0 inset-x-0 h-52 xs:h-56 pointer-events-none z-0 rounded-t-3xl overflow-hidden"
                        style={{
                          maskImage:
                            'linear-gradient(to bottom, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0.32) 60%, transparent 100%)',
                          WebkitMaskImage:
                            'linear-gradient(to bottom, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0.32) 60%, transparent 100%)',
                        }}
                      >
                        <img
                          src={
                            PROTOCOL_IMAGES[service.id] ||
                            PROTOCOL_IMAGES['cardiovascular-combo']
                          }
                          alt=""
                          className="w-full h-full object-cover object-top"
                        />
                      </div>

                      {/* Foreground Content with Zero Internal Scrolling */}
                      <div className="relative z-10 flex flex-col justify-between h-full overflow-hidden">
                        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4 xs:space-y-5">
                          {/* Protocol Title */}
                          <h3 className="font-heading font-medium text-3xl xs:text-[34px] sm:text-4xl text-black leading-[1.08] tracking-tight">
                            {service.title}
                          </h3>

                          {/* Clinical Subtitle / Tagline */}
                          <p className="text-[#044AA3] font-montserrat font-semibold text-lg xs:text-[19px] sm:text-xl leading-snug">
                            {mobileTagline}
                          </p>

                          {/* Main Description Paragraph */}
                          <p className="text-black font-montserrat text-[17px] xs:text-[18px] sm:text-[19px] leading-relaxed font-normal">
                            {mobileDesc}
                          </p>
                        </div>

                        {/* Large Book Consultation CTA Button */}
                        <div className="pt-4 border-t border-[#DCE8F1]/80 flex justify-center mt-2 flex-shrink-0">
                          <button
                            onClick={() => onBookService(service.id)}
                            className="w-full group relative h-[52px] inline-flex items-center justify-between gap-4 rounded-full bg-[#044AA3] hover:bg-[#033A82] pl-6 pr-1.5 py-1.5 shadow-[0_4px_16px_rgba(4,74,163,0.30)] hover:shadow-[0_6px_22px_rgba(3,58,130,0.40)] cursor-pointer select-none active:scale-[0.98] transition-all duration-200"
                          >
                            <span className="font-montserrat text-sm font-semibold tracking-tight text-white whitespace-nowrap mx-auto pl-6">
                              Book Consultation
                            </span>
                            <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center flex-shrink-0 transition-transform duration-200 group-hover:scale-105 shadow-xs">
                              <ArrowUpRight className="w-4.5 h-4.5 text-[#044AA3] stroke-[2.4] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </div>
      </div>
    </section>
  );
};
