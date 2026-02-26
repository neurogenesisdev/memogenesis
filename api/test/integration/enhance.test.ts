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

const mockFetch = vi.fn();

beforeAll(async () => {
  // Pre-warm dynamic imports so the first test doesn't timeout.
  // createTestApp() triggers route registration and prompt loading, which
  // involves heavy dynamic imports. Under full-suite concurrency (54 files),
  // workerd on Windows has limited connection capacity and these imports can
  // take >10s — exceeding the default test timeout. The app instance created
  // here is discarded; each test calls createTestApp() itself. This block
  // exists solely to shift the import cost into beforeAll's 30s budget.
  // Verified: removing this causes the first test to timeout at ~10.4s in
  // the full suite, while passing in isolation (Session 46).
  await createTestApp();
}, 30_000);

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

function setupDefaultMocks() {
  mockSupabase.from.mockImplementation((table: string) => {
    if (table === 'users') {
      return {
        select: () => ({
          eq: () => ({
            single: () =>
              Promise.resolve({
                data: {
                  subscription_tier: 'free',
                  subscription_status: 'active',
                  subscription_period_start: null,
                  subscription_period_end: null,
                  cards_limit_monthly: 50,
                  overage_rate_cents: 0,
                },
                error: null,
              }),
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

function makeClaudeEnhanceOutput(
  enhancedCards: unknown[],
  failedCards: unknown[] = [],
) {
  return JSON.stringify({
    enhanced_cards: enhancedCards,
    failed_cards: failedCards,
  });
}

function makeValidEnhancedCardOutput(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    front: 'What is the capital of France?',
    back: 'Paris',
    suggested_tags: ['geography', 'europe'],
    context_notes: 'Known as the City of Light.',
    skipped_enhancements: [
      { type: 'fix_formatting', reason: 'formatting already clean' },
    ],
    image_search_query: 'Paris France Eiffel Tower cityscape',
    ...overrides,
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
    text: () => Promise.resolve('{"error": {"message": "API error"}}'),
    json: () => Promise.resolve({ error: { message: 'API error' } }),
  };
}

async function createTestApp() {
  const { cardsRoutes } = await import('../../src/routes/cards');

  const app = new Hono<{ Bindings: Env; Variables: Variables }>();

  app.use('*', async (c, next) => {
    c.set('requestId', '550e8400-e29b-41d4-a716-446655440000');
    c.set('userId', 'test-user-id');
    c.set('userEmail', 'test@example.com');
    await next();
  });

  app.route('/cards', cardsRoutes);
  return app;
}

async function postEnhance(
  app: Hono<{ Bindings: Env; Variables: Variables }>,
  body: unknown,
  envOverrides: Partial<Env> = {},
) {
  const req = new Request('http://localhost/cards/enhance', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return app.fetch(req, { ...TEST_ENV, ...envOverrides }, createMockExecutionContext());
}

interface EnhanceResponseBody {
  request_id?: string;
  enhanced_cards?: Array<{
    id: string;
    front: string;
    back: string;
    tags: string[];
    notes: string;
    skipped_enhancements: Array<{ type: string; reason: string }>;
    tts_front_url: string | null;
    tts_back_url: string | null;
    tts_answer_url: string | null;
    tts_example_url: string | null;
    image_url: string | null;
    image_attribution: string | null;
    image_search_query: string | null;
  }>;
  failed_cards?: Array<{ id: string; error: string }>;
  usage?: {
    cards_enhanced: number;
    tts_characters: number;
    cost_cents: number;
  };
  error?: string;
  code?: string;
  details?: unknown;
}

// --- Tests ---

describe('POST /cards/enhance', () => {
  describe('successful enhancement', () => {
    it('enhances a single card and returns merged result', async () => {
      const claudeOutput = makeClaudeEnhanceOutput([
        makeValidEnhancedCardOutput('card-1'),
      ]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeOutput));

      const app = await createTestApp();
      const res = await postEnhance(app, {
        cards: [
          {
            id: 'card-1',
            front: 'What is the capital of France?',
            back: 'Paris',
            existing_tags: ['test'],
            existing_notes: '',
          },
        ],
        product_source: 'anki_addon',
        enhancements: {
          add_context: true,
          add_tags: true,
          fix_formatting: true,
        },
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.request_id).toBeDefined();
      expect(json.enhanced_cards).toHaveLength(1);
      const card0 = json.enhanced_cards?.[0];
      expect(card0?.id).toBe('card-1');
      expect(card0?.tags).toContain('test');
      expect(card0?.tags).toContain('geography');
      expect(card0?.notes).toBe('Known as the City of Light.');
      expect(card0?.image_search_query).toBe('Paris France Eiffel Tower cityscape');
      expect(card0?.tts_front_url).toBeNull();
      expect(json.failed_cards).toHaveLength(0);
      expect(json.usage?.cards_enhanced).toBe(1);
      expect(json.usage?.tts_characters).toBe(0);
    });

    it('enhances batch of cards', async () => {
      const claudeOutput = makeClaudeEnhanceOutput([
        makeValidEnhancedCardOutput('card-1'),
        makeValidEnhancedCardOutput('card-2', { context_notes: 'Context for card 2.' }),
      ]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeOutput));

      const app = await createTestApp();
      const res = await postEnhance(app, {
        cards: [
          { id: 'card-1', front: 'Q1', back: 'A1' },
          { id: 'card-2', front: 'Q2', back: 'A2' },
        ],
        product_source: 'browser_extension',
        enhancements: {
          add_context: true,
          add_tags: true,
          fix_formatting: false,
        },
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.enhanced_cards).toHaveLength(2);
      expect(json.usage?.cards_enhanced).toBe(2);
    });

    it('merges existing notes with new context', async () => {
      const claudeOutput = makeClaudeEnhanceOutput([
        makeValidEnhancedCardOutput('card-1', { context_notes: 'New AI context.' }),
      ]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeOutput));

      const app = await createTestApp();
      const res = await postEnhance(app, {
        cards: [
          {
            id: 'card-1',
            front: 'Q1',
            back: 'A1',
            existing_notes: 'User notes.',
          },
        ],
        product_source: 'api',
        enhancements: { add_context: true },
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.enhanced_cards?.[0]?.notes).toBe('User notes.\n\n---\nNew AI context.');
    });
  });

  describe('partial failure handling', () => {
    it('returns 200 with partial results when some cards fail validation', async () => {
      const claudeOutput = makeClaudeEnhanceOutput([
        makeValidEnhancedCardOutput('card-1'),
        makeValidEnhancedCardOutput('card-2', {
          context_notes: 'A'.repeat(300), // Too long
        }),
      ]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeOutput));

      const app = await createTestApp();
      const res = await postEnhance(app, {
        cards: [
          { id: 'card-1', front: 'Q1', back: 'A1' },
          { id: 'card-2', front: 'Q2', back: 'A2' },
        ],
        product_source: 'api',
        enhancements: { add_context: true, add_tags: true },
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.enhanced_cards).toHaveLength(1);
      expect(json.failed_cards).toHaveLength(1);
      expect(json.failed_cards?.[0]?.id).toBe('card-2');
      expect(json.failed_cards?.[0]?.error).toContain('Validation failed');
    });

    it('includes Claude failed_cards in response', async () => {
      const claudeOutput = makeClaudeEnhanceOutput(
        [makeValidEnhancedCardOutput('card-1')],
        [{ id: 'card-2', error: 'Content is empty or whitespace-only' }],
      );
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeOutput));

      const app = await createTestApp();
      const res = await postEnhance(app, {
        cards: [
          { id: 'card-1', front: 'Q1', back: 'A1' },
          { id: 'card-2', front: 'Q2', back: 'A2' }, // Claude will report this as failed
        ],
        product_source: 'api',
        enhancements: { add_context: true },
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.enhanced_cards).toHaveLength(1);
      expect(json.failed_cards).toHaveLength(1);
      expect(json.failed_cards?.[0]?.error).toBe('Content is empty or whitespace-only');
    });
  });

  describe('request validation', () => {
    it('returns 400 for invalid JSON body', async () => {
      const app = await createTestApp();
      const req = new Request('http://localhost/cards/enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: 'not json',
      });
      const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());

      expect(res.status).toBe(400);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.code).toBe('VALIDATION_ERROR');
    });

    it('returns 400 for missing required fields', async () => {
      const app = await createTestApp();
      const res = await postEnhance(app, {
        cards: [],
        product_source: 'api',
        enhancements: { add_context: true },
      });

      expect(res.status).toBe(400);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.code).toBe('VALIDATION_ERROR');
    });

    it('returns 400 when no enhancements are requested', async () => {
      const app = await createTestApp();
      const res = await postEnhance(app, {
        cards: [{ id: 'card-1', front: 'Q', back: 'A' }],
        product_source: 'api',
        enhancements: {
          add_tts: false,
          add_images: false,
          add_context: false,
          add_tags: false,
          fix_formatting: false,
        },
      });

      expect(res.status).toBe(400);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.code).toBe('VALIDATION_ERROR');
      expect(json.error).toContain('No enhancements requested');
    });

    it('returns 400 when cards array exceeds 50', async () => {
      const app = await createTestApp();
      const manyCards = Array.from({ length: 51 }, (_, i) => ({
        id: `card-${i}`,
        front: 'Q',
        back: 'A',
      }));
      const res = await postEnhance(app, {
        cards: manyCards,
        product_source: 'api',
        enhancements: { add_context: true },
      });

      expect(res.status).toBe(400);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Phase 4 TTS and image behavior', () => {
    it('generates TTS and images when requested (no Claude enhancement)', async () => {
      // Mock TTS API response (returns ArrayBuffer)
      const mockTTSResponse = new ArrayBuffer(100);
      const mockImageResponse = {
        total: 1,
        total_pages: 1,
        results: [
          {
            id: 'photo-1',
            urls: {
              regular: 'https://images.unsplash.com/photo-1',
              thumb: 'https://images.unsplash.com/photo-1-thumb',
            },
            links: {
              html: 'https://unsplash.com/photos/photo-1',
              download_location: 'https://api.unsplash.com/photos/photo-1/download',
            },
            user: {
              name: 'Test Photographer',
              links: { html: 'https://unsplash.com/@test' },
            },
          },
        ],
      };

      // Mock R2 bucket - cache miss then put
      const mockR2 = TEST_ENV.TTS_CACHE as unknown as { get: ReturnType<typeof vi.fn>; put: ReturnType<typeof vi.fn> };
      mockR2.get.mockResolvedValue(null); // Cache miss
      mockR2.put.mockResolvedValue(undefined);

      // Set up fetch mocks for TTS API and Unsplash
      mockFetch
        .mockImplementation((url: string) => {
          if (url.includes('api.openai.com')) {
            return Promise.resolve({
              ok: true,
              status: 200,
              arrayBuffer: () => Promise.resolve(mockTTSResponse),
            });
          }
          if (url.includes('api.unsplash.com/search')) {
            return Promise.resolve({
              ok: true,
              status: 200,
              json: () => Promise.resolve(mockImageResponse),
              text: () => Promise.resolve(JSON.stringify(mockImageResponse)),
            });
          }
          if (url.includes('api.unsplash.com/photos')) {
            // Download trigger
            return Promise.resolve({ ok: true, status: 200 });
          }
          return Promise.reject(new Error(`Unexpected fetch: ${url}`));
        });

      const app = await createTestApp();
      const res = await postEnhance(app, {
        cards: [
          {
            id: 'card-1',
            front: 'Q1',
            back: 'A1',
            existing_tags: ['original'],
            existing_notes: 'Original notes.',
          },
        ],
        product_source: 'api',
        enhancements: {
          add_tts: true,
          add_images: true,
          add_context: false,
          add_tags: false,
          fix_formatting: false,
        },
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.enhanced_cards).toHaveLength(1);
      const enhancedCard = json.enhanced_cards?.[0];
      expect(enhancedCard?.front).toBe('Q1');
      expect(enhancedCard?.back).toBe('A1');
      expect(enhancedCard?.tags).toEqual(['original']);
      expect(enhancedCard?.notes).toBe('Original notes.');
      // Phase 4: TTS URLs are populated (per-section: front + answer, no back)
      expect(enhancedCard?.tts_front_url).toMatch(/^\/assets\/tts\/[a-f0-9]{64}$/);
      expect(enhancedCard?.tts_back_url).toBeNull();
      expect(enhancedCard?.tts_answer_url).toMatch(/^\/assets\/tts\/[a-f0-9]{64}$/);
      expect(enhancedCard?.tts_example_url).toBeNull();
      // Phase 4: Image URL is populated
      expect(enhancedCard?.image_url).toBe('https://images.unsplash.com/photo-1');
      expect(enhancedCard?.image_attribution).toBe('Photo by Test Photographer on Unsplash');
      // No Claude enhancement — image_search_query is set to the fallback query used
      expect(enhancedCard?.image_search_query).toBe('Q1');
      expect(json.usage?.cards_enhanced).toBe(1);
    });
  });

  describe('cloze card TTS behavior', () => {
    it('redacts cloze answers in front TTS instead of revealing them', async () => {
      const mockTTSResponse = new ArrayBuffer(100);
      const mockR2 = TEST_ENV.TTS_CACHE as unknown as { get: ReturnType<typeof vi.fn>; put: ReturnType<typeof vi.fn> };
      mockR2.get.mockResolvedValue(null);
      mockR2.put.mockResolvedValue(undefined);

      // Track TTS requests to verify text content
      const ttsTexts: string[] = [];
      mockFetch.mockImplementation((url: string, init?: RequestInit) => {
        if (url.includes('api.openai.com')) {
          // Capture the TTS input text
          if (init?.body) {
            const body = JSON.parse(init.body as string) as { input: string };
            ttsTexts.push(body.input);
          }
          return Promise.resolve({
            ok: true,
            status: 200,
            arrayBuffer: () => Promise.resolve(mockTTSResponse),
          });
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      });

      const app = await createTestApp();
      const res = await postEnhance(app, {
        cards: [
          {
            id: 'cloze-1',
            front: 'The {{c1::mitochondria}} is the powerhouse of the cell',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">mitochondria</div></div></div>',
            card_type: 'cloze',
            existing_tags: [],
            existing_notes: '',
          },
        ],
        product_source: 'anki_addon',
        enhancements: {
          add_tts: true,
          add_context: false,
          add_tags: false,
          fix_formatting: false,
        },
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.enhanced_cards).toHaveLength(1);

      // Verify that front TTS text does NOT contain the cloze answer
      const frontTtsText = ttsTexts.find((t) => t.includes('blank'));
      expect(frontTtsText).toBeDefined();
      expect(frontTtsText).not.toContain('mitochondria');
      expect(frontTtsText).toContain('blank');
    });

    it('generates normal front TTS for basic cards', async () => {
      const mockTTSResponse = new ArrayBuffer(100);
      const mockR2 = TEST_ENV.TTS_CACHE as unknown as { get: ReturnType<typeof vi.fn>; put: ReturnType<typeof vi.fn> };
      mockR2.get.mockResolvedValue(null);
      mockR2.put.mockResolvedValue(undefined);

      const ttsTexts: string[] = [];
      mockFetch.mockImplementation((url: string, init?: RequestInit) => {
        if (url.includes('api.openai.com')) {
          if (init?.body) {
            const body = JSON.parse(init.body as string) as { input: string };
            ttsTexts.push(body.input);
          }
          return Promise.resolve({
            ok: true,
            status: 200,
            arrayBuffer: () => Promise.resolve(mockTTSResponse),
          });
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      });

      const app = await createTestApp();
      const res = await postEnhance(app, {
        cards: [
          {
            id: 'basic-1',
            front: 'What is the powerhouse of the cell?',
            back: 'mitochondria',
            card_type: 'basic',
            existing_tags: [],
            existing_notes: '',
          },
        ],
        product_source: 'anki_addon',
        enhancements: {
          add_tts: true,
          add_context: false,
          add_tags: false,
          fix_formatting: false,
        },
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.enhanced_cards).toHaveLength(1);

      // Verify that front TTS reads the full question (no "blank")
      const frontTtsText = ttsTexts.find((t) => t.includes('powerhouse'));
      expect(frontTtsText).toBeDefined();
      expect(frontTtsText).not.toContain('blank');
    });

    it('defaults to basic when card_type is omitted (backward compatible)', async () => {
      const mockTTSResponse = new ArrayBuffer(100);
      const mockR2 = TEST_ENV.TTS_CACHE as unknown as { get: ReturnType<typeof vi.fn>; put: ReturnType<typeof vi.fn> };
      mockR2.get.mockResolvedValue(null);
      mockR2.put.mockResolvedValue(undefined);

      const ttsTexts: string[] = [];
      mockFetch.mockImplementation((url: string, init?: RequestInit) => {
        if (url.includes('api.openai.com')) {
          if (init?.body) {
            const body = JSON.parse(init.body as string) as { input: string };
            ttsTexts.push(body.input);
          }
          return Promise.resolve({
            ok: true,
            status: 200,
            arrayBuffer: () => Promise.resolve(mockTTSResponse),
          });
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      });

      const app = await createTestApp();
      const res = await postEnhance(app, {
        cards: [
          {
            id: 'no-type-1',
            front: 'What is photosynthesis?',
            back: 'The process by which plants convert sunlight',
            // card_type omitted — should default to 'basic'
            existing_tags: [],
            existing_notes: '',
          },
        ],
        product_source: 'anki_addon',
        enhancements: {
          add_tts: true,
          add_context: false,
          add_tags: false,
          fix_formatting: false,
        },
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.enhanced_cards).toHaveLength(1);
      // Should generate front TTS normally (not redacted)
      expect(ttsTexts.some((t) => t.includes('photosynthesis'))).toBe(true);
    });
  });

  describe('Claude API error handling', () => {
    it('returns 504 on Claude timeout', async () => {
      mockFetch.mockImplementation(() => {
        const err = new DOMException('The operation was aborted', 'AbortError');
        return Promise.reject(err);
      });

      const app = await createTestApp();
      const res = await postEnhance(app, {
        cards: [{ id: 'card-1', front: 'Q', back: 'A' }],
        product_source: 'api',
        enhancements: { add_context: true },
      });

      expect(res.status).toBe(504);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.code).toBe('INTERNAL_ERROR');
      expect(json.error).toContain('timed out');
    });

    it('returns 502 on Claude unavailable (5xx)', async () => {
      mockFetch
        .mockResolvedValueOnce(makeClaudeErrorResponse(500))
        .mockResolvedValueOnce(makeClaudeErrorResponse(503));

      const app = await createTestApp();
      const res = await postEnhance(app, {
        cards: [{ id: 'card-1', front: 'Q', back: 'A' }],
        product_source: 'api',
        enhancements: { add_context: true },
      });

      expect(res.status).toBe(502);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.code).toBe('INTERNAL_ERROR');
    });

    it('returns 500 when Claude returns unparseable JSON', async () => {
      mockFetch.mockResolvedValue(makeClaudeApiResponse('not valid json'));

      const app = await createTestApp();
      const res = await postEnhance(app, {
        cards: [{ id: 'card-1', front: 'Q', back: 'A' }],
        product_source: 'api',
        enhancements: { add_context: true },
      });

      expect(res.status).toBe(500);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.code).toBe('INTERNAL_ERROR');
    });

    it('returns 500 when Claude output fails Zod validation', async () => {
      const badOutput = JSON.stringify({ enhanced_cards: [{ wrong: 'shape' }] });
      mockFetch.mockResolvedValue(makeClaudeApiResponse(badOutput));

      const app = await createTestApp();
      const res = await postEnhance(app, {
        cards: [{ id: 'card-1', front: 'Q', back: 'A' }],
        product_source: 'api',
        enhancements: { add_context: true },
      });

      expect(res.status).toBe(500);
      const json = (await res.json()) as EnhanceResponseBody;
      expect(json.code).toBe('INTERNAL_ERROR');
    });
  });
});
