import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import type { Env, Variables } from '../../src/types';
import { createMockExecutionContext } from '../helpers/mock-ctx';

// --- Mocks ---

const mockSupabase = {
  from: vi.fn(),
  auth: { getUser: vi.fn() },
};

vi.mock('../../src/lib/supabase', () => ({
  createSupabaseClient: () => mockSupabase,
  createSupabaseAdminClient: () => mockSupabase,
  validateSupabaseToken: vi.fn().mockResolvedValue({
    id: 'test-user-id',
    email: 'test@example.com',
  }),
}));

beforeAll(async () => {
  await createTestApp();
}, 30_000);

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  setupDefaultMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// --- Test env ---

const TEST_ENV: Env = {
  SUPABASE_URL: 'https://test.supabase.co',
  SUPABASE_ANON_KEY: 'test-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
  LOG_LEVEL: 'debug',
  RATE_LIMIT_ENABLED: 'false',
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

const DEFAULT_MOCK_USER = {
  subscription_tier: 'free',
  subscription_status: 'active',
  subscription_period_start: null,
  subscription_period_end: null,
  cards_limit_monthly: 50,
  overage_rate_cents: 0,
};

function setupDefaultMocks(options?: {
  userData?: Record<string, unknown>;
  usageRecords?: Array<{ card_count: number }>;
  actionRecords?: Array<{ action_type: string; card_count: number }>;
  userQueryError?: boolean;
  actionQueryError?: boolean;
}) {
  const userData = { ...DEFAULT_MOCK_USER, ...options?.userData };
  const usageRecords = options?.usageRecords ?? [];
  const actionRecords = options?.actionRecords ?? [];

  mockSupabase.from.mockImplementation((table: string) => {
    if (table === 'users') {
      return {
        select: (fields: string) => {
          // The usage service selects subscription fields
          if (fields.includes('subscription_tier')) {
            return {
              eq: () => ({
                single: () =>
                  Promise.resolve({
                    data: options?.userQueryError ? null : userData,
                    error: options?.userQueryError ? { message: 'DB error' } : null,
                  }),
              }),
            };
          }
          return {
            eq: () => ({
              single: () => Promise.resolve({ data: userData, error: null }),
            }),
          };
        },
      };
    }
    if (table === 'usage_records') {
      return {
        select: (fields: string) => {
          // card_count only (from getUserUsageStatus)
          if (fields === 'card_count') {
            return {
              eq: (_col: string, _val: string) => ({
                eq: (_col2: string, _val2: string) => ({
                  gte: () => Promise.resolve({ data: usageRecords, error: null }),
                }),
              }),
            };
          }
          // action_type, card_count (from usage route action breakdown)
          return {
            eq: (_col: string, _val: string) => ({
              gte: () =>
                Promise.resolve({
                  data: options?.actionQueryError ? null : actionRecords,
                  error: options?.actionQueryError ? { message: 'Action query error' } : null,
                }),
            }),
          };
        },
        insert: () => Promise.resolve({ error: null }),
      };
    }
    return { select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }) };
  });
}

async function createTestApp() {
  const { usageRoutes } = await import('../../src/routes/usage');

  const app = new Hono<{ Bindings: Env; Variables: Variables }>();

  app.use('*', async (c, next) => {
    c.set('requestId', '550e8400-e29b-41d4-a716-446655440000');
    c.set('userId', 'test-user-id');
    c.set('userEmail', 'test@example.com');
    await next();
  });

  app.route('/usage', usageRoutes);
  return app;
}

async function getUsageCurrent(app: Hono<{ Bindings: Env; Variables: Variables }>) {
  const req = new Request('http://localhost/usage/current', { method: 'GET' });
  return app.fetch(req, TEST_ENV, createMockExecutionContext());
}

// Response body type for cleaner assertions
interface UsageResponse {
  request_id: string;
  tier: string;
  status: string;
  period: { start: string; end: string | null };
  usage: {
    cards_generated: number;
    cards_limit: number;
    cards_remaining: number;
    overage_cards: number;
    overage_cost_cents: number;
  };
  actions: { generate: number; enhance: number; tts: number; image: number };
  error?: string;
  code?: string;
}

// --- Tests ---

