export const AGREEMENT_VERSION = '2027.01-v4';
export const AGREEMENT_TITLE =
  'JJ Nutrition — Client Disclosure, Informed Consent & Practice Agreement';

export const AGREEMENT_ACKNOWLEDGEMENT_STATEMENTS: { id: number; text: string }[] = [
  {
    id: 1,
    text: 'I have read and understood the entire JJ Nutrition Client Disclosure, Informed Consent & Practice Agreement.',
  },
  {
    id: 2,
    text: 'I understand the practitioner’s qualifications (Advanced Diploma of Nutritional Medicine) and complementary scope of practice.',
  },
  {
    id: 3,
    text: 'I understand that nutritional medicine is complementary to, and not a substitute for, conventional medical care from a GP or specialist.',
  },
  {
    id: 4,
    text: 'I have disclosed all relevant medical conditions, prescription medications, allergies, and supplements to the best of my knowledge.',
  },
  {
    id: 5,
    text: 'I understand the limitations, individual variability, and potential risks or interactions associated with nutritional supplements.',
  },
  {
    id: 6,
    text: 'I understand that purchasing any recommended supplements or products is entirely optional and at my discretion.',
  },
  {
    id: 7,
    text: 'I understand and agree to the consultation fees, prepayment requirement, and the 24-hour cancellation and non-attendance policy.',
  },
  {
    id: 8,
    text: 'I understand how my personal and health information is collected, stored securely, and handled confidentially.',
  },
  {
    id: 9,
    text: 'I have had the opportunity to ask questions and seek clarification prior to signing this agreement.',
  },
  {
    id: 10,
    text: 'I voluntarily consent to receiving nutritional consultation services from JJ Nutrition.',
  },
  {
    id: 11,
    text: 'I understand that I may withdraw my consent to future consultations at any time.',
  },
];

export interface AgreementBookingContext {
  receiptId: string;
  serviceTitle: string;
  tierName: string;
  duration: string;
  priceAUD: number;
  selectedDate: string;
  selectedTime: string;
  consultFormat: 'video' | 'phone';
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  clientCountry: string;
  typedLegalName: string;
  electronicSignature: string;
  acceptedDateLabel: string;
}

export interface AgreementSection {
  number: number;
  title: string;
  paragraphs: string[];
}

