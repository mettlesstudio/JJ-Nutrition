import { useState, useEffect } from 'react';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { HomePage } from './pages/HomePage';
import { BlogPage } from './pages/BlogPage';
import { BookingModal } from './components/booking/BookingModal';
import { GlobalFallingScientificElements } from './components/decorative/GlobalFallingScientificElements';
import { MaintenancePage } from './components/pages/MaintenancePage';
import { AdminPage } from './pages/AdminPage';
import { PractitionerPage } from './pages/PractitionerPage';
import { IntakePage } from './pages/IntakePage';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';
import { publicApi, type ConsultationTypeDTO } from './lib/apiClient';
import {
  applyPageSeo,
  buildHomeJsonLd,
  buildOrganizationNode,
  buildPractitionerNode,
  SITE_URL,
} from './lib/seo';

function MainWebsite() {
  const [route, setRoute] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname.toLowerCase();
      if (path === '/blogs' || path === '/blog' || path.startsWith('/blogs/') || path.startsWith('/education/')) {
        return window.location.pathname;
      }
      if (path === '/practitioner') {
        return '/practitioner';
      }
      if (path === '/privacy') {
        return '/privacy';
      }
      if (path === '/terms') {
        return '/terms';
      }
      if (path === '/book') {
        return '/book';
      }
      if (path.startsWith('/intake/')) {
        return window.location.pathname;
      }
      if (path === '/admin') {
        return '/admin';
      }
      if (window.location.hash.toLowerCase() === '#admin') {
        return '/admin';
      }
      return '/';
    }
    return '/';
  });

  const [bookingServiceId, setBookingServiceId] = useState<string | undefined>(undefined);
  const [bookingTierId, setBookingTierId] = useState<string | undefined>(undefined);
  const [seoConsultationTypes, setSeoConsultationTypes] = useState<ConsultationTypeDTO[]>([]);

  useEffect(() => {
    let active = true;
    publicApi
      .listConsultationTypes()
      .then((rows) => {
        if (active && Array.isArray(rows)) {
          setSeoConsultationTypes(rows);
        }
      })
      .catch(() => {
        // Leave OfferCatalog omitted if backend is unreachable (never fall back to hardcoded prices)
      });
    return () => {
      active = false;
    };
  }, []);

  // Helper to scroll to a section on the homepage
  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      const navbarOffset = 80;
      const targetY =
        sectionId === 'home'
          ? 0
          : el.getBoundingClientRect().top + window.scrollY - navbarOffset;
      window.scrollTo({ top: targetY, behavior: 'smooth' });
    }
  };

  // Support browser back/forward and initial URL hash/path
  useEffect(() => {
    const handlePopState = () => {
      const path = (window.location.pathname || '/').toLowerCase();
      if (path === '/blogs' || path === '/blog' || path.startsWith('/blogs/') || path.startsWith('/education/')) {
        setRoute(window.location.pathname);
      } else if (path === '/practitioner') {
        setRoute('/practitioner');
      } else if (path === '/privacy') {
        setRoute('/privacy');
      } else if (path === '/terms') {
        setRoute('/terms');
      } else if (path === '/book') {
        setRoute('/book');
      } else if (path.startsWith('/intake/') || path.startsWith('/manage-booking/')) {
        setRoute(window.location.pathname);
      } else if (path === '/admin' || window.location.hash.toLowerCase() === '#admin') {
        setRoute('/admin');
      } else {
        setRoute('/');
        const hash = window.location.hash.replace('#', '');
        if (hash) {
          setTimeout(() => scrollToSection(hash), 100);
        }
      }
    };

    window.addEventListener('popstate', handlePopState);

    // Initial check for hash or retired section paths
    const initialPath = window.location.pathname.toLowerCase();

    if (initialPath === '/admin' || window.location.hash.toLowerCase() === '#admin') {
      setRoute('/admin');
      return;
    }

    // Always start at Hero section (top: 0) on initial load or refresh of root homepage
    if (initialPath === '/' && !window.location.hash) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      });
    }

    if (initialPath === '/about') {
      window.history.replaceState({}, '', '/');
      setTimeout(() => scrollToSection('about'), 200);
    } else if (initialPath === '/service' || initialPath === '/services') {
      window.history.replaceState({}, '', '/');
      setTimeout(() => scrollToSection('services'), 200);
    } else if (initialPath === '/pricing') {
      window.history.replaceState({}, '', '/');
      setTimeout(() => scrollToSection('consultations'), 200);
    } else if (initialPath === '/contact') {
      window.history.replaceState({}, '', '/');
      setTimeout(() => scrollToSection('contact'), 200);
    } else if (window.location.hash) {
      const hash = window.location.hash.replace('#', '');
      setTimeout(() => scrollToSection(hash), 200);
    }

    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleRouteChange = (newRoute: string, targetSectionId?: string) => {
    const normalized = newRoute === '/blog' ? '/blogs' : newRoute;

    if (normalized === '/blogs') {
      setRoute('/blogs');
      window.history.pushState({}, '', '/blogs');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (normalized === '/practitioner') {
      setRoute('/practitioner');
      window.history.pushState({}, '', '/practitioner');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (normalized === '/privacy') {
      setRoute('/privacy');
      window.history.pushState({}, '', '/privacy');
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    if (normalized === '/terms') {
      setRoute('/terms');
      window.history.pushState({}, '', '/terms');
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    if (normalized === '/book') {
      setRoute('/book');
      window.history.pushState({}, '', '/book');
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    if (normalized === '/admin') {
      setRoute('/admin');
      window.history.pushState({}, '', '/admin');
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    // Navigating to homepage '/'
    setRoute('/');
    window.history.pushState({}, '', '/');

    if (targetSectionId) {
      // Delay slightly to ensure homepage elements are mounted
      setTimeout(() => {
        scrollToSection(targetSectionId);
      }, 100);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOpenBooking = (serviceId?: string, tierId?: string) => {
    setBookingServiceId(serviceId);
    setBookingTierId(tierId);
    setRoute('/book');
    window.history.pushState({}, '', '/book');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  // Dynamic page-level SEO / AEO metadata & noindex enforcement on private routes
  useEffect(() => {
    const lower = route.toLowerCase();
    if (lower === '/admin') {
      applyPageSeo({
        title: 'Practice Admin — JJ Nutrition',
        description: 'Private JJ Nutrition practice administration portal.',
        path: '/admin',
        robots: 'noindex, nofollow',
      });
      return;
    }
    if (lower === '/book') {
      applyPageSeo({
        title: 'Book a Consultation — JJ Nutrition',
        description: 'Book an individualised telehealth nutrition consultation with JJ Nutrition (Australia & worldwide).',
        path: '/book',
        robots: 'noindex, nofollow',
      });
      return;
    }
    if (lower.startsWith('/intake/') || lower.startsWith('/manage-booking/')) {
      applyPageSeo({
        title: 'Private Patient Portal — JJ Nutrition',
        description: 'Confidential post-booking patient form.',
        path: '/',
        robots: 'noindex, nofollow',
      });
      return;
    }
    if (lower === '/practitioner') {
      applyPageSeo({
        title: 'The Practitioner — Selvi Vijayalakshmi Subramanian | JJ Nutrition Sydney',
        description:
          'Meet Selvi Vijayalakshmi Subramanian (Advanced Diploma of Nutritional Medicine, ATMS member), leading JJ Nutrition telehealth consultations across Sydney, Australia and worldwide.',
        path: '/practitioner',
        ogType: 'profile',
        ogImage: `${SITE_URL}/selviarms.png`,
        jsonLd: {
          '@context': 'https://schema.org',
          '@graph': [buildOrganizationNode(), buildPractitionerNode()],
        },
      });
      return;
    }
    if (lower === '/blogs' || lower === '/blog' || lower.startsWith('/blogs/') || lower.startsWith('/education/')) {
      // Specific article metadata is applied dynamically inside BlogPage once loaded
      if (lower === '/blogs' || lower === '/blog') {
        applyPageSeo({
          title: 'Nutrition Blogs & Education — JJ Nutrition Australia',
          description:
            'Evidence-based nutritional medicine articles, cellular wellness guides, and practitioner education resources from JJ Nutrition.',
          path: '/blogs',
          jsonLd: {
            '@context': 'https://schema.org',
            '@graph': [
              buildOrganizationNode(),
              {
                '@type': 'CollectionPage',
                name: 'JJ Nutrition Blogs & Education',
                url: `${SITE_URL}/blogs`,
                publisher: { '@id': `${SITE_URL}/#organization` },
              },
            ],
          },
        });
      }
      return;
    }
    applyPageSeo({
      title: 'JJ Nutrition — Clinical Nutrition & Telehealth Consultations | Sydney, Australia',
      description:
        'Individualised, food-as-medicine clinical nutrition by Selvi Vijayalakshmi Subramanian (Advanced Diploma of Nutritional Medicine). Telehealth consultations across Sydney, Australia and worldwide.',
      path: '/',
      jsonLd: buildHomeJsonLd(seoConsultationTypes),
    });
  }, [route, seoConsultationTypes]);

  const renderPage = () => {
    if (route.toLowerCase().startsWith('/intake/')) {
      const token = route.slice('/intake/'.length);
      return <IntakePage token={token} onNavigateHome={() => handleRouteChange('/')} />;
    }

    const lowerRoute = route.toLowerCase();
    if (lowerRoute === '/blogs' || lowerRoute === '/blog' || lowerRoute.startsWith('/blogs/') || lowerRoute.startsWith('/education/')) {
      const isEducationPath = lowerRoute.startsWith('/education/');
      const slug = lowerRoute.startsWith('/blogs/')
        ? route.slice('/blogs/'.length)
        : lowerRoute.startsWith('/education/')
          ? route.slice('/education/'.length)
          : undefined;
      return (
        <BlogPage
          onBookNow={() => handleOpenBooking()}
          onNavigateHomeSection={(secId) => handleRouteChange('/', secId)}
          initialArticleSlug={slug || undefined}
          initialTab={isEducationPath ? 'education' : undefined}
        />
      );
    }

    switch (route) {
      case '/practitioner':
        return (
          <PractitionerPage
            onBookNow={() => handleOpenBooking()}
            onNavigateHome={() => handleRouteChange('/')}
          />
        );
      case '/privacy':
        return <PrivacyPage onNavigateHome={() => handleRouteChange('/')} />;
      case '/terms':
        return <TermsPage onNavigateHome={() => handleRouteChange('/')} />;
      case '/':
      default:
        return (
          <HomePage
            onBookNow={(serviceId, tierId) => handleOpenBooking(serviceId, tierId)}
            onNavigateService={() => handleRouteChange('/', 'services')}
            onNavigateBlogs={() => handleRouteChange('/blogs')}
            onNavigatePractitioner={() => handleRouteChange('/practitioner')}
          />
        );
    }
  };

  if (route === '/book') {
    return (
      <BookingModal
        isOpen={true}
        variant="page"
        onClose={() => handleRouteChange('/')}
        initialServiceId={bookingServiceId}
        initialTierId={bookingTierId}
      />
    );
  }

  if (route === '/admin') {
    return (
      <AdminPage
        onNavigateHome={() => {
          handleRouteChange('/');
        }}
      />
    );
  }

  return (
    <div
      className="min-h-screen flex flex-col bg-[#FAF9F6] text-navy selection:bg-accent selection:text-white relative overflow-x-clip"
      style={{
        backgroundImage: `linear-gradient(rgba(250, 249, 246, 0.70), rgba(250, 249, 246, 0.70)), url('/white-wall-textures.webp')`,
        backgroundRepeat: 'repeat',
        backgroundSize: 'auto, 750px 750px',
      }}
    >
      {/* Z-INDEX 1-3: Global Falling Scientific & DNA Elements (Depth Planes Far, Mid, Focus) */}
      <GlobalFallingScientificElements />

      {/* Z-INDEX 5: Floating Navigation Bar */}
      <Navbar
        currentRoute={route}
        onRouteChange={handleRouteChange}
        onOpenBooking={() => handleOpenBooking()}
      />

      {/* Actual Website Content, Sections & Page Flow */}
      <div className="flex-grow relative">{renderPage()}</div>

      {/* Footer */}
      <Footer
        onRouteChange={handleRouteChange}
        onOpenBooking={(serviceId) => handleOpenBooking(serviceId)}
      />
    </div>
  );
}

export function App() {
  // Environment-based Maintenance Mode Switch:
  // VITE_MAINTENANCE_MODE=true  -> MaintenancePage
  // VITE_MAINTENANCE_MODE=false -> Normal Website
  // Defaults to false if undefined, empty, or anything other than "true"
  const isMaintenanceMode =
    String(import.meta.env.VITE_MAINTENANCE_MODE || '').trim().toLowerCase() === 'true';

  // Allow authorised practitioners to access /admin even during public maintenance mode.
  // All /admin authentication & authorization remain strictly enforced server-side.
  const isAdminPath =
    typeof window !== 'undefined' &&
    (window.location.pathname.toLowerCase() === '/admin' ||
      window.location.pathname.toLowerCase().startsWith('/admin/') ||
      window.location.hash.toLowerCase() === '#admin');

  if (isMaintenanceMode && !isAdminPath) {
    return <MaintenancePage />;
  }

  return <MainWebsite />;
}

export default App;
