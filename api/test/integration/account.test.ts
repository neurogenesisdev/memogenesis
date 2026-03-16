import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import type { Env, Variables } from '../../src/types';
import { createMockExecutionContext } from '../helpers/mock-ctx';

// --- Mocks ---

const mockSupabase = {
  from: vi.fn(),
  auth: {
    getUser: vi.fn(),
    admin: {
      deleteUser: vi.fn(),
      getUserById: vi.fn(),
    },
  },
};

vi.mock('../../src/lib/supabase', () => ({
  createSupabaseClient: () => mockSupabase,
  createSupabaseAdminClient: () => mockSupabase,
  validateSupabaseToken: vi.fn().mockResolvedValue({
    id: 'test-user-id',
    email: 'test@example.com',
  }),
}));

const mockStripeSubscriptionsCancel = vi.fn();
const mockStripeCustomersDel = vi.fn();

const mockStripeInstance = {
  subscriptions: { cancel: mockStripeSubscriptionsCancel },
  customers: { del: mockStripeCustomersDel },
};

vi.mock('../../src/services/stripe', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/services/stripe')>();
  return {
    ...actual,
    createStripeClient: () => mockStripeInstance,
  };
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

interface AccountResponse {
  request_id?: string;
  deleted?: boolean;
  error?: string;
  code?: string;
  details?: { issues?: unknown[] };
  account?: Record<string, unknown>;
  cards?: unknown[];
  usage_records?: unknown[];
  generation_requests?: unknown[];
  vector_index?: unknown[];
}

beforeAll(async () => {
  await createTestApp();
}, 30_000);

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mockStripeSubscriptionsCancel.mockReset();
  mockStripeCustomersDel.mockReset();
  mockStripeSubscriptionsCancel.mockResolvedValue({});
  mockStripeCustomersDel.mockResolvedValue({ id: 'cus_test', deleted: true });
  setupDefaultMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function setupDefaultMocks() {
  // Default: user with no Stripe data
  mockSupabase.from.mockImplementation((table: string) => {
    if (table === 'users') {
      return {
        select: () => ({
          eq: () => ({
            single: () =>
              Promise.resolve({
                data: {
                  id: 'test-user-id',
                  stripe_customer_id: null,
                  stripe_subscription_id: null,
                  subscription_tier: 'free',
                },
                error: null,
              }),
          }),
        }),
      };
    }
    if (table === 'cards') {
      return {
        select: () => ({
          eq: () => Promise.resolve({ data: [], error: null }),
        }),
      };
    }
    if (table === 'usage_records') {
      return {
        select: () => ({
          eq: () => Promise.resolve({ data: [], error: null }),
        }),
      };
    }
    if (table === 'generation_requests') {
      return {
        select: () => ({
          eq: () => Promise.resolve({ data: [], error: null }),
        }),
      };
    }
    if (table === 'vector_index') {
      return {
        select: () => ({
          eq: () => Promise.resolve({ data: [], error: null }),
        }),
      };
    }
    return {
      select: () => ({
        eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }),
      }),
    };
  });

  mockSupabase.auth.admin.deleteUser.mockResolvedValue({ data: {}, error: null });
  mockSupabase.auth.admin.getUserById.mockResolvedValue({
    data: {
      user: {
        id: 'test-user-id',
        email: 'test@example.com',
        created_at: '2026-01-01T00:00:00Z',
      },
    },
    error: null,
  });
}

async function createTestApp() {
  const { accountRoutes } = await import('../../src/routes/account');

  const app = new Hono<{ Bindings: Env; Variables: Variables }>();

  app.use('*', async (c, next) => {
    c.set('requestId', '550e8400-e29b-41d4-a716-446655440000');
    c.set('userId', 'test-user-id');
    c.set('userEmail', 'test@example.com');
    await next();
  });

  app.route('/account', accountRoutes);
  return app;
}

// --- Tests ---

