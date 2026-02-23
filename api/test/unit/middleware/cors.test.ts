import { describe, it, expect, vi } from 'vitest';
import app from '../../../src/index';
import type { Env } from '../../../src/types';
import { createMockExecutionContext } from '../../helpers/mock-ctx';

// --- Test env ---

const TEST_ENV: Env = {
  SUPABASE_URL: 'https://test.supabase.co',
  SUPABASE_ANON_KEY: 'test-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
  LOG_LEVEL: 'debug',
  RATE_LIMIT_ENABLED: 'false',
  FREE_TIER_ENABLED: 'false',
  ALLOWED_ORIGINS: 'http://localhost:5173,http://localhost:3000',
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

function makeRequest(options: {
  origin?: string;
  method?: string;
  path?: string;
}) {
  const { origin, method = 'GET', path = '/health' } = options;
  const headers: Record<string, string> = {};
  if (origin) headers['Origin'] = origin;
  if (method === 'OPTIONS') {
    headers['Access-Control-Request-Method'] = 'POST';
    headers['Access-Control-Request-Headers'] = 'Content-Type, Authorization';
  }

  return app.fetch(
    new Request(`http://localhost${path}`, { method, headers }),
    TEST_ENV,
    createMockExecutionContext(),
  );
}

// --- Tests ---

describe('CORS middleware', () => {
  it('sets Access-Control-Allow-Origin for allowed origin', async () => {
    const res = await makeRequest({ origin: 'http://localhost:5173' });
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
  });

  it('sets Access-Control-Allow-Origin for second allowed origin', async () => {
    const res = await makeRequest({ origin: 'http://localhost:3000' });
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:3000');
  });

  it('does not set Access-Control-Allow-Origin for disallowed origin', async () => {
    const res = await makeRequest({ origin: 'http://evil.com' });
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('allows request without Origin header (Anki desktop)', async () => {
    const res = await makeRequest({});
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('responds to preflight OPTIONS with correct headers', async () => {
    const res = await makeRequest({
      origin: 'http://localhost:5173',
      method: 'OPTIONS',
    });
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    expect(res.headers.get('Access-Control-Allow-Credentials')).toBe('true');
    expect(res.headers.get('Access-Control-Max-Age')).toBe('86400');
  });

  it('sets credentials to true', async () => {
    const res = await makeRequest({ origin: 'http://localhost:5173' });
    expect(res.headers.get('Access-Control-Allow-Credentials')).toBe('true');
  });

  it('exposes rate limit and request ID headers', async () => {
    const res = await makeRequest({ origin: 'http://localhost:5173' });
    const exposed = res.headers.get('Access-Control-Expose-Headers');
    expect(exposed).toContain('X-Request-ID');
    expect(exposed).toContain('X-RateLimit-Limit');
    expect(exposed).toContain('X-RateLimit-Remaining');
    expect(exposed).toContain('X-RateLimit-Reset');
    expect(exposed).toContain('Retry-After');
  });

  it('rejects all browser origins when ALLOWED_ORIGINS is empty', async () => {
    const emptyEnv = { ...TEST_ENV, ALLOWED_ORIGINS: '' };
    const res = await app.fetch(
      new Request('http://localhost/health', {
        headers: { Origin: 'http://localhost:5173' },
      }),
      emptyEnv,
      createMockExecutionContext(),
    );
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('blocks preflight for disallowed origin', async () => {
    const res = await makeRequest({
      origin: 'http://evil.com',
      method: 'OPTIONS',
    });
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});
