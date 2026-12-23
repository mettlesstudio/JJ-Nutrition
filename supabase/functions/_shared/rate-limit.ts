import { buildCorsHeaders } from './cors.ts';
import { sha256Hex } from './crypto.ts';

export interface RateLimitRule {
  name: string;
  maxRequests: number;
  windowSeconds: number;
}

function readIntEnv(name: string, fallback: number): number {
  const raw = Number(Deno.env.get(name));
  return Number.isInteger(raw) && raw > 0 ? raw : fallback;
}

export function getRateLimitRule(endpoint: 'availability' | 'hold' | 'status' | 'intake' | 'public'): RateLimitRule {
  switch (endpoint) {
    case 'availability':
      return { name: 'availability', maxRequests: readIntEnv('RL_AVAILABILITY_MAX', 60), windowSeconds: 60 };
    case 'hold':
      return { name: 'hold', maxRequests: readIntEnv('RL_HOLD_MAX', 10), windowSeconds: 3600 };
    case 'status':
      return { name: 'status', maxRequests: readIntEnv('RL_STATUS_MAX', 30), windowSeconds: 60 };
    case 'intake':
      return { name: 'intake', maxRequests: readIntEnv('RL_INTAKE_MAX', 30), windowSeconds: 60 };
    case 'public':
      return { name: 'public', maxRequests: readIntEnv('RL_PUBLIC_MAX', 120), windowSeconds: 60 };
  }
}

// Extract client IP strictly preferring edge-set headers over spoofable leftmost X-Forwarded-For entries
export function extractEdgeClientIp(req: Request): string {
  const cfIp = (req.headers.get('cf-connecting-ip') || '').trim();
  if (cfIp) return cfIp;

  const realIp = (req.headers.get('x-real-ip') || '').trim();
  if (realIp) return realIp;

  const xff = (req.headers.get('x-forwarded-for') || '').trim();
  if (xff) {
    const hops = xff.split(',').map((s) => s.trim()).filter(Boolean);
    if (hops.length > 0) return hops[hops.length - 1];
  }
  return 'unknown';
}

export async function enforceRateLimit(
  req: Request,
  // deno-lint-ignore no-explicit-any
  db: any,
  rule: RateLimitRule
): Promise<Response | null> {
  const clientIp = extractEdgeClientIp(req);
  // Store only a SHA-256 hash — never persist raw client IP addresses or PII
  const ipHash = (await sha256Hex(`jjn-rl:${rule.name}:${clientIp}`)).slice(0, 32);
  const bucketKey = `${rule.name}:${ipHash}`;

  const { data, error } = await db.rpc('check_rate_limit', {
    p_bucket_key: bucketKey,
    p_max_requests: rule.maxRequests,
    p_window_seconds: rule.windowSeconds,
  });

  if (error) {
    // Allow requests safely if migration 0011 has not yet been applied to an environment
    if (error.code === 'PGRST202' || error.code === '42883') {
      return null;
    }
    throw error;
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row || row.allowed === true) {
    return null;
  }

  const retryAfter = Math.max(1, Number(row.retry_after_seconds || rule.windowSeconds));
  const headers = buildCorsHeaders(req, true);
  headers.set('Content-Type', 'application/json');
  headers.set('Retry-After', String(retryAfter));
  return new Response(
    JSON.stringify({
      detail: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please wait briefly and try again.',
      },
    }),
    { status: 429, headers }
  );
}
