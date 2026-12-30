import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useAnimationFrame,
  useInView,
  useReducedMotion,
  useScroll,
  useVelocity,
  useSpring,
  Transition,
} from 'framer-motion';
import { ArrowUpRight, RefreshCw, Star, X } from 'lucide-react';
import { PatientReview } from '../../data/clinicalData';
import { publicApi } from '../../lib/apiClient';
import { EdgeDecorItem, FloatingScienceNode } from '../decorative/FloatingDecorItem';

const GOOGLE_BUSINESS_REVIEW_URL = 'https://g.page/r/CZR3O1rWv1aTEBM/review';

// Rotating pastel card palette matching reference aesthetic
const PASTEL_PALETTE = [
  '#F6F6F6', // Soft off-white
  '#E07A5F', // Muted terracotta / warm coral
  '#A3D5BE', // Sage mint green
  '#BCBBE3', // Soft lavender / periwinkle
  '#F4B686', // Warm pastel peach
  '#F2DC79', // Warm butter yellow
];

type AnimationStage = 'initial' | 'center' | 'peeking' | 'expanding' | 'settling' | 'looping';

export const ReviewsSection: React.FC = () => {
  const [stage, setStage] = useState<AnimationStage>('looping');
  const [isPaused, setIsPaused] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedReview, setSelectedReview] = useState<{ review: PatientReview; bgColor: string } | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);

  const openReviewModal = useCallback((review: PatientReview, bgColor: string, trigger?: HTMLElement | null) => {
    if (trigger) lastTriggerRef.current = trigger;
    setSelectedReview({ review, bgColor });
  }, []);

  const closeReviewModal = useCallback(() => {
    setSelectedReview(null);
  }, []);

  // Lock background scroll, handle Escape key, manage & restore focus
  useEffect(() => {
    if (!selectedReview) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 30);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeReviewModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      lastTriggerRef.current?.focus();
    };
  }, [selectedReview, closeReviewModal]);
  const [apiReviews, setApiReviews] = useState<PatientReview[]>([]);
  const [isLoadingReviews, setIsLoadingReviews] = useState(true);
  const [reviewsError, setReviewsError] = useState(false);

  const loadReviews = useCallback(() => {
    setIsLoadingReviews(true);
    setReviewsError(false);
    publicApi
      .getReviews()
      .then((rows) => {
        setApiReviews(
          rows.map((r) => ({
            id: r.id,
            patientName: r.reviewer_name,
            location: r.location || 'Google Review',
            date: r.review_date_label || '',
            serviceFocus: 'Google Review',
            rating: r.rating,
            quoteTitle: r.quote_title || '',
            reviewText: r.review_text,
            practitionerNote: '',
          }))
        );
      })
      .catch(() => {
        setApiReviews([]);
        setReviewsError(true);
      })
      .finally(() => {
        setIsLoadingReviews(false);
      });
  }, []);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const sourceReviews = apiReviews;

  const sectionRef = useRef<HTMLDivElement>(null);
  const galleryContainerRef = useRef<HTMLDivElement>(null);
  const resumeTimeoutRef = useRef<number | null>(null);
  const hasTriggeredRef = useRef(false);

  // Early viewport trigger (10% into view, zero negative margin delay)
  const isInView = useInView(sectionRef, {
    once: true,
    amount: 0.1,
  });
  const shouldReduceMotion = useReducedMotion();

  // Screen size detection for responsive card width & gap
  const [windowWidth, setWindowWidth] = useState(
    typeof window !== 'undefined' ? window.innerWidth : 1200
  );
  const [containerWidth, setContainerWidth] = useState(1200);

  useEffect(() => {
    const handleResize = () => {
      setWindowWidth(window.innerWidth);
      if (galleryContainerRef.current) {
        setContainerWidth(galleryContainerRef.current.offsetWidth);
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const isMobile = windowWidth < 640;
  const isTablet = windowWidth >= 640 && windowWidth < 1024;

  const cardWidth = isMobile ? 300 : isTablet ? 340 : 380;
  const cardGap = isMobile ? 16 : isTablet ? 20 : 24;
  const cardSlot = cardWidth + cardGap;
  const peekDistance = isMobile ? 20 : 42;

  // Construct looping set: ensure enough items so singleSetWidth > viewport
  const { loopBase, displayItems, singleSetWidth, centerIndex } = useMemo(() => {
    if (sourceReviews.length === 0) {
      return { loopBase: [] as PatientReview[], displayItems: [] as PatientReview[], singleSetWidth: 0, centerIndex: 0 };
    }
    let base = [...sourceReviews];
    // Duplicate base until we have at least 6 cards for smooth wide looping
    while (base.length < 6 && base.length > 0) {
      base = [...base, ...sourceReviews];
    }
    // 3 full repetitions: [Copy 0 (preceding), Copy 1 (central set), Copy 2 (following)]
    const fullList = [...base, ...base, ...base];
    const setWidth = base.length * cardSlot;
    const cIndex = base.length; // First card of Copy 1 is our central Card 0!
    return { loopBase: base, displayItems: fullList, singleSetWidth: setWidth, centerIndex: cIndex };
  }, [cardSlot, sourceReviews]);

  // Horizontal track anchor: positions Item centerIndex in the exact horizontal center of the gallery
  const initialTrackX = useMemo(() => {
    const halfWidth = Math.max(0, (containerWidth - cardWidth) / 2);
    return halfWidth - centerIndex * cardSlot;
  }, [containerWidth, cardWidth, centerIndex, cardSlot]);

  // Framer Motion continuous translation value for the track
  const trackX = useMotionValue(initialTrackX);

  // Scroll-driven velocity acceleration for the horizontal marquee
  const { scrollY } = useScroll();
  const scrollVelocity = useVelocity(scrollY);
  const smoothVelocity = useSpring(scrollVelocity, {
    damping: 42,
    stiffness: 280,
  });

  // Resume automatically when clicking outside the review gallery while paused
  useEffect(() => {
    if (!isPaused) return;
    const handlePointerDownOutside = (e: PointerEvent) => {
      if (galleryContainerRef.current && !galleryContainerRef.current.contains(e.target as Node)) {
        setIsPaused(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDownOutside);
    return () => document.removeEventListener('pointerdown', handlePointerDownOutside);
  }, [isPaused]);

  // Keep trackX synchronized with initialTrackX if resized prior to looping
  useEffect(() => {
    if (stage !== 'looping') {
      trackX.set(initialTrackX);
    }
  }, [initialTrackX, stage, trackX]);

  // Snappy viewport entrance: trigger marquee immediately once in view
  useEffect(() => {
    if (!isInView || hasTriggeredRef.current) return;
    hasTriggeredRef.current = true;
    setStage('looping');
    trackX.set(initialTrackX);
  }, [isInView, initialTrackX, trackX]);

  // Helper to schedule drag release cleanup
  const scheduleResume = useCallback((delayMs = 200) => {
    if (resumeTimeoutRef.current) {
      window.clearTimeout(resumeTimeoutRef.current);
    }
    resumeTimeoutRef.current = window.setTimeout(() => {
      setIsDragging(false);
    }, delayMs);
  }, []);

  // Continuous linear animation loop using useAnimationFrame
  useAnimationFrame((_, delta) => {
    if (
      stage !== 'looping' ||
      shouldReduceMotion ||
      isPaused ||
      isDragging ||
      singleSetWidth <= 0
    ) {
      return;
    }

    // Base speed: ~32px per second, smoothly accelerated by page scroll velocity
    const clampedDelta = Math.min(delta, 50);
    const speedPxPerMs = 0.032;
    const velocityBoost = 1 + Math.min(7.5, Math.abs(smoothVelocity.get()) / 260);
    const moveBy = clampedDelta * speedPxPerMs * velocityBoost;

    let currentX = trackX.get() - moveBy;
    // Seamless wrap: when scrolled by singleSetWidth, wrap cleanly by singleSetWidth
    while (currentX <= initialTrackX - singleSetWidth) {
      currentX += singleSetWidth;
    }
    trackX.set(currentX);
  });

  /**
   * Continuous transform calculations for each card:
   * Every card i naturally sits at index * cardSlot in the flex row.
   * When transform x = -index * cardSlot, the card is physically positioned directly at the Card 0 origin!
   * As transform x -> 0, the card smoothly slides from the central stack to its resting horizontal row slot!
   */
  const getCardTransform = (index: number): {
    x: number;
    y: number;
    rotate: number;
    scale: number;
    opacity: number;
    transition?: Transition;
  } => {
    const d = index - centerIndex;
    const isCenter = d === 0;
    const isLeftPeeker = d === -1;
    const isRightPeeker = d === 1;

    // Mobile-specific compact deck scale (0.78 fits 360px-430px screens with zero clipping)
    const mobileDeckScale = 0.78;
    const centerRevealScale = isMobile ? mobileDeckScale : 1;
    const deckTuckedScale = isMobile ? mobileDeckScale * 0.94 : 0.92;
    const peekerScale = isMobile ? mobileDeckScale : 0.96;
    const expandingScale = isMobile ? mobileDeckScale : 1;

    // Stage: looping or reduced-motion -> all cards settled at resting positions (x: 0, scale: 1)
    if (stage === 'looping' || shouldReduceMotion) {
      return {
        x: 0,
        y: 0,
        rotate: 0,
        scale: 1,
        opacity: 1,
        transition: {
          type: 'spring' as const,
          stiffness: 160,
          damping: 22,
        },
      };
    }

    // Stage: settling -> Cards have unfolded horizontally; on mobile, smoothly scale up to full 1.0 display size
    if (stage === 'settling') {
      return {
        x: 0,
        y: 0,
        rotate: 0,
        scale: 1,
        opacity: 1,
        transition: isMobile
          ? {
            type: 'spring' as const,
            stiffness: 120,
            damping: 18,
            mass: 0.8,
          }
          : {
            duration: 0.1,
          },
      };
    }

    // Stage: initial -> all cards tucked behind Center at visual offset 0 (x = -d * cardSlot)
    if (stage === 'initial') {
      return {
        x: -d * cardSlot,
        y: 16,
        rotate: 0,
        scale: isMobile ? mobileDeckScale * 0.9 : 0.88,
        opacity: 0,
        transition: { duration: 0.1 },
      };
    }

    // Stage: center -> Center card reveals smoothly; all others remain tucked behind Center card
    if (stage === 'center') {
      if (isCenter) {
        return {
          x: 0,
          y: 0,
          rotate: 0,
          scale: centerRevealScale,
          opacity: 1,
          transition: {
            duration: 0.65,
            ease: [0.16, 1, 0.3, 1],
          },
        };
      }
      return {
        x: -d * cardSlot,
        y: 0,
        rotate: 0,
        scale: deckTuckedScale,
        opacity: 0,
        transition: { duration: 0.2 },
      };
    }

    // Stage: peeking -> Left peeker peeks left (-peekDistance, -4.5deg / -5deg); Right peeker peeks right (+peekDistance, +4.5deg / +5deg)
    if (stage === 'peeking') {
      const peekerRotation = isMobile ? 4.5 : 5;
      if (isCenter) {
        return {
          x: 0,
          y: 0,
          rotate: 0,
          scale: centerRevealScale,
          opacity: 1,
          transition: { duration: 0.4 },
        };
      }
      if (isLeftPeeker) {
        // Natural flex offset is -cardSlot relative to Center.
        // To visually place card at -peekDistance: (-cardSlot) + x = -peekDistance => x = cardSlot - peekDistance
        return {
          x: cardSlot - peekDistance,
          y: 0,
          rotate: -peekerRotation,
          scale: peekerScale,
          opacity: 1,
          transition: {
            type: 'spring' as const,
            stiffness: 150,
            damping: 18,
          },
        };
      }
      if (isRightPeeker) {
        // Natural flex offset is +cardSlot relative to Center.
        // To visually place card at +peekDistance: (+cardSlot) + x = +peekDistance => x = -cardSlot + peekDistance
        return {
          x: -cardSlot + peekDistance,
          y: 0,
          rotate: peekerRotation,
          scale: peekerScale,
          opacity: 1,
          transition: {
            type: 'spring' as const,
            stiffness: 150,
            damping: 18,
          },
        };
      }
      // Other cards (|d| >= 2) stay tucked behind Center card
      return {
        x: -d * cardSlot,
        y: 0,
        rotate: 0,
        scale: deckTuckedScale,
        opacity: 0,
        transition: { duration: 0.2 },
      };
    }

    // Stage: expanding -> ALL cards smoothly emerge from the central stack into their horizontal row slots (x: 0)
    if (stage === 'expanding') {
      const absD = Math.abs(d);
      const staggerDelay = isCenter ? 0 : isLeftPeeker || isRightPeeker ? 0.04 : 0.08 + (absD - 2) * 0.06;
      return {
        x: 0,
        y: 0,
        rotate: 0,
        scale: expandingScale,
        opacity: 1,
        transition: {
          type: 'spring' as const,
          stiffness: 140,
          damping: 20,
          mass: 0.9,
          delay: staggerDelay,
        },
      };
    }

    return { x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 };
  };

  return (
    <section
      id="reviews"
      ref={sectionRef}
      className="bg-transparent py-14 sm:py-20 md:py-24 relative overflow-x-clip select-none"
      aria-label="Verified Patient Reviews Gallery"
    >
      {/* Strict outer-edge 1/4 cropped nutrition graphics (Topmost layer z-30 over cards) */}
      <EdgeDecorItem
        side="left"
        top="-top-6 sm:-top-8 md:-top-10"
        src="/images/floating/cluster-berries-seeds.png"
        alt="Wild berries, seeds, and pomegranate cluster"
        sizeClass="w-36 sm:w-48 md:w-64 lg:w-76 xl:w-84"
        zIndexClass="z-30"
        initialRotate={-14}
        duration={5.4}
      />
      <EdgeDecorItem
        side="right"
        top="-bottom-6 sm:-bottom-8 md:-bottom-10"
        src="/images/floating/mortar-pestle.png"
        alt="Ceramic apothecary mortar and pestle"
        sizeClass="w-32 sm:w-44 md:w-56 lg:w-68 xl:w-72"
        zIndexClass="z-30"
        initialRotate={18}
        duration={5.0}
        delay={0.8}
      />

      {/* Subtle scientific accents */}
      <FloatingScienceNode
        type="hexagon"
        size={44}
        className="absolute top-12 left-1/3"
        initialRotate={-15}
        opacity={0.15}
        duration={6.0}
        hideOnMobile
      />
      <FloatingScienceNode
        type="dna"
        size={46}
        className="absolute bottom-12 right-1/4"
        initialRotate={25}
        opacity={0.16}
        duration={5.8}
        delay={0.7}
        hideOnMobile
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">

        {/* ============================================================== */}
        {/* 1. SECTION HEADING (Right-aligned, 2 lines on desktop)         */}
        {/* ============================================================== */}
        <div className="w-full flex justify-end text-right mb-8 sm:mb-10 md:mb-12">
          <motion.h2
            initial={shouldReduceMotion ? {} : { opacity: 0, y: 16 }}
            whileInView={shouldReduceMotion ? {} : { opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1], delay: 0 }}
            className="font-heading font-medium text-3xl sm:text-4xl md:text-5xl lg:text-[54px] text-[#111827] normal-case leading-[1.12] text-right max-w-2xl lg:max-w-none"
          >
            Real Patients, <br />
            <span className="text-accent font-medium lg:whitespace-nowrap">Restored Cellular Vitality.</span>
          </motion.h2>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 2. PREMIUM ANIMATED REVIEW GALLERY CONTAINER                   */}
      {/* Full edge-to-edge on desktop (lg:); contained on mobile/tablet */}
      {/* ============================================================== */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:max-w-none lg:px-0 relative z-10">
        <motion.div
          ref={galleryContainerRef}
          initial={shouldReduceMotion ? {} : { opacity: 0, y: 16 }}
          whileInView={shouldReduceMotion ? {} : { opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.1 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1], delay: 0.05 }}
          className="relative w-full overflow-hidden py-3"
        >
          {/* Edge lateral gradient masks on mobile & tablet; removed on desktop */}
          <div className="lg:hidden absolute left-0 top-0 bottom-0 w-8 sm:w-16 md:w-24 bg-gradient-to-r from-[#FAF9F6] to-transparent z-20 pointer-events-none" />
          <div className="lg:hidden absolute right-0 top-0 bottom-0 w-8 sm:w-16 md:w-24 bg-gradient-to-l from-[#FAF9F6] to-transparent z-20 pointer-events-none" />

          {isLoadingReviews ? (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 py-4" aria-label="Loading Google reviews">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-56 rounded-3xl bg-white/70 border border-[#CDE0F3]/60 animate-pulse p-6 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="h-4 w-24 rounded-full bg-slate-200/80" />
                    <div className="h-3.5 w-full rounded-full bg-slate-200/70" />
                    <div className="h-3.5 w-5/6 rounded-full bg-slate-200/70" />
                    <div className="h-3.5 w-2/3 rounded-full bg-slate-200/60" />
                  </div>
                  <div className="h-4 w-32 rounded-full bg-slate-200/80" />
                </div>
              ))}
            </div>
          ) : reviewsError ? (
            <div className="max-w-xl mx-auto px-6 py-12 text-center space-y-3 rounded-3xl bg-white/85 border border-[#CDE0F3]">
              <p className="text-sm sm:text-base font-montserrat text-[#334155]">
                Unable to load Google reviews right now.
              </p>
              <button
                type="button"
                onClick={loadReviews}
                className="inline-flex items-center gap-2 rounded-full bg-white hover:bg-[#F3F9FD] border border-[#044AA3]/25 px-4 py-2 text-xs sm:text-sm font-montserrat font-semibold text-[#044AA3] transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Try Again</span>
              </button>
            </div>
          ) : displayItems.length === 0 ? (
            <div className="max-w-xl mx-auto px-6 py-12 text-center space-y-2 rounded-3xl bg-white/85 border border-[#CDE0F3]">
              <Star className="w-6 h-6 text-[#044AA3]/50 mx-auto" />
              <p className="text-sm sm:text-base font-montserrat font-medium text-[#10243D]">
                Verified Google reviews will appear here as they are shared.
              </p>
              <p className="text-xs sm:text-sm font-montserrat text-[#475569]">
                Have you had a consultation with JJ Nutrition? Share your honest experience using the button below.
              </p>
            </div>
          ) : sourceReviews.length === 1 ? (
            <div className="max-w-2xl mx-auto px-4 sm:px-6 flex justify-center">
              <div className="w-full max-w-[420px]">
                <ReviewCardContent
                  review={sourceReviews[0]}
                  bgColor={PASTEL_PALETTE[0]}
                  onOpen={(trigger) => openReviewModal(sourceReviews[0], PASTEL_PALETTE[0], trigger)}
                />
              </div>
            </div>
          ) : (
            <motion.div
              style={{ x: trackX }}
              drag={stage === 'looping' ? 'x' : false}
              dragConstraints={{
                left: initialTrackX - singleSetWidth,
                right: initialTrackX,
              }}
              onDragStart={() => setIsDragging(true)}
              onDragEnd={() => {
                scheduleResume(200);
              }}
              className="flex items-stretch cursor-grab active:cursor-grabbing will-change-transform"
            >
              {displayItems.map((review, index) => {
              const isDuplicate = index < centerIndex || index >= centerIndex + loopBase.length;
              const cardAnim = getCardTransform(index);
              const absD = Math.abs(index - centerIndex);
              const zIndexValue =
                stage === 'looping'
                  ? 1
                  : absD === 0
                    ? 30
                    : absD === 1
                      ? 20
                      : Math.max(1, 18 - absD);
              const cardBg = PASTEL_PALETTE[index % PASTEL_PALETTE.length];

              return (
                <motion.div
                  key={`review-${review.id}-${index}`}
                  animate={{
                    x: cardAnim.x,
                    y: cardAnim.y,
                    rotate: cardAnim.rotate,
                    scale: cardAnim.scale,
                    opacity: cardAnim.opacity,
                  }}
                  transition={cardAnim.transition}
                  style={{
                    width: cardWidth,
                    marginRight: cardGap,
                    zIndex: zIndexValue,
                  }}
                  className="flex-shrink-0 flex flex-col will-change-transform"
                  aria-hidden={isDuplicate}
                >
                  <ReviewCardContent
                    review={review}
                    bgColor={cardBg}
                    isDuplicate={isDuplicate}
                    onOpen={
                      isDuplicate
                        ? undefined
                        : (trigger) => {
                            if (!isDragging) {
                              openReviewModal(review, cardBg, trigger);
                            }
                          }
                    }
                  />
                </motion.div>
              );
            })}
          </motion.div>
          )}
        </motion.div>

      </div>

      {/* ============================================================== */}
      {/* 3. BOTTOM-RIGHT GOOGLE BUSINESS PROFILE REVIEW CTA              */}
      {/* ============================================================== */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-40 mt-6 sm:mt-8 flex justify-end">
        <a
          href={GOOGLE_BUSINESS_REVIEW_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="group mr-20 sm:mr-28 md:mr-36 lg:mr-44 inline-flex items-center gap-2.5 rounded-full bg-white hover:bg-[#F3F9FD] border border-[#044AA3]/25 hover:border-[#044AA3]/55 pl-4 pr-1.5 py-1.5 shadow-[0_4px_16px_rgba(16,36,61,0.08)] hover:shadow-[0_6px_20px_rgba(4,74,163,0.16)] transition-all duration-200 active:scale-[0.98]"
        >
          <span className="font-montserrat text-xs sm:text-sm font-medium text-[#10243D] whitespace-nowrap">
            Leave a Google Review
          </span>
          <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#044AA3] flex items-center justify-center flex-shrink-0 transition-transform duration-200 group-hover:scale-105">
            <ArrowUpRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white stroke-[2.4] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </span>
        </a>
      </div>
      {/* ============================================================== */}
      {/* 4. ACCESSIBLE REVIEW DETAIL MODAL                               */}
      {/* ============================================================== */}
      <AnimatePresence>
        {selectedReview && (
          <motion.div
            key="review-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0.1 : 0.22 }}
            onClick={closeReviewModal}
            className="fixed inset-0 z-[100] bg-[#10243D]/45 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-modal-reviewer"
          >
            <motion.div
              key="review-modal-panel"
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: shouldReduceMotion ? 0.12 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              style={{ backgroundColor: selectedReview.bgColor }}
              className="relative w-full max-w-lg max-h-[82dvh] overflow-y-auto rounded-3xl p-6 sm:p-8 shadow-2xl border border-black/10 text-left"
            >
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeReviewModal}
                aria-label="Close review"
                className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/85 hover:bg-white border border-black/10 text-[#111827] flex items-center justify-center cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#044AA3]"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3 pr-10 mb-5">
                <div
                  aria-hidden="true"
                  className="w-10 h-10 rounded-full bg-[#044AA3] text-white font-montserrat font-semibold text-base flex items-center justify-center flex-shrink-0"
                >
                  {(selectedReview.review.patientName || 'G').trim().charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h3
                    id="review-modal-reviewer"
                    className="font-montserrat font-semibold text-[#111827] text-base sm:text-lg leading-tight truncate"
                  >
                    {selectedReview.review.patientName}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#1F2937]/75 font-montserrat font-medium truncate">
                    {selectedReview.review.date
                      ? `${selectedReview.review.location} • ${selectedReview.review.date}`
                      : selectedReview.review.location}
                  </p>
                </div>
              </div>

              <div
                className="flex items-center gap-1 mb-4"
                aria-label={`${selectedReview.review.rating} out of 5 stars`}
              >
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`w-4 h-4 ${
                      i < selectedReview.review.rating
                        ? 'fill-[#111827] text-[#111827]'
                        : 'text-black/20'
                    }`}
                  />
                ))}
              </div>

              {selectedReview.review.quoteTitle && (
                <h4 className="font-montserrat text-base sm:text-lg font-semibold text-[#111827] mb-3 leading-snug">
                  "{selectedReview.review.quoteTitle}"
                </h4>
              )}

              <p className="text-[#1F2937] text-sm sm:text-base leading-relaxed font-normal font-montserrat whitespace-pre-line break-words">
                "{selectedReview.review.reviewText}"
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};

// ==============================================================
// REUSABLE FIXED-HEIGHT CLICKABLE REVIEW CARD
// ==============================================================
interface ReviewCardContentProps {
  review: PatientReview;
  bgColor: string;
  isDuplicate?: boolean;
  onOpen?: (trigger: HTMLElement | null) => void;
}

const ReviewCardContent: React.FC<ReviewCardContentProps> = ({
  review,
  bgColor,
  isDuplicate = false,
  onOpen,
}) => {
  const textRef = useRef<HTMLParagraphElement | null>(null);
  const [isTruncated, setIsTruncated] = useState(false);

  useEffect(() => {
    const checkOverflow = () => {
      const el = textRef.current;
      if (!el) return;
      setIsTruncated(el.scrollHeight > el.clientHeight + 1);
    };
    checkOverflow();
    window.addEventListener('resize', checkOverflow, { passive: true });
    return () => window.removeEventListener('resize', checkOverflow);
  }, [review.reviewText]);

  const handleActivate = (e: React.MouseEvent<HTMLDivElement> | React.KeyboardEvent<HTMLDivElement>) => {
    if (!onOpen) return;
    onOpen(e.currentTarget);
  };

  return (
    <div
      role={isDuplicate ? undefined : 'button'}
      tabIndex={isDuplicate ? -1 : 0}
      aria-label={isDuplicate ? undefined : `Read review by ${review.patientName}`}
      onClick={handleActivate}
      onKeyDown={(e) => {
        if (!isDuplicate && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          handleActivate(e);
        }
      }}
      style={{ backgroundColor: bgColor }}
      className="w-full h-[300px] sm:h-[310px] lg:h-[320px] p-6 sm:p-7 rounded-3xl shadow-[0_4px_24px_rgba(16,36,61,0.06)] hover:shadow-[0_10px_28px_rgba(16,36,61,0.11)] flex flex-col justify-between text-left select-none overflow-hidden cursor-pointer transition-shadow duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#044AA3] focus-visible:ring-offset-2"
    >
      {/* Top Content: Rating + Optional Headline + Truncated Review Body */}
      <div className="min-h-0 flex-1 flex flex-col overflow-hidden">
        <div
          className="flex items-center gap-1 mb-3 flex-shrink-0"
          aria-label={`${review.rating} out of 5 stars`}
        >
          {Array.from({ length: 5 }).map((_, i) => (
            <Star
              key={i}
              className={`w-4 h-4 ${
                i < review.rating ? 'fill-[#111827] text-[#111827]' : 'text-black/20'
              }`}
            />
          ))}
        </div>

        {/* Review Headline / Title — rendered only when supplied by Google */}
        {review.quoteTitle && (
          <h4 className="font-montserrat text-base sm:text-lg font-semibold text-[#111827] mb-2 line-clamp-2 leading-snug flex-shrink-0">
            "{review.quoteTitle}"
          </h4>
        )}

        {/* Review Description — truncated with ellipsis, zero internal scrolling */}
        <p
          ref={textRef}
          className="text-[#1F2937] text-sm sm:text-[15px] leading-relaxed font-normal font-montserrat line-clamp-5 overflow-hidden"
        >
          "{review.reviewText}"
        </p>

        {isTruncated && (
          <span className="mt-1.5 inline-block text-xs font-montserrat font-semibold text-[#044AA3] flex-shrink-0">
            Read full review
          </span>
        )}
      </div>

      {/* Card Bottom: Initial Avatar + Reviewer Name & Location / Date */}
      <div className="pt-4 mt-4 border-t border-black/10 flex items-center gap-3 flex-shrink-0">
        <div
          aria-hidden="true"
          className="w-9 h-9 rounded-full bg-[#044AA3] text-white font-montserrat font-semibold text-sm flex items-center justify-center flex-shrink-0"
        >
          {(review.patientName || 'G').trim().charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0">
          <h5 className="font-montserrat font-semibold text-[#111827] text-base leading-tight mb-0.5 truncate">
            {review.patientName}
          </h5>
          <p className="text-xs sm:text-sm text-[#1F2937]/80 font-montserrat font-medium truncate">
            {review.date ? `${review.location} • ${review.date}` : review.location}
          </p>
        </div>
      </div>
    </div>
  );
};
