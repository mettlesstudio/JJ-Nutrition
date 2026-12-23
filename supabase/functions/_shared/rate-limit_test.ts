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
  assert(extractEdgeClientIp(req2) === '198.51.100.42', 'Should use rightmost XFF hop, not spoofable leftmost');

  const req3 = new Request('https://example.test');
  assert(extractEdgeClientIp(req3) === 'unknown', 'Should fallback to unknown');
});

Deno.test('enforceRateLimit hashes client IP, returns 429 + Retry-After, and falls back if RPC absent', async () => {
  let seenBucket = '';
  const blockedDb = {
    rpc: async (_fn: string, args: { p_bucket_key: string }) => {
      seenBucket = args.p_bucket_key;
      return { data: [{ allowed: false, retry_after_seconds: 42, current_count: 11 }], error: null };
    },
  };
  const req = new Request('https://example.test', {
    headers: { 'cf-connecting-ip': '203.0.113.99' },
  });
  const resp = await enforceRateLimit(req, blockedDb, getRateLimitRule('hold'));
  assert(resp !== null && resp.status === 429, 'Expected 429 response');
  assert(resp?.headers.get('Retry-After') === '42', 'Expected Retry-After header');
  assert(!seenBucket.includes('203.0.113.99'), 'Raw IP must NEVER be stored in bucket_key!');
  assert(seenBucket.startsWith('hold:'), 'Bucket key must include endpoint name prefix');

  // Missing RPC before migration 0011 should safely return null
  const missingRpcDb = {
    rpc: async () => ({ data: null, error: { code: 'PGRST202', message: 'not found' } }),
  };
  const fallback = await enforceRateLimit(req, missingRpcDb, getRateLimitRule('availability'));
  assert(fallback === null, 'Missing RPC should fail open gracefully before migration 0011');
});
