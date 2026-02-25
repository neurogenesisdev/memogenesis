import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import type { Env, Variables } from '../../src/types';
import { createMockExecutionContext } from '../helpers/mock-ctx';

// --- Mocks ---

const mockSupabase = {
  from: vi.fn(),
  auth: { getUser: vi.fn() },
  rpc: vi.fn(),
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
});

afterEach(() => {
  vi.restoreAllMocks();
  mockSupabase.from.mockReset();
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

const MOCK_CARDS = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    user_id: 'test-user-id',
    generation_request_id: 'req-1',
    front: 'What is photosynthesis?',
    back: 'The conversion of light energy to chemical energy',
    card_type: 'basic',
    tags: ['biology'],
    notes: '',
    source_quote: 'Photosynthesis...',
    domain: 'general',
    metadata: {},
    confidence_scores: { atomicity: 1, self_contained: 1 },
    is_deleted: false,
    created_at: '2026-02-23T00:00:00Z',
    updated_at: '2026-02-23T00:00:00Z',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    user_id: 'test-user-id',
    generation_request_id: 'req-1',
    front: '食べる',
    back: 'to eat',
    card_type: 'basic',
    tags: ['jlpt::n5'],
    notes: '',
    source_quote: '',
    domain: 'lang',
    metadata: { reading: 'たべる' },
    confidence_scores: { atomicity: 1, self_contained: 1 },
    is_deleted: false,
    created_at: '2026-02-23T01:00:00Z',
    updated_at: '2026-02-23T01:00:00Z',
  },
];

async function createTestApp() {
  const { libraryRoutes } = await import('../../src/routes/library');

  const app = new Hono<{ Bindings: Env; Variables: Variables }>();

  app.use('*', async (c, next) => {
    c.set('requestId', '550e8400-e29b-41d4-a716-446655440000');
    c.set('userId', 'test-user-id');
    c.set('userEmail', 'test@example.com');
    await next();
  });

  app.route('/cards', libraryRoutes);
  return app;
}

// Mock chain builder for Supabase fluent API
// Each method in the chain returns a proxy that resolves to { data, count, error } on terminal call
function mockSelectChain(data: unknown[], count: number) {
  const result = Promise.resolve({ data, count, error: null });
  const chainProxy: Record<string, unknown> = {};
  const methods = ['select', 'eq', 'or', 'order', 'range', 'ilike', 'in'];
  for (const m of methods) {
    chainProxy[m] = () => new Proxy(chainProxy, { get: (_t, p) => chainProxy[p as string] });
  }
  chainProxy['range'] = () => result;
  // Make the chain thenable so awaiting works at any depth
  chainProxy['then'] = (resolve: (v: unknown) => unknown, reject: (v: unknown) => unknown) =>
    result.then(resolve, reject);
  return {
    select: () => new Proxy(chainProxy, { get: (_t, p) => chainProxy[p as string] }),
  };
}

interface LibraryResponseBody {
  request_id?: string;
  cards?: unknown[];
  pagination?: { page: number; limit: number; total: number; total_pages: number };
  error?: string;
  code?: string;
  deleted?: boolean;
  count?: number;
}

// --- Tests ---

