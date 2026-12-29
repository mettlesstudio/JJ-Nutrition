import { PDFDocument, StandardFonts, rgb } from 'npm:pdf-lib@1.17.1';
import { buildCorsHeaders, errorResponse } from '../_shared/cors.ts';
import { getAdminDb } from '../_shared/db.ts';
import { sha256Hex } from '../_shared/crypto.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, true) });
  }
  if (req.method !== 'GET') {
    return errorResponse(req, 405, 'METHOD_NOT_ALLOWED', 'Only GET is supported.', true);
  }

  const url = new URL(req.url);
  const bookingRef = url.searchParams.get('booking_reference') || '';
  const statusToken = url.searchParams.get('status_token') || '';
  if (!bookingRef || !statusToken) {
    return errorResponse(req, 404, 'NOT_FOUND', 'Receipt record not found or unauthorized.', true);
  }

  const db = getAdminDb();
  const tokenHash = await sha256Hex(statusToken);
  const { data: booking } = await db
    .from('bookings')
    .select('*')
    .eq('booking_reference', bookingRef)
    .eq('management_token_hash', tokenHash)
    .maybeSingle();

  if (!booking) {
    return errorResponse(req, 404, 'NOT_FOUND', 'Receipt record not found or unauthorized.', true);
  }
  if (!['SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(booking.payment_status)) {
    return errorResponse(
      req,
      403,
      'FORBIDDEN',
      'A payment receipt is only available after payment is verified.',
      true
    );
  }

  const [{ data: client }, { data: payment }, { data: prac }] = await Promise.all([
    db.from('clients').select('full_legal_name, email').eq('id', booking.client_id).maybeSingle(),
    db.from('payments').select('*').eq('booking_id', booking.id).maybeSingle(),
    db.from('practitioner_settings').select('practitioner_name, business_email').eq('id', 1).maybeSingle(),
  ]);
  if (!client || !payment) {
    return errorResponse(req, 404, 'NOT_FOUND', 'Verified payment details not found.', true);
  }

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]); // A4 portrait
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);

  const primary = rgb(0.016, 0.29, 0.639);
  const ink = rgb(0.063, 0.141, 0.239);
  const muted = rgb(0.28, 0.33, 0.41);

  let y = 785;
  page.drawText('JJ Nutrition', { x: 56, y, size: 22, font: fontBold, color: primary });
  y -= 18;
  page.drawText(
    `${prac?.practitioner_name || 'Selvi Vijayalakshmi Subramanian'}  |  ${prac?.business_email || 'info@jjnutrition.com.au'}`,
    { x: 56, y, size: 9.5, font: fontRegular, color: muted }
  );
  y -= 28;
  page.drawText('Payment Receipt', { x: 56, y, size: 15, font: fontBold, color: ink });
  y -= 24;

  const amountStr = `${booking.currency_snapshot} $${(booking.price_snapshot_cents / 100).toFixed(2)}`;
  const rows: [string, string][] = [
    ['Booking Reference', booking.booking_reference],
    ['Payment Status', String(booking.payment_status).replace(/_/g, ' ')],
    ['Transaction Ref', payment.provider_payment_id],
    ['Payment Date (UTC)', String(payment.paid_at_utc || payment.created_at)],
    ['Client Name', client.full_legal_name],
    ['Client Email', client.email],
    ['Consultation', booking.consultation_name_snapshot],
    ['Duration', `${booking.duration_minutes} minutes`],
    ['Appointment (UTC)', String(booking.start_utc)],
    ['Timezone', booking.local_timezone],
    ['Total Paid', amountStr],
  ];

  for (const [label, value] of rows) {
    page.drawText(label, { x: 56, y, size: 10, font: fontBold, color: muted });
    page.drawText(String(value || '—'), { x: 200, y, size: 10, font: fontRegular, color: ink });
    y -= 20;
  }

  const bytes = await pdf.save();
  const safeRef = String(booking.booking_reference).replace(/[^a-zA-Z0-9-]/g, '') || 'receipt';
  const headers = buildCorsHeaders(req, true);
  headers.set('Content-Type', 'application/pdf');
  headers.set('Content-Disposition', `attachment; filename="JJ-Nutrition-Receipt-${safeRef}.pdf"`);
  return new Response(new Uint8Array(bytes), { status: 200, headers });
});
