import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import type { Env, Variables } from '../../src/types';
import { createMockExecutionContext } from '../helpers/mock-ctx';

// --- Mocks ---

const mockSupabase = {
  from: vi.fn(),
  auth: { getUser: vi.fn() },
  rpc: vi.fn(),
};

const mockValidateToken = vi.fn().mockResolvedValue({
  id: 'test-user-id',
  email: 'test@example.com',
});

vi.mock('../../src/lib/supabase', () => ({
  createSupabaseClient: () => mockSupabase,
  createSupabaseAdminClient: () => mockSupabase,
  validateSupabaseToken: (...args: unknown[]) => mockValidateToken(...args),
}));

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

async function createTestApp() {
  const { default: app } = await import('../../src/index');
  return app;
}

function makeImportBody(overrides?: Record<string, unknown>) {
  return {
    cards: [
      { front: 'What is 2+2?', back: '4', tags: ['math'], card_type: 'basic' },
      { front: 'Capital of France?', back: 'Paris', tags: ['geo'] },
      { front: 'H2O stands for?', back: 'Water' },
    ],
    domain: 'general',
    source_deck: 'Test Deck',
    product_source: 'web_app',
    ...overrides,
  };
}

function setupDefaultMocks() {
  mockSupabase.from.mockImplementation((table: string) => {
    if (table === 'cards') {
      return {
        insert: () => ({
          select: () =>
            Promise.resolve({
              data: [
                { id: 'card-1', front: 'What is 2+2?', domain: 'general' },
                { id: 'card-2', front: 'Capital of France?', domain: 'general' },
                { id: 'card-3', front: 'H2O stands for?', domain: 'general' },
              ],
              error: null,
            }),
        }),
      };
    }
    if (table === 'usage_records') {
      return {
        insert: () => Promise.resolve({ error: null }),
      };
    }
    return {
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({ data: null, error: null }),
        }),
      }),
    };
  });
}

async function postImport(
  body: unknown,
  headers: Record<string, string> = { 'Content-Type': 'application/json' },
) {
  const app = await createTestApp();
  const req = new Request('http://localhost/cards/import', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer test-token',
      ...headers,
    },
    body: JSON.stringify(body),
  });
  return app.fetch(req, TEST_ENV, createMockExecutionContext());
}

// --- Pre-warm ---

beforeAll(async () => {
  await createTestApp();
}, 30_000);

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mockValidateToken.mockResolvedValue({
    id: 'test-user-id',
    email: 'test@example.com',
  });
  setupDefaultMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// --- Response type ---

interface ImportResponseBody {
  request_id?: string;
  imported?: number;
  failed?: number;
  source_deck?: string;
  error?: string;
  code?: string;
}

// --- Tests ---

describe('POST /cards/import', () => {
  it('imports cards successfully', async () => {
    const res = await postImport(makeImportBody());
    expect(res.status).toBe(200);

    const json = (await res.json()) as ImportResponseBody;
    expect(json.request_id).toBeDefined();
    expect(json.imported).toBe(3);
    expect(json.failed).toBe(0);
    expect(json.source_deck).toBe('Test Deck');
  });

  it('returns 401 without auth token', async () => {
    const app = await createTestApp();
    const req = new Request('http://localhost/cards/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(makeImportBody()),
    });
    const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());
    expect(res.status).toBe(401);
  });

  it('returns 400 for empty cards array', async () => {
    const res = await postImport(makeImportBody({ cards: [] }));
    expect(res.status).toBe(400);

    const json = (await res.json()) as ImportResponseBody;
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for card with empty front', async () => {
    const res = await postImport(
      makeImportBody({ cards: [{ front: '', back: 'answer' }] }),
    );
    expect(res.status).toBe(400);

    const json = (await res.json()) as ImportResponseBody;
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for more than 500 cards', async () => {
    const cards = Array.from({ length: 501 }, (_, i) => ({
      front: `Q${i}`,
      back: `A${i}`,
    }));
    const res = await postImport(makeImportBody({ cards }));
    expect(res.status).toBe(400);

    const json = (await res.json()) as ImportResponseBody;
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for unknown fields (.strict())', async () => {
    const res = await postImport({
      ...makeImportBody(),
      unknown_field: 'should fail',
    });
    expect(res.status).toBe(400);

    const json = (await res.json()) as ImportResponseBody;
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('uses generation_request_id with import: prefix', async () => {
    let insertedRows: Record<string, unknown>[] = [];
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'cards') {
        return {
          insert: (rows: Record<string, unknown>[]) => {
            insertedRows = rows;
            return {
              select: () =>
                Promise.resolve({
                  data: [{ id: 'card-1', front: 'Q', domain: 'general' }],
                  error: null,
                }),
            };
          },
        };
      }
      if (table === 'usage_records') {
        return { insert: () => Promise.resolve({ error: null }) };
      }
      return { select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }) };
    });

    const res = await postImport(
      makeImportBody({ cards: [{ front: 'Q', back: 'A' }] }),
    );
    expect(res.status).toBe(200);
    expect(insertedRows.length).toBe(1);
    expect(insertedRows[0]!['generation_request_id']).toMatch(/^import:/);
  });

  it('omits source_deck from response when not provided', async () => {
    const body = makeImportBody();
    delete (body as Record<string, unknown>)['source_deck'];
    const res = await postImport(body);
    expect(res.status).toBe(200);

    const json = (await res.json()) as ImportResponseBody;
    expect(json.source_deck).toBeUndefined();
  });

  it('defaults card_type to basic', async () => {
    let insertedRows: Record<string, unknown>[] = [];
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'cards') {
        return {
          insert: (rows: Record<string, unknown>[]) => {
            insertedRows = rows;
            return {
              select: () =>
                Promise.resolve({
                  data: [{ id: 'card-1', front: 'Q', domain: 'general' }],
                  error: null,
                }),
            };
          },
        };
      }
      if (table === 'usage_records') {
        return { insert: () => Promise.resolve({ error: null }) };
      }
      return { select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }) };
    });

    await postImport(
      makeImportBody({ cards: [{ front: 'Q', back: 'A' }] }),
    );
    expect(insertedRows[0]!['card_type']).toBe('basic');
  });

  it('returns 500 when Supabase insert fails', async () => {
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'cards') {
        return {
          insert: () => ({
            select: () =>
              Promise.resolve({
                data: null,
                error: { message: 'DB error' },
              }),
          }),
        };
      }
      return { select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }) };
    });

    const res = await postImport(makeImportBody());
    expect(res.status).toBe(500);

    const json = (await res.json()) as ImportResponseBody;
    expect(json.code).toBe('INTERNAL_ERROR');
  });
});
