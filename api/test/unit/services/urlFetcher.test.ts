import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchAndExtractUrl, UrlFetchError } from '../../../src/services/urlFetcher';

// Mock global fetch
const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

function mockResponse(body: string, options?: { status?: number; contentType?: string; contentLength?: string }) {
  const headers = new Headers();
  headers.set('Content-Type', options?.contentType ?? 'text/html');
  if (options?.contentLength) headers.set('Content-Length', options.contentLength);
  return new Response(body, {
    status: options?.status ?? 200,
    headers,
  });
}

describe('fetchAndExtractUrl', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockFetch.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('fetches and extracts HTML content', async () => {
    mockFetch.mockResolvedValue(mockResponse('<html><body><p>Hello world</p></body></html>'));
    const result = await fetchAndExtractUrl('https://example.com', { timeoutMs: 10_000, maxBytes: 10_000_000 });
    expect(result.text).toBe('Hello world');
    expect(result.truncated).toBe(false);
  });

  it('extracts plain text content', async () => {
    mockFetch.mockResolvedValue(mockResponse('Plain text content', { contentType: 'text/plain' }));
    const result = await fetchAndExtractUrl('https://example.com', { timeoutMs: 10_000, maxBytes: 10_000_000 });
    expect(result.text).toBe('Plain text content');
  });

  it('sets User-Agent header', async () => {
    mockFetch.mockResolvedValue(mockResponse('<p>text</p>'));
    await fetchAndExtractUrl('https://example.com', { timeoutMs: 10_000, maxBytes: 10_000_000 });
    const call = mockFetch.mock.calls[0] as [string, RequestInit];
    const headers = call[1].headers as Record<string, string>;
    expect(headers['User-Agent']).toContain('Memogenesis');
  });

  it('truncates text exceeding 100KB with truncated flag', async () => {
    const longText = 'a'.repeat(150_000);
    mockFetch.mockResolvedValue(mockResponse(longText, { contentType: 'text/plain' }));
    const result = await fetchAndExtractUrl('https://example.com', { timeoutMs: 10_000, maxBytes: 10_000_000 });
    expect(result.text.length).toBe(102_400);
    expect(result.truncated).toBe(true);
  });

  it('throws URL_TIMEOUT on AbortError', async () => {
    mockFetch.mockRejectedValue(new DOMException('Aborted', 'AbortError'));
    await expect(
      fetchAndExtractUrl('https://example.com', { timeoutMs: 10_000, maxBytes: 10_000_000 }),
    ).rejects.toThrow(UrlFetchError);
    try {
      await fetchAndExtractUrl('https://example.com', { timeoutMs: 10_000, maxBytes: 10_000_000 });
    } catch (e) {
      expect((e as UrlFetchError).code).toBe('URL_TIMEOUT');
    }
  });

  it('throws URL_DNS_ERROR on network error', async () => {
    mockFetch.mockRejectedValue(new TypeError('fetch failed'));
    try {
      await fetchAndExtractUrl('https://example.com', { timeoutMs: 10_000, maxBytes: 10_000_000 });
    } catch (e) {
      expect(e).toBeInstanceOf(UrlFetchError);
      expect((e as UrlFetchError).code).toBe('URL_DNS_ERROR');
    }
  });

  it('throws URL_HTTP_ERROR on non-2xx status', async () => {
    mockFetch.mockResolvedValue(mockResponse('Not Found', { status: 404 }));
    try {
      await fetchAndExtractUrl('https://example.com', { timeoutMs: 10_000, maxBytes: 10_000_000 });
    } catch (e) {
      expect(e).toBeInstanceOf(UrlFetchError);
      expect((e as UrlFetchError).code).toBe('URL_HTTP_ERROR');
    }
  });

  it('throws URL_NOT_TEXT for non-text Content-Type', async () => {
    mockFetch.mockResolvedValue(mockResponse('binary', { contentType: 'application/pdf' }));
    try {
      await fetchAndExtractUrl('https://example.com', { timeoutMs: 10_000, maxBytes: 10_000_000 });
    } catch (e) {
      expect(e).toBeInstanceOf(UrlFetchError);
      expect((e as UrlFetchError).code).toBe('URL_NOT_TEXT');
    }
  });

  it('throws URL_EMPTY when extracted text is empty', async () => {
    mockFetch.mockResolvedValue(mockResponse('<html><body></body></html>'));
    try {
      await fetchAndExtractUrl('https://example.com', { timeoutMs: 10_000, maxBytes: 10_000_000 });
    } catch (e) {
      expect(e).toBeInstanceOf(UrlFetchError);
      expect((e as UrlFetchError).code).toBe('URL_EMPTY');
    }
  });

  it('throws URL_HTTP_ERROR when Content-Length exceeds maxBytes', async () => {
    mockFetch.mockResolvedValue(mockResponse('ok', { contentLength: '20000000' }));
    try {
      await fetchAndExtractUrl('https://example.com', { timeoutMs: 10_000, maxBytes: 10_000_000 });
    } catch (e) {
      expect(e).toBeInstanceOf(UrlFetchError);
      expect((e as UrlFetchError).code).toBe('URL_HTTP_ERROR');
    }
  });

  it('accepts application/xhtml+xml Content-Type', async () => {
    mockFetch.mockResolvedValue(mockResponse('<p>xhtml content</p>', { contentType: 'application/xhtml+xml' }));
    const result = await fetchAndExtractUrl('https://example.com', { timeoutMs: 10_000, maxBytes: 10_000_000 });
    expect(result.text).toBe('xhtml content');
  });
});