export function buildAgreementSections(ctx: AgreementBookingContext): AgreementSection[] {
  return [
    {
      number: 1,
      title: 'Practitioner Information and Qualifications',
      paragraphs: [
        'Business Name: JJ Nutrition | Website: www.jjnutrition.com.au',
        'Practitioner Name: Selvi Vijayalakshmi Subramanian',
        'Primary Qualification: Advanced Diploma of Nutritional Medicine',
        'Professional Association: Australian Traditional-Medicine Society (ATMS) | ATMS Membership Number: 26867',
        'Contact: info@jjnutrition.com.au | Phone: +61 416 177 347 | WhatsApp: +61 416 177 347',
        'Important Regulatory Notice: The practitioner at JJ Nutrition is a qualified nutritional medicine practitioner and is NOT an AHPRA-registered medical practitioner, doctor, nurse, or pharmacist.',
      ],
    },
    {
      number: 2,
      title: 'Nature and Scope of Consultation',
      paragraphs: [
        'Consultations provided by JJ Nutrition are complementary nutritional and lifestyle support sessions intended to educate and support general wellbeing, dietary habits, and nutritional status.',
        'Consultations do not constitute medical diagnosis, emergency medical care, psychiatric treatment, or prescription of pharmaceutical medications. Where appropriate, JJ Nutrition works alongside your GP or specialist.',
      ],
    },
    {
      number: 3,
      title: 'Client Disclosure and Responsibilities',
      paragraphs: [
        'You agree to provide accurate, complete, and up-to-date information regarding your medical history, diagnosed conditions, current prescription or over-the-counter medications, herbal remedies, supplements, allergies, pregnancy or breastfeeding status, and upcoming surgical procedures.',
        'You are responsible for notifying JJ Nutrition promptly if your health status, diagnoses, or medications change between consultations.',
      ],
    },
    {
      number: 4,
      title: 'Medical Care and Treatment Limitations',
      paragraphs: [
        'Nutritional medicine does not replace regular care from your General Practitioner (GP) or medical specialist. You must never stop, reduce, or alter prescribed medical treatments or medications without consulting your prescribing doctor.',
        'In the event of a medical emergency, chest pain, severe allergic reaction, acute mental health crisis, or worsening symptoms, please contact emergency services (000 in Australia) or attend your nearest hospital emergency department immediately.',
      ],
    },
    {
      number: 5,
      title: 'Nutritional Supplements and Products',
      paragraphs: [
        'Any practitioner-only nutraceuticals, herbal formulations, or dietary supplements discussed during a consultation are selected based on your individual assessment and screened for potential medication-nutrient interactions.',
        'Purchasing recommended supplements or products through JJ Nutrition or third-party practitioner dispensaries is entirely optional. You are free to decline or source equivalent practitioner-approved options elsewhere. Supplements carry potential risks, sensitivities, or interactions and should be discontinued if an adverse reaction occurs, with immediate notice to your practitioner and GP.',
      ],
    },
    {
      number: 6,
      title: 'No Guarantee of Results',
      paragraphs: [
        'Individual biological, metabolic, and health responses vary significantly from person to person. While JJ Nutrition applies evidence-informed nutritional principles, no specific clinical outcome, symptom resolution, or timeframe can be guaranteed.',
      ],
    },
    {
      number: 7,
      title: 'Consultation Fees and Payment',
      paragraphs: [
        'Standard Telehealth Consultation Fees: Initial Consultation (30 Minutes) — AUD $100 | Initial Consultation (60 Minutes) — AUD $200.',
        'Full prepayment is required prior to confirming your consultation slot. Any additional services, follow-up consultations, functional pathology tests, or practitioner-only products are never silently added and require your separate explicit approval and payment.',
      ],
    },
    {
      number: 8,
      title: 'Cancellation and Non-Attendance',
      paragraphs: [
        '• More than 24 hours’ notice: No cancellation charge; you may reschedule or request a full refund.',
        '• Less than 24 hours’ notice: A 50% cancellation charge may apply to cover reserved practitioner time.',
        '• Non-attendance (no-show) without prior notice: The full consultation fee (100%) may apply.',
        'Genuine medical or family emergencies will always be considered individually with care and flexibility. If JJ Nutrition must cancel or reschedule due to unforeseen circumstances, you will be offered your choice of a priority reschedule or a full refund. Nothing in this policy limits your non-excludable rights under the Australian Consumer Law.',
      ],
    },
    {
      number: 9,
      title: 'Privacy, Confidentiality and Client Records',
      paragraphs: [
        'JJ Nutrition collects personal and sensitive health information solely to deliver safe, tailored nutritional consultations and maintain clinical records in accordance with applicable Australian privacy obligations.',
        'To operate our booking, telehealth, email, and payment infrastructure, JJ Nutrition uses trusted service providers: Supabase (ap-southeast-2, Sydney database), Cloudflare (website hosting), Google Workspace (Calendar & Meet), Resend (transactional booking emails), and Stripe (payment processing — JJ Nutrition never stores full card numbers).',
        'Your clinical records and intake disclosures are kept strictly confidential and will not be shared with third parties without your explicit consent, except where required or authorised by law (such as preventing serious imminent harm).',
        'To request access to, correction of, or enquiries about your personal information, email info@jjnutrition.com.au.',
      ],
    },
    {
      number: 10,
      title: 'Electronic Communication and Remote Consultations',
      paragraphs: [
        'Consultations are delivered remotely via secure telehealth (Google Meet video, phone +61 416 177 347, WhatsApp +61 416 177 347, or FaceTime where elected). While JJ Nutrition uses reputable platforms and safeguards, electronic communications carry inherent transmission risks.',
        'Email or messaging follow-up is intended for brief administrative or protocol clarifications and is not monitored for urgent or emergency medical care.',
      ],
    },
    {
      number: 11,
      title: 'Professional Boundaries and Complaints',
      paragraphs: [
        'JJ Nutrition maintains strict professional, ethical, and clinical boundaries. If you have any feedback, concern, or complaint regarding your consultation, please raise it directly with JJ Nutrition via info@jjnutrition.com.au so we can address it promptly and constructively. You may also contact the Australian Traditional-Medicine Society (ATMS) or the relevant state health complaints body if a matter remains unresolved.',
      ],
    },
    {
      number: 12,
      title: 'Legal Rights and Limitations of Agreement',
      paragraphs: [
        'This agreement is governed by the laws applicable in Australia. Nothing in this agreement excludes, restricts, or modifies any consumer guarantee, right, or remedy conferred on you by the Australian Consumer Law or any other applicable legislation that cannot lawfully be excluded.',
      ],
    },
    {
      number: 13,
      title: 'Client Acknowledgement and Informed Consent',
      paragraphs: [
        'Before proceeding to payment, you must individually review and confirm all 11 informed consent statements listed below in the interactive acknowledgement checklist.',
      ],
    },
    {
      number: 14,
      title: 'Client Details, Booking Details and Signatures',
      paragraphs: [
        `Booking Reference: ${ctx.receiptId}`,
        `Client Name: ${ctx.typedLegalName || ctx.clientName || '[Pending]'} | Email: ${ctx.clientEmail || '[Pending]'} | Phone: ${ctx.clientPhone || '[Pending]'} | Region: ${ctx.clientCountry}`,
        `Selected Clinical Focus: ${ctx.serviceTitle}`,
        `Selected Consultation & Agreed Consultation Fee (pre-payment): ${ctx.tierName} (${ctx.duration}) — AUD $${ctx.priceAUD}.00 (Verified amount paid is recorded separately on your payment receipt after Stripe confirms payment.)`,
        `Scheduled Slot & Format: ${ctx.selectedDate} at ${ctx.selectedTime} (Australia/Sydney) via ${ctx.consultFormat === 'video' ? 'Secure Video' : 'Direct Phone'}`,
        `Electronic Signature: ${ctx.electronicSignature || '[Pending Signature]'} | Acceptance Date: ${ctx.acceptedDateLabel}`,
      ],
    },
  ];
}

