/**
 * Content Detection Utilities
 *
 * Unicode-block based language detection functions.
 * Each returns a 0–1 confidence score for a given content string.
 */

/**
 * Count characters matching a Unicode range pattern.
 */
function countMatches(content: string, pattern: RegExp): number {
  return (content.match(pattern) || []).length;
}

/**
 * Get non-whitespace character count.
 */
function nonWhitespaceLength(content: string): number {
  return content.replace(/\s/g, '').length;
}

/**
 * Detect Japanese content.
 * Hiragana/Katakana presence → high confidence (0.95).
 * CJK-only (no kana) → lower confidence (0.4) since could be Chinese.
 */
export function detectJapanese(content: string): number {
  const total = nonWhitespaceLength(content);
  if (total === 0) return 0;

  // Hiragana: U+3040-U+309F, Katakana: U+30A0-U+30FF
  const kanaCount = countMatches(content, /[\u3040-\u309f\u30a0-\u30ff]/g);
  if (kanaCount > 0) {
    const kanaRatio = kanaCount / total;
    // Even a small amount of kana is a strong Japanese signal
    return Math.min(0.95, 0.5 + kanaRatio);
  }

  // CJK without kana — could be Chinese
  const cjkCount = countMatches(content, /[\u4e00-\u9fff]/g);
  if (cjkCount > 0) {
    return 0.4 * (cjkCount / total);
  }

  return 0;
}

/**
 * Detect Chinese content.
 * CJK ideographs without Hiragana/Katakana → high confidence (0.85).
 * If kana present, it's likely Japanese, not Chinese.
 */
export function detectChinese(content: string): number {
  const total = nonWhitespaceLength(content);
  if (total === 0) return 0;

  const kanaCount = countMatches(content, /[\u3040-\u309f\u30a0-\u30ff]/g);
  if (kanaCount > 0) return 0; // Kana present → Japanese, not Chinese

  const cjkCount = countMatches(content, /[\u4e00-\u9fff]/g);
  if (cjkCount === 0) return 0;

  const cjkRatio = cjkCount / total;
  return Math.min(0.85, cjkRatio * 1.2);
}

/**
 * Detect Korean content (Hangul block U+AC00-U+D7AF, Jamo U+1100-U+11FF).
 */
export function detectKorean(content: string): number {
  const total = nonWhitespaceLength(content);
  if (total === 0) return 0;

  const hangulCount = countMatches(content, /[\uac00-\ud7af\u1100-\u11ff]/g);
  if (hangulCount === 0) return 0;

  const hangulRatio = hangulCount / total;
  return Math.min(0.95, hangulRatio * 1.2);
}

/**
 * Detect Devanagari script content (Hindi, Sanskrit, Marathi, etc.).
 * Devanagari block: U+0900-U+097F.
 */
export function detectDevanagari(content: string): number {
  const total = nonWhitespaceLength(content);
  if (total === 0) return 0;

  const devanagariCount = countMatches(content, /[\u0900-\u097f]/g);
  if (devanagariCount === 0) return 0;

  const ratio = devanagariCount / total;
  return Math.min(0.90, ratio * 1.2);
}

/**
 * Detect Arabic script content (Arabic, Persian, Urdu, etc.).
 * Arabic block: U+0600-U+06FF, Arabic Supplement: U+0750-U+077F.
 */
export function detectArabicScript(content: string): number {
  const total = nonWhitespaceLength(content);
  if (total === 0) return 0;

  const arabicCount = countMatches(content, /[\u0600-\u06ff\u0750-\u077f]/g);
  if (arabicCount === 0) return 0;

  const ratio = arabicCount / total;
  return Math.min(0.90, ratio * 1.2);
}

/**
 * Detect Cyrillic script content (Russian, Ukrainian, Serbian, Bulgarian, etc.).
 * Cyrillic block: U+0400-U+04FF.
 */
export function detectCyrillic(content: string): number {
  const total = nonWhitespaceLength(content);
  if (total === 0) return 0;

  const cyrillicCount = countMatches(content, /[\u0400-\u04ff]/g);
  if (cyrillicCount === 0) return 0;

  const ratio = cyrillicCount / total;
  return Math.min(0.90, ratio * 1.2);
}

/**
 * Detection result for a single language.
 */
export interface DetectionResult {
  langCode: string;
  confidence: number;
}

/**
 * Content language detection result combining user hint with auto-detection.
 */
export interface ContentLanguageResult {
  langCode: string | null;
  confidence: number;
  source: 'detection' | 'user_hint';
}

/**
 * Run all language detectors and return ranked results.
 * Only returns results above minConfidence threshold.
 */
export function detectAllLanguages(
  content: string,
  minConfidence = 0.1,
): DetectionResult[] {
  const detectors: Array<{ langCode: string; detect: (c: string) => number }> = [
    { langCode: 'ja', detect: detectJapanese },
    { langCode: 'zh', detect: detectChinese },
    { langCode: 'ko', detect: detectKorean },
    { langCode: 'hi', detect: detectDevanagari },
    { langCode: 'ar', detect: detectArabicScript },
    { langCode: 'ru', detect: detectCyrillic },
  ];

  return detectors
    .map(({ langCode, detect }) => ({ langCode, confidence: detect(content) }))
    .filter((r) => r.confidence >= minConfidence)
    .sort((a, b) => b.confidence - a.confidence);
}

/**
 * Detect content language, combining user hint with auto-detection.
 * - If `userHint` provided → return it (confidence 1.0, source 'user_hint')
 * - Otherwise → run `detectAllLanguages()`, return top result if confidence ≥ 0.3
 * - Returns null langCode if neither hint nor detection yields a result
 */
export function detectContentLanguage(
  content: string,
  userHint?: string,
): ContentLanguageResult {
  if (userHint) {
    return { langCode: userHint, confidence: 1.0, source: 'user_hint' };
  }

  const [top] = detectAllLanguages(content, 0.3);
  if (top) {
    return { langCode: top.langCode, confidence: top.confidence, source: 'detection' };
  }

  return { langCode: null, confidence: 0, source: 'detection' };
}

/**
 * Build language instruction string for non-LANG domain prompts.
 * Receives already-resolved values — no fallback logic inside.
 *
 * @param detectedLang - Result from `detectContentLanguage()`
 * @param resolvedOutputLanguage - The resolved output language (from request → user setting → null)
 */
export function buildLanguageInstruction(
  detectedLang: ContentLanguageResult,
  resolvedOutputLanguage: string | null,
): string {
  if (resolvedOutputLanguage) {
    return `Generate all card content (front, back, notes, examples) in ${resolvedOutputLanguage}. The source content may be in a different language — extract and present concepts in ${resolvedOutputLanguage}. Tags (namespace::value) and image_search_query MUST remain in English.`;
  }

  if (detectedLang.langCode) {
    return `Generate all card content in ${detectedLang.langCode}. Tags (namespace::value) and image_search_query MUST remain in English.`;
  }

  return 'Generate all card content in the same language as the source content. Tags (namespace::value) and image_search_query MUST remain in English.';
}