describe('DELETE /account', () => {
  it('requires confirm: true, returns 400 without it', async () => {
    const app = await createTestApp();
    const req = new Request('http://localhost/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_source: 'web_app' }),
    });
    const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());

    expect(res.status).toBe(400);
    const json = (await res.json()) as AccountResponse;
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when confirm is false', async () => {
    const app = await createTestApp();
    const req = new Request('http://localhost/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_source: 'web_app', confirm: false }),
    });
    const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());

    expect(res.status).toBe(400);
    const json = (await res.json()) as AccountResponse;
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('returns 200 with deleted: true for free tier user (no Stripe)', async () => {
    const app = await createTestApp();
    const req = new Request('http://localhost/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_source: 'web_app', confirm: true }),
    });
    const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());

    expect(res.status).toBe(200);
    const json = (await res.json()) as AccountResponse;
    expect(json.deleted).toBe(true);
    expect(json.request_id).toBeDefined();

    // Stripe should NOT be called for free tier user
    expect(mockStripeSubscriptionsCancel).not.toHaveBeenCalled();
    expect(mockStripeCustomersDel).not.toHaveBeenCalled();

    // Supabase deleteUser should be called
    expect(mockSupabase.auth.admin.deleteUser).toHaveBeenCalledWith('test-user-id');
  });

  it('cancels Stripe subscription and deletes customer for paid user', async () => {
    // Override: user with Stripe data
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'users') {
        return {
          select: () => ({
            eq: () => ({
              single: () =>
                Promise.resolve({
                  data: {
                    id: 'test-user-id',
                    stripe_customer_id: 'cus_test123',
                    stripe_subscription_id: 'sub_test456',
                    subscription_tier: 'plus',
                  },
                  error: null,
                }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }),
        }),
      };
    });

    const app = await createTestApp();
    const req = new Request('http://localhost/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_source: 'web_app', confirm: true }),
    });
    const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());

    expect(res.status).toBe(200);
    const json = (await res.json()) as AccountResponse;
    expect(json.deleted).toBe(true);

    expect(mockStripeSubscriptionsCancel).toHaveBeenCalledWith('sub_test456');
    expect(mockStripeCustomersDel).toHaveBeenCalledWith('cus_test123');
    expect(mockSupabase.auth.admin.deleteUser).toHaveBeenCalledWith('test-user-id');
  });

  it('still deletes user when Stripe cleanup fails (best-effort)', async () => {
    // Override: user with Stripe data
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'users') {
        return {
          select: () => ({
            eq: () => ({
              single: () =>
                Promise.resolve({
                  data: {
                    id: 'test-user-id',
                    stripe_customer_id: 'cus_test123',
                    stripe_subscription_id: 'sub_test456',
                    subscription_tier: 'plus',
                  },
                  error: null,
                }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }),
        }),
      };
    });

    // Stripe calls fail
    mockStripeSubscriptionsCancel.mockRejectedValue(new Error('Stripe error'));
    mockStripeCustomersDel.mockRejectedValue(new Error('Stripe error'));

    const app = await createTestApp();
    const req = new Request('http://localhost/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_source: 'web_app', confirm: true }),
    });
    const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());

    // Should still succeed — Stripe cleanup is best-effort
    expect(res.status).toBe(200);
    const json = (await res.json()) as AccountResponse;
    expect(json.deleted).toBe(true);
    expect(mockSupabase.auth.admin.deleteUser).toHaveBeenCalledWith('test-user-id');
  });

  it('returns 500 when Supabase deleteUser fails', async () => {
    mockSupabase.auth.admin.deleteUser.mockResolvedValue({
      data: null,
      error: { message: 'Cannot delete user' },
    });

    const app = await createTestApp();
    const req = new Request('http://localhost/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_source: 'web_app', confirm: true }),
    });
    const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());

    expect(res.status).toBe(500);
    const json = (await res.json()) as AccountResponse;
    expect(json.code).toBe('INTERNAL_ERROR');
  });
});

