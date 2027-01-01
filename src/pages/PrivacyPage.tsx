import React, { useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import { applyPageSeo } from '../lib/seo';

interface PrivacyPageProps {
    onNavigateHome: () => void;
}

const LEGAL_FONT: React.CSSProperties = {
    fontFamily: 'Arial, Helvetica, sans-serif',
};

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
              Privacy Policy
            </h1>
            <p className="text-sm font-normal text-slate-600 leading-relaxed">
              Last updated: 29 December 2026 &nbsp;|&nbsp; Effective for JJ Nutrition
              (www.jjnutrition.com.au)
            </p>
            <p className="text-sm font-normal text-slate-600 leading-relaxed">
              Practitioner: Selvi Vijayalakshmi Subramanian (ATMS Membership #26867) &nbsp;|&nbsp;
              Contact: info@jjnutrition.com.au &nbsp;|&nbsp; Phone: +61 416 177 347 &nbsp;|&nbsp;
              WhatsApp: +61 416 177 347
            </p>
          </header>

                    <section className="space-y-3 text-sm sm:text-[15px] leading-[1.7] text-slate-800 font-normal">
                        <h2 className="text-lg sm:text-xl font-bold text-[#10243D]">1. Overview and Scope</h2>
                        <p>
                            <strong>1.1</strong> JJ Nutrition is committed to handling your personal information
                            and sensitive health information respectfully, transparently, and in accordance with
                            applicable Australian privacy obligations.
                        </p>
                        <p>
                            <strong>1.2</strong> This Privacy Policy explains what information we collect when you
                            visit <strong>www.jjnutrition.com.au</strong>, book a telehealth consultation,
                            complete a confidential health intake questionnaire, or communicate with our practice.
                        </p>
                    </section>

                    <section className="space-y-3 text-sm sm:text-[15px] leading-[1.7] text-slate-800 font-normal">
                        <h2 className="text-lg sm:text-xl font-bold text-[#10243D]">
                            2. Information We Collect
                        </h2>
                        <p>
                            <strong>2.1 Booking and contact details:</strong> Your full name, email address,
                            telephone number, country or region, preferred timezone, consultation selection, and
                            appointment date and time.
                        </p>
                        <p>
                            <strong>2.2 Health and clinical intake information:</strong> Medical history,
                            diagnosed conditions, prescription or over-the-counter medications, herbal remedies,
                            dietary supplements, allergies, pregnancy or breastfeeding status, and consultation
                            goals submitted through our secure post-booking intake form. We ask clients not to
                            send sensitive medical records by ordinary email.
                        </p>
                        <p>
                            <strong>2.3 Payment metadata:</strong> Payment status, verified amount paid,
                            currency (AUD), refund status, and Stripe transaction references.{' '}
                            <strong>JJ Nutrition does not collect, process, or store full payment card numbers.</strong>
                        </p>
                        <p>
                            <strong>2.4 Consent and agreement records:</strong> The active agreement version
                            accepted, individual acknowledgement confirmations, typed legal name, electronic
                            signature, and UTC acceptance timestamp.
                        </p>
                        <p>
                            <strong>2.5 Technical and security metadata:</strong> Basic request and rate-limiting
                            metadata used solely to protect the booking system and administrative portal from
                            automated abuse and unauthorised access.
                        </p>
                    </section>

                    <section className="space-y-3 text-sm sm:text-[15px] leading-[1.7] text-slate-800 font-normal">
                        <h2 className="text-lg sm:text-xl font-bold text-[#10243D]">
                            3. How We Use Your Information
                        </h2>
                        <p>We collect and use your information solely to:</p>
                        <ul className="list-disc pl-6 space-y-1.5">
                            <li>Schedule, confirm, manage, reschedule, and deliver telehealth consultations.</li>
                            <li>
                                Prepare tailored nutritional guidance and screen for potential supplement-medication
                                interactions.
                            </li>
                            <li>Maintain accurate clinical and administrative records.</li>
                            <li>
                                Send transactional booking confirmations, Google Meet video links, secure intake
                                links, and cancellation or refund status notifications.
                            </li>
                            <li>Process payments and refunds securely via Stripe.</li>
                            <li>Respond to enquiries, feedback, or complaints sent to our practice.</li>
                            <li>Protect the security and reliability of our website and booking services.</li>
                        </ul>
                    </section>

                    <section className="space-y-3 text-sm sm:text-[15px] leading-[1.7] text-slate-800 font-normal">
                        <h2 className="text-lg sm:text-xl font-bold text-[#10243D]">
                            4. Technology Service Providers
                        </h2>
                        <p>
                            <strong>4.1</strong> To operate our website, booking workflow, telehealth sessions,
                            emails, and payments securely, JJ Nutrition uses the following service providers:
                        </p>
                        <ul className="list-disc pl-6 space-y-2">
                            <li>
                                <strong>Supabase</strong> (<code>ap-southeast-2</code>, Sydney, Australia) &mdash;
                                encrypted database hosting, authentication, backend functions, and private intake
                                document storage.
                            </li>
                            <li>
                                <strong>Cloudflare</strong> &mdash; website hosting, HTTPS encryption, and global
                                content delivery.
                            </li>
                            <li>
                                <strong>Google Workspace</strong> &mdash; practitioner Calendar availability
                                synchronisation and Google Meet video links. Calendar events are created privately
                                without clinical intake notes or health details.
                            </li>
                            <li>
                                <strong>Resend</strong> &mdash; transactional booking and status emails. Clinical
                                intake responses and sensitive health disclosures are excluded from emails.
                            </li>
                            <li>
                                <strong>Stripe</strong> &mdash; secure payment processing and refunds.
                            </li>
                        </ul>
                        <p>
                            <strong>4.2</strong> We do not sell, rent, or trade your personal or health
                            information to marketers or unrelated third parties.
                        </p>
                    </section>

                    <section className="space-y-3 text-sm sm:text-[15px] leading-[1.7] text-slate-800 font-normal">
                        <h2 className="text-lg sm:text-xl font-bold text-[#10243D]">
                            5. Storage, Security and Retention
                        </h2>
                        <p>
                            <strong>5.1 Access controls:</strong> Administrative records are accessible only to
                            authorised practitioner accounts using authenticated sessions, server-side
                            authorisation checks, and database row-level security.
                        </p>
                        <p>
                            <strong>5.2 Encrypted backups:</strong> Encrypted database backups are stored in
                            restricted, client-controlled Google Workspace Drive storage. Decryption keys are held
                            separately under client control.
                        </p>
                        <p>
                            <strong>5.3 Retention:</strong> Clinical, booking, and administrative records are
                            retained only for as long as reasonably required to provide care and comply with
                            applicable Australian legal obligations.
                        </p>
                        <p>
                            <strong>5.4 Communications caution:</strong> Electronic communications such as email
                            and WhatsApp carry inherent transmission risks. Please use the secure intake form for
                            confidential health information.
                        </p>
                    </section>

                    <section className="space-y-3 text-sm sm:text-[15px] leading-[1.7] text-slate-800 font-normal">
                        <h2 className="text-lg sm:text-xl font-bold text-[#10243D]">
                            6. Your Rights, Access and Correction
                        </h2>
                        <p>
                            <strong>6.1</strong> You may request access to, or correction of, personal information
                            we hold about you by contacting{' '}
                            <a
                                href="mailto:info@jjnutrition.com.au"
                                className="text-[#044AA3] underline hover:text-[#033A82]"
                            >
                                info@jjnutrition.com.au
                            </a>
                            . We may ask you to verify your identity before fulfilling a request.
                        </p>
                        <p>
                            <strong>6.2</strong> You may withdraw consent to future consultations at any time.
                            Withdrawal does not affect records already collected where retention is required by
                            law or for ongoing safe record-keeping.
                        </p>
                    </section>

                    <section className="space-y-3 text-sm sm:text-[15px] leading-[1.7] text-slate-800 font-normal">
                        <h2 className="text-lg sm:text-xl font-bold text-[#10243D]">
                            7. Privacy Enquiries and Complaints
                        </h2>
                        <p>
                            <strong>7.1</strong> If you have a question or concern about how JJ Nutrition handles
                            your personal or health information, please contact us directly at{' '}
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
                            . We will review and respond to your enquiry promptly.
                        </p>
                        <p>
                            <strong>7.2</strong> If a privacy concern remains unresolved, you may also contact the
                            Office of the Australian Information Commissioner (OAIC).
                        </p>
                    </section>

                    <section className="space-y-2 text-sm sm:text-[15px] leading-[1.7] text-slate-800 font-normal">
                        <h2 className="text-lg sm:text-xl font-bold text-[#10243D]">
                            8. Updates to This Policy
                        </h2>
                        <p>
                            We may update this Privacy Policy from time to time to reflect operational or legal
                            changes. The updated version will be published on this page with a revised &ldquo;Last
                            updated&rdquo; date.
                        </p>
                    </section>
                </article>
            </div>
        </main>
    );
};
