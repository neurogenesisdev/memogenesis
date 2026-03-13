import { stripHtmlTags } from '../lib/htmlUtils';

const MAX_TEXT_BYTES = 102_400; // 100KB extracted text limit

export interface UrlFetchResult {
  text: string;
  truncated: boolean;
  originalBytes: number;
}

export type UrlFetchErrorCode =
  | 'URL_TIMEOUT'
  | 'URL_DNS_ERROR'
  | 'URL_HTTP_ERROR'
  | 'URL_NOT_TEXT'
  | 'URL_EMPTY';

export class UrlFetchError extends Error {
  constructor(
    message: string,
    public readonly code: UrlFetchErrorCode,
  ) {
    super(message);
    this.name = 'UrlFetchError';
  }
}

/**
 * User-safe error messages for each UrlFetchError code.
 * Route handlers should use these instead of exposing internal details.
 */
export const URL_ERROR_MESSAGES: Record<UrlFetchErrorCode, string> = {
  URL_TIMEOUT: 'The URL took too long to respond. Please try again or paste the content directly.',
  URL_DNS_ERROR: 'Could not reach the URL. Please check the address and try again.',
  URL_HTTP_ERROR: 'The URL returned an error. Please check the address and try again.',
  URL_NOT_TEXT: 'The URL does not contain text content. Only web pages and text documents are supported.',
  URL_EMPTY: 'No readable text could be extracted from the URL.',
};

/**
 * Fetch a URL and extract readable text content.
 *
 * - Timeout via AbortController
 * - Only accepts text-based Content-Types
 * - Strips HTML tags using existing stripHtmlTags utility
 * - Truncates extracted text to 100KB
 */
export async function fetchAndExtractUrl(
  url: string,
  options: { timeoutMs: number; maxBytes: number },
): Promise<UrlFetchResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Memogenesis/1.0 (+https://memogenesis.com)',
        'Accept': 'text/html, text/plain, application/xhtml+xml',
      },
    });
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new UrlFetchError('URL fetch timed out', 'URL_TIMEOUT');
    }
    throw new UrlFetchError('URL fetch failed', 'URL_DNS_ERROR');
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    throw new UrlFetchError(`HTTP ${response.status}`, 'URL_HTTP_ERROR');
  }

  const contentType = response.headers.get('Content-Type') ?? '';
  const isText =
    contentType.includes('text/') ||
    contentType.includes('application/xhtml+xml') ||
    contentType.includes('application/xml');

  if (!isText) {
    throw new UrlFetchError('Response is not text content', 'URL_NOT_TEXT');
  }

  // Check Content-Length before reading body if available
  const contentLength = response.headers.get('Content-Length');
  if (contentLength) {
    const size = parseInt(contentLength, 10);
    if (!isNaN(size) && size > options.maxBytes) {
      throw new UrlFetchError('Response too large', 'URL_HTTP_ERROR');
    }
  }

  const rawText = await response.text();
  const originalBytes = new TextEncoder().encode(rawText).length;

  // Strip HTML and extract readable text
  const extracted = stripHtmlTags(rawText);

  if (!extracted) {
    throw new UrlFetchError('No readable text after extraction', 'URL_EMPTY');
  }

  // Truncate to 100KB if needed
  let text = extracted;
  let truncated = false;
  if (text.length > MAX_TEXT_BYTES) {
    text = text.slice(0, MAX_TEXT_BYTES);
    truncated = true;
  }

  return { text, truncated, originalBytes };
}
