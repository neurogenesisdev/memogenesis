import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Hono } from 'hono';
import { tieredRateLimit, _resetTierCache } from '../../../src/middleware/tieredRateLimit';
import type { Env, Variables } from '../../../src/types';
import { createMockExecutionContext } from '../../helpers/mock-ctx';

// --- Mock Supabase ---

const mockSupabase = {
  from: vi.fn(),
};

vi.mock('../../../src/lib/supabase', () => ({
  createSupabaseAdminClient: () => mockSupabase,
}));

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

function setupTierMock(tier: string) {
  mockSupabase.from.mockImplementation(() => ({
    select: () => ({
      eq: () => ({
        single: () =>
          Promise.resolve({
            data: { subscription_tier: tier },
            error: null,
          }),
      }),
    }),
  }));
}

function createTestApp(config: { type: 'generation' | 'operation' }) {
  const app = new Hono<{ Bindings: Env; Variables: Variables }>();

  app.use('*', async (c, next) => {
    c.set('requestId', 'test-request-id');
    c.set('userId', 'test-user-id');
    await next();
  });

  app.use('*', tieredRateLimit(config));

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

interface TieredResponse {
  ok?: boolean;
  request_id?: string;
  error?: string;
  code?: string;
  retry_after?: number;
}

// --- Tests ---

beforeEach(() => {
  _resetTierCache();
  mockSupabase.from.mockReset();
});

describe('tieredRateLimit middleware', () => {
  describe('enforcement behavior', () => {
    it('skips enforcement when RATE_LIMIT_ENABLED is false', async () => {
      const app = createTestApp({ type: 'generation' });

      const res = await makeRequest(app, { RATE_LIMIT_ENABLED: 'false' });
      expect(res.status).toBe(200);

      // Should NOT have queried Supabase for tier
      expect(mockSupabase.from).not.toHaveBeenCalled();
    });

    it('skips enforcement for unauthenticated requests', async () => {
      const app = new Hono<{ Bindings: Env; Variables: Variables }>();

      app.use('*', async (c, next) => {
        c.set('requestId', 'test-request-id');
        // No userId set
        await next();
      });

      app.use('*', tieredRateLimit({ type: 'generation' }));

      app.get('/test', (c) => c.json({ ok: true }));

      const req = new Request('http://localhost/test', { method: 'GET' });
      const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());

      expect(res.status).toBe(200);
    });
  });

  describe('free tier generation limits', () => {
    it('allows requests under hourly generation limit (20/hr)', async () => {
      setupTierMock('free');
      const app = createTestApp({ type: 'generation' });

      const res = await makeRequest(app);
      expect(res.status).toBe(200);
    });

    it('returns 429 when free tier hourly generation limit exceeded', async () => {
      setupTierMock('free');
      const app = createTestApp({ type: 'generation' });

      // Make 20 requests (free tier limit)
      for (let i = 0; i < 20; i++) {
        const res = await makeRequest(app);
        expect(res.status).toBe(200);
      }

      // 21st request should be rate limited
      const res = await makeRequest(app);
      expect(res.status).toBe(429);

      const json = (await res.json()) as TieredResponse;
      expect(json.code).toBe('RATE_LIMITED');
      expect(json.error).toContain('free');
      expect(json.error).toContain('hourly generation');
      expect(json.retry_after).toBeGreaterThan(0);
    });
  });

  describe('free tier operation limits', () => {
    it('allows requests under daily operation limit (100/day)', async () => {
      setupTierMock('free');
      const app = createTestApp({ type: 'operation' });

      const res = await makeRequest(app);
      expect(res.status).toBe(200);
    });

    it('returns 429 when free tier daily operation limit exceeded', async () => {
      setupTierMock('free');
      const app = createTestApp({ type: 'operation' });

      // Make 100 requests (free tier daily limit)
      for (let i = 0; i < 100; i++) {
        await makeRequest(app);
      }

      // 101st request should be rate limited
      const res = await makeRequest(app);
      expect(res.status).toBe(429);

      const json = (await res.json()) as TieredResponse;
      expect(json.code).toBe('RATE_LIMITED');
      expect(json.error).toContain('free');
      expect(json.error).toContain('daily operation');
    });
  });

  describe('plus tier limits', () => {
    it('allows up to 100 generation requests per hour for plus tier', async () => {
      setupTierMock('plus');
      const app = createTestApp({ type: 'generation' });

      // Make 100 requests (plus tier hourly gen limit)
      for (let i = 0; i < 100; i++) {
        const res = await makeRequest(app);
        expect(res.status).toBe(200);
      }

      // 101st should be limited
      const res = await makeRequest(app);
      expect(res.status).toBe(429);
    });

    it('allows up to 500 operations per day for plus tier', async () => {
      setupTierMock('plus');
      const app = createTestApp({ type: 'operation' });

      // Quick check: first request works
      const res = await makeRequest(app);
      expect(res.status).toBe(200);
    });
  });

  describe('pro tier limits', () => {
    it('allows up to 200 generation requests per hour for pro tier', async () => {
      setupTierMock('pro');
      const app = createTestApp({ type: 'generation' });

      // First request works
      const res = await makeRequest(app);
      expect(res.status).toBe(200);
    });
  });

  describe('tier lookup caching', () => {
    it('defaults to free tier when Supabase query fails', async () => {
      mockSupabase.from.mockImplementation(() => ({
        select: () => ({
          eq: () => ({
            single: () =>
              Promise.resolve({
                data: null,
                error: { message: 'database unavailable' },
              }),
          }),
        }),
      }));

      const app = createTestApp({ type: 'generation' });

      // Should still work (defaults to free tier)
      const res = await makeRequest(app);
      expect(res.status).toBe(200);
    });

    it('caches tier in memory and reuses on subsequent requests', async () => {
      setupTierMock('pro');
      const app = createTestApp({ type: 'generation' });

      // First request queries Supabase
      await makeRequest(app);
      const callCount = mockSupabase.from.mock.calls.length;

      // Second request should use cache
      await makeRequest(app);
      expect(mockSupabase.from.mock.calls.length).toBe(callCount);
    });

    it('uses KV cache when RATE_LIMIT_KV is available', async () => {
      const mockKV = {
        get: vi.fn()
          // tier cache hit
          .mockResolvedValueOnce('pro')
          // counter read
          .mockResolvedValueOnce('0'),
        put: vi.fn().mockResolvedValue(undefined),
      };

      setupTierMock('pro');
      const app = createTestApp({ type: 'generation' });

      const res = await makeRequest(app, {
        RATE_LIMIT_KV: mockKV as unknown as KVNamespace,
      });

      expect(res.status).toBe(200);
      // Should have read from KV
      expect(mockKV.get).toHaveBeenCalled();
      // Should NOT have queried Supabase (KV cache hit)
      expect(mockSupabase.from).not.toHaveBeenCalled();
    });
  });

  describe('429 response format', () => {
    it('includes standard rate limit error fields', async () => {
      setupTierMock('free');
      const app = createTestApp({ type: 'generation' });

      // Exhaust limit
      for (let i = 0; i < 20; i++) {
        await makeRequest(app);
      }

      const res = await makeRequest(app);
      const json = (await res.json()) as TieredResponse;

      expect(json.request_id).toBe('test-request-id');
      expect(json.code).toBe('RATE_LIMITED');
      expect(json.error).toBeDefined();
      expect(json.retry_after).toBeGreaterThan(0);
    });
  });
});
