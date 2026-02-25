import type { Env } from '../types';

const HAIKU_MODEL = 'claude-haiku-4-5-20251001';
const CLAUDE_API_URL = 'https://api.anthropic.com/v1/messages';
const TIMEOUT_MS = 5_000;

/**
 * Detects if text contains non-Latin script characters.
 * Matches: CJK, Cyrillic, Arabic, Devanagari, Thai, Hebrew, Korean, etc.
 */
export function isNonLatinScript(text: string): boolean {
  // Test each script range separately to avoid misleading-character-class lint error
  const cjkRange = /[\u3000-\u9FFF]/; // CJK Unified Ideographs, symbols
  const katakana = /[\u30A0-\u30FF]/; // Katakana
  const hiragana = /[\u3040-\u309F]/; // Hiragana
  const cyrillic = /[\u0400-\u04FF]/; // Cyrillic
  const arabic = /[\u0600-\u06FF]/; // Arabic
  const devanagari = /[\u0900-\u097F]/; // Devanagari
  const thai = /[\u0E00-\u0E7F]/; // Thai
  const hebrew = /[\u0590-\u05FF]/; // Hebrew
  const korean = /[\uAC00-\uD7AF]/; // Korean Hangul

  return (
    cjkRange.test(text) ||
    katakana.test(text) ||
    hiragana.test(text) ||
    cyrillic.test(text) ||
    arabic.test(text) ||
    devanagari.test(text) ||
    thai.test(text) ||
    hebrew.test(text) ||
    korean.test(text)
  );
}

/**
 * Extracts a search query from card text, translating to English if needed.
 *
 * For Latin text: returns as-is (trimmed, max 100 chars)
 * For non-Latin text: calls Claude Haiku for quick translation
 *
 * Falls back to original text if translation fails.
 */
export async function extractSearchQuery(
  text: string,
  requestId: string,
  env: Env,
): Promise<string> {
  // Clean and truncate input
  const cleaned = text.trim().slice(0, 200);

  if (!isNonLatinScript(cleaned)) {
    // Latin script — use as-is (take first 100 chars for search)
    return cleaned.slice(0, 100);
  }

  // Non-Latin script — translate to English
  try {
    const translated = await translateToEnglish(cleaned, requestId, env);
    return translated.slice(0, 100);
  } catch (error) {
    // Log and fall back to original text
    console.error(
      JSON.stringify({
        event: 'translation_failed',
        request_id: requestId,
        text_length: cleaned.length,
        error: error instanceof Error ? error.message : 'Unknown error',
      }),
    );
    return cleaned.slice(0, 100);
  }
}

/**
 * Translate non-English text to English using Claude Haiku.
 * Minimal prompt for cost efficiency.
 */
async function translateToEnglish(
  text: string,
  requestId: string,
  env: Env,
): Promise<string> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

  const start = Date.now();

  try {
    const res = await fetch(CLAUDE_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: HAIKU_MODEL,
        max_tokens: 100,
        messages: [
          {
            role: 'user',
            content: `Translate to English. Reply with ONLY the translation, no quotes or explanation: ${text}`,
          },
        ],
      }),
      signal: controller.signal,
    });

    const latencyMs = Date.now() - start;

    if (!res.ok) {
      throw new Error(`Translation API returned ${res.status}`);
    }

    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };

    const translated = data.content?.find((b) => b.type === 'text')?.text?.trim() ?? text;

    console.warn(
      JSON.stringify({
        event: 'translation_success',
        request_id: requestId,
        original_length: text.length,
        translated_length: translated.length,
        latency_ms: latencyMs,
      }),
    );

    return translated;
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Translation timed out', { cause: err });
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}
