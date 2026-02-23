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
  // Warm up dynamic imports to avoid cold-start timeout on first test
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

const mockR2Bucket = {
  head: vi.fn(),
  get: vi.fn(),
  put: vi.fn(),
};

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
  TTS_CACHE: mockR2Bucket as unknown as R2Bucket,
};

// --- Helpers ---

function setupDefaultMocks() {
  // Usage recording mock
  mockSupabase.from.mockImplementation((table: string) => {
    if (table === 'usage_records') {
      return {
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockResolvedValue({ data: [{ id: 'usage-1' }], error: null }),
        }),
      };
    }
    return {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({ data: null, error: null }),
        }),
      }),
    };
  });

  // Reset R2 mocks
  mockR2Bucket.head.mockReset();
  mockR2Bucket.get.mockReset();
  mockR2Bucket.put.mockReset();
}

async function createTestApp() {
  const { assetsRoutes } = await import('../../src/routes/assets');

  const app = new Hono<{ Bindings: Env; Variables: Variables }>();

  // Middleware to set context (mimics auth middleware)
  app.use('*', async (c, next) => {
    c.set('requestId', '550e8400-e29b-41d4-a716-446655440000');
    c.set('userId', 'test-user-id');
    c.set('userEmail', 'test@example.com');
    await next();
  });

  app.route('/assets', assetsRoutes);
  return app;
}

async function createUnauthTestApp() {
  const { assetsRoutes } = await import('../../src/routes/assets');

  const app = new Hono<{ Bindings: Env; Variables: Variables }>();

  // No userId set - simulates unauthenticated request
  app.use('*', async (c, next) => {
    c.set('requestId', '550e8400-e29b-41d4-a716-446655440000');
    await next();
  });

  app.route('/assets', assetsRoutes);
  return app;
}

async function postTTS(
  app: Hono<{ Bindings: Env; Variables: Variables }>,
  body: unknown,
) {
  const req = new Request('http://localhost/assets/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return app.fetch(req, TEST_ENV, createMockExecutionContext());
}

async function getTTS(
  app: Hono<{ Bindings: Env; Variables: Variables }>,
  cacheKey: string,
) {
  const req = new Request(`http://localhost/assets/tts/${cacheKey}`, {
    method: 'GET',
  });
  return app.fetch(req, TEST_ENV, createMockExecutionContext());
}

async function postImage(
  app: Hono<{ Bindings: Env; Variables: Variables }>,
  body: unknown,
) {
  const req = new Request('http://localhost/assets/image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return app.fetch(req, TEST_ENV, createMockExecutionContext());
}

interface AssetResponseBody {
  request_id?: string;
  url?: string | null;
  cache_key?: string;
  cache_hit?: boolean;
  character_count?: number;
  thumbnail_url?: string;
  attribution?: string;
  photographer?: string;
  photographer_url?: string;
  unsplash_url?: string;
  download_location?: string;
  message?: string;
  error?: string;
  code?: string;
}

// --- Tests ---

describe('POST /assets/tts', () => {
  it('returns 401 without auth', async () => {
    const app = await createUnauthTestApp();
    const res = await postTTS(app, {
      text: 'Hello world',
      voice: 'alloy',
      product_source: 'api',
    });

    expect(res.status).toBe(401);
    const json = (await res.json()) as AssetResponseBody;
    expect(json.code).toBe('UNAUTHORIZED');
  });

  it('returns 400 for missing text', async () => {
    const app = await createTestApp();
    const res = await postTTS(app, {
      voice: 'alloy',
      product_source: 'api',
    });

    expect(res.status).toBe(400);
    const json = (await res.json()) as AssetResponseBody;
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for text too long (over 500 chars)', async () => {
    const app = await createTestApp();
    const res = await postTTS(app, {
      text: 'a'.repeat(501),
      voice: 'alloy',
      product_source: 'api',
    });

    expect(res.status).toBe(400);
    const json = (await res.json()) as AssetResponseBody;
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for invalid voice', async () => {
    const app = await createTestApp();
    const res = await postTTS(app, {
      text: 'Hello',
      voice: 'invalid-voice',
      product_source: 'api',
    });

    expect(res.status).toBe(400);
    const json = (await res.json()) as AssetResponseBody;
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('returns 200 with url, cache_key, cache_hit, character_count on success', async () => {
    mockR2Bucket.head.mockResolvedValue(null); // Cache miss
    mockR2Bucket.put.mockResolvedValue(undefined);
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(100)),
    });

    const app = await createTestApp();
    const res = await postTTS(app, {
      text: 'Hello world',
      voice: 'alloy',
      product_source: 'api',
    });

    expect(res.status).toBe(200);
    const json = (await res.json()) as AssetResponseBody;
    expect(json.request_id).toBeDefined();
    expect(json.url).toMatch(/^\/assets\/tts\/[a-f0-9]{64}$/);
    expect(json.cache_key).toMatch(/^[a-f0-9]{64}$/);
    expect(json.cache_hit).toBe(false);
    expect(json.character_count).toBe(11); // "Hello world".length
  });

  it('returns cache_hit: true and character_count: 0 on cache hit', async () => {
    mockR2Bucket.head.mockResolvedValue({ size: 100 }); // Cache hit

    const app = await createTestApp();
    const res = await postTTS(app, {
      text: 'Hello world',
      voice: 'alloy',
      product_source: 'api',
    });

    expect(res.status).toBe(200);
    const json = (await res.json()) as AssetResponseBody;
    expect(json.cache_hit).toBe(true);
    expect(json.character_count).toBe(0);
  });
});

describe('GET /assets/tts/:cacheKey', () => {
  it('returns 401 without auth', async () => {
    const app = await createUnauthTestApp();
    const res = await getTTS(app, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');

    expect(res.status).toBe(401);
    const json = (await res.json()) as AssetResponseBody;
    expect(json.code).toBe('UNAUTHORIZED');
  });

  it('returns 400 for invalid cache key format', async () => {
    const app = await createTestApp();
    const res = await getTTS(app, 'invalid-key');

    expect(res.status).toBe(400);
    const json = (await res.json()) as AssetResponseBody;
    expect(json.code).toBe('VALIDATION_ERROR');
    expect(json.error).toContain('Invalid cache key format');
  });

  it('returns 404 for non-existent key', async () => {
    mockR2Bucket.get.mockResolvedValue(null);

    const app = await createTestApp();
    const res = await getTTS(app, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');

    expect(res.status).toBe(404);
    const json = (await res.json()) as AssetResponseBody;
    expect(json.code).toBe('NOT_FOUND');
  });

  it('returns 200 with audio/mpeg and Cache-Control header', async () => {
    const mockStream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3]));
        controller.close();
      },
    });
    mockR2Bucket.get.mockResolvedValue({
      body: mockStream,
      httpMetadata: { contentType: 'audio/mpeg' },
    });

    const app = await createTestApp();
    const res = await getTTS(app, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');

    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('audio/mpeg');
    expect(res.headers.get('Cache-Control')).toBe('private, max-age=3600');
  });
});

