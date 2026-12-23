export function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatAud(cents: number, currency = 'AUD'): string {
  const safeCents = Number.isFinite(cents) ? Math.max(0, cents) : 0;
  return `${currency.toUpperCase()} $${(safeCents / 100).toFixed(2)}`;
}

export function formatAustraliaTime(iso: string, timeZone = 'Australia/Sydney'): string {
  return new Intl.DateTimeFormat('en-AU', {
    timeZone,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZoneName: 'short',
  }).format(new Date(iso));
}

export type CancellationEmailOutcome = 'PENDING' | 'APPROVED' | 'COMPLETED' | 'DECLINED';

export interface EmailPayload {
  from: string;
  to: string[];
  reply_to: string;
  subject: string;
  text: string;
  html: string;
}

export function buildResendPayload(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): EmailPayload {
  const fromName = Deno.env.get('EMAIL_FROM_NAME') || 'JJ Nutrition';
  const fromAddr = Deno.env.get('EMAIL_FROM_ADDRESS') || 'info@jjnutrition.com.au';
  const replyTo = (Deno.env.get('EMAIL_REPLY_TO_ADDRESS') || 'info@jjnutrition.com.au').trim();
  return {
    from: `${fromName} <${fromAddr}>`,
    to: [params.to],
    reply_to: replyTo,
    subject: params.subject,
    text: params.text,
    html: params.html,
  };
}

