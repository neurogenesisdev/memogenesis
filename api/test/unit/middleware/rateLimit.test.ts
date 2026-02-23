import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Hono } from 'hono';
import { rateLimit, _resetBuckets } from '../../../src/middleware/rateLimit';
import type { Env, Variables } from '../../../src/types';
import { createMockExecutionContext } from '../../helpers/mock-ctx';

// --- Test env ---

const TEST_ENV: Env = {
  SUPABASE_URL: 'https://test.supabase.co',
  SUPABASE_ANON_KEY: 'test-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
  LOG_LEVEL: 'debug',
  RATE_LIMIT_ENABLED: 'true',
  FREE_TIER_ENABLED: 'false',
  ALLOWED_ORIGINS: '',
  ANTHROPIC_API_KEY: 'test-anthropic-key',
  OPENAI_API_KEY: 'test-openai-key',
  UNSPLASH_ACCESS_KEY: 'test-unsplash-key',
  STRIPE_SECRET_KEY: 'test-stripe-key',
  STRIPE_WEBHOOK_SECRET: 'test-stripe-webhook-secret',
  TTS_CACHE: {
    get: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    list: vi.fn(),
    head: vi.fn(),
  } as unknown as R2Bucket,
};

// --- Helpers ---

function createTestApp(config: { maxRequests: number; windowMs: number; handler: string }) {
  const app = new Hono<{ Bindings: Env; Variables: Variables }>();

  // Simulate requestId and userId middleware
  app.use('*', async (c, next) => {
    c.set('requestId', 'test-request-id');
    c.set('userId', 'test-user-id');
    await next();
  });

  app.use('*', rateLimit(config));

  app.get('/test', (c) => {
    return c.json({ ok: true });
  });

  return app;
}

function makeRequest(
  app: Hono<{ Bindings: Env; Variables: Variables }>,
  envOverrides?: Partial<Env>,
) {
  const req = new Request('http://localhost/test', { method: 'GET' });
  const env = { ...TEST_ENV, ...envOverrides };
  return app.fetch(req, env, createMockExecutionContext());
}

interface RateLimitResponse {
  ok?: boolean;
  request_id?: string;
  error?: string;
  code?: string;
  retry_after?: number;
}

// --- Tests ---

beforeEach(() => {
  _resetBuckets();
});

