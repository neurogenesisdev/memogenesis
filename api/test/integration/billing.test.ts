import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import type { Env, Variables } from '../../src/types';
import { PRICE_IDS } from '../../src/services/stripe';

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

// Mock our stripe service (not the stripe package itself)
const mockCreateCheckoutSession = vi.fn();
const mockCreatePortalSession = vi.fn();
const mockConstructEventAsync = vi.fn();

// The mock Stripe instance returned by createStripeClient
const mockStripeInstance = {
  webhooks: { constructEventAsync: mockConstructEventAsync },
};

vi.mock('../../src/services/stripe', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/services/stripe')>();
  return {
    ...actual,
    createStripeClient: () => mockStripeInstance,
    createCheckoutSession: (...args: unknown[]) => mockCreateCheckoutSession(...args),
    createPortalSession: (...args: unknown[]) => mockCreatePortalSession(...args),
  };
});

// Mock Stripe static methods (used directly in the route for SubtleCrypto)
vi.mock('stripe', () => {
  const MockStripe = Object.assign(
    vi.fn().mockImplementation(() => mockStripeInstance),
    { createSubtleCryptoProvider: vi.fn().mockReturnValue({}) },
  );
  return { default: MockStripe };
});

// Response body type for cleaner assertions
interface BillingResponse {
  request_id?: string;
  url?: string;
  error?: string;
  code?: string;
  received?: boolean;
  details?: unknown;
}

beforeAll(async () => {
  await createTestApp();
}, 30_000);

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  mockCreateCheckoutSession.mockReset();
  mockCreatePortalSession.mockReset();
  mockConstructEventAsync.mockReset();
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
  ANTHROPIC_API_KEY: 'test-anthropic-key',
  OPENAI_API_KEY: 'test-openai-key',
  UNSPLASH_ACCESS_KEY: 'test-unsplash-key',
  STRIPE_SECRET_KEY: 'sk_test_123',
  STRIPE_WEBHOOK_SECRET: 'whsec_test_123',
  TTS_CACHE: {
    get: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    list: vi.fn(),
    head: vi.fn(),
  } as unknown as R2Bucket,
};

// --- Helpers ---

function setupDefaultMocks() {
  mockSupabase.from.mockImplementation((table: string) => {
    if (table === 'users') {
      return {
        select: () => ({
          eq: () => ({
            single: () =>
              Promise.resolve({
                data: { stripe_customer_id: null },
                error: null,
              }),
          }),
        }),
        update: () => ({
          eq: () => Promise.resolve({ error: null }),
        }),
      };
    }
    return {
      select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }),
    };
  });
}

async function createTestApp() {
  const { billingRoutes } = await import('../../src/routes/billing');

  const app = new Hono<{ Bindings: Env; Variables: Variables }>();

  // Simulate requestId middleware
  app.use('*', async (c, next) => {
    c.set('requestId', '550e8400-e29b-41d4-a716-446655440000');
    await next();
  });

  // Auth middleware for checkout and portal only (not webhook)
  app.use('/billing/checkout', async (c, next) => {
    c.set('userId', 'test-user-id');
    c.set('userEmail', 'test@example.com');
    await next();
  });
  app.use('/billing/portal', async (c, next) => {
    c.set('userId', 'test-user-id');
    c.set('userEmail', 'test@example.com');
    await next();
  });

  app.route('/billing', billingRoutes);
  return app;
}

