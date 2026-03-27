import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import { contentSize } from '../../../src/middleware/contentSize';
import type { Env, Variables } from '../../../src/types';
import { createMockExecutionContext } from '../../helpers/mock-ctx';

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

function createTestApp(overrides?: Record<string, number>) {
  const app = new Hono<{ Bindings: Env; Variables: Variables }>();

  // Simulate requestId middleware (contentSize reads requestId for 413 responses)
  app.use('*', async (c, next) => {
    c.set('requestId', 'test-request-id');
    await next();
  });

  app.use('*', contentSize(overrides ? { overrides } : undefined));

  app.post('/test', (c) => c.json({ ok: true }));
  app.post('/cards/generate', (c) => c.json({ ok: true }));
  app.put('/test', (c) => c.json({ ok: true }));
  app.patch('/test', (c) => c.json({ ok: true }));
  app.get('/test', (c) => c.json({ ok: true }));

  // Register onError to convert HTTPException to JSON responses
  app.onError((err, c) => {
    if (err instanceof Error && 'status' in err) {
      const status = (err as { status: number }).status;
      return c.json({ error: err.message, request_id: c.get('requestId') }, status as 400);
    }
    return c.json({ error: 'unexpected' }, 500);
  });

  return app;
}

interface ContentSizeResponse {
  ok?: boolean;
  request_id?: string;
  error?: string;
  code?: string;
  details?: { max_bytes?: number; received_bytes?: number };
}

function makeRequest(
  app: ReturnType<typeof createTestApp>,
  options: {
    method?: string;
    contentLength?: string;
    contentType?: string;
    path?: string;
  } = {},
) {
  const { method = 'POST', contentLength, contentType, path = '/test' } = options;
  const headers: Record<string, string> = {};
  if (contentLength !== undefined) headers['Content-Length'] = contentLength;
  if (contentType) headers['Content-Type'] = contentType;

  const req = new Request(`http://localhost${path}`, {
    method,
    headers,
    body: method !== 'GET' && method !== 'HEAD' ? '{}' : undefined,
  });
  return app.fetch(req, TEST_ENV, createMockExecutionContext());
}

// --- Tests ---

