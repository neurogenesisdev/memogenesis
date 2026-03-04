import type { Env } from '../types';

const UNSPLASH_API_URL = 'https://api.unsplash.com';
const TIMEOUT_MS = 10_000;

export interface ImageSearchRequest {
  query: string;
  requestId: string;
}

export interface ImageResult {
  url: string; // Regular size image URL
  thumbnailUrl: string; // Thumbnail for preview
  attribution: string; // "Photo by {name} on Unsplash"
  photographer: string;
  photographerUrl: string;
  unsplashUrl: string; // Link to photo on Unsplash (required by ToS)
  downloadLocation: string; // For triggering download per Unsplash ToS
}

export class UnsplashError extends Error {
  constructor(
    message: string,
    public readonly code: 'UNSPLASH_TIMEOUT' | 'UNSPLASH_UNAVAILABLE' | 'UNSPLASH_REQUEST_ERROR',
  ) {
    super(message);
    this.name = 'UnsplashError';
  }
}

/**
 * Search for images on Unsplash.
 *
 * - Returns the first relevant result
 * - Returns null if no results found
 * - 10s timeout
 */
export async function searchImages(
  request: ImageSearchRequest,
  env: Env,
): Promise<ImageResult | null> {
  const start = Date.now();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const url = new URL(`${UNSPLASH_API_URL}/search/photos`);
    url.searchParams.set('query', request.query);
    url.searchParams.set('per_page', '1');
    url.searchParams.set('orientation', 'landscape');

    const res = await fetch(url.toString(), {
      headers: {
        'Authorization': `Client-ID ${env.UNSPLASH_ACCESS_KEY}`,
        'Accept-Version': 'v1',
      },
      signal: controller.signal,
    });

    const latencyMs = Date.now() - start;

    if (res.status >= 500) {
      logCall(request, { status: 'error', errorCode: 'UNSPLASH_UNAVAILABLE', latencyMs });
      throw new UnsplashError('Unsplash service unavailable', 'UNSPLASH_UNAVAILABLE');
    }

    if (res.status >= 400) {
      const errorBody = await res.text();
      console.error(JSON.stringify({
        event: 'unsplash_client_error',
        status: res.status,
        error_body: errorBody,
      }));
      logCall(request, { status: 'error', errorCode: 'UNSPLASH_REQUEST_ERROR', latencyMs });
      throw new UnsplashError('Unsplash search failed', 'UNSPLASH_REQUEST_ERROR');
    }

    const data = (await res.json()) as UnsplashSearchResponse;

    if (!data.results || data.results.length === 0) {
      logCall(request, { status: 'success', resultCount: 0, latencyMs });
      return null;
    }

    const photo = data.results[0];
    if (!photo) {
      logCall(request, { status: 'success', resultCount: 0, latencyMs });
      return null;
    }

    const result: ImageResult = {
      url: photo.urls.regular,
      thumbnailUrl: photo.urls.thumb,
      attribution: `Photo by ${photo.user.name} on Unsplash`,
      photographer: photo.user.name,
      photographerUrl: photo.user.links.html,
      unsplashUrl: photo.links.html,
      downloadLocation: photo.links.download_location,
    };

    logCall(request, { status: 'success', resultCount: data.results.length, latencyMs, firstResultUrl: result.url });
    return result;
  } catch (err: unknown) {
    const latencyMs = Date.now() - start;

    if (err instanceof DOMException && err.name === 'AbortError') {
      logCall(request, { status: 'error', errorCode: 'UNSPLASH_TIMEOUT', latencyMs });
      throw new UnsplashError('Image search timed out', 'UNSPLASH_TIMEOUT');
    }

    if (err instanceof UnsplashError) {
      throw err;
    }

    logCall(request, { status: 'error', errorCode: 'UNSPLASH_UNAVAILABLE', latencyMs });
    throw new UnsplashError('Image search failed', 'UNSPLASH_UNAVAILABLE');
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Trigger a download event for Unsplash ToS compliance.
 *
 * Per Unsplash API guidelines, you must trigger a download when an image
 * is actually used (e.g., added to a card), not just when searched.
 *
 * Returns a Promise so callers can wrap it in `waitUntil()` to ensure the
 * request completes before the Workers isolate is torn down.
 * Errors are logged but never thrown (non-fatal).
 */
export function triggerDownload(downloadLocation: string, env: Env): Promise<void> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

  return fetch(downloadLocation, {
    headers: {
      'Authorization': `Client-ID ${env.UNSPLASH_ACCESS_KEY}`,
    },
    signal: controller.signal,
  })
    .then((res) => {
      if (!res.ok) {
        console.error(JSON.stringify({
          event: 'unsplash_download_trigger_failed',
          status: res.status,
          download_location: downloadLocation,
        }));
      }
    })
    .catch((err) => {
      console.error(JSON.stringify({
        event: 'unsplash_download_trigger_error',
        error: err instanceof Error ? err.message : 'Unknown error',
        download_location: downloadLocation,
      }));
    })
    .finally(() => {
      clearTimeout(timeoutId);
    });
}

// --- Unsplash API response types ---

interface UnsplashSearchResponse {
  total: number;
  total_pages: number;
  results: UnsplashPhoto[];
}

interface UnsplashPhoto {
  id: string;
  urls: {
    raw: string;
    full: string;
    regular: string;
    small: string;
    thumb: string;
  };
  links: {
    html: string;
    download_location: string;
  };
  user: {
    name: string;
    links: {
      html: string;
    };
  };
}

// --- Logging ---

interface LogData {
  status: 'success' | 'error';
  errorCode?: string;
  resultCount?: number;
  latencyMs: number;
  firstResultUrl?: string;
}

function logCall(request: ImageSearchRequest, data: LogData): void {
  console.warn(
    JSON.stringify({
      event: 'unsplash_search',
      request_id: request.requestId,
      query: request.query.slice(0, 100),
      query_length: request.query.length,
      result_count: data.resultCount,
      latency_ms: data.latencyMs,
      status: data.status,
      ...(data.errorCode ? { error_code: data.errorCode } : {}),
      ...(data.firstResultUrl ? { first_result_url: data.firstResultUrl } : {}),
    }),
  );
}