describe('rateLimit middleware', () => {
  it('allows requests within limit', async () => {
    const app = createTestApp({ maxRequests: 5, windowMs: 60_000, handler: 'generate' });

    const res = await makeRequest(app);
    expect(res.status).toBe(200);

    const json = (await res.json()) as RateLimitResponse;
    expect(json.ok).toBe(true);
  });

  it('includes rate limit headers on success', async () => {
    const app = createTestApp({ maxRequests: 10, windowMs: 60_000, handler: 'generate' });

    const res = await makeRequest(app);
    expect(res.status).toBe(200);

    const remaining = res.headers.get('X-RateLimit-Remaining');
    const reset = res.headers.get('X-RateLimit-Reset');

    expect(remaining).not.toBeNull();
    expect(reset).not.toBeNull();
    expect(Number(remaining)).toBeLessThanOrEqual(10);
  });

  it('returns 429 when limit exceeded and enforcement enabled', async () => {
    const app = createTestApp({ maxRequests: 2, windowMs: 60_000, handler: 'generate' });

    // Use up the allowance
    await makeRequest(app);
    await makeRequest(app);

    // Third request should be rate limited
    const res = await makeRequest(app);
    expect(res.status).toBe(429);

    const json = (await res.json()) as RateLimitResponse;
    expect(json.code).toBe('RATE_LIMITED');
    expect(json.error).toBe('Rate limit exceeded');
    expect(json.request_id).toBeDefined();
    expect(json.retry_after).toBeGreaterThan(0);
  });

  it('allows requests beyond limit when enforcement disabled', async () => {
    const app = createTestApp({ maxRequests: 2, windowMs: 60_000, handler: 'generate' });

    // Use up the allowance
    await makeRequest(app, { RATE_LIMIT_ENABLED: 'false' });
    await makeRequest(app, { RATE_LIMIT_ENABLED: 'false' });

    // Third request should still pass when disabled
    const res = await makeRequest(app, { RATE_LIMIT_ENABLED: 'false' });
    expect(res.status).toBe(200);
  });

  it('includes 429 headers on rate limit response', async () => {
    const app = createTestApp({ maxRequests: 1, windowMs: 60_000, handler: 'generate' });

    await makeRequest(app);
    const res = await makeRequest(app);

    expect(res.status).toBe(429);
    expect(res.headers.get('X-RateLimit-Remaining')).toBe('0');
    expect(res.headers.get('Retry-After')).not.toBeNull();
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThan(0);
  });

  it('decrements remaining count with each request', async () => {
    const app = createTestApp({ maxRequests: 5, windowMs: 60_000, handler: 'generate' });

    const res1 = await makeRequest(app);
    const remaining1 = Number(res1.headers.get('X-RateLimit-Remaining'));

    const res2 = await makeRequest(app);
    const remaining2 = Number(res2.headers.get('X-RateLimit-Remaining'));

    expect(remaining2).toBeLessThan(remaining1);
  });

  it('skips rate limiting for unauthenticated requests', async () => {
    const app = new Hono<{ Bindings: Env; Variables: Variables }>();

    // Set requestId but NOT userId
    app.use('*', async (c, next) => {
      c.set('requestId', 'test-request-id');
      await next();
    });

    app.use('*', rateLimit({ maxRequests: 1, windowMs: 60_000, handler: 'generate' }));

    app.get('/test', (c) => {
      return c.json({ ok: true });
    });

    // Should pass even with maxRequests=1 since no userId
    const req1 = new Request('http://localhost/test', { method: 'GET' });
    const res1 = await app.fetch(req1, TEST_ENV, createMockExecutionContext());

    const req2 = new Request('http://localhost/test', { method: 'GET' });
    const res2 = await app.fetch(req2, TEST_ENV, createMockExecutionContext());

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
  });

  it('tracks different handlers separately', async () => {
    const generateApp = createTestApp({ maxRequests: 1, windowMs: 60_000, handler: 'generate' });
    const enhanceApp = createTestApp({ maxRequests: 1, windowMs: 60_000, handler: 'enhance' });

    // Exhaust generate limit
    await makeRequest(generateApp);
    const genRes = await makeRequest(generateApp);
    expect(genRes.status).toBe(429);

    // Enhance should still work (separate handler counter)
    const enhanceRes = await makeRequest(enhanceApp);
    expect(enhanceRes.status).toBe(200);
  });

  it('uses KV backend when RATE_LIMIT_KV is available', async () => {
    const mockKV = {
      get: vi.fn().mockResolvedValue('1'),
      put: vi.fn().mockResolvedValue(undefined),
    };

    const app = createTestApp({ maxRequests: 5, windowMs: 60_000, handler: 'generate' });

    const res = await makeRequest(app, {
      RATE_LIMIT_KV: mockKV as unknown as KVNamespace,
    });

    expect(res.status).toBe(200);
    expect(mockKV.get).toHaveBeenCalled();
    expect(mockKV.put).toHaveBeenCalled();

    // Verify KV put was called with expiration TTL
    const putCall = mockKV.put.mock.calls[0];
    expect(putCall?.[2]).toHaveProperty('expirationTtl');
  });

  it('returns 429 via KV when count exceeds limit', async () => {
    const mockKV = {
      get: vi.fn().mockResolvedValue('5'),
      put: vi.fn().mockResolvedValue(undefined),
    };

    const app = createTestApp({ maxRequests: 5, windowMs: 60_000, handler: 'generate' });

    const res = await makeRequest(app, {
      RATE_LIMIT_KV: mockKV as unknown as KVNamespace,
    });

    expect(res.status).toBe(429);
    // Should NOT have called put (request was denied)
    expect(mockKV.put).not.toHaveBeenCalled();
  });

  it('falls back to in-memory when KV is undefined', async () => {
    const app = createTestApp({ maxRequests: 2, windowMs: 60_000, handler: 'generate' });

    // No RATE_LIMIT_KV in env — uses in-memory fallback
    const res1 = await makeRequest(app);
    const res2 = await makeRequest(app);
    const res3 = await makeRequest(app);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(res3.status).toBe(429);
  });
});
