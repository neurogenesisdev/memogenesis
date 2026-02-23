import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { requestId, isValidRequestId } from '../../../src/middleware/requestId';
import type { Env, Variables } from '../../../src/types';
import { createMockExecutionContext } from '../../helpers/mock-ctx';

// --- Helpers ---

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function createTestApp() {
  const app = new Hono<{ Bindings: Env; Variables: Variables }>();
  app.use('*', requestId());
  app.get('/test', (c) => c.json({ requestId: c.get('requestId') }));
  return app;
}

async function fetchWithRequestId(app: ReturnType<typeof createTestApp>, headerValue?: string) {
  const headers: Record<string, string> = {};
  if (headerValue !== undefined) headers['X-Request-ID'] = headerValue;

  const req = new Request('http://localhost/test', { headers });
  return app.fetch(req, {} as Env, createMockExecutionContext());
}

// --- Tests ---

describe('isValidRequestId', () => {
  it('accepts alphanumeric IDs', () => {
    expect(isValidRequestId('abc123')).toBe(true);
  });

  it('accepts UUID format', () => {
    expect(isValidRequestId('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
  });

  it('accepts dots and underscores', () => {
    expect(isValidRequestId('trace.span_123')).toBe(true);
  });

  it('accepts hyphens', () => {
    expect(isValidRequestId('my-request-id')).toBe(true);
  });

  it('accepts ID at max 128 chars', () => {
    const id = 'a'.repeat(128);
    expect(isValidRequestId(id)).toBe(true);
  });

  it('rejects ID over 128 chars', () => {
    const id = 'a'.repeat(129);
    expect(isValidRequestId(id)).toBe(false);
  });

  it('rejects empty string', () => {
    expect(isValidRequestId('')).toBe(false);
  });

  it('rejects ID with spaces', () => {
    expect(isValidRequestId('my request id')).toBe(false);
  });

  it('rejects ID with HTML/XSS', () => {
    expect(isValidRequestId('<script>alert(1)</script>')).toBe(false);
  });

  it('rejects ID with newlines', () => {
    expect(isValidRequestId('id\ninjection')).toBe(false);
  });

  it('rejects ID with special characters', () => {
    expect(isValidRequestId('id@host')).toBe(false);
    expect(isValidRequestId('id/path')).toBe(false);
    expect(isValidRequestId('id:port')).toBe(false);
  });
});

describe('requestId middleware', () => {
  it('generates UUID when no X-Request-ID header', async () => {
    const app = createTestApp();
    const res = await fetchWithRequestId(app);
    const json = (await res.json()) as { requestId: string };

    expect(json.requestId).toMatch(UUID_PATTERN);
    expect(res.headers.get('X-Request-ID')).toBe(json.requestId);
  });

  it('preserves valid alphanumeric ID', async () => {
    const app = createTestApp();
    const res = await fetchWithRequestId(app, 'my-valid-id');
    const json = (await res.json()) as { requestId: string };

    expect(json.requestId).toBe('my-valid-id');
    expect(res.headers.get('X-Request-ID')).toBe('my-valid-id');
  });

  it('preserves valid UUID format', async () => {
    const app = createTestApp();
    const clientId = '550e8400-e29b-41d4-a716-446655440000';
    const res = await fetchWithRequestId(app, clientId);
    const json = (await res.json()) as { requestId: string };

    expect(json.requestId).toBe(clientId);
  });

  it('preserves ID with dots and underscores', async () => {
    const app = createTestApp();
    const res = await fetchWithRequestId(app, 'trace.span_123');
    const json = (await res.json()) as { requestId: string };

    expect(json.requestId).toBe('trace.span_123');
  });

  it('preserves ID at max 128 chars', async () => {
    const app = createTestApp();
    const longId = 'a'.repeat(128);
    const res = await fetchWithRequestId(app, longId);
    const json = (await res.json()) as { requestId: string };

    expect(json.requestId).toBe(longId);
  });

  it('replaces ID over 128 chars with UUID', async () => {
    const app = createTestApp();
    const tooLong = 'a'.repeat(129);
    const res = await fetchWithRequestId(app, tooLong);
    const json = (await res.json()) as { requestId: string };

    expect(json.requestId).not.toBe(tooLong);
    expect(json.requestId).toMatch(UUID_PATTERN);
  });

  it('replaces ID with spaces with UUID', async () => {
    const app = createTestApp();
    const res = await fetchWithRequestId(app, 'has spaces');
    const json = (await res.json()) as { requestId: string };

    expect(json.requestId).toMatch(UUID_PATTERN);
  });

  it('replaces ID with HTML/XSS with UUID', async () => {
    const app = createTestApp();
    const res = await fetchWithRequestId(app, '<script>alert(1)</script>');
    const json = (await res.json()) as { requestId: string };

    expect(json.requestId).toMatch(UUID_PATTERN);
  });

  it('replaces empty string with UUID', async () => {
    const app = createTestApp();
    const res = await fetchWithRequestId(app, '');
    const json = (await res.json()) as { requestId: string };

    // Empty header value may or may not be delivered by the runtime,
    // but either way the result should be a valid UUID
    expect(json.requestId).toMatch(UUID_PATTERN);
  });
});
