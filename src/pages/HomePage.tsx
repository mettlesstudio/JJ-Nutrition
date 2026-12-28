import React from 'react';
import { HeroSection } from '../components/sections/HeroSection';
import { ExperienceStripSection } from '../components/sections/ExperienceStripSection';
import { AboutJJNutritionSection } from '../components/sections/AboutJJNutritionSection';
import { FourPrinciplesSection } from '../components/sections/FourPrinciplesSection';
import { StatsCarouselStripSection } from '../components/sections/StatsCarouselStripSection';
import { EpigeneticsSection } from '../components/sections/EpigeneticsSection';
import { HowItWorksSection } from '../components/sections/HowItWorksSection';
import { ReviewsSection } from '../components/sections/ReviewsSection';

// Temporarily hidden until Google Business Profile API access is approved.
// Existing ReviewsSection, Admin Reviews tab, API routes, and DB table are preserved.
const SHOW_PUBLIC_REVIEWS = false;
import { ServicesOverviewSection } from '../components/sections/ServicesOverviewSection';
import { MarqueeSection } from '../components/sections/MarqueeSection';
import { ConsultationPricingSection } from '../components/sections/ConsultationPricingSection';
import { BlogsEntryStrip } from '../components/sections/BlogsEntryStrip';
import { ContactSection } from '../components/sections/ContactSection';

interface HomePageProps {
  onBookNow: (serviceId?: string, tierId?: string) => void;
  onNavigateService?: (service: string) => void;
  onNavigateBlogs: () => void;
  onNavigatePractitioner?: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  onBookNow,
  onNavigateService,
  onNavigateBlogs,
  onNavigatePractitioner,
}) => {
  return (
    <main className="overflow-x-clip">
      {/* 1. Hero section */}
      <HeroSection
        onBookNow={() => onBookNow()}
        onExploreServices={() => {
          if (onNavigateService) {
            onNavigateService('ALL');
          } else {
            const el = document.getElementById('services');
            if (el) {
              const navbarOffset = 80;
              const targetY = el.getBoundingClientRect().top + window.scrollY - navbarOffset;
              window.scrollTo({ top: targetY, behavior: 'smooth' });
            }
          }
        }}
      />

      {/* 2. "14 Years of Nutritional Medicine Experience" handwriting strip */}
      <ExperienceStripSection />

      {/* 3. About JJ Nutrition (Practice Introduction) */}
      <AboutJJNutritionSection
        onExploreServices={() => {
          if (onNavigateService) {
            onNavigateService('ALL');
          } else {
            const el = document.getElementById('services');
            if (el) {
              const navbarOffset = 80;
              const targetY = el.getBoundingClientRect().top + window.scrollY - navbarOffset;
              window.scrollTo({ top: targetY, behavior: 'smooth' });
            }
          }
        }}
        onBookNow={() => onBookNow()}
        onNavigatePractitioner={onNavigatePractitioner}
      />

      {/* 3b. Our Four Principles (Scroll-driven 4-step timeline) */}
      <FourPrinciplesSection />

      {/* 4. Stats & Milestones Carousel Strip */}
      <StatsCarouselStripSection />

      {/* 4b. Epigenetics Section (Scroll-driven DNA helix & gene expression copy) */}
      <EpigeneticsSection />

      {/* 5. How JJ Nutrition Works (Chronicle Timeline 8-Step Methodology) */}
      <HowItWorksSection onBookConsultation={() => onBookNow()} />

      {/* 6. Complete Patient Reviews section (temporarily hidden pending GBP API access) */}
      {SHOW_PUBLIC_REVIEWS && <ReviewsSection />}

      {/* 7. Clinical Services (10 Targeted Protocols - Interactive Explorer) */}
      <ServicesOverviewSection
        onSelectService={(service) => {
          // If interactive explorer selects service or books
          onBookNow(service.id);
        }}
        onBookService={(serviceId) => onBookNow(serviceId)}
      />

      {/* 8. Transparent Consultation Tiers (AUD $100 & AUD $200) */}
      <ConsultationPricingSection
        onSelectTier={(tierId) => onBookNow(undefined, tierId)}
      />

      {/* 9. Blogs Entry Strip (Full-width editorial connection to /blogs) */}
      <BlogsEntryStrip onNavigateBlogs={onNavigateBlogs} />

      {/* 10. Partners infinite-loop strip (Directly below Blogs & Education strip) */}
      <MarqueeSection />

      {/* 11. Contact Section (Direct cards, message form, and booking trigger) */}
      <ContactSection onBookNow={() => onBookNow()} />
    </main>
  );
};
