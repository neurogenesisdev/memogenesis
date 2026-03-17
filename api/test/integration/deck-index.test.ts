import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import type { Env } from '../../src/types';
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

const mockIndexCards = vi.fn().mockResolvedValue({ indexed: 3, failed: 0 });
const mockDeleteCardVectors = vi.fn().mockResolvedValue(undefined);

vi.mock('../../src/services/embeddings', () => ({
  indexCards: (...args: unknown[]) => mockIndexCards(...args),
  deleteCardVectors: (...args: unknown[]) => mockDeleteCardVectors(...args),
}));

const mockRecordUsage = vi.fn().mockResolvedValue(undefined);

vi.mock('../../src/services/usage', async (importOriginal) => {
  const orig = await importOriginal() as Record<string, unknown>;
  return {
    ...orig,
    recordUsage: (...args: unknown[]) => mockRecordUsage(...args),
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

// --- Helpers ---

async function createTestApp() {
  const { default: app } = await import('../../src/index');
  return app;
}

function makeIndexBody(overrides?: Record<string, unknown>) {
  return {
    action: 'index',
    deck_id: '12345',
    cards: [
      { note_id: '100', front: 'What is 2+2?' },
      { note_id: '101', front: 'Capital of France?' },
      { note_id: '102', front: 'H2O stands for?' },
    ],
    domain: 'general',
    product_source: 'anki_addon',
    ...overrides,
  };
}

function makeCleanupBody(overrides?: Record<string, unknown>) {
  return {
    action: 'cleanup',
    deck_id: '12345',
    all_note_ids: ['100', '101'],
    product_source: 'anki_addon',
    ...overrides,
  };
}

function setupDefaultMocks() {
  mockSupabase.from.mockImplementation((table: string) => {
    if (table === 'vector_index') {
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              like: () =>
                Promise.resolve({
                  data: [
                    { source_ref: 'ext:anki:12345:100' },
                    { source_ref: 'ext:anki:12345:101' },
                    { source_ref: 'ext:anki:12345:999' },
                  ],
                  error: null,
                }),
            }),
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

async function postDeckIndex(
  body: unknown,
  headers: Record<string, string> = { 'Content-Type': 'application/json' },
) {
  const app = await createTestApp();
  const req = new Request('http://localhost/cards/deck-index', {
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
  mockIndexCards.mockResolvedValue({ indexed: 3, failed: 0 });
  mockDeleteCardVectors.mockResolvedValue(undefined);
  mockRecordUsage.mockResolvedValue(undefined);
  setupDefaultMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// --- Response type ---

interface DeckIndexResponseBody {
  request_id?: string;
  indexed?: number;
  failed?: number;
  stale_deleted?: number;
  error?: string;
  code?: string;
}

// --- Tests ---

describe('POST /cards/deck-index', () => {
  // --- Index action ---

  describe('index action', () => {
    it('indexes cards successfully', async () => {
      const res = await postDeckIndex(makeIndexBody());
      expect(res.status).toBe(200);

      const json = (await res.json()) as DeckIndexResponseBody;
      expect(json.request_id).toBeDefined();
      expect(json.indexed).toBe(3);
      expect(json.failed).toBe(0);
    });

    it('calls indexCards with ext:anki:{deckId}:{noteId} IDs', async () => {
      await postDeckIndex(makeIndexBody());

      expect(mockIndexCards).toHaveBeenCalledOnce();
      const [userId, cards, , , source] = mockIndexCards.mock.calls[0]!;
      expect(userId).toBe('test-user-id');
      expect(source).toBe('anki');
      expect(cards).toEqual([
        { id: 'ext:anki:12345:100', front: 'What is 2+2?', domain: 'general' },
        { id: 'ext:anki:12345:101', front: 'Capital of France?', domain: 'general' },
        { id: 'ext:anki:12345:102', front: 'H2O stands for?', domain: 'general' },
      ]);
    });

    it('returns 400 for empty cards array', async () => {
      const res = await postDeckIndex(makeIndexBody({ cards: [] }));
      expect(res.status).toBe(400);

      const json = (await res.json()) as DeckIndexResponseBody;
      expect(json.request_id).toBeDefined();
      expect(json.code).toBe('VALIDATION_ERROR');
    });

    it('returns 400 for unknown fields (.strict())', async () => {
      const res = await postDeckIndex({
        ...makeIndexBody(),
        unknown_field: 'should fail',
      });
      expect(res.status).toBe(400);

      const json = (await res.json()) as DeckIndexResponseBody;
      expect(json.request_id).toBeDefined();
      expect(json.code).toBe('VALIDATION_ERROR');
    });

    it('returns 400 for non-numeric deck_id', async () => {
      const res = await postDeckIndex(makeIndexBody({ deck_id: 'abc' }));
      expect(res.status).toBe(400);

      const json = (await res.json()) as DeckIndexResponseBody;
      expect(json.code).toBe('VALIDATION_ERROR');
    });

    it('returns 400 for non-numeric note_id', async () => {
      const res = await postDeckIndex(
        makeIndexBody({ cards: [{ note_id: 'abc', front: 'test' }] }),
      );
      expect(res.status).toBe(400);

      const json = (await res.json()) as DeckIndexResponseBody;
      expect(json.code).toBe('VALIDATION_ERROR');
    });

    it('records usage with deck_index action', async () => {
      await postDeckIndex(makeIndexBody());

      expect(mockRecordUsage).toHaveBeenCalledOnce();
      const [userId, action, productSource, cardCount] = mockRecordUsage.mock.calls[0]!;
      expect(userId).toBe('test-user-id');
      expect(action).toBe('deck_index');
      expect(productSource).toBe('anki_addon');
      expect(cardCount).toBe(3);
    });
  });

  // --- Cleanup action ---

  describe('cleanup action', () => {
    it('deletes stale vectors for deck', async () => {
      const res = await postDeckIndex(makeCleanupBody());
      expect(res.status).toBe(200);

      const json = (await res.json()) as DeckIndexResponseBody;
      expect(json.request_id).toBeDefined();
      expect(json.stale_deleted).toBe(1); // 999 is stale (not in all_note_ids)
    });

    it('passes stale refs directly to deleteCardVectors without double-prefixing', async () => {
      await postDeckIndex(makeCleanupBody());

      expect(mockDeleteCardVectors).toHaveBeenCalledOnce();
      const [userId, staleRefs] = mockDeleteCardVectors.mock.calls[0]!;
      expect(userId).toBe('test-user-id');
      expect(staleRefs).toEqual(['ext:anki:12345:999']);
    });

    it('deletes all vectors when all_note_ids is empty', async () => {
      const res = await postDeckIndex(makeCleanupBody({ all_note_ids: [] }));
      expect(res.status).toBe(200);

      const json = (await res.json()) as DeckIndexResponseBody;
      expect(json.stale_deleted).toBe(3); // all 3 shadow rows deleted

      expect(mockDeleteCardVectors).toHaveBeenCalledOnce();
      const [, staleRefs] = mockDeleteCardVectors.mock.calls[0]!;
      expect(staleRefs).toEqual([
        'ext:anki:12345:100',
        'ext:anki:12345:101',
        'ext:anki:12345:999',
      ]);
    });

    it('does not delete when no stale vectors exist', async () => {
      // all_note_ids matches all shadow rows
      const res = await postDeckIndex(
        makeCleanupBody({ all_note_ids: ['100', '101', '999'] }),
      );
      expect(res.status).toBe(200);

      const json = (await res.json()) as DeckIndexResponseBody;
      expect(json.stale_deleted).toBe(0);
      expect(mockDeleteCardVectors).not.toHaveBeenCalled();
    });

    it('returns 400 for non-numeric note IDs in all_note_ids', async () => {
      const res = await postDeckIndex(
        makeCleanupBody({ all_note_ids: ['100', 'abc'] }),
      );
      expect(res.status).toBe(400);

      const json = (await res.json()) as DeckIndexResponseBody;
      expect(json.code).toBe('VALIDATION_ERROR');
    });
  });

  // --- Auth ---

  it('returns 401 without auth token', async () => {
    const app = await createTestApp();
    const req = new Request('http://localhost/cards/deck-index', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(makeIndexBody()),
    });
    const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());
    expect(res.status).toBe(401);

    const json = (await res.json()) as DeckIndexResponseBody;
    expect(json.request_id).toBeDefined();
    expect(json.code).toBe('UNAUTHORIZED');
  });

  // --- Discriminated union ---

  it('returns 400 for invalid action', async () => {
    const res = await postDeckIndex({
      action: 'invalid',
      deck_id: '12345',
      product_source: 'anki_addon',
    });
    expect(res.status).toBe(400);

    const json = (await res.json()) as DeckIndexResponseBody;
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for invalid JSON body', async () => {
    const app = await createTestApp();
    const req = new Request('http://localhost/cards/deck-index', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      },
      body: 'not json',
    });
    const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());
    expect(res.status).toBe(400);

    const json = (await res.json()) as DeckIndexResponseBody;
    expect(json.request_id).toBeDefined();
    expect(json.code).toBe('VALIDATION_ERROR');
  });
});