describe('GET /account/export', () => {
  it('returns all user data sections', async () => {
    const app = await createTestApp();
    const req = new Request('http://localhost/account/export', { method: 'GET' });
    const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());

    expect(res.status).toBe(200);
    const json = (await res.json()) as AccountResponse;
    expect(json.request_id).toBeDefined();
    expect(json.account).toBeDefined();
    expect(json.account?.['email']).toBe('test@example.com');
    expect(json.cards).toEqual([]);
    expect(json.usage_records).toEqual([]);
    expect(json.generation_requests).toEqual([]);
  });

  it('includes soft-deleted cards in export', async () => {
    const softDeletedCard = {
      id: 'card-1',
      user_id: 'test-user-id',
      front: 'Test',
      back: 'Answer',
      is_deleted: true,
    };

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'users') {
        return {
          select: () => ({
            eq: () => ({
              single: () =>
                Promise.resolve({
                  data: { id: 'test-user-id', subscription_tier: 'free' },
                  error: null,
                }),
            }),
          }),
        };
      }
      if (table === 'cards') {
        return {
          select: () => ({
            eq: () => Promise.resolve({ data: [softDeletedCard], error: null }),
          }),
        };
      }
      if (table === 'usage_records') {
        return {
          select: () => ({
            eq: () => Promise.resolve({ data: [], error: null }),
          }),
        };
      }
      if (table === 'generation_requests') {
        return {
          select: () => ({
            eq: () => Promise.resolve({ data: [], error: null }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }),
        }),
      };
    });

    const app = await createTestApp();
    const req = new Request('http://localhost/account/export', { method: 'GET' });
    const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());

    expect(res.status).toBe(200);
    const json = (await res.json()) as AccountResponse;
    expect(json.cards).toHaveLength(1);
    expect((json.cards as Record<string, unknown>[])[0]?.['is_deleted']).toBe(true);
  });

  it('returns 500 when auth user lookup fails', async () => {
    mockSupabase.auth.admin.getUserById.mockResolvedValue({
      data: null,
      error: { message: 'User not found' },
    });

    const app = await createTestApp();
    const req = new Request('http://localhost/account/export', { method: 'GET' });
    const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());

    expect(res.status).toBe(500);
    const json = (await res.json()) as AccountResponse;
    expect(json.code).toBe('INTERNAL_ERROR');
  });

  it('includes vector_index data in export (SP2)', async () => {
    const vectorRow = { vector_id: 'test-user-id:card-1', user_id: 'test-user-id', source: 'generated', source_ref: 'card-1' };

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'users') {
        return {
          select: () => ({
            eq: () => ({
              single: () => Promise.resolve({ data: { id: 'test-user-id', subscription_tier: 'free' }, error: null }),
            }),
          }),
        };
      }
      if (table === 'vector_index') {
        return {
          select: () => ({
            eq: () => Promise.resolve({ data: [vectorRow], error: null }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => Promise.resolve({ data: [], error: null }),
        }),
      };
    });

    const app = await createTestApp();
    const req = new Request('http://localhost/account/export', { method: 'GET' });
    const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());

    expect(res.status).toBe(200);
    const json = (await res.json()) as AccountResponse;
    expect(json.vector_index).toHaveLength(1);
    expect((json.vector_index as Record<string, unknown>[])[0]?.['vector_id']).toBe('test-user-id:card-1');
  });
});

// --- Vector cleanup on account deletion (SP2) ---

describe('DELETE /account — vector cleanup (SP2)', () => {
  const VECTORIZE_ENV: Env = {
    ...TEST_ENV,
    AI: {} as unknown as Ai,
    CARD_FRONTS_INDEX: {
      deleteByIds: vi.fn().mockResolvedValue(undefined),
    } as unknown as VectorizeIndex,
  };

  it('attempts vector cleanup before user deletion', async () => {
    const vectorRows = [
      { vector_id: 'test-user-id:card-1' },
      { vector_id: 'test-user-id:card-2' },
    ];

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'users') {
        return {
          select: () => ({
            eq: () => ({
              single: () => Promise.resolve({
                data: { id: 'test-user-id', stripe_customer_id: null, stripe_subscription_id: null },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'vector_index') {
        return {
          select: () => ({
            eq: () => Promise.resolve({ data: vectorRows, error: null }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }),
        }),
      };
    });

    const app = await createTestApp();
    const req = new Request('http://localhost/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_source: 'web_app', confirm: true }),
    });
    const res = await app.fetch(req, VECTORIZE_ENV, createMockExecutionContext());

    expect(res.status).toBe(200);
    const json = (await res.json()) as AccountResponse;
    expect(json.deleted).toBe(true);

    // Vectorize deleteByIds should have been called
    const mockDeleteByIds = (VECTORIZE_ENV.CARD_FRONTS_INDEX as unknown as { deleteByIds: ReturnType<typeof vi.fn> }).deleteByIds;
    expect(mockDeleteByIds).toHaveBeenCalledWith(['test-user-id:card-1', 'test-user-id:card-2']);
    expect(mockSupabase.auth.admin.deleteUser).toHaveBeenCalledWith('test-user-id');
  });

  it('still deletes user when vector cleanup fails (best-effort)', async () => {
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'users') {
        return {
          select: () => ({
            eq: () => ({
              single: () => Promise.resolve({
                data: { id: 'test-user-id', stripe_customer_id: null, stripe_subscription_id: null },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'vector_index') {
        return {
          select: () => ({
            eq: () => { throw new Error('DB down'); },
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }),
        }),
      };
    });

    const app = await createTestApp();
    const req = new Request('http://localhost/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_source: 'web_app', confirm: true }),
    });
    const res = await app.fetch(req, VECTORIZE_ENV, createMockExecutionContext());

    expect(res.status).toBe(200);
    const json = (await res.json()) as AccountResponse;
    expect(json.deleted).toBe(true);
    expect(mockSupabase.auth.admin.deleteUser).toHaveBeenCalledWith('test-user-id');
  });
});
