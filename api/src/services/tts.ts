import type { Env } from '../types';
import type { TTSVoice } from '../lib/validation/assets';

const OPENAI_TTS_URL = 'https://api.openai.com/v1/audio/speech';
const TTS_MODEL = 'tts-1';
const TIMEOUT_MS = 15_000;

export interface TTSRequest {
  text: string;
  voice: TTSVoice;
  language: string;
  speed: number;
  requestId: string;
}

export interface TTSResult {
  url: string; // Proxy URL: /assets/tts/{cacheKey}
  cacheKey: string;
  cacheHit: boolean;
  characterCount: number; // 0 if cache hit, text.length if miss
}

export class TTSError extends Error {
  constructor(
    message: string,
    public readonly code: 'TTS_TIMEOUT' | 'TTS_UNAVAILABLE' | 'TTS_REQUEST_ERROR',
  ) {
    super(message);
    this.name = 'TTSError';
  }
}

/**
 * Generate a cache key from TTS parameters.
 * Uses SHA-256 hash of text + voice + language.
 */
export async function generateCacheKey(
  text: string,
  voice: string,
  language: string,
  speed: number = 1.0,
): Promise<string> {
  const input = `${text}|${voice}|${language}|${speed}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Generate TTS audio with R2 caching.
 *
 * - Checks R2 cache first using SHA256(text + voice + language)
 * - If cache hit, returns proxy URL immediately
 * - If cache miss, calls OpenAI TTS API (15s timeout)
 * - Stores result in R2 for future requests
 * - Returns proxy URL: /assets/tts/{cacheKey}
 */
export async function generateTTS(
  request: TTSRequest,
  env: Env,
): Promise<TTSResult> {
  const start = Date.now();
  const cacheKey = await generateCacheKey(request.text, request.voice, request.language, request.speed);

  // Check cache first
  const cached = await env.TTS_CACHE.head(cacheKey);
  if (cached) {
    logCall(request, {
      status: 'success',
      cacheHit: true,
      characterCount: 0,
      latencyMs: Date.now() - start,
    });

    return {
      url: `/assets/tts/${cacheKey}`,
      cacheKey,
      cacheHit: true,
      characterCount: 0,
    };
  }

  // Cache miss — call OpenAI TTS API
  const result = await callOpenAITTS(request, env);
  const latencyMs = Date.now() - start;

  if (result.type === 'timeout') {
    logCall(request, {
      status: 'error',
      errorCode: 'TTS_TIMEOUT',
      latencyMs,
    });
    throw new TTSError('TTS generation timed out', 'TTS_TIMEOUT');
  }

  if (result.type === 'error') {
    logCall(request, {
      status: 'error',
      errorCode: result.code,
      latencyMs,
    });
    throw new TTSError(result.message, result.code);
  }

  // Store in R2 cache
  await env.TTS_CACHE.put(cacheKey, result.audioData, {
    httpMetadata: {
      contentType: 'audio/mpeg',
    },
    customMetadata: {
      voice: request.voice,
      language: request.language,
      textLength: request.text.length.toString(),
      createdAt: new Date().toISOString(),
    },
  });

  logCall(request, {
    status: 'success',
    cacheHit: false,
    characterCount: request.text.length,
    latencyMs,
  });

  return {
    url: `/assets/tts/${cacheKey}`,
    cacheKey,
    cacheHit: false,
    characterCount: request.text.length,
  };
}

/**
 * Get cached TTS audio from R2.
 * Returns null if not found.
 */
export async function getCachedTTS(
  cacheKey: string,
  env: Env,
): Promise<{ data: ReadableStream; contentType: string } | null> {
  const object = await env.TTS_CACHE.get(cacheKey);
  if (!object) {
    return null;
  }

  return {
    data: object.body,
    contentType: object.httpMetadata?.contentType ?? 'audio/mpeg',
  };
}

// --- Internal helpers ---

type TTSAPIResult =
  | { type: 'success'; audioData: ArrayBuffer }
  | { type: 'timeout' }
  | { type: 'error'; code: 'TTS_UNAVAILABLE' | 'TTS_REQUEST_ERROR'; message: string };

async function callOpenAITTS(
  request: TTSRequest,
  env: Env,
): Promise<TTSAPIResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(OPENAI_TTS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: TTS_MODEL,
        input: request.text,
        voice: request.voice,
        speed: request.speed,
        response_format: 'mp3',
      }),
      signal: controller.signal,
    });

    if (res.status >= 500) {
      return { type: 'error', code: 'TTS_UNAVAILABLE', message: 'OpenAI TTS service unavailable' };
    }

    if (res.status >= 400) {
      const errorBody = await res.text();
      console.error(JSON.stringify({
        event: 'openai_tts_client_error',
        status: res.status,
        error_body: errorBody,
      }));
      return { type: 'error', code: 'TTS_REQUEST_ERROR', message: 'TTS generation failed' };
    }

    const audioData = await res.arrayBuffer();
    return { type: 'success', audioData };
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { type: 'timeout' };
    }
    // Network errors
    return { type: 'error', code: 'TTS_UNAVAILABLE', message: 'TTS service unavailable' };
  } finally {
    clearTimeout(timeoutId);
  }
}

interface LogData {
  status: 'success' | 'error';
  errorCode?: string;
  cacheHit?: boolean;
  characterCount?: number;
  latencyMs: number;
}

function logCall(request: TTSRequest, data: LogData): void {
  console.warn(
    JSON.stringify({
      event: 'tts_api_call',
      request_id: request.requestId,
      voice: request.voice,
      language: request.language,
      text_length: request.text.length,
      cache_hit: data.cacheHit,
      character_count: data.characterCount,
      latency_ms: data.latencyMs,
      status: data.status,
      ...(data.errorCode ? { error_code: data.errorCode } : {}),
    }),
  );
}
