import { CLINICAL_SERVICES } from '../data/clinicalData';
import type { ConsultationTypeDTO } from './apiClient';

export const SITE_URL = 'https://www.jjnutrition.com.au';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/newlogo-transparent.png`;

export interface SeoMetaConfig {
  title: string;
  description: string;
  path: string;
  robots?: 'index, follow' | 'noindex, nofollow';
  ogType?: 'website' | 'article' | 'profile';
  ogImage?: string;
  jsonLd?: Record<string, unknown>;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function upsertJsonLd(data: Record<string, unknown>): void {
  let el = document.getElementById('jj-seo-jsonld') as HTMLScriptElement | null;
  if (!el) {
    el = document.createElement('script');
    el.id = 'jj-seo-jsonld';
    el.type = 'application/ld+json';
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
}

export function buildOrganizationNode(): Record<string, unknown> {
  return {
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    name: 'JJ Nutrition',
    url: `${SITE_URL}/`,
    logo: DEFAULT_OG_IMAGE,
    email: 'info@jjnutrition.com.au',
    areaServed: [
      { '@type': 'City', name: 'Sydney' },
      { '@type': 'Country', name: 'Australia' },
    ],
    founder: { '@id': `${SITE_URL}/#practitioner` },
  };
}

export function buildPractitionerNode(): Record<string, unknown> {
  return {
    '@type': 'Person',
    '@id': `${SITE_URL}/#practitioner`,
    name: 'Selvi Vijayalakshmi Subramanian',
    jobTitle: 'Nutritional Medicine Practitioner',
    worksFor: { '@id': `${SITE_URL}/#organization` },
    hasCredential: {
      '@type': 'EducationalOccupationalCredential',
      name: 'Advanced Diploma of Nutritional Medicine',
    },
    memberOf: {
      '@type': 'Organization',
      name: 'Australian Traditional-Medicine Society (ATMS)',
    },
    image: `${SITE_URL}/selviarms.png`,
  };
}

export function buildHomeJsonLd(
  consultationTypes: ConsultationTypeDTO[] = []
): Record<string, unknown> {
  const graph: Record<string, unknown>[] = [
    buildOrganizationNode(),
    buildPractitionerNode(),
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: 'JJ Nutrition',
      inLanguage: 'en-AU',
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
    {
      '@type': 'ItemList',
      name: 'JJ Nutrition Clinical Focus Areas',
      itemListElement: CLINICAL_SERVICES.map((svc, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        item: {
          '@type': 'Service',
          name: svc.title,
          description: svc.tagline,
          provider: { '@id': `${SITE_URL}/#organization` },
          areaServed: { '@type': 'Country', name: 'Australia' },
          availableChannel: {
            '@type': 'ServiceChannel',
            serviceType: 'Online telehealth consultation',
          },
        },
      })),
    },
  ];

  // Dynamically populate OfferCatalog strictly from authoritative backend pricing (no hardcoded fallbacks)
  if (consultationTypes.length > 0) {
    graph.push({
      '@type': 'OfferCatalog',
      name: 'JJ Nutrition Telehealth Consultations',
      itemListElement: consultationTypes.map((ct) => ({
        '@type': 'Offer',
        name: ct.display_name,
        price: (ct.price_aud_cents / 100).toFixed(2),
        priceCurrency: ct.currency,
        availability: 'https://schema.org/InStock',
      })),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

function isTemporaryPreviewHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return (
    host.endsWith('.workers.dev') ||
    host.endsWith('.pages.dev') ||
    host === 'localhost' ||
    host === '127.0.0.1'
  );
}

export function applyPageSeo(config: SeoMetaConfig): void {
  if (typeof document === 'undefined') return;
  const canonicalUrl = `${SITE_URL}${config.path.startsWith('/') ? config.path : `/${config.path}`}`;
  const ogImage = config.ogImage || DEFAULT_OG_IMAGE;
  // Never allow temporary workers.dev / preview / local hosts to be indexed
  const robots = isTemporaryPreviewHost() ? 'noindex, nofollow' : config.robots || 'index, follow';

  document.title = config.title;
  upsertMeta('name', 'description', config.description);
  upsertMeta('name', 'robots', robots);
  upsertCanonical(canonicalUrl);

  upsertMeta('property', 'og:site_name', 'JJ Nutrition');
  upsertMeta('property', 'og:type', config.ogType || 'website');
  upsertMeta('property', 'og:locale', 'en_AU');
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:title', config.title);
  upsertMeta('property', 'og:description', config.description);
  upsertMeta('property', 'og:image', ogImage);

  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', config.title);
  upsertMeta('name', 'twitter:description', config.description);
  upsertMeta('name', 'twitter:image', ogImage);

  if (config.jsonLd) {
    upsertJsonLd(config.jsonLd);
  }
}