describe('contentSize middleware', () => {
  describe('bypass for safe methods', () => {
    it('allows GET requests without Content-Length', async () => {
      const app = createTestApp();
      const res = await makeRequest(app, { method: 'GET' });
      expect(res.status).toBe(200);
    });

    it('allows HEAD requests without Content-Length', async () => {
      const app = createTestApp();
      const req = new Request('http://localhost/test', { method: 'HEAD' });
      const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());
      // HEAD may return 404 since we didn't register a HEAD route, but it should NOT be 411
      expect(res.status).not.toBe(411);
      expect(res.status).not.toBe(413);
    });
  });

  describe('missing Content-Length pass-through', () => {
    it('allows POST without Content-Length header', async () => {
      const app = createTestApp();
      const res = await makeRequest(app, { method: 'POST' });
      expect(res.status).toBe(200);
    });

    it('allows PUT without Content-Length header', async () => {
      const app = createTestApp();
      const res = await makeRequest(app, { method: 'PUT' });
      expect(res.status).toBe(200);
    });

    it('allows PATCH without Content-Length header', async () => {
      const app = createTestApp();
      const res = await makeRequest(app, { method: 'PATCH' });
      expect(res.status).toBe(200);
    });
  });

  describe('invalid Content-Length', () => {
    it('returns 400 for non-numeric Content-Length', async () => {
      const app = createTestApp();
      const res = await makeRequest(app, { contentLength: 'abc' });
      expect(res.status).toBe(400);
      const json = (await res.json()) as ContentSizeResponse;
      expect(json.error).toMatch(/Invalid Content-Length/i);
    });

    it('returns 400 for negative Content-Length', async () => {
      const app = createTestApp();
      const res = await makeRequest(app, { contentLength: '-1' });
      expect(res.status).toBe(400);
    });
  });

  describe('text/JSON size limits', () => {
    it('returns 413 when Content-Length exceeds 100KB text limit', async () => {
      const app = createTestApp();
      const overLimit = (100 * 1024 + 1).toString();
      const res = await makeRequest(app, {
        contentLength: overLimit,
        contentType: 'application/json',
      });
      expect(res.status).toBe(413);
      const json = (await res.json()) as ContentSizeResponse;
      expect(json.code).toBe('CONTENT_TOO_LARGE');
      expect(json.request_id).toBe('test-request-id');
      expect(json.details?.max_bytes).toBe(100 * 1024);
      expect(json.details?.received_bytes).toBe(100 * 1024 + 1);
    });

    it('allows Content-Length exactly at 100KB text limit', async () => {
      const app = createTestApp();
      const atLimit = (100 * 1024).toString();
      const res = await makeRequest(app, {
        contentLength: atLimit,
        contentType: 'application/json',
      });
      expect(res.status).toBe(200);
    });
  });

  describe('PDF size limits', () => {
    it('returns 413 when Content-Length exceeds 10MB PDF limit', async () => {
      const app = createTestApp();
      const overLimit = (10 * 1024 * 1024 + 1).toString();
      const res = await makeRequest(app, {
        contentLength: overLimit,
        contentType: 'application/pdf',
      });
      expect(res.status).toBe(413);
      const json = (await res.json()) as ContentSizeResponse;
      expect(json.code).toBe('CONTENT_TOO_LARGE');
      expect(json.details?.max_bytes).toBe(10 * 1024 * 1024);
    });

    it('returns 413 for multipart/form-data exceeding 100KB text limit', async () => {
      const app = createTestApp();
      const overLimit = (100 * 1024 + 1).toString();
      const res = await makeRequest(app, {
        contentLength: overLimit,
        contentType: 'multipart/form-data; boundary=----FormBoundary',
      });
      expect(res.status).toBe(413);
      const json = (await res.json()) as ContentSizeResponse;
      expect(json.details?.max_bytes).toBe(100 * 1024);
    });

    it('allows multipart/form-data within 100KB text limit', async () => {
      const app = createTestApp();
      const withinLimit = (100 * 1024).toString();
      const res = await makeRequest(app, {
        contentLength: withinLimit,
        contentType: 'multipart/form-data; boundary=----FormBoundary',
      });
      expect(res.status).toBe(200);
    });

    it('allows Content-Length exactly at 10MB PDF limit', async () => {
      const app = createTestApp();
      const atLimit = (10 * 1024 * 1024).toString();
      const res = await makeRequest(app, {
        contentLength: atLimit,
        contentType: 'application/pdf',
      });
      expect(res.status).toBe(200);
    });
  });

  describe('pass-through', () => {
    it('allows Content-Length of 0', async () => {
      const app = createTestApp();
      const res = await makeRequest(app, { contentLength: '0' });
      expect(res.status).toBe(200);
    });

    it('allows small JSON request', async () => {
      const app = createTestApp();
      const res = await makeRequest(app, {
        contentLength: '256',
        contentType: 'application/json',
      });
      expect(res.status).toBe(200);
    });
  });

  describe('per-route overrides', () => {
    it('uses override limit for matching path', async () => {
      const app = createTestApp({ '/cards/generate': 15_000_000 });
      // 500KB — over default 100KB but under 15MB override
      const res = await makeRequest(app, {
        path: '/cards/generate',
        contentLength: (500 * 1024).toString(),
        contentType: 'application/json',
      });
      expect(res.status).toBe(200);
    });

    it('rejects when override limit is exceeded', async () => {
      const app = createTestApp({ '/cards/generate': 15_000_000 });
      const res = await makeRequest(app, {
        path: '/cards/generate',
        contentLength: '15000001',
        contentType: 'application/json',
      });
      expect(res.status).toBe(413);
      const json = (await res.json()) as ContentSizeResponse;
      expect(json.code).toBe('CONTENT_TOO_LARGE');
      expect(json.details?.max_bytes).toBe(15_000_000);
    });

    it('uses default limit for non-matching path', async () => {
      const app = createTestApp({ '/cards/generate': 15_000_000 });
      // 500KB — over default 100KB limit
      const res = await makeRequest(app, {
        path: '/test',
        contentLength: (500 * 1024).toString(),
        contentType: 'application/json',
      });
      expect(res.status).toBe(413);
    });

    it('matches path suffix correctly', async () => {
      const app = createTestApp({ '/cards/generate': 15_000_000 });
      const res = await makeRequest(app, {
        path: '/cards/generate',
        contentLength: (14_000_000).toString(),
        contentType: 'application/json',
      });
      expect(res.status).toBe(200);
    });
  });
});
