import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { Hono } from 'hono';
import { rateLimit, ipRateLimit, _resetBuckets } from '../../../src/middleware/rateLimit';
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

// ---------------------------------------------------------------------------
// ipRateLimit middleware
// ---------------------------------------------------------------------------

describe('ipRateLimit middleware', () => {
  function createIpTestApp(config: { maxRequests: number; windowMs: number; handler: string }) {
    const app = new Hono<{ Bindings: Env; Variables: Variables }>();

    // Simulate requestId middleware (no userId — unauthenticated endpoint)
    app.use('*', async (c, next) => {
      c.set('requestId', 'test-request-id');
      await next();
    });

    app.use('*', ipRateLimit(config));

    app.post('/test', (c) => {
      return c.json({ ok: true });
    });

    return app;
  }

  function makeIpRequest(
    app: Hono<{ Bindings: Env; Variables: Variables }>,
    ip?: string,
    envOverrides?: Partial<Env>,
  ) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (ip) {
      headers['cf-connecting-ip'] = ip;
    }
    const req = new Request('http://localhost/test', { method: 'POST', headers });
    const env = { ...TEST_ENV, ...envOverrides };
    return app.fetch(req, env, createMockExecutionContext());
  }

  it('allows requests within limit', async () => {
    const app = createIpTestApp({ maxRequests: 5, windowMs: 60_000, handler: 'auth' });

    const res = await makeIpRequest(app, '1.2.3.4');
    expect(res.status).toBe(200);

    const json = (await res.json()) as RateLimitResponse;
    expect(json.ok).toBe(true);
  });

  it('returns 429 when IP exceeds limit', async () => {
    const app = createIpTestApp({ maxRequests: 2, windowMs: 60_000, handler: 'auth' });

    await makeIpRequest(app, '10.0.0.1');
    await makeIpRequest(app, '10.0.0.1');
    const res = await makeIpRequest(app, '10.0.0.1');

    expect(res.status).toBe(429);
    const json = (await res.json()) as RateLimitResponse;
    expect(json.code).toBe('RATE_LIMITED');
    expect(json.retry_after).toBeGreaterThan(0);
  });

  it('tracks different IPs separately', async () => {
    const app = createIpTestApp({ maxRequests: 1, windowMs: 60_000, handler: 'auth' });

    // Exhaust limit for IP A
    await makeIpRequest(app, '10.0.0.1');
    const resA = await makeIpRequest(app, '10.0.0.1');
    expect(resA.status).toBe(429);

    // IP B should still work
    const resB = await makeIpRequest(app, '10.0.0.2');
    expect(resB.status).toBe(200);
  });

  it('skips enforcement when RATE_LIMIT_ENABLED is false', async () => {
    const app = createIpTestApp({ maxRequests: 1, windowMs: 60_000, handler: 'auth' });

    await makeIpRequest(app, '10.0.0.1', { RATE_LIMIT_ENABLED: 'false' });
    const res = await makeIpRequest(app, '10.0.0.1', { RATE_LIMIT_ENABLED: 'false' });

    expect(res.status).toBe(200);
  });

  it('falls back to X-Forwarded-For when CF-Connecting-IP is absent', async () => {
    const app = createIpTestApp({ maxRequests: 1, windowMs: 60_000, handler: 'auth' });

    // No cf-connecting-ip, use x-forwarded-for
    const makeXffRequest = (xff: string) => {
      const req = new Request('http://localhost/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': xff },
      });
      return app.fetch(req, TEST_ENV, createMockExecutionContext());
    };

    await makeXffRequest('192.168.1.1, 10.0.0.1');
    const res = await makeXffRequest('192.168.1.1, 10.0.0.1');
    expect(res.status).toBe(429);
  });

  it('includes rate limit headers', async () => {
    const app = createIpTestApp({ maxRequests: 10, windowMs: 60_000, handler: 'auth' });

    const res = await makeIpRequest(app, '1.2.3.4');
    expect(res.headers.get('X-RateLimit-Remaining')).not.toBeNull();
    expect(res.headers.get('X-RateLimit-Reset')).not.toBeNull();
  });

  it('uses KV backend when available', async () => {
    const mockKV = {
      get: vi.fn().mockResolvedValue('1'),
      put: vi.fn().mockResolvedValue(undefined),
    };

    const app = createIpTestApp({ maxRequests: 5, windowMs: 60_000, handler: 'auth' });
    const res = await makeIpRequest(app, '1.2.3.4', {
      RATE_LIMIT_KV: mockKV as unknown as KVNamespace,
    });

    expect(res.status).toBe(200);
    expect(mockKV.get).toHaveBeenCalled();
    expect(mockKV.put).toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Auth route chain integration (ipRateLimit → auth route handler)
// ---------------------------------------------------------------------------

describe('ipRateLimit on auth routes (full middleware chain)', () => {
  // Mock supabase at module level so the real app can import without errors
  const { mockSignInWithPassword } = vi.hoisted(() => ({
    mockSignInWithPassword: vi.fn(),
  }));

  vi.mock('../../../src/lib/supabase', () => ({
    createSupabaseClient: vi.fn(() => ({
      auth: {
        signUp: vi.fn().mockResolvedValue({ data: { user: null, session: null }, error: { message: 'mock error' } }),
        signInWithPassword: mockSignInWithPassword,
        refreshSession: vi.fn().mockResolvedValue({ data: { user: null, session: null }, error: { message: 'mock error' } }),
      },
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          limit: vi.fn(() => Promise.resolve({ error: null })),
        })),
      })),
    })),
    createSupabaseAdminClient: vi.fn(() => ({})),
    validateSupabaseToken: vi.fn().mockResolvedValue(null),
  }));

  // Import the real app (with all middleware wired up)
  // eslint-disable-next-line @typescript-eslint/consistent-type-imports
  let app: typeof import('../../../src/index').default;

  // Pre-warm dynamic import so tests don't timeout under full-suite concurrency.
  beforeAll(async () => {
    const mod = await import('../../../src/index');
    app = mod.default;
  }, 30_000);

  beforeEach(() => {
    _resetBuckets();
    vi.clearAllMocks();
    mockSignInWithPassword.mockResolvedValue({
      data: {
        user: { id: '550e8400-e29b-41d4-a716-446655440000', email: 'test@example.com' },
        session: { access_token: 'tok', refresh_token: 'ref', expires_in: 3600 },
      },
      error: null,
    });
  });

  const AUTH_ENV: Env = {
    ...TEST_ENV,
    RATE_LIMIT_ENABLED: 'true',
  };

  function loginRequest(ip: string) {
    const body = JSON.stringify({ email: 'test@example.com', password: 'securepass123' });
    return new Request('http://localhost/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': String(body.length),
        'cf-connecting-ip': ip,
      },
      body,
    });
  }

  it('allows login within rate limit', async () => {
    const res = await app.fetch(loginRequest('10.0.0.1'), AUTH_ENV, createMockExecutionContext());
    expect(res.status).toBe(200);
  });

  it('returns 429 on login after exceeding IP rate limit', async () => {
    // Auth rate limit is 5 req/min — exhaust it
    for (let i = 0; i < 5; i++) {
      await app.fetch(loginRequest('10.0.0.50'), AUTH_ENV, createMockExecutionContext());
    }

    // 6th request should be rate-limited
    const res = await app.fetch(loginRequest('10.0.0.50'), AUTH_ENV, createMockExecutionContext());
    expect(res.status).toBe(429);

    const json = (await res.json()) as RateLimitResponse;
    expect(json.code).toBe('RATE_LIMITED');
    expect(json.retry_after).toBeGreaterThan(0);
  });

  it('different IPs have independent rate limits on auth routes', async () => {
    // Exhaust limit for IP A
    for (let i = 0; i < 5; i++) {
      await app.fetch(loginRequest('10.0.0.60'), AUTH_ENV, createMockExecutionContext());
    }
    const resA = await app.fetch(loginRequest('10.0.0.60'), AUTH_ENV, createMockExecutionContext());
    expect(resA.status).toBe(429);

    // IP B still has full allowance
    const resB = await app.fetch(loginRequest('10.0.0.61'), AUTH_ENV, createMockExecutionContext());
    expect(resB.status).toBe(200);
  });
});
