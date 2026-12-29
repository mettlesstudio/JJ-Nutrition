import { buildCorsHeaders } from './cors.ts';
import { sha256Hex } from './crypto.ts';

export interface RateLimitRule {
  name: string;
  maxRequests: number;
  windowSeconds: number;
  globalMaxRequests: number;
  failClosed?: boolean;
}

function readIntEnv(name: string, fallback: number): number {
  const raw = Number(Deno.env.get(name));
  return Number.isInteger(raw) && raw > 0 ? raw : fallback;
}

export function getRateLimitRule(endpoint: 'availability' | 'hold' | 'status' | 'intake' | 'public'): RateLimitRule {
  switch (endpoint) {
    case 'availability':
      return {
        name: 'availability',
        maxRequests: readIntEnv('RL_AVAILABILITY_MAX', 60),
        globalMaxRequests: readIntEnv('RL_AVAILABILITY_GLOBAL_MAX', 600),
        windowSeconds: 60,
        failClosed: true,
      };
    case 'hold':
      return {
        name: 'hold',
        maxRequests: readIntEnv('RL_HOLD_MAX', 10),
        globalMaxRequests: readIntEnv('RL_HOLD_GLOBAL_MAX', 120),
        windowSeconds: 3600,
        failClosed: true,
      };
    case 'status':
      return {
        name: 'status',
        maxRequests: readIntEnv('RL_STATUS_MAX', 30),
        globalMaxRequests: readIntEnv('RL_STATUS_GLOBAL_MAX', 300),
        windowSeconds: 60,
        failClosed: true,
      };
    case 'intake':
      return {
        name: 'intake',
        maxRequests: readIntEnv('RL_INTAKE_MAX', 30),
        globalMaxRequests: readIntEnv('RL_INTAKE_GLOBAL_MAX', 200),
        windowSeconds: 60,
        failClosed: true,
      };
    case 'public':
      return {
        name: 'public',
        maxRequests: readIntEnv('RL_PUBLIC_MAX', 120),
        globalMaxRequests: readIntEnv('RL_PUBLIC_GLOBAL_MAX', 1200),
        windowSeconds: 60,
        failClosed: false,
      };
  }
}

// Extract client IP strictly preferring edge-set headers over spoofable leftmost X-Forwarded-For entries.
// NOTE: Exact Supabase Edge gateway header overwrite behavior remains an outstanding verification item.
// The server-side aggregate bucket (global:<endpoint>) provides header-independent backstop protection.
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

function temporaryUnavailableResponse(req: Request): Response {
  const headers = buildCorsHeaders(req, true);
  headers.set('Content-Type', 'application/json');
  headers.set('Retry-After', '30');
  return new Response(
    JSON.stringify({
      detail: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Service is temporarily unavailable. Please try again shortly.',
      },
    }),
    { status: 503, headers }
  );
}

function rateLimitedResponse(req: Request, retryAfter: number): Response {
  const headers = buildCorsHeaders(req, true);
  headers.set('Content-Type', 'application/json');
  headers.set('Retry-After', String(Math.max(1, retryAfter)));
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

async function checkBucket(
  // deno-lint-ignore no-explicit-any
  db: any,
  bucketKey: string,
  maxRequests: number,
  windowSeconds: number,
  shouldFailClosed: boolean
): Promise<'ALLOW' | 'UNAVAILABLE' | number> {
  try {
    const { data, error } = await db.rpc('check_rate_limit', {
      p_bucket_key: bucketKey,
      p_max_requests: maxRequests,
      p_window_seconds: windowSeconds,
    });
    if (error) {
      if (!shouldFailClosed && (error.code === 'PGRST202' || error.code === '42883')) {
        return 'ALLOW';
      }
      return 'UNAVAILABLE';
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || row.allowed === true) return 'ALLOW';
    return Math.max(1, Number(row.retry_after_seconds || windowSeconds));
  } catch {
    return shouldFailClosed ? 'UNAVAILABLE' : 'ALLOW';
  }
}

export async function enforceRateLimit(
  req: Request,
  // deno-lint-ignore no-explicit-any
  db: any,
  rule: RateLimitRule,
  options?: { identityKey?: string }
): Promise<Response | null> {
  const shouldFailClosed = rule.failClosed !== false;

  // 1. Header-independent aggregate endpoint backstop (cannot be bypassed by spoofing IP headers)
  const globalResult = await checkBucket(
    db,
    `global:${rule.name}`,
    rule.globalMaxRequests,
    rule.windowSeconds,
    shouldFailClosed
  );
  if (globalResult === 'UNAVAILABLE') return temporaryUnavailableResponse(req);
  if (typeof globalResult === 'number') return rateLimitedResponse(req, globalResult);

  // 2. Narrower per-identity bucket (prefers validated token/auth identity when provided; hashed IP otherwise)
  const rawIdentity = options?.identityKey ? `tok:${options.identityKey}` : `ip:${extractEdgeClientIp(req)}`;
  const idHash = (await sha256Hex(`jjn-rl:${rule.name}:${rawIdentity}`)).slice(0, 32);
  const perIdResult = await checkBucket(
    db,
    `${rule.name}:${idHash}`,
    rule.maxRequests,
    rule.windowSeconds,
    shouldFailClosed
  );
  if (perIdResult === 'UNAVAILABLE') return temporaryUnavailableResponse(req);
  if (typeof perIdResult === 'number') return rateLimitedResponse(req, perIdResult);

  return null;
}