describe('POST /assets/image', () => {
  it('returns 401 without auth', async () => {
    const app = await createUnauthTestApp();
    const res = await postImage(app, {
      query: 'mountain landscape',
      product_source: 'api',
    });

    expect(res.status).toBe(401);
    const json = (await res.json()) as AssetResponseBody;
    expect(json.code).toBe('UNAUTHORIZED');
  });

  it('returns 400 for invalid body (missing query)', async () => {
    const app = await createTestApp();
    const res = await postImage(app, {
      product_source: 'api',
    });

    expect(res.status).toBe(400);
    const json = (await res.json()) as AssetResponseBody;
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for query too long (over 200 chars)', async () => {
    const app = await createTestApp();
    const res = await postImage(app, {
      query: 'a'.repeat(201),
      product_source: 'api',
    });

    expect(res.status).toBe(400);
    const json = (await res.json()) as AssetResponseBody;
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('returns 200 with url, attribution, download_location on success', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          total: 1,
          total_pages: 1,
          results: [
            {
              id: 'photo-123',
              urls: {
                regular: 'https://images.unsplash.com/photo-123',
                thumb: 'https://images.unsplash.com/photo-123-thumb',
              },
              links: {
                html: 'https://unsplash.com/photos/photo-123',
                download_location: 'https://api.unsplash.com/photos/photo-123/download',
              },
              user: {
                name: 'Test Photographer',
                links: { html: 'https://unsplash.com/@test' },
              },
            },
          ],
        }),
      text: () => Promise.resolve(''),
    });

    const app = await createTestApp();
    const res = await postImage(app, {
      query: 'mountain landscape',
      product_source: 'api',
    });

    expect(res.status).toBe(200);
    const json = (await res.json()) as AssetResponseBody;
    expect(json.request_id).toBeDefined();
    expect(json.url).toBe('https://images.unsplash.com/photo-123');
    expect(json.attribution).toBe('Photo by Test Photographer on Unsplash');
    expect(json.download_location).toBe('https://api.unsplash.com/photos/photo-123/download');
  });

  it('returns 200 with url: null when no results', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          total: 0,
          total_pages: 0,
          results: [],
        }),
      text: () => Promise.resolve(''),
    });

    const app = await createTestApp();
    const res = await postImage(app, {
      query: 'nonexistent query xyz123',
      product_source: 'api',
    });

    expect(res.status).toBe(200);
    const json = (await res.json()) as AssetResponseBody;
    expect(json.url).toBeNull();
    expect(json.message).toContain('No images found');
  });
});
