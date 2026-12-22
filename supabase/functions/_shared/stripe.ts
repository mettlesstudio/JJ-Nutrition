function getStripeKey(): string {
  const key = Deno.env.get('STRIPE_SECRET_KEY') || '';
  if (!key) {
    throw { status: 503, code: 'BOOKING_DISABLED', message: 'Stripe credentials are not configured.' };
  }
  return key;
}

export async function retrieveStripePaymentIntent(
  paymentIntentId: string
): Promise<Record<string, unknown>> {
  const resp = await fetch(
    `https://api.stripe.com/v1/payment_intents/${encodeURIComponent(paymentIntentId)}`,
    { headers: { Authorization: `Bearer ${getStripeKey()}` } }
  );
  const data = await resp.json();
  if (!resp.ok) throw new Error(`Stripe retrieve failed: HTTP ${resp.status}`);
  return data;
}

export async function cancelStripePaymentIntent(paymentIntentId: string): Promise<void> {
  await fetch(
    `https://api.stripe.com/v1/payment_intents/${encodeURIComponent(paymentIntentId)}/cancel`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${getStripeKey()}` },
    }
  );
}

export async function createStripeRefund(params: {
  paymentIntentId: string;
  amountCents: number;
  reason: string;
  idempotencyKey: string;
}): Promise<{ id: string; status: string; amount: number }> {
  const body = new URLSearchParams({
    payment_intent: params.paymentIntentId,
    amount: String(params.amountCents),
    reason: 'requested_by_customer',
    'metadata[admin_reason]': params.reason.slice(0, 250),
  });
  const resp = await fetch('https://api.stripe.com/v1/refunds', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${getStripeKey()}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Idempotency-Key': params.idempotencyKey,
    },
    body: body.toString(),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw { status: 502, code: 'REFUND_FAILED', message: data?.error?.message || 'Stripe refund failed.' };
  }
  return { id: data.id, status: data.status, amount: data.amount };
}
