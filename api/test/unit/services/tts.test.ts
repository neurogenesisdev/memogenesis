import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { generateCacheKey, generateTTS, getCachedTTS, TTSError } from '../../../src/services/tts';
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

const mockR2Bucket = {
  head: vi.fn(),
  get: vi.fn(),
  put: vi.fn(),
};

const TEST_ENV = {
  OPENAI_API_KEY: 'test-openai-key',
  TTS_CACHE: mockR2Bucket,
} as unknown as Env;

const TEST_REQUEST = {
  text: 'Hello world',
  voice: 'alloy' as const,
  language: 'en',
  speed: 1.0,
  requestId: '550e8400-e29b-41d4-a716-446655440000',
};

function makeTTSSuccessResponse() {
  return {
    ok: true,
    status: 200,
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(100)),
  };
}

function makeErrorResponse(status: number) {
  return {
    ok: false,
    status,
    text: () => Promise.resolve('{"error": {"message": "API error"}}'),
  };
}

// --- Tests ---

describe('generateCacheKey', () => {
  it('returns deterministic SHA256 for same input', async () => {
    const key1 = await generateCacheKey('Hello', 'alloy', 'en');
    const key2 = await generateCacheKey('Hello', 'alloy', 'en');

    expect(key1).toBe(key2);
    expect(key1).toMatch(/^[a-f0-9]{64}$/); // SHA256 hex
  });

  it('returns different keys for different text', async () => {
    const key1 = await generateCacheKey('Hello', 'alloy', 'en');
    const key2 = await generateCacheKey('World', 'alloy', 'en');

    expect(key1).not.toBe(key2);
  });

  it('returns different keys for different voice', async () => {
    const key1 = await generateCacheKey('Hello', 'alloy', 'en');
    const key2 = await generateCacheKey('Hello', 'nova', 'en');

    expect(key1).not.toBe(key2);
  });

  it('returns different keys for different language', async () => {
    const key1 = await generateCacheKey('Hello', 'alloy', 'en');
    const key2 = await generateCacheKey('Hello', 'alloy', 'ja');

    expect(key1).not.toBe(key2);
  });

  it('returns different keys for different speed', async () => {
    const key1 = await generateCacheKey('Hello', 'alloy', 'en', 1.0);
    const key2 = await generateCacheKey('Hello', 'alloy', 'en', 0.75);

    expect(key1).not.toBe(key2);
  });
});

describe('generateTTS', () => {
  beforeEach(() => {
    mockR2Bucket.head.mockReset();
    mockR2Bucket.get.mockReset();
    mockR2Bucket.put.mockReset();
    mockFetch.mockReset();
  });

  it('calls OpenAI API and stores in R2 on cache miss', async () => {
    mockR2Bucket.head.mockResolvedValue(null); // Cache miss
    mockR2Bucket.put.mockResolvedValue(undefined);
    mockFetch.mockResolvedValue(makeTTSSuccessResponse());

    const result = await generateTTS(TEST_REQUEST, TEST_ENV);

    expect(result.cacheHit).toBe(false);
    expect(result.characterCount).toBe(TEST_REQUEST.text.length);
    expect(result.url).toMatch(/^\/assets\/tts\/[a-f0-9]{64}$/);
    expect(result.cacheKey).toMatch(/^[a-f0-9]{64}$/);

    // Verify OpenAI API was called
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.openai.com/v1/audio/speech');
    expect(options.method).toBe('POST');

    const headers = options.headers as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer test-openai-key');

    // Verify R2 put was called
    expect(mockR2Bucket.put).toHaveBeenCalledTimes(1);
  });

  it('returns cached result without API call on cache hit', async () => {
    mockR2Bucket.head.mockResolvedValue({ size: 100 }); // Cache hit

    const result = await generateTTS(TEST_REQUEST, TEST_ENV);

    expect(result.cacheHit).toBe(true);
    expect(result.characterCount).toBe(0);
    expect(result.url).toMatch(/^\/assets\/tts\/[a-f0-9]{64}$/);

    // Verify OpenAI API was NOT called
    expect(mockFetch).not.toHaveBeenCalled();
    // Verify R2 put was NOT called
    expect(mockR2Bucket.put).not.toHaveBeenCalled();
  });

  it('throws TTS_TIMEOUT on abort', async () => {
    mockR2Bucket.head.mockResolvedValue(null);
    mockFetch.mockImplementation(() => {
      const err = new DOMException('The operation was aborted', 'AbortError');
      return Promise.reject(err);
    });

    await expect(generateTTS(TEST_REQUEST, TEST_ENV)).rejects.toThrow(TTSError);
    await expect(generateTTS(TEST_REQUEST, TEST_ENV)).rejects.toMatchObject({
      code: 'TTS_TIMEOUT',
    });
  });

  it('throws TTS_REQUEST_ERROR on 4xx response', async () => {
    mockR2Bucket.head.mockResolvedValue(null);
    mockFetch.mockResolvedValue(makeErrorResponse(400));

    await expect(generateTTS(TEST_REQUEST, TEST_ENV)).rejects.toThrow(TTSError);
    await expect(generateTTS(TEST_REQUEST, TEST_ENV)).rejects.toMatchObject({
      code: 'TTS_REQUEST_ERROR',
    });
  });

  it('throws TTS_UNAVAILABLE on 5xx response', async () => {
    mockR2Bucket.head.mockResolvedValue(null);
    mockFetch.mockResolvedValue(makeErrorResponse(500));

    await expect(generateTTS(TEST_REQUEST, TEST_ENV)).rejects.toThrow(TTSError);
    await expect(generateTTS(TEST_REQUEST, TEST_ENV)).rejects.toMatchObject({
      code: 'TTS_UNAVAILABLE',
    });
  });

  it('sends correct body to OpenAI API', async () => {
    mockR2Bucket.head.mockResolvedValue(null);
    mockR2Bucket.put.mockResolvedValue(undefined);
    mockFetch.mockResolvedValue(makeTTSSuccessResponse());

    await generateTTS(TEST_REQUEST, TEST_ENV);

    const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(options.body as string) as Record<string, unknown>;

    expect(body['model']).toBe('tts-1');
    expect(body['input']).toBe('Hello world');
    expect(body['voice']).toBe('alloy');
    expect(body['speed']).toBe(1.0);
    expect(body['response_format']).toBe('mp3');
  });
});

describe('getCachedTTS', () => {
  beforeEach(() => {
    mockR2Bucket.get.mockReset();
  });

  it('returns stream and contentType when object exists', async () => {
    const mockStream = new ReadableStream();
    mockR2Bucket.get.mockResolvedValue({
      body: mockStream,
      httpMetadata: { contentType: 'audio/mpeg' },
    });

    const result = await getCachedTTS('abc123', TEST_ENV);

    expect(result).not.toBeNull();
    expect(result?.data).toBe(mockStream);
    expect(result?.contentType).toBe('audio/mpeg');
  });

  it('returns default contentType when httpMetadata is missing', async () => {
    const mockStream = new ReadableStream();
    mockR2Bucket.get.mockResolvedValue({
      body: mockStream,
      httpMetadata: {},
    });

    const result = await getCachedTTS('abc123', TEST_ENV);

    expect(result?.contentType).toBe('audio/mpeg');
  });

  it('returns null when object does not exist', async () => {
    mockR2Bucket.get.mockResolvedValue(null);

    const result = await getCachedTTS('nonexistent', TEST_ENV);

    expect(result).toBeNull();
  });
});