describe('GET /cards — library', () => {
  it('returns paginated cards', async () => {
    mockSupabase.from.mockReturnValue(mockSelectChain(MOCK_CARDS, 2));

    const app = await createTestApp();
    const res = await app.fetch(
      new Request('http://localhost/cards'),
      TEST_ENV,
      createMockExecutionContext(),
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as LibraryResponseBody;
    expect(json.request_id).toBeDefined();
    expect(json.cards).toHaveLength(2);
    expect(json.pagination?.total).toBe(2);
    expect(json.pagination?.page).toBe(1);
  });

  it('supports domain filter', async () => {
    mockSupabase.from.mockReturnValue(mockSelectChain([MOCK_CARDS[1]], 1));

    const app = await createTestApp();
    const res = await app.fetch(
      new Request('http://localhost/cards?domain=lang'),
      TEST_ENV,
      createMockExecutionContext(),
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as LibraryResponseBody;
    expect(json.cards).toHaveLength(1);
    expect(json.pagination?.total).toBe(1);
  });

  it('returns 400 for invalid domain', async () => {
    const app = await createTestApp();
    const res = await app.fetch(
      new Request('http://localhost/cards?domain=invalid'),
      TEST_ENV,
      createMockExecutionContext(),
    );

    expect(res.status).toBe(400);
    const json = (await res.json()) as LibraryResponseBody;
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('returns empty array when no cards exist', async () => {
    mockSupabase.from.mockReturnValue(mockSelectChain([], 0));

    const app = await createTestApp();
    const res = await app.fetch(
      new Request('http://localhost/cards'),
      TEST_ENV,
      createMockExecutionContext(),
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as LibraryResponseBody;
    expect(json.cards).toHaveLength(0);
    expect(json.pagination?.total).toBe(0);
    expect(json.pagination?.total_pages).toBe(0);
  });
});

describe('DELETE /cards/:id — single delete', () => {
  it('soft deletes a card', async () => {
    mockSupabase.from.mockReturnValue({
      update: () => ({
        eq: () => ({
          eq: () => ({
            eq: () => Promise.resolve({ error: null, count: 1 }),
          }),
        }),
      }),
    });

    const app = await createTestApp();
    const res = await app.fetch(
      new Request('http://localhost/cards/11111111-1111-4111-8111-111111111111', {
        method: 'DELETE',
      }),
      TEST_ENV,
      createMockExecutionContext(),
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as LibraryResponseBody;
    expect(json.deleted).toBe(true);
  });

  it('returns 404 when card does not exist', async () => {
    mockSupabase.from.mockReturnValue({
      update: () => ({
        eq: () => ({
          eq: () => ({
            eq: () => Promise.resolve({ error: null, count: 0 }),
          }),
        }),
      }),
    });

    const app = await createTestApp();
    const res = await app.fetch(
      new Request('http://localhost/cards/99999999-9999-4999-8999-999999999999', {
        method: 'DELETE',
      }),
      TEST_ENV,
      createMockExecutionContext(),
    );

    expect(res.status).toBe(404);
    const json = (await res.json()) as LibraryResponseBody;
    expect(json.code).toBe('NOT_FOUND');
  });

  it('returns 400 for invalid UUID', async () => {
    const app = await createTestApp();
    const res = await app.fetch(
      new Request('http://localhost/cards/not-a-uuid', { method: 'DELETE' }),
      TEST_ENV,
      createMockExecutionContext(),
    );

    expect(res.status).toBe(400);
    const json = (await res.json()) as LibraryResponseBody;
    expect(json.code).toBe('VALIDATION_ERROR');
  });
});

describe('DELETE /cards — bulk delete', () => {
  it('soft deletes multiple cards', async () => {
    mockSupabase.from.mockReturnValue({
      update: () => ({
        in: () => ({
          eq: () => ({
            eq: () => Promise.resolve({ error: null }),
          }),
        }),
      }),
    });

    const app = await createTestApp();
    const res = await app.fetch(
      new Request('http://localhost/cards', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ids: [
            '11111111-1111-4111-8111-111111111111',
            '22222222-2222-4222-8222-222222222222',
          ],
        }),
      }),
      TEST_ENV,
      createMockExecutionContext(),
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as LibraryResponseBody;
    expect(json.deleted).toBe(true);
    expect(json.count).toBe(2);
  });

  it('returns 400 for empty ids array', async () => {
    const app = await createTestApp();
    const res = await app.fetch(
      new Request('http://localhost/cards', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [] }),
      }),
      TEST_ENV,
      createMockExecutionContext(),
    );

    expect(res.status).toBe(400);
    const json = (await res.json()) as LibraryResponseBody;
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for invalid JSON', async () => {
    const app = await createTestApp();
    const res = await app.fetch(
      new Request('http://localhost/cards', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: 'not json',
      }),
      TEST_ENV,
      createMockExecutionContext(),
    );

    expect(res.status).toBe(400);
    const json = (await res.json()) as LibraryResponseBody;
    expect(json.code).toBe('VALIDATION_ERROR');
  });
});
