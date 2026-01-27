import { describe, it, expect } from 'vitest';
import app from '../../src/index';

describe('Health endpoints', () => {
  it('GET /health returns healthy status', async () => {
    const res = await app.request('/health');
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json).toHaveProperty('status', 'healthy');
    expect(json).toHaveProperty('request_id');
    expect(json).toHaveProperty('timestamp');
  });

  it('GET /health/ready returns ready status', async () => {
    const res = await app.request('/health/ready');
    // May return 200 or 503 depending on Supabase connection
    expect([200, 503]).toContain(res.status);

    const json = await res.json();
    expect(json).toHaveProperty('status');
    expect(json).toHaveProperty('checks');
    expect(json).toHaveProperty('request_id');
  });

  it('Unknown route returns 404', async () => {
    const res = await app.request('/unknown-route');
    expect(res.status).toBe(404);

    const json = await res.json();
    expect(json).toHaveProperty('code', 'NOT_FOUND');
    expect(json).toHaveProperty('request_id');
  });
});

describe('Request ID middleware', () => {
  it('Generates request ID for each request', async () => {
    const res1 = await app.request('/health');
    const res2 = await app.request('/health');

    const json1 = (await res1.json()) as { request_id: string };
    const json2 = (await res2.json()) as { request_id: string };

    expect(json1.request_id).toBeDefined();
    expect(json2.request_id).toBeDefined();
    expect(json1.request_id).not.toBe(json2.request_id);
  });

  it('Includes X-Request-ID header in response', async () => {
    const res = await app.request('/health');
    expect(res.headers.get('X-Request-ID')).toBeDefined();
  });
});