describe('GET /usage/current', () => {
  it('returns 200 with correct shape for free tier user', async () => {
    const app = await createTestApp();
    setupDefaultMocks({
      actionRecords: [
        { action_type: 'generate', card_count: 10 },
        { action_type: 'enhance', card_count: 5 },
        { action_type: 'tts', card_count: 3 },
      ],
      usageRecords: [{ card_count: 10 }],
    });

    const res = await getUsageCurrent(app);
    expect(res.status).toBe(200);

    const json = (await res.json()) as UsageResponse;
    expect(json.request_id).toBeDefined();
    expect(json.tier).toBe('free');
    expect(json.status).toBe('active');
    expect(json.period).toBeDefined();
    expect(json.period.start).toBeDefined();
    expect(json.period.end).toBeNull();
    expect(json.usage).toBeDefined();
    expect(json.usage.cards_generated).toBe(10);
    expect(json.usage.cards_limit).toBe(50);
    expect(json.usage.cards_remaining).toBe(40);
    expect(json.usage.overage_cards).toBe(0);
    expect(json.usage.overage_cost_cents).toBe(0);
    expect(json.actions).toBeDefined();
  });

  it('returns correct overage for plus user over limit', async () => {
    const app = await createTestApp();
    const periodStart = new Date('2026-02-01T00:00:00Z').toISOString();
    const periodEnd = new Date('2026-03-01T00:00:00Z').toISOString();

    setupDefaultMocks({
      userData: {
        subscription_tier: 'plus',
        subscription_status: 'active',
        subscription_period_start: periodStart,
        subscription_period_end: periodEnd,
        cards_limit_monthly: 500,
        overage_rate_cents: 2,
      },
      usageRecords: [{ card_count: 300 }, { card_count: 250 }], // 550 total
      actionRecords: [
        { action_type: 'generate', card_count: 550 },
        { action_type: 'enhance', card_count: 100 },
      ],
    });

    const res = await getUsageCurrent(app);
    expect(res.status).toBe(200);

    const json = (await res.json()) as UsageResponse;
    expect(json.tier).toBe('plus');
    expect(json.usage.cards_generated).toBe(550);
    expect(json.usage.cards_remaining).toBe(0);
    expect(json.usage.overage_cards).toBe(50);
    expect(json.usage.overage_cost_cents).toBe(100); // 50 * 2
  });

  it('returns correct data for pro tier user', async () => {
    const app = await createTestApp();
    const periodStart = new Date('2026-02-01T00:00:00Z').toISOString();
    const periodEnd = new Date('2026-03-01T00:00:00Z').toISOString();

    setupDefaultMocks({
      userData: {
        subscription_tier: 'pro',
        subscription_status: 'active',
        subscription_period_start: periodStart,
        subscription_period_end: periodEnd,
        cards_limit_monthly: 2000,
        overage_rate_cents: 2,
      },
      usageRecords: [{ card_count: 100 }],
      actionRecords: [
        { action_type: 'generate', card_count: 100 },
        { action_type: 'image', card_count: 20 },
      ],
    });

    const res = await getUsageCurrent(app);
    expect(res.status).toBe(200);

    const json = (await res.json()) as UsageResponse;
    expect(json.tier).toBe('pro');
    expect(json.usage.cards_limit).toBe(2000);
    expect(json.usage.cards_remaining).toBe(1900);
    expect(json.usage.overage_cards).toBe(0);
    expect(json.period.end).toBe(periodEnd);
  });

  it('returns 500 when usage service fails', async () => {
    const app = await createTestApp();
    setupDefaultMocks({ userQueryError: true });

    const res = await getUsageCurrent(app);
    expect(res.status).toBe(500);

    const json = (await res.json()) as UsageResponse;
    expect(json.code).toBe('INTERNAL_ERROR');
    expect(json.request_id).toBeDefined();
  });

  it('returns 500 when action breakdown query fails', async () => {
    const app = await createTestApp();
    setupDefaultMocks({ actionQueryError: true });

    const res = await getUsageCurrent(app);
    expect(res.status).toBe(500);

    const json = (await res.json()) as UsageResponse;
    expect(json.code).toBe('INTERNAL_ERROR');
  });
});
