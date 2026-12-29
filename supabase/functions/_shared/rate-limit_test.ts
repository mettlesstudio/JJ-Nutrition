import { enforceRateLimit, extractEdgeClientIp, getRateLimitRule } from './rate-limit.ts';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

Deno.test('extractEdgeClientIp ignores spoofed leftmost X-Forwarded-For and prefers cf-connecting-ip', () => {
  const req1 = new Request('https://example.test', {
    headers: {
      'cf-connecting-ip': '203.0.113.10',
      'x-forwarded-for': '1.2.3.4, 5.6.7.8',
    },
  });
  assert(extractEdgeClientIp(req1) === '203.0.113.10', 'Should prefer cf-connecting-ip');

  const req2 = new Request('https://example.test', {
    headers: { 'x-forwarded-for': '1.2.3.4, 198.51.100.42' },
  });
  assert(extractEdgeClientIp(req2) === '198.51.100.42', 'Should use rightmost XFF hop');

  const req3 = new Request('https://example.test', {
    headers: { 'x-forwarded-for': '9.9.9.9, 198.51.100.42' },
  });
  assert(extractEdgeClientIp(req2) === extractEdgeClientIp(req3), 'Spoofed leftmost hop must not change bucket');
});

Deno.test('enforceRateLimit enforces aggregate backstop independent of IP headers and hashes per-identity keys', async () => {
  const seenBuckets: string[] = [];
  const okDb = {
    rpc: async (_fn: string, args: { p_bucket_key: string }) => {
      seenBuckets.push(args.p_bucket_key);
      return { data: [{ allowed: true, retry_after_seconds: 0, current_count: 1 }], error: null };
    },
  };
  const req = new Request('https://example.test', { headers: { 'cf-connecting-ip': '203.0.113.99' } });
  const okResp = await enforceRateLimit(req, okDb, getRateLimitRule('hold'));
  assert(okResp === null, 'Should allow under limit');
  assert(seenBuckets[0] === 'global:hold', 'First check must be header-independent aggregate bucket');
  assert(seenBuckets[1].startsWith('hold:') && !seenBuckets[1].includes('203.0.113.99'), 'Per-identity key must be hashed');

  // Aggregate limit exhausted blocks even if caller rotates spoofed headers
  const globalBlockedDb = {
    rpc: async (_fn: string, args: { p_bucket_key: string }) => {
      if (args.p_bucket_key === 'global:hold') {
        return { data: [{ allowed: false, retry_after_seconds: 120, current_count: 121 }], error: null };
      }
      return { data: [{ allowed: true, retry_after_seconds: 0, current_count: 1 }], error: null };
    },
  };
  const spoofReq = new Request('https://example.test', { headers: { 'cf-connecting-ip': '198.51.100.77' } });
  const blkResp = await enforceRateLimit(spoofReq, globalBlockedDb, getRateLimitRule('hold'));
  if (!blkResp) throw new Error('Aggregate block must return 429');
  assert(blkResp.status === 429 && blkResp.headers.get('Retry-After') === '120', 'Expected 429 + Retry-After: 120');
  assert(blkResp.headers.get('Cache-Control') === 'no-store', 'Expected no-store');
  assert(blkResp.headers.get('X-Robots-Tag') === 'noindex, nofollow', 'Expected noindex');
});

Deno.test('enforceRateLimit fails closed on missing/error RPC without leaking internals', async () => {
  const req = new Request('https://example.test', { headers: { 'cf-connecting-ip': '203.0.113.99' } });
  const missingRpcDb = {
    rpc: async () => ({
      data: null,
      error: { code: 'PGRST202', message: 'secret_internal_schema.check_rate_limit does not exist' },
    }),
  };
  const fcResp = await enforceRateLimit(req, missingRpcDb, getRateLimitRule('hold'));
  if (!fcResp) throw new Error('Abuse-sensitive endpoint must fail closed with 503');
  assert(fcResp.status === 503, 'Expected 503');
  const fcBody = await fcResp.text();
  assert(!fcBody.includes('secret_internal_schema') && !fcBody.includes('PGRST202'), 'Must never leak DB internals');
  assert(fcResp.headers.get('Cache-Control') === 'no-store', '503 must be no-store');
  assert(fcResp.headers.get('X-Robots-Tag') === 'noindex, nofollow', '503 must be noindex');

  const publicFallback = await enforceRateLimit(req, missingRpcDb, getRateLimitRule('public'));
  assert(publicFallback === null, 'Non-sensitive public endpoint may fail open');

  const throwingDb = {
    rpc: async () => {
      throw new Error('pg_password_leak');
    },
  };
  const errResp = await enforceRateLimit(req, throwingDb, getRateLimitRule('intake'));
  if (!errResp) throw new Error('Exception on intake must fail closed');
  assert(errResp.status === 503, 'Expected 503');
  assert(!(await errResp.text()).includes('pg_password_leak'), 'Must never leak exception details');
});
