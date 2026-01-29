import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { isNonLatinScript, extractSearchQuery } from '../../../src/services/imageQueryExtractor';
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
  ANTHROPIC_API_KEY: 'test-anthropic-key',
} as unknown as Env;

const TEST_REQUEST_ID = '550e8400-e29b-41d4-a716-446655440000';

function makeTranslationSuccessResponse(translatedText: string) {
  return {
    ok: true,
    status: 200,
    json: () =>
      Promise.resolve({
        content: [{ type: 'text', text: translatedText }],
      }),
  };
}

function makeErrorResponse(status: number) {
  return {
    ok: false,
    status,
    text: () => Promise.resolve('{"error": {"message": "API error"}}'),
    json: () => Promise.resolve({ error: { message: 'API error' } }),
  };
}

// --- Tests ---

describe('isNonLatinScript', () => {
  it('returns false for "Hello world"', () => {
    expect(isNonLatinScript('Hello world')).toBe(false);
  });

  it('returns false for English text with numbers and punctuation', () => {
    expect(isNonLatinScript('Hello, world! 123')).toBe(false);
  });

  it('returns true for Japanese (CJK)', () => {
    expect(isNonLatinScript('山の風景')).toBe(true);
  });

  it('returns true for Japanese Hiragana', () => {
    expect(isNonLatinScript('こんにちは')).toBe(true);
  });

  it('returns true for Japanese Katakana', () => {
    expect(isNonLatinScript('カタカナ')).toBe(true);
  });

  it('returns true for Cyrillic (Russian)', () => {
    expect(isNonLatinScript('Привет')).toBe(true);
  });

  it('returns true for Arabic', () => {
    expect(isNonLatinScript('مرحبا')).toBe(true);
  });

  it('returns true for Thai', () => {
    expect(isNonLatinScript('สวัสดี')).toBe(true);
  });

  it('returns true for Hebrew', () => {
    expect(isNonLatinScript('שלום')).toBe(true);
  });

  it('returns true for Korean Hangul', () => {
    expect(isNonLatinScript('안녕하세요')).toBe(true);
  });

  it('returns true for Devanagari (Hindi)', () => {
    expect(isNonLatinScript('नमस्ते')).toBe(true);
  });

  it('returns true for mixed Latin and non-Latin', () => {
    expect(isNonLatinScript('Hello 世界')).toBe(true);
  });
});

describe('extractSearchQuery', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it('returns trimmed text for Latin input', async () => {
    const result = await extractSearchQuery('  Hello world  ', TEST_REQUEST_ID, TEST_ENV);

    expect(result).toBe('Hello world');
    // No API call should be made for Latin text
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('returns max 100 chars for Latin input', async () => {
    const longText = 'a'.repeat(150);
    const result = await extractSearchQuery(longText, TEST_REQUEST_ID, TEST_ENV);

    expect(result).toBe('a'.repeat(100));
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('calls Claude Haiku for non-Latin text', async () => {
    mockFetch.mockResolvedValue(makeTranslationSuccessResponse('mountain landscape'));

    const result = await extractSearchQuery('山の風景', TEST_REQUEST_ID, TEST_ENV);

    expect(result).toBe('mountain landscape');
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Verify correct API call
    const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(options.method).toBe('POST');

    const headers = options.headers as Record<string, string>;
    expect(headers['x-api-key']).toBe('test-anthropic-key');
    expect(headers['anthropic-version']).toBe('2023-06-01');

    const body = JSON.parse(options.body as string) as Record<string, unknown>;
    expect(body['model']).toBe('claude-haiku-4-5-20251001');
    expect(body['max_tokens']).toBe(100);
  });

  it('returns max 100 chars after translation', async () => {
    const longTranslation = 'b'.repeat(150);
    mockFetch.mockResolvedValue(makeTranslationSuccessResponse(longTranslation));

    const result = await extractSearchQuery('日本語', TEST_REQUEST_ID, TEST_ENV);

    expect(result).toBe('b'.repeat(100));
  });

  it('falls back to original text on translation timeout', async () => {
    mockFetch.mockImplementation(() => {
      const err = new DOMException('The operation was aborted', 'AbortError');
      return Promise.reject(err);
    });

    const result = await extractSearchQuery('山の風景', TEST_REQUEST_ID, TEST_ENV);

    // Should return original text (truncated to 100 chars)
    expect(result).toBe('山の風景');
  });

  it('falls back to original text on translation error', async () => {
    mockFetch.mockResolvedValue(makeErrorResponse(500));

    const result = await extractSearchQuery('Привет мир', TEST_REQUEST_ID, TEST_ENV);

    // Should return original text
    expect(result).toBe('Привет мир');
  });

  it('falls back to original text on network error', async () => {
    mockFetch.mockRejectedValue(new Error('Network error'));

    const result = await extractSearchQuery('こんにちは', TEST_REQUEST_ID, TEST_ENV);

    expect(result).toBe('こんにちは');
  });

  it('truncates input to 200 chars before processing', async () => {
    const longJapanese = '日'.repeat(250);
    mockFetch.mockResolvedValue(makeTranslationSuccessResponse('translated'));

    await extractSearchQuery(longJapanese, TEST_REQUEST_ID, TEST_ENV);

    const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(options.body as string) as { messages: Array<{ content: string }> };
    const messageContent = body.messages[0]?.content ?? '';

    // The text sent to API should be truncated to 200 chars
    const expectedPrefix = 'Translate to English. Reply with ONLY the translation, no quotes or explanation: ';
    const textInMessage = messageContent.replace(expectedPrefix, '');
    expect(textInMessage.length).toBe(200);
  });

  it('logs error when translation fails', async () => {
    const consoleSpy = vi.spyOn(console, 'error');
    mockFetch.mockResolvedValue(makeErrorResponse(500));

    await extractSearchQuery('日本語', TEST_REQUEST_ID, TEST_ENV);

    const logCalls = consoleSpy.mock.calls.filter((call) => {
      const msg = call[0] as string;
      return typeof msg === 'string' && msg.includes('translation_failed');
    });
    expect(logCalls.length).toBe(1);

    const logData = JSON.parse(logCalls[0]![0] as string) as Record<string, unknown>;
    expect(logData['event']).toBe('translation_failed');
    expect(logData['request_id']).toBe(TEST_REQUEST_ID);
  });
});
