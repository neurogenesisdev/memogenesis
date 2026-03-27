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
  vi.spyOn(console, 'warn').mockImplementation(() => {});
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

/** Default mock user data — free tier, no Stripe subscription */
const DEFAULT_MOCK_USER = {
  subscription_tier: 'free',
  subscription_status: 'active',
  subscription_period_start: null,
  subscription_period_end: null,
  cards_limit_monthly: 50,
  overage_rate_cents: 0,
};

function setupDefaultMocks() {
  // RPC mock: atomic usage check + reserve (returns allowed by default)
  mockSupabase.rpc.mockResolvedValue({
    data: {
      allowed: true,
      is_overage: false,
      cards_remaining: 45,
      reservation_id: 'mock-reservation-id',
    },
    error: null,
  });

  // Usage check: user with no prior usage
  mockSupabase.from.mockImplementation((table: string) => {
    if (table === 'users') {
      return {
        select: () => ({
          eq: () => ({
            single: () =>
              Promise.resolve({ data: DEFAULT_MOCK_USER, error: null }),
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
        update: () => ({
          eq: () => Promise.resolve({ error: null }),
        }),
        delete: () => ({
          eq: () => Promise.resolve({ error: null }),
        }),
      };
    }
    if (table === 'cards') {
      return {
        insert: () => Promise.resolve({ error: null }),
        select: () => ({
          eq: () => ({
            eq: () => ({
              order: () => ({
                limit: () => Promise.resolve({ data: [], error: null }),
              }),
            }),
          }),
        }),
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
      target_language: 'ja',
      proficiency_level: 'N5',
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
  return app.fetch(req, { ...TEST_ENV, ...envOverrides }, createMockExecutionContext());
}

interface GenerateResponseBody {
  request_id?: string;
  cards?: unknown[];
  rejected?: unknown[];
  unsuitable_content?: unknown[];
  dedup_context?: { fronts_in_prompt?: number; source?: string };
  usage?: {
    cards_generated?: number;
    cards_rejected?: number;
    cards_remaining?: number | null;
    tokens_used?: number;
  };
  warnings?: string[];
  error?: string;
  code?: string;
  details?: { cards_remaining?: number; reason?: string };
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
      const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());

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
        content: 'Test content for unsupported domain',
        content_type: 'text',
        domain: 'stem', // Invalid domain - only lang, general, med are supported
        product_source: 'api',
      });

      expect(res.status).toBe(400);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('usage enforcement', () => {
    it('returns 402 when free tier exceeded and enforcement enabled', async () => {
      // Override: RPC returns denied (limit reached)
      mockSupabase.rpc.mockResolvedValue({
        data: {
          allowed: false,
          reason: 'limit_reached',
          cards_remaining: 0,
        },
        error: null,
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
      expect(json.details?.reason).toBe('limit_reached');
      expect(json.details?.cards_remaining).toBe(0);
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

    it('returns 503 when usage lookup fails while free tier is enabled', async () => {
      // Override: RPC call fails
      mockSupabase.rpc.mockResolvedValue({
        data: null,
        error: { message: 'function does not exist' },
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

      expect(res.status).toBe(503);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.code).toBe('INTERNAL_ERROR');
      expect(json.error).toContain('Usage service temporarily unavailable');
    });

    it('returns cards with cards_remaining null when post-generation usage read fails', async () => {
      const claudeContent = makeClaudeOutput([makeValidCardOutput()]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      // RPC succeeds (pre-generation reservation)
      mockSupabase.rpc.mockResolvedValue({
        data: {
          allowed: true,
          is_overage: false,
          cards_remaining: 45,
          reservation_id: 'mock-reservation-id',
        },
        error: null,
      });

      // Post-generation getUserUsageStatus fails (users query fails)
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'users') {
          return {
            select: () => ({
              eq: () => ({
                single: () =>
                  Promise.resolve({ data: null, error: { message: 'transient DB failure' } }),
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
            update: () => ({
              eq: () => Promise.resolve({ error: null }),
            }),
            delete: () => ({
              eq: () => Promise.resolve({ error: null }),
            }),
          };
        }
        if (table === 'cards') {
          return {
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

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(1);
      expect(json.usage?.cards_remaining).toBeNull();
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

  describe('GENERAL domain — successful generation', () => {
    function makeValidGeneralCardOutput() {
      return {
        front: 'What is photosynthesis?',
        back: 'The process by which plants convert sunlight, water, and carbon dioxide into glucose and oxygen',
        card_type: 'basic',
        tags: ['category::biology', 'difficulty::basic', 'type::definition'],
        notes: 'Key equation: 6CO₂ + 6H₂O + light → C₆H₁₂O₆ + 6O₂',
        source_quote: 'Photosynthesis is the process by which plants convert sunlight, water, and carbon dioxide into glucose and oxygen.',
        confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
        general_metadata: {
          category: 'biology',
          difficulty_level: 'basic',
        },
      };
    }

    it('generates GENERAL domain cards successfully', async () => {
      const cardOutput = makeValidGeneralCardOutput();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Photosynthesis is the process by which plants convert sunlight, water, and carbon dioxide into glucose and oxygen.',
        content_type: 'text',
        domain: 'general',
        product_source: 'browser_extension',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.request_id).toBeDefined();
      expect(json.cards).toHaveLength(1);
      expect(json.usage?.cards_generated).toBe(1);
    });

    it('rejects GENERAL cards with low confidence scores', async () => {
      const validCard = makeValidGeneralCardOutput();
      const invalidCard = {
        ...makeValidGeneralCardOutput(),
        front: 'What is this concept?',
        confidence_scores: { atomicity: 0.5, self_contained: 0.6 },
      };
      const claudeContent = makeClaudeOutput([validCard, invalidCard]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Test content',
        content_type: 'text',
        domain: 'general',
        product_source: 'api',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(1);
      expect(json.rejected).toHaveLength(1);
    });
  });

  describe('FIN domain — successful generation', () => {
    function makeValidFinCardOutput() {
      return {
        front: 'What is the current ratio formula?',
        back: 'Current Ratio = Current Assets / Current Liabilities',
        card_type: 'basic',
        tags: ['field::accounting', 'subtype::ratio', 'difficulty::foundational'],
        notes: 'A liquidity ratio measuring ability to pay short-term obligations.',
        source_quote: 'Current ratio is calculated by dividing current assets by current liabilities.',
        confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
        fin_metadata: {
          card_subtype: 'ratio_card',
          field: 'accounting',
          difficulty_level: 'foundational',
        },
      };
    }

    it('generates FIN domain cards successfully', async () => {
      const cardOutput = makeValidFinCardOutput();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Current ratio is calculated by dividing current assets by current liabilities.',
        content_type: 'text',
        domain: 'fin',
        product_source: 'anki_addon',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.request_id).toBeDefined();
      expect(json.cards).toHaveLength(1);
      expect(json.usage?.cards_generated).toBe(1);
    });

    it('rejects FIN cards with low confidence scores', async () => {
      const validCard = makeValidFinCardOutput();
      const invalidCard = {
        ...makeValidFinCardOutput(),
        front: 'Explain finance',
        confidence_scores: { atomicity: 0.5, self_contained: 0.6 },
      };
      const claudeContent = makeClaudeOutput([validCard, invalidCard]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Test finance content',
        content_type: 'text',
        domain: 'fin',
        product_source: 'api',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(1);
      expect(json.rejected).toHaveLength(1);
    });

    it('handles FIN cards with all optional metadata fields', async () => {
      const cardOutput = {
        ...makeValidFinCardOutput(),
        fin_metadata: {
          card_subtype: 'formula_card' as const,
          field: 'corporate_finance' as const,
          difficulty_level: 'advanced' as const,
          standard: 'gaap' as const,
          certification_focus: 'cfa_level1' as const,
          formula_latex: 'CR = \\frac{CA}{CL}',
          variables: { CA: 'Current Assets', CL: 'Current Liabilities' },
          gaap_ifrs_difference: false,
          exam_weight: 'high' as const,
          image_recommended: false,
          image_search_query: 'financial ratio chart balance sheet',
        },
      };
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Test finance content',
        content_type: 'text',
        domain: 'fin',
        product_source: 'api',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(1);
    });
  });

  describe('MEM domain — successful generation', () => {
    function makeValidMemCardOutput() {
      return {
        front: 'What is the Method of Loci technique?',
        back: 'A memory technique that associates items with specific locations along a familiar route',
        card_type: 'basic',
        tags: ['technique::method-of-loci', 'difficulty::beginner', 'subtype::technique-definition'],
        notes: 'Also known as the Memory Palace technique.',
        source_quote: 'The Method of Loci involves placing items to remember at locations along a familiar route.',
        confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
        mem_metadata: {
          card_subtype: 'technique_definition',
          technique: 'method_of_loci',
          difficulty_level: 'beginner',
          requires_personal_imagery: false,
        },
      };
    }

    it('generates MEM domain cards successfully', async () => {
      const cardOutput = makeValidMemCardOutput();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'The Method of Loci involves placing items to remember at locations along a familiar route.',
        content_type: 'text',
        domain: 'mem',
        product_source: 'anki_addon',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.request_id).toBeDefined();
      expect(json.cards).toHaveLength(1);
      expect(json.usage?.cards_generated).toBe(1);
    });

    it('rejects MEM cards with low confidence scores', async () => {
      const validCard = makeValidMemCardOutput();
      const invalidCard = {
        ...makeValidMemCardOutput(),
        front: 'Explain memory techniques',
        confidence_scores: { atomicity: 0.5, self_contained: 0.6 },
      };
      const claudeContent = makeClaudeOutput([validCard, invalidCard]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Test memory content',
        content_type: 'text',
        domain: 'mem',
        product_source: 'api',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(1);
      expect(json.rejected).toHaveLength(1);
    });

    it('handles MEM cards with all optional metadata fields', async () => {
      const cardOutput = {
        ...makeValidMemCardOutput(),
        mem_metadata: {
          card_subtype: 'encoding_card' as const,
          technique: 'pao_system' as const,
          difficulty_level: 'competition' as const,
          application_domain: 'numbers' as const,
          requires_personal_imagery: true,
          prerequisite_techniques: ['major_system'],
          competition_relevant: true,
          related_techniques: ['dominic_system'],
          image_recommended: true,
          image_search_query: 'memory palace technique visualization',
        },
      };
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Test memory content',
        content_type: 'text',
        domain: 'mem',
        product_source: 'api',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(1);
    });
  });

  describe('MED domain — successful generation', () => {
    function makeValidMedCardOutput() {
      return {
        front: 'What is the mechanism of action of metformin?',
        back: 'Decreases hepatic gluconeogenesis and increases insulin sensitivity',
        card_type: 'basic',
        tags: ['subdomain::pharmacology', 'system::endocrine', 'type::mechanism'],
        notes: '',
        source_quote: 'It works by decreasing hepatic gluconeogenesis and increasing insulin sensitivity.',
        confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
        med_metadata: {
          sub_domain: 'pharmacology',
          card_subtype: 'mechanism_card',
          drug_class: 'Biguanide',
        },
      };
    }

    it('generates MED domain cards successfully', async () => {
      const cardOutput = makeValidMedCardOutput();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Metformin works by decreasing hepatic gluconeogenesis and increasing insulin sensitivity.',
        content_type: 'text',
        domain: 'med',
        product_source: 'api',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.request_id).toBeDefined();
      expect(json.cards).toHaveLength(1);
      expect(json.usage?.cards_generated).toBe(1);
    });

    it('rejects MED cards with low confidence scores', async () => {
      const validCard = makeValidMedCardOutput();
      const invalidCard = {
        ...makeValidMedCardOutput(),
        confidence_scores: { atomicity: 0.5, self_contained: 1.0 },
      };
      const claudeContent = makeClaudeOutput([validCard, invalidCard]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Test medical content',
        content_type: 'text',
        domain: 'med',
        product_source: 'api',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(1);
      expect(json.rejected).toHaveLength(1);
    });

    it('includes warnings in response for MED domain', async () => {
      const cardWithWarning = {
        ...makeValidMedCardOutput(),
        med_metadata: {
          sub_domain: 'pharmacology',
          card_subtype: 'drug_card',
          // drug_class intentionally omitted to trigger warning
        },
      };
      const claudeContent = makeClaudeOutput([cardWithWarning]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Test medical content',
        content_type: 'text',
        domain: 'med',
        product_source: 'api',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(1);
      expect(json.warnings).toBeDefined();
      expect(json.warnings?.some((w) => w.includes('drug_class'))).toBe(true);
    });
  });

  describe('user_guidance field', () => {
    it('accepts request with user_guidance and passes it to Claude', async () => {
      const cardOutput = makeValidCardOutput();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: '食べる (たべる) - to eat\nExample: 毎朝パンを食べます。',
        content_type: 'text',
        domain: 'lang',
        product_source: 'web_app',
        user_guidance: 'Focus on verb conjugations',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(1);

      // Verify the user guidance was appended to the Claude request
      const fetchCall = mockFetch.mock.calls[0]!;
      const requestBody = JSON.parse(fetchCall[1].body as string) as { messages: { role: string; content: string }[] };
      const userMsg = requestBody.messages.find((m) => m.role === 'user');
      expect(userMsg?.content).toContain('User guidance: Focus on verb conjugations');
    });

    it('works without user_guidance (backward compatible)', async () => {
      const cardOutput = makeValidCardOutput();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: '食べる (たべる) - to eat',
        content_type: 'text',
        domain: 'lang',
        product_source: 'web_app',
      });

      expect(res.status).toBe(200);

      // Verify no "User guidance" text in Claude request
      const fetchCall = mockFetch.mock.calls[0]!;
      const requestBody = JSON.parse(fetchCall[1].body as string) as { messages: { role: string; content: string }[] };
      const userMsg = requestBody.messages.find((m) => m.role === 'user');
      expect(userMsg?.content).not.toContain('User guidance:');
    });
  });

  describe('target_language override for default lang hook', () => {
    it('generates cards with target_language override for default lang hook', async () => {
      const app = await createTestApp();
      const cardOutput = {
        ...makeValidCardOutput(),
        lang_metadata: {
          ...makeValidCardOutput().lang_metadata,
          target_language: 'fr',
          proficiency_level: 'B1',
          jlpt_level: null,
        },
      };
      mockFetch.mockResolvedValueOnce(makeClaudeApiResponse(makeClaudeOutput([cardOutput])));

      const res = await postGenerate(app, {
        content: 'French vocabulary for beginners including bonjour and merci',
        content_type: 'text',
        domain: 'lang',
        hook_key: 'default',
        target_language: 'fr',
        product_source: 'web_app',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(1);
    });
  });

  describe('non-LANG hook_key handling', () => {
    function makeValidMedCardForHookTest() {
      return {
        front: 'What is the mechanism of action of metformin?',
        back: 'Decreases hepatic gluconeogenesis and increases insulin sensitivity',
        card_type: 'basic',
        tags: ['subdomain::pharmacology', 'system::endocrine'],
        notes: '',
        source_quote: 'Metformin decreases hepatic gluconeogenesis.',
        confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
        med_metadata: {
          sub_domain: 'pharmacology',
          card_subtype: 'mechanism_card',
          drug_class: 'Biguanide',
        },
      };
    }

    it('returns 400 for unknown hook_key on non-LANG domain', async () => {
      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Test medical content',
        content_type: 'text',
        domain: 'med',
        product_source: 'api',
        hook_key: 'nosuchkey',
      });

      expect(res.status).toBe(400);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.code).toBe('VALIDATION_ERROR');
      expect(json.error).toContain('nosuchkey');
      expect(json.error).toContain('med');
    });

    it('returns 200 when hook_key is omitted (backward compatibility)', async () => {
      const cardOutput = makeValidMedCardForHookTest();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Metformin decreases hepatic gluconeogenesis.',
        content_type: 'text',
        domain: 'med',
        product_source: 'api',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(1);
    });

    it('returns 200 when hook_key matches domain name (parent-key passthrough)', async () => {
      const cardOutput = makeValidMedCardForHookTest();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Metformin decreases hepatic gluconeogenesis.',
        content_type: 'text',
        domain: 'med',
        product_source: 'api',
        hook_key: 'med',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(1);
    });
  });

  // ---------------------------------------------------------------------------
  // Domain coverage — parametric test for all 10 domains
  // ---------------------------------------------------------------------------

  describe('all domains — registry dispatch and card generation', () => {
    /** Minimal valid card outputs per domain, just enough to pass validation. */
    const DOMAIN_CARDS: Record<string, { card: unknown; hookKey?: string }> = {
      lang: {
        card: makeValidCardOutput(), // already defined above
      },
      general: {
        card: {
          front: '<div class="fc-front">What is photosynthesis?</div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The process by which plants convert light energy to chemical energy</div></div></div>',
          card_type: 'basic',
          tags: ['category::biology', 'difficulty::basic'],
          notes: '',
          source_quote: 'Photosynthesis is the process by which plants convert sunlight',
          confidence_scores: { atomicity: 0.9, self_contained: 0.9 },
          general_metadata: {
            category: 'Biology',
            difficulty_level: 'basic',
          },
        },
      },
      med: {
        card: {
          front: '<div class="fc-front">What is the mechanism of action of metformin?</div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Decreases hepatic gluconeogenesis and increases insulin sensitivity</div></div></div>',
          card_type: 'basic',
          tags: ['sub_domain::pharmacology'],
          notes: '',
          source_quote: 'Metformin decreases hepatic gluconeogenesis via AMP-kinase',
          confidence_scores: { atomicity: 0.9, self_contained: 0.9 },
          med_metadata: {
            sub_domain: 'pharmacology',
            card_subtype: 'drug_card',
            drug_class: 'biguanide',
          },
        },
        hookKey: 'med',
      },
      'stem-m': {
        card: {
          front: '<div class="fc-front">What is the quadratic formula?</div>',
          back: '<div class="fc-back"><div class="fc-section fc-formula"><div class="fc-heading">Formula</div><div class="fc-content">$$x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}$$</div></div></div>',
          card_type: 'basic',
          tags: ['field::algebra'],
          notes: '',
          source_quote: 'The quadratic formula solves ax^2 + bx + c = 0',
          confidence_scores: { atomicity: 0.9, self_contained: 0.9 },
          stem_m_metadata: {
            card_subtype: 'formula_card',
            field: 'algebra',
            difficulty_level: 'precalculus',
            formula_latex: 'x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}',
            variables: { a: 'leading coefficient', b: 'linear coefficient', c: 'constant' },
          },
        },
        hookKey: 'stem-m',
      },
      'stem-cs': {
        card: {
          front: '<div class="fc-front">What does this Python code output?<div class="fc-code"><pre>print([1,2,3][::-1])</pre></div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Output</div><div class="fc-content">[3, 2, 1]</div></div></div>',
          card_type: 'basic',
          tags: ['field::programming', 'language::python'],
          notes: '',
          source_quote: 'Python slice notation supports step argument for reversing',
          confidence_scores: { atomicity: 0.9, self_contained: 0.9 },
          stem_cs_metadata: {
            card_subtype: 'output_prediction',
            field: 'programming',
            language: 'python',
            difficulty_level: 'beginner',
            runnable: true,
            expected_output: '[3, 2, 1]',
          },
        },
        hookKey: 'stem-cs',
      },
      fin: {
        card: {
          front: '<div class="fc-front">What is the formula for Return on Equity (ROE)?</div>',
          back: '<div class="fc-back"><div class="fc-section fc-formula"><div class="fc-heading">Formula</div><div class="fc-content">$$ROE = \\frac{\\text{Net Income}}{\\text{Shareholders Equity}}$$</div></div></div>',
          card_type: 'basic',
          tags: ['field::corporate_finance'],
          notes: '',
          source_quote: 'Return on Equity measures profitability relative to shareholder investment',
          confidence_scores: { atomicity: 0.9, self_contained: 0.9 },
          fin_metadata: {
            card_subtype: 'formula_card',
            field: 'corporate_finance',
            difficulty_level: 'foundational',
            formula_latex: 'ROE = \\frac{\\text{Net Income}}{\\text{Shareholders Equity}}',
            variables: { 'Net Income': 'profit after tax', 'Shareholders Equity': 'total equity' },
          },
        },
        hookKey: 'fin',
      },
      law: {
        card: {
          front: '<div class="fc-front">What are the elements of negligence?</div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Elements</div><div class="fc-content">Duty, Breach, Causation, Damages</div></div></div>',
          card_type: 'basic',
          tags: ['field::torts'],
          notes: '',
          source_quote: 'Negligence requires proving duty, breach, causation, and damages',
          confidence_scores: { atomicity: 0.9, self_contained: 0.9 },
          law_metadata: {
            card_subtype: 'rule_elements',
            field: 'torts',
            difficulty_level: '1L',
            jurisdiction: 'federal',
            elements: ['Duty', 'Breach', 'Causation', 'Damages'],
          },
        },
        hookKey: 'law',
      },
      arts: {
        card: {
          front: '<div class="fc-front">Identify the art movement: emphasis on light, color, and everyday subjects painted en plein air</div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Impressionism (1860s–1880s)</div></div></div>',
          card_type: 'basic',
          tags: ['field::art_history'],
          notes: '',
          source_quote: 'Impressionism emphasized light and color in outdoor scenes',
          confidence_scores: { atomicity: 0.9, self_contained: 0.9 },
          arts_metadata: {
            card_subtype: 'movement_card',
            field: 'art_history',
            difficulty_level: 'survey',
            movement: 'impressionism',
          },
        },
        hookKey: 'arts',
      },
      skill: {
        card: {
          front: '<div class="fc-front">In chess, what is the best response to 1.e4 for aggressive play?</div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">1...e5 (Open Game) or 1...c5 (Sicilian Defense)</div></div></div>',
          card_type: 'basic',
          tags: ['category::board_games'],
          notes: '',
          source_quote: 'The Sicilian Defense (1...c5) is the most popular response to 1.e4',
          confidence_scores: { atomicity: 0.9, self_contained: 0.9 },
          skill_metadata: {
            card_subtype: 'situation_response',
            category: 'board_games',
            specific_skill: 'Opening Theory',
            difficulty_level: 'beginner',
          },
        },
        hookKey: 'skill',
      },
      mem: {
        card: {
          front: '<div class="fc-front">What is the Method of Loci?</div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">A mnemonic technique that uses spatial memory of familiar places to encode information</div></div></div>',
          card_type: 'basic',
          tags: ['technique::method_of_loci'],
          notes: '',
          source_quote: 'The Method of Loci dates back to ancient Greek orators',
          confidence_scores: { atomicity: 0.9, self_contained: 0.9 },
          mem_metadata: {
            card_subtype: 'technique_definition',
            technique: 'method_of_loci',
            difficulty_level: 'beginner',
            requires_personal_imagery: false,
          },
        },
        hookKey: 'mem',
      },
    };

    const domains = Object.keys(DOMAIN_CARDS);

    it.each(domains)('%s — route accepts domain and returns valid card (regression guard)', async (domain) => {
      const { card, hookKey } = DOMAIN_CARDS[domain]!;
      const claudeContent = makeClaudeOutput([card]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const body: Record<string, unknown> = {
        content: 'Test content for domain dispatch verification.',
        content_type: 'text',
        domain,
        product_source: 'web_app',
      };
      if (hookKey) {
        body['hook_key'] = hookKey;
      }

      const res = await postGenerate(app, body);

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.request_id).toBeDefined();
      expect(json.cards).toHaveLength(1);
      expect(json.usage?.cards_generated).toBe(1);
      expect(json.usage?.tokens_used).toBeGreaterThan(0);
    });
  });

  describe('directive mode (content_type: prompt)', () => {
    function makeValidDirectiveGeneralCard() {
      return {
        front: '<div class="fc-front"><div class="fc-word">What is the Battle of Stalingrad known for?</div></div>',
        back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">A major turning point on the Eastern Front in WWII (1942-1943)</div></div></div>',
        card_type: 'basic',
        tags: ['category::history', 'difficulty::intermediate', 'type::fact', 'topic::world-war-2'],
        notes: 'One of the bloodiest battles in history.',
        source_quote: 'The model might emit something here despite instructions',
        confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
        general_metadata: {
          category: 'history',
          difficulty_level: 'intermediate',
        },
      };
    }

    it('returns 200 with well-formed cards for a valid directive', async () => {
      const cardOutput = makeValidDirectiveGeneralCard();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'WWII key battles and turning points',
        content_type: 'prompt',
        domain: 'general',
        product_source: 'web_app',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.request_id).toBeDefined();
      expect(json.cards).toHaveLength(1);
      expect(json.usage?.cards_generated).toBe(1);
      expect(json.usage?.tokens_used).toBeGreaterThan(0);
    });

    it('normalizes source_quote to empty string on all returned cards', async () => {
      // Claude output has non-empty source_quote — server must normalize to ""
      const cardOutput = makeValidDirectiveGeneralCard();
      expect(cardOutput.source_quote).not.toBe(''); // Precondition: mock has non-empty quote
      const claudeContent = makeClaudeOutput([cardOutput, { ...cardOutput, front: 'Another card' }]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'WWII key battles and turning points',
        content_type: 'prompt',
        domain: 'general',
        product_source: 'web_app',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(2);
      for (const card of json.cards as Array<{ source_quote: string }>) {
        expect(card.source_quote).toBe('');
      }
    });

    it('does not append user_guidance to Claude request in directive mode', async () => {
      const cardOutput = makeValidDirectiveGeneralCard();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      await postGenerate(app, {
        content: 'WWII key battles and turning points',
        content_type: 'prompt',
        domain: 'general',
        product_source: 'web_app',
        user_guidance: 'This guidance should be ignored in directive mode',
      });

      // Inspect the fetch call to Claude — the user message is in messages[0].content
      expect(mockFetch).toHaveBeenCalled();
      const claudeCall = mockFetch.mock.calls[0]!;
      const requestBody = JSON.parse(claudeCall[1].body as string);
      const userMessage = requestBody.messages[0].content;
      expect(userMessage).not.toContain('User guidance:');
      expect(userMessage).not.toContain('This guidance should be ignored');
      // Should contain directive framing instead
      expect(userMessage).toContain('Directive:');
    });

    it('returns 400 for directive content shorter than 10 chars', async () => {
      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'short',
        content_type: 'prompt',
        domain: 'general',
        product_source: 'web_app',
      });

      expect(res.status).toBe(400);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.code).toBe('VALIDATION_ERROR');
    });

    it('lang domain directive preserves target language and normalizes source_quote', async () => {
      const langCard = {
        front: '<div class="fc-front"><div class="fc-word">道</div><div class="fc-reading">みち</div></div>',
        back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">road, street, way</div></div></div>',
        card_type: 'basic',
        tags: ['jlpt::n5', 'pos::noun', 'direction::recognition'],
        notes: 'Common word for road/street.',
        source_quote: 'Should be normalized away',
        confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
        lang_metadata: {
          reading: 'みち',
          example_sentence: '道を渡ってください。',
          example_translation: 'Please cross the road.',
          register: 'neutral',
          target_language: 'ja',
          proficiency_level: 'N5',
          jlpt_level: 'N5',
          word_type: 'vocab',
        },
      };
      const claudeContent = makeClaudeOutput([langCard]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Japanese directions and navigation vocabulary',
        content_type: 'prompt',
        domain: 'lang',
        hook_key: 'ja',
        product_source: 'web_app',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(1);

      // source_quote normalized to ""
      const card = (json.cards as Array<{ source_quote: string }>)[0]!;
      expect(card.source_quote).toBe('');

      // Verify Claude request preserves target language info
      expect(mockFetch).toHaveBeenCalled();
      const claudeCall = mockFetch.mock.calls[0]!;
      const requestBody = JSON.parse(claudeCall[1].body as string);
      const userMessage = requestBody.messages[0].content;
      expect(userMessage).toContain('Directive:');
      expect(userMessage).toContain('(ja)');
      expect(userMessage).toContain('Target language:');
    });

    it('directive mode produces valid cards when Claude emits empty source_quote', async () => {
      // Regression: previously, the validator rejected all directive cards because
      // source_quote: "" is < 10 chars. The fix makes validators directive-aware.
      const cardOutput = {
        front: '<div class="fc-front"><div class="fc-word">What was the turning point of WWII?</div></div>',
        back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The Battle of Stalingrad (1942-1943)</div></div></div>',
        card_type: 'basic',
        tags: ['category::history', 'difficulty::intermediate', 'type::fact'],
        notes: '',
        source_quote: '',
        confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
        general_metadata: {
          category: 'history',
          difficulty_level: 'intermediate',
        },
      };
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'WWII key battles and turning points',
        content_type: 'prompt',
        domain: 'general',
        product_source: 'web_app',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(1);
      expect(json.cards![0]).toBeDefined();
      expect((json.cards as Array<{ source_quote: string }>)[0]!.source_quote).toBe('');
      expect(json.rejected).toBeUndefined(); // No rejected cards
    });

    it('does NOT normalize source_quote for content_type text (regression guard)', async () => {
      const cardOutput = {
        front: 'What is photosynthesis?',
        back: 'Process converting sunlight to glucose',
        card_type: 'basic',
        tags: ['category::biology'],
        notes: '',
        source_quote: 'Photosynthesis is the process...',
        confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
        general_metadata: {
          category: 'biology',
          difficulty_level: 'basic',
        },
      };
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: 'Photosynthesis is the process by which plants convert sunlight.',
        content_type: 'text',
        domain: 'general',
        product_source: 'web_app',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.cards).toHaveLength(1);
      const card = (json.cards as Array<{ source_quote: string }>)[0]!;
      expect(card.source_quote).toBe('Photosynthesis is the process...');
    });
  });

  describe('dedup context', () => {
    it('returns dedup_context with fronts_in_prompt in response', async () => {
      const cardOutput = makeValidCardOutput();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: '食べる (たべる) - to eat',
        content_type: 'text',
        domain: 'lang',
        product_source: 'web_app',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.dedup_context).toBeDefined();
      expect(json.dedup_context!.fronts_in_prompt).toBe(0);
      expect(json.dedup_context!.source).toBe('none');
    });

    it('includes client-provided existing_card_fronts in dedup context', async () => {
      const cardOutput = makeValidCardOutput();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: '食べる (たべる) - to eat',
        content_type: 'text',
        domain: 'lang',
        product_source: 'anki_addon',
        existing_card_fronts: ['飲む', '走る', '食べる'],
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.dedup_context).toBeDefined();
      expect(json.dedup_context!.fronts_in_prompt).toBe(3);
      expect(json.dedup_context!.source).toBe('none');
    });

    it('merges server-side Supabase cards with client-provided fronts', async () => {
      // Override cards mock to return existing cards from DB
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'cards') {
          return {
            insert: () => Promise.resolve({ error: null }),
            select: () => ({
              eq: () => ({
                eq: () => ({
                  order: () => ({
                    limit: () => Promise.resolve({
                      data: [
                        { front: 'What is mitosis?' },
                        { front: 'Define osmosis' },
                      ],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'users') {
          return {
            select: () => ({
              eq: () => ({
                single: () =>
                  Promise.resolve({ data: DEFAULT_MOCK_USER, error: null }),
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
            update: () => ({
              eq: () => Promise.resolve({ error: null }),
            }),
            delete: () => ({
              eq: () => Promise.resolve({ error: null }),
            }),
          };
        }
        return { select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }) };
      });

      const cardOutput = makeValidCardOutput();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: '食べる (たべる) - to eat',
        content_type: 'text',
        domain: 'lang',
        product_source: 'anki_addon',
        existing_card_fronts: ['New card front'],
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.dedup_context).toBeDefined();
      // 2 from Supabase + 1 from client = 3
      expect(json.dedup_context!.fronts_in_prompt).toBe(3);
      expect(json.dedup_context!.source).toBe('supabase');
    });

    // --- Vectorize (SP3) tests ---

    const MOCK_EMBEDDING = new Array(1024).fill(0.1);

    function createVectorizeEnv(overrides?: {
      aiRun?: ReturnType<typeof vi.fn>;
      vectorizeQuery?: ReturnType<typeof vi.fn>;
    }) {
      const mockAI = {
        run: overrides?.aiRun ?? vi.fn().mockResolvedValue({ data: [MOCK_EMBEDDING] }),
      };
      const mockVectorize = {
        query: overrides?.vectorizeQuery ?? vi.fn().mockResolvedValue({
          matches: [
            { id: 'test-user-id:c1', score: 0.8, metadata: { card_id: 'c1', front_preview: 'What is X?' } },
            { id: 'test-user-id:c2', score: 0.6, metadata: { card_id: 'c2', front_preview: 'Define Y' } },
          ],
        }),
      };
      return {
        envOverrides: { AI: mockAI, CARD_FRONTS_INDEX: mockVectorize } as unknown as Partial<Env>,
        mockAI,
        mockVectorize,
      };
    }

    it('uses Vectorize path when bindings are available', async () => {
      const { envOverrides } = createVectorizeEnv();

      const cardOutput = makeValidCardOutput();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: '食べる (たべる) - to eat',
        content_type: 'text',
        domain: 'lang',
        product_source: 'web_app',
      }, envOverrides);

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.dedup_context!.source).toBe('vectorize');
      expect(json.dedup_context!.fronts_in_prompt).toBeGreaterThanOrEqual(2);
    });

    it('falls back to Supabase when Vectorize bindings are missing', async () => {
      // Default TEST_ENV has no AI or CARD_FRONTS_INDEX
      const cardOutput = makeValidCardOutput();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: '食べる (たべる) - to eat',
        content_type: 'text',
        domain: 'lang',
        product_source: 'web_app',
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      // No Vectorize, default Supabase returns empty → source is 'none'
      expect(json.dedup_context!.source).toBe('none');
    });

    it('falls back to Supabase for PDF content even with Vectorize bindings', async () => {
      const { envOverrides, mockAI } = createVectorizeEnv();

      // PDF content must be valid base64
      const pdfBase64 = btoa('x'.repeat(200));

      const cardOutput = makeValidCardOutput();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: pdfBase64,
        content_type: 'pdf',
        domain: 'lang',
        product_source: 'web_app',
      }, envOverrides);

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.dedup_context!.source).not.toBe('vectorize');
      expect(mockAI.run).not.toHaveBeenCalled();
    });

    it('falls back to Supabase when Vectorize returns empty matches', async () => {
      const { envOverrides } = createVectorizeEnv({
        vectorizeQuery: vi.fn().mockResolvedValue({ matches: [] }),
      });

      // Override cards mock to return Supabase results for the fallback
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'cards') {
          return {
            insert: () => Promise.resolve({ error: null }),
            select: () => ({
              eq: () => ({
                eq: () => ({
                  order: () => ({
                    limit: () => Promise.resolve({
                      data: [{ front: 'Supabase card 1' }],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'users') {
          return {
            select: () => ({
              eq: () => ({
                single: () => Promise.resolve({ data: DEFAULT_MOCK_USER, error: null }),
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
            update: () => ({ eq: () => Promise.resolve({ error: null }) }),
            delete: () => ({ eq: () => Promise.resolve({ error: null }) }),
          };
        }
        return { select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }) };
      });

      const cardOutput = makeValidCardOutput();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: '食べる (たべる) - to eat',
        content_type: 'text',
        domain: 'lang',
        product_source: 'web_app',
      }, envOverrides);

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.dedup_context!.source).toBe('supabase');
    });

    it('merges Vectorize results with client-provided fronts', async () => {
      const { envOverrides } = createVectorizeEnv();

      const cardOutput = makeValidCardOutput();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: '食べる (たべる) - to eat',
        content_type: 'text',
        domain: 'lang',
        product_source: 'anki_addon',
        existing_card_fronts: ['Client card 1', 'Client card 2'],
      }, envOverrides);

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.dedup_context!.source).toBe('vectorize');
      // 2 from Vectorize + 2 from client = 4
      expect(json.dedup_context!.fronts_in_prompt).toBe(4);
    });

    it('degrades gracefully when Vectorize errors', async () => {
      const { envOverrides } = createVectorizeEnv({
        aiRun: vi.fn().mockRejectedValue(new Error('AI service unavailable')),
      });

      // Override cards mock to return Supabase results for the fallback
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'cards') {
          return {
            insert: () => Promise.resolve({ error: null }),
            select: () => ({
              eq: () => ({
                eq: () => ({
                  order: () => ({
                    limit: () => Promise.resolve({
                      data: [{ front: 'Supabase fallback card' }],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'users') {
          return {
            select: () => ({
              eq: () => ({
                single: () => Promise.resolve({ data: DEFAULT_MOCK_USER, error: null }),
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
            update: () => ({ eq: () => Promise.resolve({ error: null }) }),
            delete: () => ({ eq: () => Promise.resolve({ error: null }) }),
          };
        }
        return { select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }) };
      });

      const cardOutput = makeValidCardOutput();
      const claudeContent = makeClaudeOutput([cardOutput]);
      mockFetch.mockResolvedValue(makeClaudeApiResponse(claudeContent));

      const app = await createTestApp();
      const res = await postGenerate(app, {
        content: '食べる (たべる) - to eat',
        content_type: 'text',
        domain: 'lang',
        product_source: 'web_app',
      }, envOverrides);

      expect(res.status).toBe(200);
      const json = (await res.json()) as GenerateResponseBody;
      expect(json.dedup_context!.source).toBe('supabase');
    });
  });
});
