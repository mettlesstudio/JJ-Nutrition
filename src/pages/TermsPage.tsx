import React, { useEffect } from 'react';
import { ArrowLeft, FileText } from 'lucide-react';
import { applyPageSeo } from '../lib/seo';

interface TermsPageProps {
  onNavigateHome: () => void;
}

export const TermsPage: React.FC<TermsPageProps> = ({ onNavigateHome }) => {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    applyPageSeo({
      title: 'Terms & Conditions | JJ Nutrition',
      description:
        'Consultation terms, scope of practice, telehealth fees, cancellation policy, and Australian Consumer Law rights for JJ Nutrition.',
      path: '/terms',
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
              <FileText className="w-3.5 h-3.5" />
              Practice Terms
            </span>
            <h1 className="font-heading text-3xl sm:text-4xl font-medium tracking-tight">
              Terms &amp; Conditions
            </h1>
            <p className="text-sm text-slate-600 font-montserrat">
              Last updated: 29 December 2026 &middot; JJ Nutrition &mdash; Selvi Vijayalakshmi
              Subramanian (ATMS #26867)
            </p>
          </header>

          <section className="space-y-3 text-sm sm:text-base leading-relaxed text-slate-700 font-montserrat">
            <h2 className="font-heading text-xl sm:text-2xl font-medium text-[#10243D]">
              1. Complementary Scope of Practice
            </h2>
            <p>
              Selvi Vijayalakshmi Subramanian holds an{' '}
              <strong>Advanced Diploma of Nutritional Medicine</strong> and is a member of the{' '}
              <strong>Australian Traditional-Medicine Society (ATMS #26867)</strong>.
            </p>
            <p>
              JJ Nutrition is <strong>not</strong> an AHPRA-registered medical practitioner, doctor,
              nurse, or pharmacist. Consultations provide complementary nutritional and lifestyle
              support and do not replace medical diagnosis, emergency care (000 in Australia), or
              prescribed treatment from your GP or specialist.
            </p>
          </section>

          <section className="space-y-3 text-sm sm:text-base leading-relaxed text-slate-700 font-montserrat">
            <h2 className="font-heading text-xl sm:text-2xl font-medium text-[#10243D]">
              2. Consultations, Pricing &amp; Prepayment
            </h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Initial Consultation (30 Minutes):</strong> AUD $100
              </li>
              <li>
                <strong>Initial Consultation (60 Minutes):</strong> AUD $200
              </li>
              <li>
                <strong>Availability:</strong> Monday&ndash;Saturday, 9:00 AM &ndash; 5:00 PM
                (Australia/Sydney); Sunday closed.
              </li>
            </ul>
            <p>
              Full prepayment via Stripe is required prior to confirming a consultation slot.
              Optional practitioner-only supplements or additional services are never silently added.
            </p>
          </section>

          <section className="space-y-3 text-sm sm:text-base leading-relaxed text-slate-700 font-montserrat">
            <h2 className="font-heading text-xl sm:text-2xl font-medium text-[#10243D]">
              3. Cancellations, Rescheduling &amp; Non-Attendance
            </h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>More than 24 hours&rsquo; notice:</strong> No cancellation charge; you may
                request a reschedule or a full refund.
              </li>
              <li>
                <strong>Less than 24 hours&rsquo; notice:</strong> A 50% cancellation charge may
                apply to cover reserved practitioner time.
              </li>
              <li>
                <strong>Non-attendance (no-show):</strong> The full consultation fee (100%) may
                apply.
              </li>
            </ul>
            <p>
              Genuine medical or family emergencies are considered individually. If JJ Nutrition
              must cancel or reschedule, you will be offered a priority reschedule or a full refund.
              To request a change or cancellation, email{' '}
              <a
                href="mailto:info@jjnutrition.com.au"
                className="text-[#044AA3] underline hover:text-[#033A82]"
              >
                info@jjnutrition.com.au
              </a>
              .
            </p>
          </section>

          <section className="space-y-3 text-sm sm:text-base leading-relaxed text-slate-700 font-montserrat">
            <h2 className="font-heading text-xl sm:text-2xl font-medium text-[#10243D]">
              4. Telehealth &amp; Electronic Communications
            </h2>
            <p>
              Consultations are delivered remotely via Google Meet (or phone{' '}
              <a
                href="tel:+61416177347"
                className="text-[#044AA3] underline hover:text-[#033A82]"
              >
                +61 416 177 347
              </a>
              , WhatsApp{' '}
              <a
                href="https://wa.me/61452616863"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#044AA3] underline hover:text-[#033A82]"
              >
                +61 452 616 863
              </a>
              , or FaceTime where elected). Email and messaging follow-up are for administrative
              clarifications only and are not monitored for emergencies.
            </p>
          </section>

          <section className="space-y-3 text-sm sm:text-base leading-relaxed text-slate-700 font-montserrat">
            <h2 className="font-heading text-xl sm:text-2xl font-medium text-[#10243D]">
              5. Australian Consumer Law &amp; Complaints
            </h2>
            <p>
              Nothing in these terms excludes, restricts, or modifies any consumer guarantee, right,
              or remedy conferred under the Australian Consumer Law. Feedback or complaints may be
              directed to{' '}
              <a
                href="mailto:info@jjnutrition.com.au"
                className="text-[#044AA3] underline hover:text-[#033A82]"
              >
                info@jjnutrition.com.au
              </a>
              , the Australian Traditional-Medicine Society (ATMS), or your relevant state health
              complaints body.
            </p>
          </section>
        </article>
      </div>
    </main>
  );
};
