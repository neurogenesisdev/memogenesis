import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import type { Env, Variables } from '../../src/types';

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

const mockFetch = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', mockFetch);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mockFetch.mockReset();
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
  // Usage check: user with no prior usage
  mockSupabase.from.mockImplementation((table: string) => {
    if (table === 'users') {
      return {
        select: () => ({
          eq: () => ({
            single: () =>
              Promise.resolve({ data: { stripe_customer_id: null }, error: null }),
          }),
        }),
      };
    }
    if (table === 'usage_records') {
      return {
        select: () => ({
          eq: (_col: string, _val: string) => ({
            eq: (_col2: string, _val2: string) => ({
              gte: () => Promise.resolve({ data: [], error: null }),
            }),
          }),
        }),
        insert: () => Promise.resolve({ error: null }),
      };
    }
    return { select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }) };
  });
}

function makeClaudeOutput(cards: unknown[], unsuitable: unknown[] = []) {
  return JSON.stringify({ cards, unsuitable_content: unsuitable });
}

function makeValidCardOutput() {
  return {
    front: '食べる',
    back: 'to eat',
    card_type: 'basic',
    tags: ['jlpt::n5', 'pos::verb', 'direction::recognition'],
    notes: 'Ichidan verb.',
    source_quote: '食べる (たべる) - to eat',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    lang_metadata: {
      reading: 'たべる',
      example_sentence: '毎朝パンを食べます。',
      example_translation: 'I eat bread every morning.',
      register: 'neutral',
      jlpt_level: 'N5',
      word_type: 'vocab',
    },
  };
}

function makeClaudeApiResponse(content: string) {
  return {
    ok: true,
    status: 200,
    json: () =>
      Promise.resolve({
        content: [{ type: 'text', text: content }],
        usage: { input_tokens: 500, output_tokens: 300 },
      }),
  };
}

function makeClaudeErrorResponse(status: number) {
  return {
    ok: false,
    status,
    json: () => Promise.resolve({ error: { message: 'API error' } }),
  };
}

async function createTestApp() {
  // Dynamic import to ensure mocks are applied
  const { cardsRoutes } = await import('../../src/routes/cards');

  const app = new Hono<{ Bindings: Env; Variables: Variables }>();

  // Simulate requestId + userId middleware (auth already applied)
  app.use('*', async (c, next) => {
    c.set('requestId', '550e8400-e29b-41d4-a716-446655440000');
    c.set('userId', 'test-user-id');
    c.set('userEmail', 'test@example.com');
    await next();
  });

  app.route('/cards', cardsRoutes);
  return app;
}

