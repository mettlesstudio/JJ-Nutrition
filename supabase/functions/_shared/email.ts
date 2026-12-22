export function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<void> {
  const provider = (Deno.env.get('EMAIL_PROVIDER') || 'log').toLowerCase().trim();
  const fromName = Deno.env.get('EMAIL_FROM_NAME') || 'JJ Nutrition';
  const fromAddr = Deno.env.get('EMAIL_FROM_ADDRESS') || 'info@jjnutrition.com.au';

  if (provider === 'log') {
    // Log metadata only — never log PHI or message body contents
    console.log(`[email:log] subject=${params.subject}`);
    return;
  }

  if (provider === 'resend') {
    const apiKey = Deno.env.get('RESEND_API_KEY') || '';
    if (!apiKey) throw new Error('RESEND_API_KEY is not configured');
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${fromName} <${fromAddr}>`,
        to: [params.to],
        subject: params.subject,
        text: params.text,
        html: params.html,
      }),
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
  localTimeLabel: string;
  timezoneName: string;
  intakeUrl: string;
  meetUrl?: string | null;
}): Promise<void> {
  const meetLine = params.meetUrl
    ? `Google Meet Link: ${params.meetUrl}\n`
    : 'Google Meet Link: Your video link will be emailed shortly once generated.\n';
  const text =
    `Thank you for booking with JJ Nutrition.\n\n` +
    `Booking Reference: ${params.bookingReference}\n` +
    `Consultation: ${params.consultationName}\n` +
    `Scheduled Time: ${params.localTimeLabel} (${params.timezoneName})\n` +
    `${meetLine}` +
    `Complete Your Health Questionnaire (valid for 7 days): ${params.intakeUrl}\n\n` +
    `If you need to request an appointment change or cancellation, please contact JJ Nutrition directly by replying to this email.\n\n` +
    `FaceTime is also available on request for iPhone users.\n` +
    `Warm regards,\nSelvi Vijayalakshmi Subramanian — JJ Nutrition\n`;

  const escRef = escapeHtml(params.bookingReference);
  const escName = escapeHtml(params.consultationName);
  const escTime = escapeHtml(params.localTimeLabel);
  const escTz = escapeHtml(params.timezoneName);
  const escIntake = escapeHtml(params.intakeUrl);
  const escMeet = params.meetUrl ? escapeHtml(params.meetUrl) : '';

  const html =
    `<p>Thank you for booking with <strong>JJ Nutrition</strong>.</p>` +
    `<p><strong>Booking Reference:</strong> ${escRef}<br/>` +
    `<strong>Consultation:</strong> ${escName}<br/>` +
    `<strong>Scheduled Time:</strong> ${escTime} (${escTz})</p>` +
    `<p>${
      params.meetUrl
        ? `<strong>Google Meet Link:</strong> <a href="${escMeet}">${escMeet}</a>`
        : 'Your Google Meet link will be sent shortly once generated.'
    }</p>` +
    `<p><a href="${escIntake}">Complete Your Secure Health Questionnaire</a></p>` +
    `<p>If you need to request an appointment change or cancellation, please contact JJ Nutrition directly by replying to this email.</p>` +
    `<p>FaceTime is also available on request for iPhone users.</p>`;

  await sendEmail({
    to: params.toEmail,
    subject: `JJ Nutrition Consultation Confirmed — ${params.bookingReference}`,
    text,
    html,
  });
}

export async function sendPractitionerNotificationEmail(
  subject: string,
  summaryLines: string[]
): Promise<void> {
  const to = Deno.env.get('PRACTITIONER_NOTIFICATION_EMAIL') || 'info@jjnutrition.com.au';
  await sendEmail({
    to,
    subject,
    text: summaryLines.join('\n'),
    html: summaryLines.map(escapeHtml).join('<br/>'),
  });
}
