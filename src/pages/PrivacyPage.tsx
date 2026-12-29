import React, { useEffect } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { applyPageSeo } from '../lib/seo';

interface PrivacyPageProps {
  onNavigateHome: () => void;
}

export const PrivacyPage: React.FC<PrivacyPageProps> = ({ onNavigateHome }) => {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    applyPageSeo({
      title: 'Privacy Policy | JJ Nutrition',
      description:
        'How JJ Nutrition collects, stores, protects, and handles personal and sensitive health information for telehealth clinical nutrition consultations.',
      path: '/privacy',
    });
  }, []);

  return (
    <main className="min-h-screen pt-28 pb-20 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#044AA3] hover:text-[#033A82] mb-8 cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </button>

        <article className="bg-white/95 backdrop-blur-sm border border-slate-200/80 rounded-3xl p-6 sm:p-10 shadow-sm space-y-8 text-[#10243D]">
          <header className="border-b border-slate-200/80 pb-6 space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#044AA3]/10 text-[#044AA3] text-xs font-semibold tracking-wide uppercase">
              <ShieldCheck className="w-3.5 h-3.5" />
              Privacy &amp; Data Protection
            </span>
            <h1 className="font-heading text-3xl sm:text-4xl font-medium tracking-tight">
              Privacy Policy
            </h1>
            <p className="text-sm text-slate-600 font-montserrat">
              Last updated: 29 December 2026 &middot; JJ Nutrition &mdash; Selvi Vijayalakshmi
              Subramanian (ATMS #26867)
            </p>
          </header>

          <section className="space-y-3 text-sm sm:text-base leading-relaxed text-slate-700 font-montserrat">
            <h2 className="font-heading text-xl sm:text-2xl font-medium text-[#10243D]">
              1. What We Collect
            </h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Booking &amp; contact details:</strong> Name, email address, phone number,
                timezone, and consultation selection.
              </li>
              <li>
                <strong>Health &amp; clinical intake information:</strong> Medical history,
                medications, supplements, allergies, and consultation goals submitted via our secure
                intake form (never requested via email).
              </li>
              <li>
                <strong>Payment metadata:</strong> Payment status, amount paid, currency (AUD), and
                Stripe transaction references. JJ Nutrition never collects or stores full card
                numbers.
              </li>
              <li>
                <strong>Consent records:</strong> Signed agreement version, acknowledgement
                confirmations, electronic signature, and acceptance timestamp.
              </li>
            </ul>
          </section>

          <section className="space-y-3 text-sm sm:text-base leading-relaxed text-slate-700 font-montserrat">
            <h2 className="font-heading text-xl sm:text-2xl font-medium text-[#10243D]">
              2. Why We Collect It
            </h2>
            <p>
              We collect personal and sensitive health information solely to schedule and deliver
              telehealth nutritional consultations, screen for supplement-medication interactions,
              maintain clinical records, send booking confirmations and updates, and process
              refunds or enquiries.
            </p>
          </section>

          <section className="space-y-3 text-sm sm:text-base leading-relaxed text-slate-700 font-montserrat">
            <h2 className="font-heading text-xl sm:text-2xl font-medium text-[#10243D]">
              3. Technology Service Providers
            </h2>
            <p>To operate our platform securely, JJ Nutrition uses trusted service providers:</p>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Supabase</strong> (<code>ap-southeast-2</code>, Sydney, Australia) &mdash;
                encrypted database and private intake document storage.
              </li>
              <li>
                <strong>Cloudflare</strong> &mdash; website hosting, HTTPS, and content delivery.
              </li>
              <li>
                <strong>Google Workspace</strong> &mdash; Calendar availability sync and Google Meet
                video links.
              </li>
              <li>
                <strong>Resend</strong> &mdash; transactional booking and status emails (no clinical
                or intake responses are included in emails).
              </li>
              <li>
                <strong>Stripe</strong> &mdash; secure payment processing and refunds.
              </li>
            </ul>
          </section>

          <section className="space-y-3 text-sm sm:text-base leading-relaxed text-slate-700 font-montserrat">
            <h2 className="font-heading text-xl sm:text-2xl font-medium text-[#10243D]">
              4. Storage, Security &amp; Retention
            </h2>
            <p>
              Access to administrative records is restricted to authorised practitioner accounts
              with server-side authentication and database row-level security. Encrypted database
              backups are stored in restricted, client-controlled Google Workspace Drive storage.
            </p>
            <p>
              Clinical and booking records are retained only as long as reasonably required to
              provide care and comply with applicable Australian legal obligations.
            </p>
          </section>

          <section className="space-y-3 text-sm sm:text-base leading-relaxed text-slate-700 font-montserrat">
            <h2 className="font-heading text-xl sm:text-2xl font-medium text-[#10243D]">
              5. Your Privacy Rights &amp; Complaints
            </h2>
            <p>
              To request access to or correction of your personal information, or to raise a privacy
              enquiry, contact{' '}
              <a
                href="mailto:info@jjnutrition.com.au"
                className="text-[#044AA3] underline hover:text-[#033A82]"
              >
                info@jjnutrition.com.au
              </a>{' '}
              or call{' '}
              <a
                href="tel:+61416177347"
                className="text-[#044AA3] underline hover:text-[#033A82]"
              >
                +61 416 177 347
              </a>
              . You may also contact the Office of the Australian Information Commissioner (OAIC) if
              a privacy concern remains unresolved.
            </p>
          </section>
        </article>
      </div>
    </main>
  );
};