async function postGenerate(
  app: Hono<{ Bindings: Env; Variables: Variables }>,
  body: unknown,
  envOverrides: Partial<Env> = {},
) {
  const req = new Request('http://localhost/cards/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return app.fetch(req, { ...TEST_ENV, ...envOverrides });
}

interface GenerateResponseBody {
  request_id?: string;
  cards?: unknown[];
  rejected?: unknown[];
  unsuitable_content?: unknown[];
  usage?: {
    cards_generated?: number;
    cards_rejected?: number;
    free_remaining?: number | null;
    tokens_used?: number;
  };
  warnings?: string[];
  error?: string;
  code?: string;
  details?: unknown;
}

// --- Tests ---

describe('POST /cards/generate', () => {
  describe('LANG domain — successful generation', () => {
    it('generates cards and returns them in response', async () => {
      const cardOutput = makeValidCardOutput();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: '食べる (たべる) - to eat\nExample: 毎朝パンを食べます。',
        content_type: 'text',
        domain: 'lang',
        product_source: 'browser_extension',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.request_id).toBeDefined();
      expect(json.cards).toHaveLength(1);
      expect(json.usage?.cards_generated).toBe(1);
      expect(json.usage?.tokens_used).toBeGreaterThan(0);
      expect(json.warnings).toEqual([]);
    });

    it('includes rejected cards when validation fails post-generation', async () => {
      const validCard = makeValidCardOutput();
      const invalidCard = {
        ...makeValidCardOutput(),
        front: '低い(ひくい)',
        confidence_scores: { atomicity: 0.5, self_contained: 1.0 },
      };
      const claudeContent = makeClaudeOutput([validCard, invalidCard]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Test content',
        content_type: 'text',
        domain: 'lang',
        product_source: 'api',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(1);
      expect(json.rejected).toHaveLength(1);
      expect(json.usage?.cards_generated).toBe(1);
      expect(json.usage?.cards_rejected).toBe(1);
    });

    it('includes unsuitable_content when Claude filters content', async () => {
      const claudeContent = makeClaudeOutput([], [
        {
          content: 'Abstract concept',
          reason: 'too_abstract',
          explanation: 'Cannot be atomized.',
        },
      ]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Abstract Japanese concept...',
        content_type: 'text',
        domain: 'lang',
        product_source: 'api',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(0);
      expect(json.unsuitable_content).toHaveLength(1);
      expect(json.usage?.cards_generated).toBe(0);
    });
  });

  describe('request validation', () => {
    it('returns 400 for invalid JSON body', async () => {
      const app = await createTestApp();
      const req = new Request('http://localhost/cards/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: 'not json',
      });
      const res = await app.fetch(req, TEST_ENV);

      expect(res.status).toBe(400);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.code).toBe('VALIDATION_ERROR');
    });

    it('returns 400 for missing required fields', async () => {
      const app = await createTestApp();
      const res = await postGenerate(app, { content: 'hello' });

      expect(res.status).toBe(400);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.code).toBe('VALIDATION_ERROR');
    });

    it('returns 400 for unsupported domain', async () => {
      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Test',
        content_type: 'text',
        domain: 'med',
        product_source: 'api',
      });

      expect(res.status).toBe(400);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('usage enforcement', () => {
    it('returns 402 when free tier exceeded and enforcement enabled', async () => {
      // Override: user has exhausted free tier
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'users') {
          return {
            select: () => ({
              eq: () => ({
                single: () =>
                  Promise.resolve({ data: { stripe_customer_id: null }, error: null }),
              }),
            }),
          };
        }
        if (table === 'usage_records') {
          return {
            select: () => ({
              eq: (_col: string, _val: string) => ({
                eq: (_col2: string, _val2: string) => ({
                  gte: () =>
                    Promise.resolve({
                      data: [{ card_count: 50 }],
                      error: null,
                    }),
                }),
              }),
            }),
            insert: () => Promise.resolve({ error: null }),
          };
        }
        return { select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }) };
      });

      const app = await createTestApp();
      const res = await postGenerate(
        app,
        {
          content: 'Test content',
          content_type: 'text',
          domain: 'lang',
          product_source: 'api',
        },
        { FREE_TIER_ENABLED: 'true' },
      );

      expect(res.status).toBe(402);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.code).toBe('USAGE_EXCEEDED');
    });

    it('allows generation when free tier is disabled', async () => {
      const claudeContent = makeClaudeOutput([makeValidCardOutput()]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(
        app,
        {
          content: 'Test content',
          content_type: 'text',
          domain: 'lang',
          product_source: 'api',
        },
        { FREE_TIER_ENABLED: 'false' },
      );

      expect(res.status).toBe(200);
    });
  });

  describe('Claude API error handling', () => {
    it('returns 504 on Claude timeout', async () => {
      mockFetch.mockImplementation(() => {
        const err = new DOMException('The operation was aborted', 'AbortError');
        return Promise.reject(err);
      });

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Test content',
        content_type: 'text',
        domain: 'lang',
        product_source: 'api',
      });

      expect(res.status).toBe(504);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.code).toBe('INTERNAL_ERROR');
      expect(json.error).toContain('timed out');
    });

    it('returns 502 on Claude unavailable (5xx)', async () => {
      mockFetch
        .mockResolvedValueOnce(makeClaudeErrorResponse(500))
        .mockResolvedValueOnce(makeClaudeErrorResponse(503));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Test content',
        content_type: 'text',
        domain: 'lang',
        product_source: 'api',
      });

      expect(res.status).toBe(502);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.code).toBe('INTERNAL_ERROR');
    });

    it('returns 500 when Claude returns unparseable JSON', async () => {
      mockFetch.mockResolvedValue(makeClaudeApiResponse('not valid json'));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Test content',
        content_type: 'text',
        domain: 'lang',
        product_source: 'api',
      });

      expect(res.status).toBe(500);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.code).toBe('INTERNAL_ERROR');
    });

    it('returns 500 when Claude output fails Zod validation', async () => {
      // Valid JSON but wrong shape
      const badOutput = JSON.stringify({ cards: [{ wrong: 'shape' }] });
      mockFetch.mockResolvedValue(makeClaudeApiResponse(badOutput));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Test content',
        content_type: 'text',
        domain: 'lang',
        product_source: 'api',
      });

      expect(res.status).toBe(500);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.code).toBe('INTERNAL_ERROR');
    });
  });
});