async function postCheckout(app: Hono<{ Bindings: Env; Variables: Variables }>, body: unknown) {
  const req = new Request('http://localhost/billing/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return app.fetch(req, TEST_ENV);
}

async function getPortal(app: Hono<{ Bindings: Env; Variables: Variables }>, query?: string) {
  const url = query
    ? `http://localhost/billing/portal?${query}`
    : 'http://localhost/billing/portal';
  const req = new Request(url, { method: 'GET' });
  return app.fetch(req, TEST_ENV);
}

async function postWebhook(
  app: Hono<{ Bindings: Env; Variables: Variables }>,
  body: string,
  signature?: string,
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (signature) headers['stripe-signature'] = signature;

  const req = new Request('http://localhost/billing/webhook', {
    method: 'POST',
    headers,
    body,
  });
  return app.fetch(req, TEST_ENV);
}

// --- Tests ---

describe('POST /billing/checkout', () => {
  it('returns 400 for invalid request body', async () => {
    const app = await createTestApp();
    const res = await postCheckout(app, { tier: 'invalid_tier' });
    expect(res.status).toBe(400);
    const json = (await res.json()) as BillingResponse;
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for missing required fields', async () => {
    const app = await createTestApp();
    const res = await postCheckout(app, { tier: 'pro' }); // missing URLs
    expect(res.status).toBe(400);
  });

  it('returns 400 for extra fields (strict schema)', async () => {
    const app = await createTestApp();
    const res = await postCheckout(app, {
      tier: 'pro',
      success_url: 'https://app.example.com/success',
      cancel_url: 'https://app.example.com/cancel',
      extra_field: 'not allowed',
    });
    expect(res.status).toBe(400);
  });

  it('returns 200 with checkout URL', async () => {
    const app = await createTestApp();
    mockCreateCheckoutSession.mockResolvedValue({
      url: 'https://checkout.stripe.com/test',
    });

    const res = await postCheckout(app, {
      tier: 'pro',
      success_url: 'https://app.example.com/success',
      cancel_url: 'https://app.example.com/cancel',
    });

    expect(res.status).toBe(200);
    const json = (await res.json()) as BillingResponse;
    expect(json.request_id).toBeDefined();
    expect(json.url).toBe('https://checkout.stripe.com/test');
  });

  it('returns 500 when Stripe checkout fails', async () => {
    const app = await createTestApp();
    const { StripeServiceError } = await import('../../src/services/stripe');
    mockCreateCheckoutSession.mockRejectedValue(
      new StripeServiceError('Failed', 'STRIPE_CHECKOUT_FAILED'),
    );

    const res = await postCheckout(app, {
      tier: 'pro',
      success_url: 'https://app.example.com/success',
      cancel_url: 'https://app.example.com/cancel',
    });

    expect(res.status).toBe(500);
    const json = (await res.json()) as BillingResponse;
    expect(json.code).toBe('INTERNAL_ERROR');
  });
});

describe('GET /billing/portal', () => {
  it('returns 400 when user has no stripe_customer_id', async () => {
    const app = await createTestApp();
    // Default mock returns stripe_customer_id: null
    const res = await getPortal(app);
    expect(res.status).toBe(400);
    const json = (await res.json()) as BillingResponse;
    expect(json.code).toBe('VALIDATION_ERROR');
    expect(json.error).toContain('No billing account');
  });

  it('returns 200 with portal URL when user has stripe_customer_id', async () => {
    const app = await createTestApp();

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'users') {
        return {
          select: () => ({
            eq: () => ({
              single: () =>
                Promise.resolve({
                  data: { stripe_customer_id: 'cus_existing' },
                  error: null,
                }),
            }),
          }),
        };
      }
      return { select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }) };
    });

    mockCreatePortalSession.mockResolvedValue({
      url: 'https://billing.stripe.com/portal_test',
    });

    const res = await getPortal(app, 'return_url=https://app.example.com/settings');
    expect(res.status).toBe(200);
    const json = (await res.json()) as BillingResponse;
    expect(json.url).toBe('https://billing.stripe.com/portal_test');
  });
});

describe('POST /billing/webhook', () => {
  it('returns 400 when stripe-signature header is missing', async () => {
    const app = await createTestApp();
    const res = await postWebhook(app, '{}');
    expect(res.status).toBe(400);
    const json = (await res.json()) as BillingResponse;
    expect(json.error).toContain('Missing stripe-signature');
  });

  it('returns 400 when signature verification fails', async () => {
    const app = await createTestApp();
    mockConstructEventAsync.mockRejectedValue(new Error('Invalid signature'));

    const res = await postWebhook(app, '{}', 'invalid_sig');
    expect(res.status).toBe(400);
    const json = (await res.json()) as BillingResponse;
    expect(json.error).toContain('Invalid signature');
  });

  it('returns 200 for valid checkout.session.completed event', async () => {
    const app = await createTestApp();

    mockConstructEventAsync.mockResolvedValue({
      type: 'checkout.session.completed',
      id: 'evt_test_123',
      data: {
        object: {
          id: 'cs_test_123',
          metadata: { user_id: 'test-user-id' },
          customer: 'cus_new_123',
        },
      },
    });

    const res = await postWebhook(app, '{"type":"checkout.session.completed"}', 't=123,v1=abc');
    expect(res.status).toBe(200);
    const json = (await res.json()) as BillingResponse;
    expect(json.received).toBe(true);
  });

  it('returns 200 for valid customer.subscription.created event', async () => {
    const app = await createTestApp();

    mockConstructEventAsync.mockResolvedValue({
      type: 'customer.subscription.created',
      id: 'evt_test_456',
      data: {
        object: {
          id: 'sub_test_789',
          status: 'active',
          metadata: { user_id: 'test-user-id' },
          items: {
            data: [
              {
                price: { id: PRICE_IDS.plus },
                current_period_start: 1700000000,
                current_period_end: 1702592000,
              },
            ],
          },
        },
      },
    });

    const res = await postWebhook(app, '{}', 't=123,v1=abc');
    expect(res.status).toBe(200);
  });

  it('returns 200 for unhandled event types', async () => {
    const app = await createTestApp();

    mockConstructEventAsync.mockResolvedValue({
      type: 'some.unhandled.event',
      id: 'evt_test_999',
      data: { object: {} },
    });

    const res = await postWebhook(app, '{}', 't=123,v1=abc');
    expect(res.status).toBe(200);
    const json = (await res.json()) as BillingResponse;
    expect(json.received).toBe(true);
  });

  it('returns 500 when webhook handler throws', async () => {
    const app = await createTestApp();

    // Simulate a DB error in the checkout handler
    mockSupabase.from.mockImplementation(() => ({
      update: () => ({
        eq: () => Promise.resolve({ error: { message: 'DB down' } }),
      }),
      select: () => ({
        eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }),
      }),
    }));

    mockConstructEventAsync.mockResolvedValue({
      type: 'checkout.session.completed',
      id: 'evt_test_err',
      data: {
        object: {
          id: 'cs_test_err',
          metadata: { user_id: 'test-user-id' },
          customer: 'cus_err_123',
        },
      },
    });

    const res = await postWebhook(app, '{}', 't=123,v1=abc');
    expect(res.status).toBe(500);
  });
});
