import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { searchImages, triggerDownload, UnsplashError } from '../../../src/services/unsplash';
import type { Env } from '../../../src/types';

// --- Mock setup ---

const mockFetch = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', mockFetch);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

// --- Helpers ---

const TEST_ENV = {
  UNSPLASH_ACCESS_KEY: 'test-unsplash-key',
} as unknown as Env;

const TEST_REQUEST = {
  query: 'mountain landscape',
  requestId: '550e8400-e29b-41d4-a716-446655440000',
};

function makeUnsplashSuccessResponse(results: unknown[] = [makePhotoResult()]) {
  return {
    ok: true,
    status: 200,
    json: () =>
      Promise.resolve({
        total: results.length,
        total_pages: 1,
        results,
      }),
    text: () =>
      Promise.resolve(
        JSON.stringify({
          total: results.length,
          total_pages: 1,
          results,
        }),
      ),
  };
}

function makePhotoResult() {
  return {
    id: 'photo-123',
    urls: {
      raw: 'https://images.unsplash.com/photo-123?raw',
      full: 'https://images.unsplash.com/photo-123?full',
      regular: 'https://images.unsplash.com/photo-123?regular',
      small: 'https://images.unsplash.com/photo-123?small',
      thumb: 'https://images.unsplash.com/photo-123?thumb',
    },
    links: {
      html: 'https://unsplash.com/photos/photo-123',
      download_location: 'https://api.unsplash.com/photos/photo-123/download',
    },
    user: {
      name: 'John Photographer',
      links: {
        html: 'https://unsplash.com/@john',
      },
    },
  };
}

function makeErrorResponse(status: number) {
  return {
    ok: false,
    status,
    text: () => Promise.resolve('{"errors": ["Rate limit exceeded"]}'),
    json: () => Promise.resolve({ errors: ['Rate limit exceeded'] }),
  };
}

// --- Tests ---

describe('searchImages', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it('returns ImageResult with all fields populated', async () => {
    mockFetch.mockResolvedValue(makeUnsplashSuccessResponse());

    const result = await searchImages(TEST_REQUEST, TEST_ENV);

    expect(result).not.toBeNull();
    expect(result?.url).toBe('https://images.unsplash.com/photo-123?regular');
    expect(result?.thumbnailUrl).toBe('https://images.unsplash.com/photo-123?thumb');
    expect(result?.attribution).toBe('Photo by John Photographer on Unsplash');
    expect(result?.photographer).toBe('John Photographer');
    expect(result?.photographerUrl).toBe('https://unsplash.com/@john');
    expect(result?.unsplashUrl).toBe('https://unsplash.com/photos/photo-123');
    expect(result?.downloadLocation).toBe('https://api.unsplash.com/photos/photo-123/download');
  });

  it('sends correct headers and query params', async () => {
    mockFetch.mockResolvedValue(makeUnsplashSuccessResponse());

    await searchImages(TEST_REQUEST, TEST_ENV);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];

    // Check URL and query params
    expect(url).toContain('https://api.unsplash.com/search/photos');
    expect(url).toContain('query=mountain+landscape');
    expect(url).toContain('per_page=1');
    expect(url).toContain('orientation=landscape');

    // Check headers
    const headers = options.headers as Record<string, string>;
    expect(headers['Authorization']).toBe('Client-ID test-unsplash-key');
    expect(headers['Accept-Version']).toBe('v1');
  });

  it('returns null when no results', async () => {
    mockFetch.mockResolvedValue(makeUnsplashSuccessResponse([]));

    const result = await searchImages(TEST_REQUEST, TEST_ENV);

    expect(result).toBeNull();
  });

  it('throws UNSPLASH_TIMEOUT on abort', async () => {
    mockFetch.mockImplementation(() => {
      const err = new DOMException('The operation was aborted', 'AbortError');
      return Promise.reject(err);
    });

    await expect(searchImages(TEST_REQUEST, TEST_ENV)).rejects.toThrow(UnsplashError);
    await expect(searchImages(TEST_REQUEST, TEST_ENV)).rejects.toMatchObject({
      code: 'UNSPLASH_TIMEOUT',
    });
  });

  it('throws UNSPLASH_REQUEST_ERROR on 4xx response', async () => {
    mockFetch.mockResolvedValue(makeErrorResponse(400));

    await expect(searchImages(TEST_REQUEST, TEST_ENV)).rejects.toThrow(UnsplashError);
    await expect(searchImages(TEST_REQUEST, TEST_ENV)).rejects.toMatchObject({
      code: 'UNSPLASH_REQUEST_ERROR',
    });
  });

  it('throws UNSPLASH_UNAVAILABLE on 5xx response', async () => {
    mockFetch.mockResolvedValue(makeErrorResponse(500));

    await expect(searchImages(TEST_REQUEST, TEST_ENV)).rejects.toThrow(UnsplashError);
    await expect(searchImages(TEST_REQUEST, TEST_ENV)).rejects.toMatchObject({
      code: 'UNSPLASH_UNAVAILABLE',
    });
  });

  it('returns correct attribution format', async () => {
    const customPhoto = makePhotoResult();
    customPhoto.user.name = 'Jane Doe';
    mockFetch.mockResolvedValue(makeUnsplashSuccessResponse([customPhoto]));

    const result = await searchImages(TEST_REQUEST, TEST_ENV);

    expect(result?.attribution).toBe('Photo by Jane Doe on Unsplash');
  });
});

describe('triggerDownload', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it('fires POST request with correct headers', async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 200 });

    triggerDownload('https://api.unsplash.com/photos/123/download', TEST_ENV);

    // Wait for the fire-and-forget promise to settle
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];

    expect(url).toBe('https://api.unsplash.com/photos/123/download');
    const headers = options.headers as Record<string, string>;
    expect(headers['Authorization']).toBe('Client-ID test-unsplash-key');
  });

  it('does not throw on failure (fire-and-forget)', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 500 });

    // Should not throw
    expect(() => {
      triggerDownload('https://api.unsplash.com/photos/123/download', TEST_ENV);
    }).not.toThrow();

    // Wait for the fire-and-forget promise to settle
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

  it('does not throw on network error (fire-and-forget)', async () => {
    mockFetch.mockRejectedValue(new Error('Network error'));

    // Should not throw
    expect(() => {
      triggerDownload('https://api.unsplash.com/photos/123/download', TEST_ENV);
    }).not.toThrow();

    // Wait for the fire-and-forget promise to settle
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
});
