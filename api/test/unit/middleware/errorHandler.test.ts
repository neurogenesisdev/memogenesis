import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { ZodError, ZodIssueCode } from 'zod';
import { errorHandler } from '../../../src/middleware/errorHandler';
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

interface ErrorResponse {
  request_id: string;
  error: string;
  code: string;
  details?: { issues?: unknown[] };
}

function createTestApp(throwFn: () => never) {
  const app = new Hono<{ Bindings: Env; Variables: Variables }>();

  // Simulate requestId middleware
  app.use('*', async (c, next) => {
    c.set('requestId', 'test-request-id');
    await next();
  });

  app.get('/test', () => {
    throwFn();
  });

  app.onError(errorHandler());

  return app;
}

function makeRequest(app: ReturnType<typeof createTestApp>) {
  const req = new Request('http://localhost/test', { method: 'GET' });
  return app.fetch(req, TEST_ENV, createMockExecutionContext());
}

// --- Tests ---

describe('errorHandler middleware', () => {
  describe('HTTPException handling', () => {
    it('maps 400 to VALIDATION_ERROR', async () => {
      const app = createTestApp(() => {
        throw new HTTPException(400, { message: 'Bad input' });
      });
      const res = await makeRequest(app);
      expect(res.status).toBe(400);
      const json = (await res.json()) as ErrorResponse;
      expect(json.code).toBe('VALIDATION_ERROR');
      expect(json.error).toBe('Bad input');
      expect(json.request_id).toBe('test-request-id');
    });

    it('maps 401 to UNAUTHORIZED', async () => {
      const app = createTestApp(() => {
        throw new HTTPException(401, { message: 'Not authenticated' });
      });
      const res = await makeRequest(app);
      expect(res.status).toBe(401);
      const json = (await res.json()) as ErrorResponse;
      expect(json.code).toBe('UNAUTHORIZED');
    });

    it('maps 402 to USAGE_EXCEEDED', async () => {
      const app = createTestApp(() => {
        throw new HTTPException(402, { message: 'Limit reached' });
      });
      const res = await makeRequest(app);
      expect(res.status).toBe(402);
      const json = (await res.json()) as ErrorResponse;
      expect(json.code).toBe('USAGE_EXCEEDED');
    });

    it('maps 413 to CONTENT_TOO_LARGE', async () => {
      const app = createTestApp(() => {
        throw new HTTPException(413, { message: 'Too large' });
      });
      const res = await makeRequest(app);
      expect(res.status).toBe(413);
      const json = (await res.json()) as ErrorResponse;
      expect(json.code).toBe('CONTENT_TOO_LARGE');
    });

    it('maps 429 to RATE_LIMITED', async () => {
      const app = createTestApp(() => {
        throw new HTTPException(429, { message: 'Too many requests' });
      });
      const res = await makeRequest(app);
      expect(res.status).toBe(429);
      const json = (await res.json()) as ErrorResponse;
      expect(json.code).toBe('RATE_LIMITED');
    });

    it('maps unknown HTTP status to INTERNAL_ERROR', async () => {
      const app = createTestApp(() => {
        throw new HTTPException(502, { message: 'Bad gateway' });
      });
      const res = await makeRequest(app);
      expect(res.status).toBe(502);
      const json = (await res.json()) as ErrorResponse;
      expect(json.code).toBe('INTERNAL_ERROR');
    });
  });

  describe('ZodError handling', () => {
    it('returns 400 VALIDATION_ERROR with issues', async () => {
      const app = createTestApp(() => {
        throw new ZodError([
          {
            code: ZodIssueCode.invalid_type,
            expected: 'string',
            received: 'number',
            path: ['email'],
            message: 'Expected string, received number',
          },
        ]);
      });
      const res = await makeRequest(app);
      expect(res.status).toBe(400);
      const json = (await res.json()) as ErrorResponse;
      expect(json.code).toBe('VALIDATION_ERROR');
      expect(json.error).toBe('Validation failed');
      expect(json.request_id).toBe('test-request-id');
      expect(json.details?.issues).toHaveLength(1);
    });
  });

  describe('generic Error handling', () => {
    it('returns 500 INTERNAL_ERROR without exposing details', async () => {
      const app = createTestApp(() => {
        throw new Error('database connection failed: password=secret123');
      });
      const res = await makeRequest(app);
      expect(res.status).toBe(500);
      const json = (await res.json()) as ErrorResponse;
      expect(json.code).toBe('INTERNAL_ERROR');
      expect(json.error).toBe('An unexpected error occurred');
      expect(json.request_id).toBe('test-request-id');
      // Must NOT leak the internal error message
      expect(JSON.stringify(json)).not.toContain('database');
      expect(JSON.stringify(json)).not.toContain('secret123');
    });
  });

  describe('request_id inclusion', () => {
    it('falls back to "unknown" when requestId is not set', async () => {
      const app = new Hono<{ Bindings: Env; Variables: Variables }>();
      // Deliberately skip setting requestId
      app.get('/test', () => {
        throw new HTTPException(400, { message: 'test' });
      });
      app.onError(errorHandler());

      const req = new Request('http://localhost/test', { method: 'GET' });
      const res = await app.fetch(req, TEST_ENV, createMockExecutionContext());
      expect(res.status).toBe(400);
      const json = (await res.json()) as ErrorResponse;
      expect(json.request_id).toBe('unknown');
    });
  });
});
