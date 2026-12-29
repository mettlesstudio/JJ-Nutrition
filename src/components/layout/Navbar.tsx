import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { X, ArrowUpRight } from 'lucide-react';

interface NavbarProps {
  currentRoute: string;
  onRouteChange: (route: string, sectionId?: string) => void;
  onOpenBooking?: () => void;
}

interface NavItem {
  name: string;
  route: string;
  sectionId?: string;
}

export const Navbar: React.FC<NavbarProps> = ({ currentRoute, onRouteChange, onOpenBooking }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('home');
  const [isNavVisible, setIsNavVisible] = useState(true);
  const [isInteracting, setIsInteracting] = useState(false);
  const shouldReduceMotion = useReducedMotion();
  const isClickScrollingRef = useRef(false);
  const clickTimeoutRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const lastScrollYRef = useRef<number>(0);
  const isInteractingRef = useRef<boolean>(false);
  const menuOpenRef = useRef<boolean>(false);

  useEffect(() => {
    isInteractingRef.current = isInteracting;
  }, [isInteracting]);

  useEffect(() => {
    menuOpenRef.current = menuOpen;
  }, [menuOpen]);

  // Temporarily hidden until Google Business Profile API access is approved
  const showPublicReviews = true;

  // Mobile sidebar navigation destinations: exact requested order & mapping
  const navLinks: NavItem[] = [
    { name: 'Home', route: '/', sectionId: 'home' },
    { name: 'About', route: '/', sectionId: 'about' },
    { name: 'Practitioner', route: '/practitioner' },
    ...(showPublicReviews ? [{ name: 'Reviews', route: '/', sectionId: 'reviews' }] : []),
    { name: 'Services', route: '/', sectionId: 'services' },
    { name: 'Consultations', route: '/', sectionId: 'consultations' },
    { name: 'Blogs & Education', route: '/blogs' },
    { name: 'Contact', route: '/', sectionId: 'contact' },
  ];

  // Desktop & iPad Liquid Glass navigation tabs
  const desktopTabs: { id: string; name: string; sectionId?: string; route: string }[] = [
    { id: 'home', name: 'Home', sectionId: 'home', route: '/' },
    { id: 'about', name: 'About', sectionId: 'about', route: '/' },
    { id: 'practitioner', name: 'Practitioner', route: '/practitioner' },
    ...(showPublicReviews ? [{ id: 'reviews', name: 'Reviews', sectionId: 'reviews', route: '/' }] : []),
    { id: 'services', name: 'Services', sectionId: 'services', route: '/' },
    { id: 'consultations', name: 'Consultations', sectionId: 'consultations', route: '/' },
    { id: 'blogs', name: 'Blogs', route: '/blogs' },
    { id: 'contact', name: 'Contact', sectionId: 'contact', route: '/' },
  ];

  // Lock background page scroll when navigation drawer is open
  useEffect(() => {
    if (menuOpen) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [menuOpen]);

  // Close drawer if resized to tablet or desktop viewport
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768 && menuOpen) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [menuOpen]);

  // Support Escape key to close navigation drawer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && menuOpen) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  // Scrollspy: Track active section on the homepage
  useEffect(() => {
    if (currentRoute !== '/') {
      return;
    }

    const sections = [
      { id: 'home', navId: 'home' },
      { id: 'about', navId: 'about' },
      { id: 'how-it-works', navId: 'how-it-works' },
      ...(showPublicReviews ? [{ id: 'reviews', navId: 'reviews' }] : []),
      { id: 'services', navId: 'services' },
      { id: 'consultations', navId: 'consultations' },
      { id: 'contact', navId: 'contact' },
    ];

    const evaluateActiveSection = () => {
      if (isClickScrollingRef.current) return;

      const scrollY = window.scrollY;
      const scrollHeight = document.documentElement.scrollHeight;
      const clientHeight = window.innerHeight;

      // 1. If at or near top of the page (within 140px), always highlight 'home'
      if (scrollY < 140) {
        setActiveSection('home');
        return;
      }

      // 2. If scrolled near the very bottom (footer visible), highlight 'contact'
      if (scrollY + clientHeight >= scrollHeight - 140) {
        setActiveSection('contact');
        return;
      }

      // 3. Scan section bounding rects with offset for header
      const focalLine = 80 + clientHeight * 0.38;
      let currentActive = 'home';

      for (const sec of sections) {
        const el = document.getElementById(sec.id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= focalLine) {
            currentActive = sec.navId;
          }
        }
      }

      setActiveSection(currentActive);
    };

    evaluateActiveSection();

    let ticking = false;
    const onScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          evaluateActiveSection();
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [currentRoute]);

  // Smart floating navigation visibility (homepage ONLY)
  useEffect(() => {
    const clearHideTimer = () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };

    const isInsideHero = (): boolean => {
      const heroEl = document.getElementById('home');
      if (heroEl) {
        return heroEl.getBoundingClientRect().bottom > 80;
      }
      return window.scrollY < window.innerHeight * 0.85;
    };

    const scheduleAutoHide = () => {
      clearHideTimer();
      hideTimerRef.current = window.setTimeout(() => {
        if (!isInsideHero() && !isInteractingRef.current && !menuOpenRef.current) {
          setIsNavVisible(false);
        }
      }, 3000);
    };

    if (currentRoute !== '/') {
      clearHideTimer();
      setIsNavVisible(true);
      return;
    }

    lastScrollYRef.current = window.scrollY;
    if (isInsideHero()) {
      clearHideTimer();
      setIsNavVisible(true);
    } else {
      setIsNavVisible(false);
    }

    const SCROLL_THRESHOLD = 8;
    let rafId: number | null = null;

    const handleScrollVisibility = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const currentY = Math.max(0, window.scrollY);
        const delta = currentY - lastScrollYRef.current;

        if (isInsideHero()) {
          clearHideTimer();
          setIsNavVisible(true);
          lastScrollYRef.current = currentY;
          return;
        }

        if (menuOpenRef.current || isInteractingRef.current) {
          clearHideTimer();
          setIsNavVisible(true);
          lastScrollYRef.current = currentY;
          return;
        }

        if (Math.abs(delta) < SCROLL_THRESHOLD) {
          return;
        }

        lastScrollYRef.current = currentY;

        if (delta > 0) {
          // Scrolling down beyond hero: hide smoothly, never re-show
          clearHideTimer();
          setIsNavVisible(false);
        } else {
          // Scrolling up: reveal smoothly and hide after 3s of inactivity
          setIsNavVisible(true);
          scheduleAutoHide();
        }
      });
    };

    const handleResize = () => {
      if (isInsideHero()) {
        clearHideTimer();
        setIsNavVisible(true);
      }
    };

    window.addEventListener('scroll', handleScrollVisibility, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      clearHideTimer();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleScrollVisibility);
      window.removeEventListener('resize', handleResize);
    };
  }, [currentRoute]);

  // Keep visible while interacting or mobile menu is open; restart 3s timer when idle
  useEffect(() => {
    if (currentRoute !== '/') return;
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }

    if (menuOpen || isInteracting) {
      setIsNavVisible(true);
      return;
    }

    const heroEl = document.getElementById('home');
    const inHero = heroEl
      ? heroEl.getBoundingClientRect().bottom > 80
      : window.scrollY < window.innerHeight * 0.85;

    if (!inHero && isNavVisible) {
      hideTimerRef.current = window.setTimeout(() => {
        if (!isInteractingRef.current && !menuOpenRef.current) {
          const el = document.getElementById('home');
          const stillInHero = el
            ? el.getBoundingClientRect().bottom > 80
            : window.scrollY < window.innerHeight * 0.85;
          if (!stillInHero) setIsNavVisible(false);
        }
      }, 3000);
    }
  }, [menuOpen, isInteracting, currentRoute, isNavVisible]);

  const effectiveNavVisible = currentRoute !== '/' || menuOpen || isInteracting || isNavVisible;

  const handleNavClick = (link: { name: string; route: string; sectionId?: string }) => {
    setMenuOpen(false);

    // If target is Health Insights (/blogs) or About Practitioner (/practitioner):
    if (link.route === '/blogs' || link.route === '/practitioner') {
      if (currentRoute !== link.route) {
        onRouteChange(link.route);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    // If currently on homepage and link has a sectionId:
    if (currentRoute === '/' && link.sectionId) {
      const targetEl = document.getElementById(link.sectionId);
      if (targetEl) {
        isClickScrollingRef.current = true;
        setActiveSection(link.sectionId);

        const headerOffset = 40;
        let targetY =
          link.sectionId === 'home'
            ? 0
            : targetEl.getBoundingClientRect().top + window.scrollY - headerOffset;

        // On mobile, navigating to 'services' should pin directly to the mobile services explorer
        if (window.innerWidth < 768 && link.sectionId === 'services') {
          const mobileExplorer = document.getElementById('mobile-services-explorer');
          if (mobileExplorer) {
            targetY = mobileExplorer.getBoundingClientRect().top + window.scrollY - 84;
          }
        }

        window.scrollTo({
          top: targetY,
          behavior: 'smooth',
        });

        if (clickTimeoutRef.current) window.clearTimeout(clickTimeoutRef.current);
        clickTimeoutRef.current = window.setTimeout(() => {
          isClickScrollingRef.current = false;
        }, 1200);
        return;
      }
    }

    // If on /blogs or another route, navigate to '/' and smooth-scroll to section
    onRouteChange('/', link.sectionId);
  };

  const getIsActive = (link: NavItem) => {
    if (currentRoute === '/blogs') {
      return link.route === '/blogs';
    }
    if (currentRoute === '/practitioner') {
      return link.route === '/practitioner';
    }
    return activeSection === link.sectionId;
  };

  return (
    <>
      {/* ============================================================== */}
      {/* 1. TOP-LEFT: LARGE FLOATING JJ NUTRITION LOGO (Desktop Only)     */}
      {/* Appears when scrolling past the Hero; inside Hero, the centered   */}
      {/* brand lockup inside the video container serves as main branding  */}
      {/* ============================================================== */}
      {(() => {
        const showDesktopLogo = currentRoute !== '/' || activeSection !== 'home';
        return (
          <motion.button
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: showDesktopLogo ? 1 : 0, y: showDesktopLogo ? 0 : -8 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            onClick={() => handleNavClick(navLinks[0])}
            aria-label="JJ Nutrition Home"
            className={`fixed z-50 cursor-pointer focus:outline-none select-none group hidden lg:block ${
              showDesktopLogo ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
            style={{
              top: 'max(1.25rem, calc(env(safe-area-inset-top, 0px) + 0.85rem))',
              left: 'max(1.25rem, calc(env(safe-area-inset-left, 0px) + 1.25rem))',
            }}
          >
            <img
              src="/newlogo-transparent.png"
              alt="JJ Nutrition Logo"
              className="w-[62px] h-[62px] sm:w-[68px] sm:h-[68px] md:w-[74px] md:h-[74px] lg:w-[84px] lg:h-[84px] xl:w-[88px] xl:h-[88px] object-contain transition-transform duration-300 group-hover:scale-105 active:scale-95 drop-shadow-[0_2px_8px_rgba(16,36,61,0.08)]"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
          </motion.button>
        );
      })()}

      {/* ============================================================== */}
      {/* 2. TOP-CENTER: LIQUID GLASS PILL NAVBAR (Desktop & iPad >=768) */}
      {/* 1:1 Physics, optics, caustics, and spring tabs from Framer ref */}
      {/* ============================================================== */}
      <motion.nav
        aria-label="Main Navigation"
        aria-hidden={!effectiveNavVisible}
        onMouseEnter={() => setIsInteracting(true)}
        onMouseLeave={() => setIsInteracting(false)}
        onFocus={() => setIsInteracting(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setIsInteracting(false);
          }
        }}
        initial={false}
        animate={{
          x: '-50%',
          opacity: effectiveNavVisible ? 1 : 0,
          y: shouldReduceMotion ? 0 : effectiveNavVisible ? 0 : -24,
        }}
        transition={{ duration: shouldReduceMotion ? 0.15 : 0.3, ease: [0.22, 1, 0.36, 1] }}
        className={`fixed top-5 left-1/2 z-50 hidden md:flex items-center p-1.5 rounded-full select-none ${
          effectiveNavVisible ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        style={{
          background:
            'linear-gradient(150deg, rgba(255, 255, 255, 0.72) 0%, rgba(255, 255, 255, 0.32) 42%, rgba(255, 255, 255, 0.58) 100%)',
          backdropFilter: 'blur(12px) saturate(140%)',
          WebkitBackdropFilter: 'blur(12px) saturate(140%)',
          border: '1px solid rgba(255, 255, 255, 0.75)',
          boxShadow:
            '0 20px 40px -15px rgba(16, 36, 61, 0.12), 0 8px 16px -8px rgba(16, 36, 61, 0.05), inset 0 1px 1.5px 0 rgba(255, 255, 255, 0.95), inset 0 -1px 1.5px 0 rgba(255, 255, 255, 0.6), inset 1px 0 0.5px rgba(255, 255, 255, 0.7), inset -1px 0 0.5px rgba(0, 0, 0, 0.05)',
        }}
      >
        {/* Specular top rim highlight */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            boxShadow: 'inset 0 1px 1.2px 0 rgba(255, 255, 255, 0.95)',
          }}
        />

        {/* Caustic reflection line */}
        <div
          className="absolute left-[12%] bottom-[1px] w-[40%] h-[1.5px] rounded-full pointer-events-none opacity-70 filter blur-[0.35px]"
          style={{
            background:
              'linear-gradient(90deg, rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.95) 48%, rgba(255, 255, 255, 0))',
          }}
        />

        {/* Tab Buttons Container */}
        <div className="relative flex items-center gap-0.5 lg:gap-1">
          {desktopTabs.map((tab) => {
            const isActive =
              currentRoute === '/blogs'
                ? tab.route === '/blogs'
                : currentRoute === '/practitioner'
                  ? tab.route === '/practitioner'
                  : tab.route === '/' && activeSection === tab.id;

            return (
              <button
                key={tab.id}
                onClick={() => handleNavClick(tab)}
                className="relative px-2.5 py-1.5 md:px-2.5 md:py-1.5 lg:px-3.5 lg:py-2 rounded-full cursor-pointer focus:outline-none transition-colors duration-200 select-none flex items-center justify-center group"
              >
                {isActive && (
                  <motion.div
                    layoutId="active-liquid-tab"
                    transition={{ type: 'spring', stiffness: 400, damping: 30, mass: 0.8 }}
                    className="absolute inset-0 rounded-full z-0 pointer-events-none overflow-hidden"
                    style={{
                      background:
                        'linear-gradient(150deg, rgba(255, 255, 255, 0.94) 0%, rgba(255, 255, 255, 0.60) 42%, rgba(255, 255, 255, 0.86) 100%)',
                      boxShadow:
                        '0 2px 10px -1px rgba(16, 36, 61, 0.12), 0 6px 16px -4px rgba(16, 36, 61, 0.08), inset 0 1px 1.5px #ffffff, inset 0 -1px 1px rgba(255, 255, 255, 0.85), inset 1px 0 0.5px rgba(255, 255, 255, 0.9)',
                      border: '1px solid rgba(255, 255, 255, 0.95)',
                      backdropFilter: 'blur(10px)',
                      WebkitBackdropFilter: 'blur(10px)',
                    }}
                  >
                    {/* Specular traveling sheen */}
                    <div
                      className="absolute inset-0 rounded-full pointer-events-none opacity-80"
                      style={{
                        background:
                          'linear-gradient(105deg, rgba(255, 255, 255, 0) 20%, rgba(255, 255, 255, 0.6) 48%, rgba(255, 255, 255, 0) 75%)',
                      }}
                    />
                    {/* Micro caustic bottom highlight */}
                    <div
                      className="absolute left-[15%] right-[15%] bottom-[1px] h-[1px] rounded-full pointer-events-none opacity-90"
                      style={{
                        background:
                          'linear-gradient(90deg, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 0.95) 50%, rgba(255, 255, 255, 0) 100%)',
                      }}
                    />
                  </motion.div>
                )}
                <span
                  className={`relative z-10 font-montserrat text-[11.5px] md:text-[12px] lg:text-[13.5px] font-semibold tracking-[-0.01em] transition-colors duration-200 whitespace-nowrap ${
                    isActive
                      ? currentRoute === '/practitioner' && tab.route === '/practitioner'
                        ? 'text-[#044AA3]'
                        : 'text-[#10243D]'
                      : 'text-[#334155]/85 hover:text-[#10243D]'
                  }`}
                >
                  {tab.name}
                </span>
              </button>
            );
          })}
        </div>
      </motion.nav>

      {/* ============================================================== */}
      {/* 3. TOP-RIGHT: SOLID WHITE MOBILE BURGER BUTTON (< md / 768px)  */}
      {/* Strictly mobile (< 768px). Hidden on iPad and desktop.         */}
      {/* ============================================================== */}
      <motion.button
        initial={false}
        animate={{
          opacity: effectiveNavVisible ? 1 : 0,
          y: shouldReduceMotion ? 0 : effectiveNavVisible ? 0 : -20,
          scale: 1,
        }}
        transition={{ duration: shouldReduceMotion ? 0.15 : 0.3, ease: [0.22, 1, 0.36, 1] }}
        onClick={() => setMenuOpen((prev) => !prev)}
        onFocus={() => setIsInteracting(true)}
        onBlur={() => setIsInteracting(false)}
        aria-hidden={!effectiveNavVisible}
        tabIndex={effectiveNavVisible ? 0 : -1}
        aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
        className={`fixed z-50 md:hidden w-10 h-10 rounded-full flex items-center justify-center bg-white hover:bg-slate-50 active:scale-95 border border-slate-200/80 shadow-md text-[#10243D] cursor-pointer transition-colors duration-200 select-none group focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          effectiveNavVisible ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        style={{
          top: 'max(1rem, calc(env(safe-area-inset-top, 0px) + 0.75rem))',
          right: 'max(1rem, calc(env(safe-area-inset-right, 0px) + 0.75rem))',
        }}
      >
        <div className="w-4 h-3.5 flex flex-col justify-between items-center relative pointer-events-none">
          <motion.span
            animate={{
              rotate: menuOpen ? 45 : 0,
              y: menuOpen ? 6 : 0,
            }}
            transition={{ type: 'spring', duration: 0.4, bounce: 0 }}
            className="w-4 h-[1.75px] bg-[#044AA3] rounded-full origin-center"
          />
          <motion.span
            animate={{
              opacity: menuOpen ? 0 : 1,
            }}
            transition={{ duration: 0.2 }}
            className="w-4 h-[1.75px] bg-[#044AA3] rounded-full"
          />
          <motion.span
            animate={{
              rotate: menuOpen ? -45 : 0,
              y: menuOpen ? -6 : 0,
            }}
            transition={{ type: 'spring', duration: 0.4, bounce: 0 }}
            className="w-4 h-[1.75px] bg-[#044AA3] rounded-full origin-center"
          />
        </div>
      </motion.button>

      {/* ============================================================== */}
      {/* 4. MOBILE SIDEBAR NAVIGATION DRAWER (< md / < 768px)           */}
      {/* Framer-inspired spring mechanics, JJ Nutrition luxury paper   */}
      {/* ============================================================== */}
      <AnimatePresence>
        {menuOpen && (
          <>
            {/* Backdrop Fade & Blur */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => setMenuOpen(false)}
              className="fixed inset-0 z-50 bg-[#10243D]/25 backdrop-blur-sm md:hidden"
            />

            {/* Slide-out Sidebar Panel */}
            <motion.aside
              initial={{ x: '100%', opacity: 0.96 }}
              animate={{ x: '0%', opacity: 1 }}
              exit={{
                x: '100%',
                opacity: 0.96,
                transition: { duration: 0.28, ease: [0.32, 0.72, 0, 1] },
              }}
              transition={{ type: 'spring', stiffness: 320, damping: 34, mass: 0.9 }}
              className="fixed top-0 right-0 z-50 w-[86vw] max-w-[360px] h-[100dvh] bg-[#F7F6F2]/95 backdrop-blur-xl border-l border-white/70 shadow-[-16px_0_48px_rgba(4,74,163,0.16)] flex flex-col justify-between overflow-hidden md:hidden select-none"
            >
              {/* Background Linework & Subtle DNA Texture Layers */}
              <div
                className="absolute inset-0 pointer-events-none opacity-40 z-0 bg-repeat"
                style={{
                  backgroundImage: `url('/white-wall-textures.webp')`,
                  backgroundSize: '400px 400px',
                }}
              />
              <div
                className="absolute -right-20 top-1/4 w-72 h-72 opacity-[0.06] pointer-events-none z-0 bg-contain bg-no-repeat rotate-45 select-none"
                style={{ backgroundImage: `url('/dnapattern.webp')` }}
              />
              <div
                className="absolute -left-20 bottom-16 w-72 h-72 opacity-[0.05] pointer-events-none z-0 bg-contain bg-no-repeat -rotate-12 select-none"
                style={{ backgroundImage: `url('/dnapattern.webp')` }}
              />

              {/* Header inside Drawer: Centered JJ Nutrition Emblem + Right-Aligned Close (×) Button */}
              <div
                className="relative z-10 flex items-center justify-center px-5 pb-1 pt-4"
                style={{
                  paddingTop: 'max(1.15rem, calc(env(safe-area-inset-top, 0px) + 0.75rem))',
                }}
              >
                <div className="w-14 h-14 overflow-hidden flex items-center justify-center">
                  <img
                    src="/newlogo-transparent.png"
                    alt="JJ Nutrition"
                    className="w-full h-full object-contain scale-150"
                  />
                </div>
                <button
                  onClick={() => setMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="absolute right-5 w-10 h-10 rounded-full flex items-center justify-center bg-white/75 hover:bg-white active:scale-95 backdrop-blur-xl border border-white/80 shadow-[0_4px_16px_rgba(4,74,163,0.1)] text-[#10243D] cursor-pointer transition-all duration-200 focus:outline-none"
                >
                  <X className="w-5 h-5 text-[#10243D]" />
                </button>
              </div>

              {/* Navigation Items with Staggered Entrance & Soft Light-Blue Active Highlight */}
              <div className="relative z-10 flex-1 overflow-y-auto px-4 pt-3 pb-4 flex flex-col justify-start">
                <motion.div
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  variants={{
                    hidden: { opacity: 0 },
                    visible: {
                      opacity: 1,
                      transition: {
                        staggerChildren: 0.04,
                        delayChildren: 0.08,
                      },
                    },
                    exit: {
                      opacity: 0,
                      transition: {
                        staggerChildren: 0.02,
                        staggerDirection: -1,
                      },
                    },
                  }}
                  className="flex flex-col space-y-1.5"
                >
                  {navLinks.map((link) => {
                    const isSelected = getIsActive(link);
                    return (
                      <motion.button
                        key={link.name}
                        variants={{
                          hidden: { opacity: 0, y: 20 },
                          visible: {
                            opacity: 1,
                            y: 0,
                            transition: {
                              type: 'spring',
                              duration: 0.4,
                              bounce: 0,
                            },
                          },
                          exit: {
                            opacity: 0,
                            y: 12,
                            transition: {
                              duration: 0.2,
                            },
                          },
                        }}
                        whileHover={{ x: 4 }}
                        whileTap={{ scale: 0.985 }}
                        onClick={() => handleNavClick(link)}
                        className={`relative w-full text-left py-2.5 sm:py-3 px-5 rounded-full flex items-center justify-between cursor-pointer group select-none transition-colors duration-200 ${
                          isSelected
                            ? 'text-[#044AA3] font-medium'
                            : 'text-[#10243D] hover:text-[#044AA3] hover:bg-[#044AA3]/[0.04]'
                        }`}
                      >
                        {isSelected && (
                          <motion.div
                            layoutId="mobileNavActivePill"
                            className="absolute inset-0 bg-[#044AA3]/[0.10] border border-[#044AA3]/20 rounded-full z-0"
                            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                          />
                        )}

                        <div className="relative z-10 flex items-center">
                          <span
                            className={`font-montserrat text-lg sm:text-xl tracking-tight ${
                              isSelected
                                ? 'font-semibold text-[#044AA3]'
                                : 'font-medium text-[#10243D] group-hover:text-[#044AA3] transition-colors'
                            }`}
                          >
                            {link.name}
                          </span>
                        </div>

                        <div className="relative z-10 flex items-center">
                          {isSelected ? (
                            <span className="w-5 h-5 rounded-full bg-[#044AA3]/15 flex items-center justify-center">
                              <span className="w-2 h-2 rounded-full bg-[#044AA3]" />
                            </span>
                          ) : (
                            <ArrowUpRight className="w-4 h-4 sm:w-5 sm:h-5 text-[#60748A] opacity-30 group-hover:opacity-100 group-hover:text-[#044AA3] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-200" />
                          )}
                        </div>
                      </motion.button>
                    );
                  })}
                </motion.div>
              </div>

              {/* Drawer Footer: Book Consultation CTA & Telehealth Contact */}
              <div
                className="relative z-10 px-5 pt-3 pb-6 border-t border-[#CDE0F3]/60 bg-white/40 backdrop-blur-md flex flex-col gap-3"
                style={{
                  paddingBottom: 'max(1.5rem, calc(env(safe-area-inset-bottom, 0px) + 1.25rem))',
                }}
              >
                <motion.button
                  whileHover={{ y: -1.5 }}
                  whileTap={{ scale: 0.98 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                  onClick={() => {
                    setMenuOpen(false);
                    if (onOpenBooking) {
                      onOpenBooking();
                    } else {
                      handleNavClick({ name: 'Consultations', route: '/', sectionId: 'consultations' });
                    }
                  }}
                  className="w-full py-3.5 px-5 rounded-full bg-[#044AA3] hover:bg-[#033B82] text-white font-montserrat text-sm font-semibold tracking-wide flex items-center justify-center gap-2 shadow-[0_8px_20px_rgba(4,74,163,0.28)] hover:shadow-[0_10px_24px_rgba(4,74,163,0.36)] transition-colors duration-200 cursor-pointer"
                >
                  <span>Book Consultation</span>
                  <ArrowUpRight className="w-4 h-4" />
                </motion.button>

                <div className="flex flex-col items-center text-center">
                  <a
                    href="mailto:info@jjnutrition.com.au"
                    className="text-xs text-[#044AA3] font-medium font-montserrat hover:underline flex items-center gap-1.5"
                  >
                    <span>info@jjnutrition.com.au</span>
                  </a>
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
};
