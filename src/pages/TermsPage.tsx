import React, { useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import { applyPageSeo } from '../lib/seo';

interface TermsPageProps {
    onNavigateHome: () => void;
}

const LEGAL_FONT: React.CSSProperties = {
    fontFamily: 'Arial, Helvetica, sans-serif',
};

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
        <main className="min-h-screen pt-28 pb-20 px-4 sm:px-6 lg:px-8" style={LEGAL_FONT}>
            <div className="max-w-3xl mx-auto">
                <button
                    type="button"
                    onClick={onNavigateHome}
                    className="inline-flex items-center gap-2 text-sm font-normal text-[#044AA3] hover:text-[#033A82] mb-8 cursor-pointer transition-colors"
                >
                    <ArrowLeft className="w-4 h-4" />
                    Back to Home
                </button>

        <article
          className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 md:p-12 shadow-sm space-y-8 text-[#10243D]"
          style={LEGAL_FONT}
        >
          <header className="border-b border-slate-200 pb-6 space-y-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#10243D]">
              Terms &amp; Conditions
            </h1>
            <p className="text-sm font-normal text-slate-600 leading-relaxed">
              Last updated: 29 December 2026 &nbsp;|&nbsp; JJ Nutrition (www.jjnutrition.com.au)
            </p>
            <p className="text-sm font-normal text-slate-600 leading-relaxed">
              Practitioner: Selvi Vijayalakshmi Subramanian (ATMS Membership #26867) &nbsp;|&nbsp;
              Contact: info@jjnutrition.com.au &nbsp;|&nbsp; Phone: +61 416 177 347 &nbsp;|&nbsp;
              WhatsApp: +61 416 177 347
            </p>
          </header>

                    <section className="space-y-3 text-sm sm:text-[15px] leading-[1.7] text-slate-800 font-normal">
                        <h2 className="text-lg sm:text-xl font-bold text-[#10243D]">
                            1. Practitioner Qualifications and Scope of Practice
                        </h2>
                        <p>
                            <strong>1.1</strong> Selvi Vijayalakshmi Subramanian holds an{' '}
                            <strong>Advanced Diploma of Nutritional Medicine</strong> and is a member of the{' '}
                            <strong>Australian Traditional-Medicine Society (ATMS #26867)</strong>.
                        </p>
                        <p>
                            <strong>1.2</strong> JJ Nutrition provides complementary nutritional and lifestyle
                            support consultations intended to educate and support general wellbeing, dietary
                            habits, and nutritional status.
                        </p>
                        <p>
                            <strong>1.3</strong> JJ Nutrition is <strong>not</strong> an AHPRA-registered medical
                            practitioner, doctor, nurse, or pharmacist. Consultations do not constitute medical
                            diagnosis, emergency medical care, psychiatric treatment, or prescription of
                            pharmaceutical medications. Where appropriate, we work alongside your GP or specialist.
                        </p>
                        <p>
                            <strong>1.4</strong> You must never stop, reduce, or alter prescribed medical
                            treatments or medications without consulting your prescribing doctor. In a medical
                            emergency, call <strong>000</strong> (in Australia) or attend your nearest hospital
                            emergency department immediately.
                        </p>
                    </section>

                    <section className="space-y-3 text-sm sm:text-[15px] leading-[1.7] text-slate-800 font-normal">
                        <h2 className="text-lg sm:text-xl font-bold text-[#10243D]">
                            2. Client Responsibilities and Supplements
                        </h2>
                        <p>
                            <strong>2.1 Accurate disclosure:</strong> You agree to provide accurate, complete, and
                            up-to-date information regarding your medical history, diagnosed conditions, current
                            medications, herbal remedies, supplements, allergies, pregnancy or breastfeeding
                            status, and upcoming surgical procedures, and to notify us if these change.
                        </p>
                        <p>
                            <strong>2.2 Optional supplements:</strong> Any practitioner-only nutraceuticals or
                            supplements discussed are selected to screen for potential interactions. Purchasing
                            recommended products is entirely optional. If an adverse reaction occurs, discontinue
                            use and notify both your practitioner and GP promptly.
                        </p>
                        <p>
                            <strong>2.3 No guarantee of results:</strong> Individual biological and health
                            responses vary. While JJ Nutrition applies evidence-informed nutritional principles, no
                            specific clinical outcome, symptom resolution, or timeframe can be guaranteed.
                        </p>
                    </section>

                    <section className="space-y-3 text-sm sm:text-[15px] leading-[1.7] text-slate-800 font-normal">
                        <h2 className="text-lg sm:text-xl font-bold text-[#10243D]">
                            3. Consultations, Fees and Prepayment
                        </h2>
                        <p>
                            <strong>3.1 Standard telehealth fees:</strong>
                        </p>
                        <ul className="list-disc pl-6 space-y-1.5">
                            <li>
                                <strong>Initial Consultation (30 Minutes):</strong> AUD $100
                            </li>
                            <li>
                                <strong>Initial Consultation (60 Minutes):</strong> AUD $200
                            </li>
                        </ul>
                        <p>
                            <strong>3.2 Operating hours:</strong> Monday &ndash; Saturday, 9:00 AM &ndash; 5:00 PM
                            (Australia/Sydney); Sunday closed.
                        </p>
                        <p>
                            <strong>3.3 Prepayment:</strong> Full prepayment via Stripe is required prior to
                            confirming your consultation slot. Additional services, follow-up consultations, or
                            practitioner-only products are never silently added and require your separate explicit
                            approval and payment.
                        </p>
                    </section>

                    <section className="space-y-3 text-sm sm:text-[15px] leading-[1.7] text-slate-800 font-normal">
                        <h2 className="text-lg sm:text-xl font-bold text-[#10243D]">
                            4. Cancellations, Rescheduling and Non-Attendance
                        </h2>
                        <ul className="list-disc pl-6 space-y-1.5">
                            <li>
                                <strong>More than 24 hours&rsquo; notice:</strong> No cancellation charge; you may
                                request a reschedule or a full refund.
                            </li>
                            <li>
                                <strong>Less than 24 hours&rsquo; notice:</strong> A 50% cancellation charge may
                                apply to cover reserved practitioner time.
                            </li>
                            <li>
                                <strong>Non-attendance (no-show) without prior notice:</strong> The full
                                consultation fee (100%) may apply.
                            </li>
                        </ul>
                        <p>
                            <strong>4.2</strong> Genuine medical or family emergencies are considered individually
                            with care and flexibility. If JJ Nutrition must cancel or reschedule due to unforeseen
                            circumstances, you will be offered your choice of a priority reschedule or a full
                            refund.
                        </p>
                        <p>
                            <strong>4.3</strong> To request a reschedule or cancellation, please email{' '}
                            <a
                                href="mailto:info@jjnutrition.com.au"
                                className="text-[#044AA3] underline hover:text-[#033A82]"
                            >
                                info@jjnutrition.com.au
                            </a>
                            .
                        </p>
                    </section>

          <section className="space-y-3 text-sm sm:text-[15px] leading-[1.7] text-slate-800 font-normal">
            <h2 className="text-lg sm:text-xl font-bold text-[#10243D]">
              5. Telehealth and Electronic Communications
            </h2>
            <p>
              <strong>5.1</strong> Consultations are delivered remotely via Google Meet video (or
              phone{' '}
              <a
                href="tel:+61416177347"
                className="text-[#044AA3] underline hover:text-[#033A82]"
              >
                +61 416 177 347
              </a>{' '}
              or WhatsApp{' '}
              <a
                href="https://wa.me/61416177347"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#044AA3] underline hover:text-[#033A82]"
              >
                +61 416 177 347
              </a>{' '}
              where elected).
            </p>
            <p>
              <strong>5.2</strong> Email and messaging follow-up are intended for brief
              administrative or protocol clarifications only and are not monitored for urgent or
              emergency medical care.
            </p>
          </section>

                    <section className="space-y-3 text-sm sm:text-[15px] leading-[1.7] text-slate-800 font-normal">
                        <h2 className="text-lg sm:text-xl font-bold text-[#10243D]">
                            6. Professional Boundaries, Complaints and Australian Consumer Law
                        </h2>
                        <p>
                            <strong>6.1</strong> JJ Nutrition maintains strict professional, ethical, and clinical
                            boundaries. If you have any feedback, concern, or complaint, please raise it directly
                            via{' '}
                            <a
                                href="mailto:info@jjnutrition.com.au"
                                className="text-[#044AA3] underline hover:text-[#033A82]"
                            >
                                info@jjnutrition.com.au
                            </a>
                            . You may also contact the Australian Traditional-Medicine Society (ATMS) or the
                            relevant state health complaints body if a matter remains unresolved.
                        </p>
                        <p>
                            <strong>6.2</strong> These Terms &amp; Conditions are governed by the laws applicable
                            in Australia. Nothing in these terms excludes, restricts, or modifies any consumer
                            guarantee, right, or remedy conferred under the Australian Consumer Law or any other
                            applicable legislation that cannot lawfully be excluded.
                        </p>
                    </section>

                    <section className="space-y-2 text-sm sm:text-[15px] leading-[1.7] text-slate-800 font-normal">
                        <h2 className="text-lg sm:text-xl font-bold text-[#10243D]">
                            7. Changes to These Terms
                        </h2>
                        <p>
                            JJ Nutrition may update these Terms &amp; Conditions from time to time. Changes apply
                            to future bookings made after the revised version is published on this page and do not
                            retroactively alter previously signed agreements.
                        </p>
                    </section>
                </article>
            </div>
        </main>
    );
};