export interface SignedAgreementRecord {
  agreementVersion: string;
  agreementTitle: string;
  receiptId: string;
  acceptedAtIso: string;
  legalName: string;
  electronicSignature: string;
  signatureConfirmed: boolean;
  acknowledgedStatementIds: number[];
  bookingDetails: {
    serviceTitle: string;
    tierName: string;
    duration: string;
    agreedFeeAUD: number;
    selectedDate: string;
    selectedTime: string;
    consultFormat: 'video' | 'phone';
    clientEmail: string;
  };
  sectionsSnapshot: AgreementSection[];
}

const STORAGE_KEY = 'jj_nutrition_signed_agreements';

export function saveSignedAgreementRecord(record: SignedAgreementRecord): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const existing: SignedAgreementRecord[] = raw ? JSON.parse(raw) : [];
    const filtered = existing.filter((r) => r.receiptId !== record.receiptId);
    filtered.unshift(record);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered.slice(0, 50)));
  } catch {
    // Fail silently if storage quota or privacy mode blocks localStorage
  }
}

export function downloadSignedAgreementCopy(record: SignedAgreementRecord): void {
  const lines: string[] = [
    record.agreementTitle,
    `Version: ${record.agreementVersion}`,
    `Booking Reference: ${record.receiptId}`,
    `Accepted Timestamp (UTC): ${record.acceptedAtIso}`,
    `Full Legal Name: ${record.legalName}`,
    `Electronic Signature: ${record.electronicSignature}`,
    `Agreed Consultation Fee: AUD $${record.bookingDetails.agreedFeeAUD}.00 (${record.bookingDetails.tierName} · ${record.bookingDetails.duration})`,
    '',
    '============================================================',
    '',
  ];

  for (const sec of record.sectionsSnapshot) {
    lines.push(`${sec.number}. ${sec.title}`);
    for (const p of sec.paragraphs) {
      lines.push(`   ${p}`);
    }
    lines.push('');
  }

  lines.push('============================================================');
  lines.push('SECTION 13 — CONFIRMED CLIENT ACKNOWLEDGEMENTS:');
  for (const stmt of AGREEMENT_ACKNOWLEDGEMENT_STATEMENTS) {
    const checked = record.acknowledgedStatementIds.includes(stmt.id) ? '[X]' : '[ ]';
    lines.push(`${checked} ${stmt.id}. ${stmt.text}`);
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `JJ-Nutrition-Agreement-${record.receiptId}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