export function renderBrandedEmailLayout(params: {
  heading: string;
  intro: string;
  rows?: [string, string][];
  bodyHtml?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
}): string {
  const rowsHtml = (params.rows || [])
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:14px;font-weight:600;width:42%;vertical-align:top;">${escapeHtml(label)}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;vertical-align:top;">${escapeHtml(value)}</td>
        </tr>`
    )
    .join('');

  const ctaHtml =
    params.ctaLabel && params.ctaUrl
      ? `<p style="margin:24px 0 8px 0;">
          <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;background-color:#044AA3;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:999px;">${escapeHtml(params.ctaLabel)}</a>
        </p>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8f9fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8f9fa;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background-color:#044AA3;padding:22px 28px;color:#ffffff;">
              <div style="font-size:20px;font-weight:700;letter-spacing:0.2px;">JJ Nutrition</div>
              <div style="font-size:12px;opacity:0.9;margin-top:2px;">Clinical Nutrition &amp; Telehealth Consultations &bull; Sydney, Australia</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 12px 0;font-size:20px;line-height:1.3;color:#0f172a;">${escapeHtml(params.heading)}</h1>
              <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(params.intro)}</p>
              ${
                rowsHtml
                  ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin:0 0 18px 0;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">${rowsHtml}</table>`
                  : ''
              }
              ${params.bodyHtml || ''}
              ${ctaHtml}
              ${
                params.footerNote
                  ? `<p style="margin:18px 0 0 0;font-size:13px;line-height:1.5;color:#475569;">${escapeHtml(params.footerNote)}</p>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 28px;font-size:12px;line-height:1.5;color:#64748b;">
              <strong>Selvi Vijayalakshmi Subramanian</strong> &mdash; JJ Nutrition<br/>
              Email: <a href="mailto:info@jjnutrition.com.au" style="color:#044AA3;text-decoration:none;">info@jjnutrition.com.au</a> &nbsp;|&nbsp;
              Website: <a href="https://www.jjnutrition.com.au" style="color:#044AA3;text-decoration:none;">www.jjnutrition.com.au</a><br/>
              Please do not reply with sensitive medical records; use your secure intake link where provided.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey?: string;
}): Promise<void> {
  const provider = (Deno.env.get('EMAIL_PROVIDER') || 'log').toLowerCase().trim();
  const payload = buildResendPayload(params);

  if (provider === 'log') {
    // Log metadata only — never log PHI, addresses, intake URLs, or message body contents
    console.log(`[email:log] subject=${params.subject} reply_to=${payload.reply_to}`);
    return;
  }

  if (provider === 'resend') {
    const apiKey = Deno.env.get('RESEND_API_KEY') || '';
    if (!apiKey) throw new Error('RESEND_API_KEY is not configured');
    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    };
    if (params.idempotencyKey) {
      headers['Idempotency-Key'] = params.idempotencyKey;
    }
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!resp.ok) {
      throw new Error(`Resend HTTP ${resp.status}: ${await resp.text()}`);
    }
    return;
  }

  throw new Error(`Unsupported EMAIL_PROVIDER: ${provider}`);
}

export async function sendClientConfirmationEmail(params: {
  toEmail: string;
  bookingReference: string;
  consultationName: string;
  durationMinutes: number;
  localTimeLabel: string;
  timezoneName: string;
  feePaidCents: number | null;
  feePaidVerified?: boolean;
  currency?: string;
  intakeUrl: string;
  meetUrl?: string | null;
  idempotencyKey?: string;
}): Promise<void> {
  const currency = params.currency || 'AUD';
  const durationStr = `${params.durationMinutes} minutes`;
  const meetLabel = params.meetUrl
    ? params.meetUrl
    : 'Your video link will be emailed shortly once generated.';

  const rows: [string, string][] = [
    ['Booking Reference', params.bookingReference],
    ['Consultation Type', params.consultationName],
    ['Duration', durationStr],
    ['Appointment Time', `${params.localTimeLabel} (${params.timezoneName})`],
  ];
  if (params.feePaidVerified === true && params.feePaidCents !== null) {
    rows.push(['Fee Paid', formatAud(params.feePaidCents, currency)]);
  } else {
    rows.push(['Payment Status', 'Verification pending']);
  }
  rows.push(['Google Meet Link', meetLabel]);
  rows.push(['Practitioner Contact', 'Selvi Vijayalakshmi Subramanian · info@jjnutrition.com.au']);

  const text =
    `Thank you for booking with JJ Nutrition.\n\n` +
    rows.map(([k, v]) => `${k}: ${v}`).join('\n') +
    `\n\nComplete Your Secure Health Questionnaire (valid for 7 days): ${params.intakeUrl}\n\n` +
    `If you need to request an appointment change or cancellation, please reply to this email (info@jjnutrition.com.au).\n` +
    `FaceTime is also available on request for iPhone users.\n\n` +
    `Warm regards,\nSelvi Vijayalakshmi Subramanian — JJ Nutrition\nwww.jjnutrition.com.au\n`;

  const meetHtml = params.meetUrl
    ? `<p style="margin:0 0 12px 0;font-size:14px;color:#334155;"><strong>Video Consultation:</strong> <a href="${escapeHtml(params.meetUrl)}" style="color:#044AA3;word-break:break-all;">${escapeHtml(params.meetUrl)}</a></p>`
    : `<p style="margin:0 0 12px 0;font-size:14px;color:#334155;">Your Google Meet link will be sent shortly once generated.</p>`;

  const html = renderBrandedEmailLayout({
    heading: 'Consultation Confirmed',
    intro: 'Thank you for booking with JJ Nutrition. Your telehealth appointment has been confirmed and verified.',
    rows,
    bodyHtml: meetHtml,
    ctaLabel: 'Complete Secure Health Questionnaire',
    ctaUrl: params.intakeUrl,
    footerNote:
      'If you need to request an appointment change or cancellation, please reply to this email (info@jjnutrition.com.au). FaceTime is also available on request for iPhone users.',
  });

  await sendEmail({
    to: params.toEmail,
    subject: `JJ Nutrition Consultation Confirmed — ${params.bookingReference}`,
    text,
    html,
    idempotencyKey: params.idempotencyKey,
  });
}

export async function sendCancellationOutcomeEmail(params: {
  toEmail: string;
  bookingReference: string;
  consultationName: string;
  outcome: CancellationEmailOutcome;
  refundAmountCents?: number;
  currency?: string;
  note?: string | null;
  idempotencyKey?: string;
}): Promise<void> {
  const currency = params.currency || 'AUD';
  const refundCents = Number(params.refundAmountCents || 0);
  const refundStr = formatAud(refundCents, currency);

  let subject = `JJ Nutrition Appointment Update — ${params.bookingReference}`;
  let heading = 'Appointment Update';
  let intro = '';
  const rows: [string, string][] = [
    ['Booking Reference', params.bookingReference],
    ['Consultation Type', params.consultationName],
  ];

  if (params.outcome === 'PENDING') {
    subject = `Cancellation Request Received — ${params.bookingReference}`;
    heading = 'Cancellation Request Received';
    intro =
      'We have received your cancellation request. It is currently pending review by the practitioner in accordance with our cancellation policy.';
    rows.push(['Status', 'Pending Review']);
  } else if (params.outcome === 'APPROVED') {
    subject = `Appointment Cancelled — ${params.bookingReference}`;
    heading = 'Cancellation Approved';
    if (refundCents > 0) {
      intro =
        'Your appointment has been cancelled and a refund has been initiated with our payment provider. Refunds are not yet confirmed complete and typically take 5–10 business days to appear on your statement.';
      rows.push(['Status', 'Cancelled — Refund Initiated']);
      rows.push(['Refund Amount (Initiated)', refundStr]);
    } else {
      intro = 'Your appointment has been cancelled in accordance with our cancellation policy. No refund is applicable for this cancellation.';
      rows.push(['Status', 'Cancelled']);
      rows.push(['Refund Amount', formatAud(0, currency)]);
    }
  } else if (params.outcome === 'COMPLETED') {
    subject = `Refund Confirmed — ${params.bookingReference}`;
    heading = 'Refund Confirmed';
    intro =
      'Your refund has been confirmed by our payment provider. Depending on your bank or card issuer, funds usually appear within 5–10 business days.';
    rows.push(['Status', 'Refund Completed']);
    rows.push(['Refund Amount (Confirmed)', refundStr]);
  } else {
    subject = `Cancellation Request Declined — ${params.bookingReference}`;
    heading = 'Cancellation Request Declined';
    intro =
      'Your cancellation request could not be approved. Your existing appointment remains scheduled. Please reply to this email if you have any questions.';
    rows.push(['Status', 'Declined — Appointment Remains Scheduled']);
  }

  if (params.note) {
    rows.push(['Note', params.note]);
  }

  const text =
    `${heading}\n\n${intro}\n\n` +
    rows.map(([k, v]) => `${k}: ${v}`).join('\n') +
    `\n\nIf you have any questions, please reply to this email (info@jjnutrition.com.au).\n` +
    `Selvi Vijayalakshmi Subramanian — JJ Nutrition\nwww.jjnutrition.com.au\n`;

  const html = renderBrandedEmailLayout({
    heading,
    intro,
    rows,
    footerNote: 'If you have any questions, please reply to this email (info@jjnutrition.com.au).',
  });

  await sendEmail({
    to: params.toEmail,
    subject,
    text,
    html,
    idempotencyKey: params.idempotencyKey,
  });
}

export async function sendPractitionerNotificationEmail(
  subject: string,
  summaryLines: string[],
  idempotencyKey?: string
): Promise<void> {
  const to = Deno.env.get('PRACTITIONER_NOTIFICATION_EMAIL') || 'info@jjnutrition.com.au';
  const rows: [string, string][] = summaryLines.map((line) => {
    const idx = line.indexOf(':');
    if (idx > 0) {
      return [line.slice(0, idx).trim(), line.slice(idx + 1).trim()];
    }
    return ['Detail', line];
  });
  await sendEmail({
    to,
    subject,
    text: summaryLines.join('\n'),
    html: renderBrandedEmailLayout({
      heading: subject,
      intro: 'Practice notification summary (no clinical intake responses included).',
      rows,
    }),
    idempotencyKey,
  });
}

// Monotonic refund state transition guard (handles duplicate & out-of-order webhooks)
export function resolveRefundTransition(params: {
  existingRefundedCents: number;
  existingStatus: string;
  paymentAmountCents: number;
  incomingRefundedCents: number;
}): {
  action: 'IGNORE_STALE_OR_ZERO' | 'APPLY';
  nextRefundedCents: number;
  nextStatus: 'PARTIALLY_REFUNDED' | 'REFUNDED' | string;
  shouldNotifyCompleted: boolean;
} {
  const existingRefunded = Math.max(0, Number(params.existingRefundedCents || 0));
  const incomingRefunded = Math.max(0, Number(params.incomingRefundedCents || 0));
  const paymentAmount = Math.max(0, Number(params.paymentAmountCents || 0));

  if (!Number.isFinite(params.incomingRefundedCents) || incomingRefunded <= 0) {
    return {
      action: 'IGNORE_STALE_OR_ZERO',
      nextRefundedCents: existingRefunded,
      nextStatus: params.existingStatus,
      shouldNotifyCompleted: false,
    };
  }
  if (incomingRefunded < existingRefunded) {
    return {
      action: 'IGNORE_STALE_OR_ZERO',
      nextRefundedCents: existingRefunded,
      nextStatus: params.existingStatus,
      shouldNotifyCompleted: false,
    };
  }
  const nextStatus = incomingRefunded >= paymentAmount && paymentAmount > 0 ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
  const isNewProgress = incomingRefunded > existingRefunded;
  if (!isNewProgress && params.existingStatus === nextStatus) {
    return {
      action: 'IGNORE_STALE_OR_ZERO',
      nextRefundedCents: existingRefunded,
      nextStatus: params.existingStatus,
      shouldNotifyCompleted: false,
    };
  }
  return {
    action: 'APPLY',
    nextRefundedCents: incomingRefunded,
    nextStatus,
    shouldNotifyCompleted: isNewProgress,
  };
}

// Atomic, concurrency-safe outbox enqueue backed by unique index
// ux_outbox_tasks_notification_key (migration 0010).
export async function enqueueNotificationOnce(
  // deno-lint-ignore no-explicit-any
  db: any,
  params: {
    taskType: string;
    notificationKey: string;
    payload: Record<string, unknown>;
    nowIso: string;
  }
): Promise<boolean> {
  const { error } = await db.from('outbox_tasks').insert({
    id: crypto.randomUUID(),
    task_type: params.taskType,
    payload_json: {
      ...params.payload,
      notification_key: params.notificationKey,
    },
    status: 'PENDING',
    attempts: 0,
    max_attempts: 5,
    run_after_utc: params.nowIso,
    created_at: params.nowIso,
    updated_at: params.nowIso,
  });
  if (error) {
    if (error.code === '23505') {
      return false;
    }
    throw error;
  }
  return true;
}
