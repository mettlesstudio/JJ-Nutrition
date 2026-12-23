const DEFAULT_ORIGINS = [
  'https://www.jjnutrition.com.au',
  'https://jjnutrition.com.au',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

export function buildCorsHeaders(req: Request, noStore = false): Headers {
  const configured = (Deno.env.get('CORS_ORIGINS') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowlist = configured.length > 0 ? configured : DEFAULT_ORIGINS;
  const origin = req.headers.get('origin') || '';
  const allowedOrigin = allowlist.includes(origin) ? origin : allowlist[0];

  const headers = new Headers({
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Stripe-Signature, X-Worker-Secret',
    'Access-Control-Allow-Credentials': 'true',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    Vary: 'Origin',
  });
  if (noStore) {
    headers.set('Cache-Control', 'no-store');
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return headers;
}

export function jsonResponse(
  req: Request,
  body: unknown,
  status = 200,
  noStore = false
): Response {
  const headers = buildCorsHeaders(req, noStore);
  headers.set('Content-Type', 'application/json');
  return new Response(JSON.stringify(body), { status, headers });
}

export function errorResponse(
  req: Request,
  status: number,
  code: string,
  message: string,
  noStore = false
): Response {
  return jsonResponse(req, { detail: { code, message } }, status, noStore);
}
