import { describe, it, expect } from 'vitest';
import {
  detectContentLanguage,
  buildLanguageInstruction,
  type ContentLanguageResult,
} from '../../src/lib/prompts/hooks/detection';

// ---------------------------------------------------------------------------
// detectContentLanguage
// ---------------------------------------------------------------------------

describe('detectContentLanguage', () => {
  describe('user hint override', () => {
    it('returns user hint when provided', () => {
      const result = detectContentLanguage('Hello world', 'fr');
      expect(result).toEqual({
        langCode: 'fr',
        confidence: 1.0,
        source: 'user_hint',
      });
    });

    it('returns user hint even when content is in a different language', () => {
      const result = detectContentLanguage('これはテストです', 'en');
      expect(result).toEqual({
        langCode: 'en',
        confidence: 1.0,
        source: 'user_hint',
      });
    });
  });

  describe('auto-detection for non-Latin scripts', () => {
    it('detects Japanese content', () => {
      const result = detectContentLanguage('食べ物について学びましょう。日本語のテスト。');
      expect(result.langCode).toBe('ja');
      expect(result.confidence).toBeGreaterThanOrEqual(0.3);
      expect(result.source).toBe('detection');
    });

    it('detects Chinese content', () => {
      const result = detectContentLanguage('这是一个中文测试内容关于学习');
      expect(result.langCode).toBe('zh');
      expect(result.confidence).toBeGreaterThanOrEqual(0.3);
      expect(result.source).toBe('detection');
    });

    it('detects Korean content', () => {
      const result = detectContentLanguage('한국어 테스트 콘텐츠입니다');
      expect(result.langCode).toBe('ko');
      expect(result.confidence).toBeGreaterThanOrEqual(0.3);
      expect(result.source).toBe('detection');
    });

    it('detects Arabic content', () => {
      const result = detectContentLanguage('هذا محتوى اختبار باللغة العربية');
      expect(result.langCode).toBe('ar');
      expect(result.confidence).toBeGreaterThanOrEqual(0.3);
      expect(result.source).toBe('detection');
    });

    it('detects Russian/Cyrillic content', () => {
      const result = detectContentLanguage('Это тестовое содержимое на русском языке');
      expect(result.langCode).toBe('ru');
      expect(result.confidence).toBeGreaterThanOrEqual(0.3);
      expect(result.source).toBe('detection');
    });

    it('detects Hindi/Devanagari content', () => {
      const result = detectContentLanguage('यह हिंदी में एक परीक्षण सामग्री है');
      expect(result.langCode).toBe('hi');
      expect(result.confidence).toBeGreaterThanOrEqual(0.3);
      expect(result.source).toBe('detection');
    });
  });

  describe('Latin-script fallback', () => {
    it('returns null langCode for English text', () => {
      const result = detectContentLanguage('This is a test about biology and cells.');
      expect(result.langCode).toBeNull();
      expect(result.confidence).toBe(0);
      expect(result.source).toBe('detection');
    });

    it('returns null langCode for French text (Latin script)', () => {
      const result = detectContentLanguage('Ceci est un test en français.');
      expect(result.langCode).toBeNull();
      expect(result.confidence).toBe(0);
      expect(result.source).toBe('detection');
    });

    it('returns null langCode for empty content', () => {
      const result = detectContentLanguage('');
      expect(result.langCode).toBeNull();
    });
  });
});

// ---------------------------------------------------------------------------
// buildLanguageInstruction
// ---------------------------------------------------------------------------

describe('buildLanguageInstruction', () => {
  it('returns explicit output language instruction when resolvedOutputLanguage is provided', () => {
    const detected: ContentLanguageResult = { langCode: 'ja', confidence: 0.9, source: 'detection' };
    const instruction = buildLanguageInstruction(detected, 'ja');
    expect(instruction).toContain('Generate all card content');
    expect(instruction).toContain('in ja');
    expect(instruction).toContain('Tags (namespace::value) and image_search_query MUST remain in English');
  });

  it('uses detected language when no output language specified', () => {
    const detected: ContentLanguageResult = { langCode: 'ko', confidence: 0.8, source: 'detection' };
    const instruction = buildLanguageInstruction(detected, null);
    expect(instruction).toContain('Generate all card content in ko');
    expect(instruction).toContain('Tags');
  });

  it('falls back to "same language as source" when neither is available', () => {
    const detected: ContentLanguageResult = { langCode: null, confidence: 0, source: 'detection' };
    const instruction = buildLanguageInstruction(detected, null);
    expect(instruction).toContain('same language as the source content');
    expect(instruction).toContain('Tags');
  });

  it('output_language takes precedence over detected language', () => {
    const detected: ContentLanguageResult = { langCode: 'ja', confidence: 0.9, source: 'detection' };
    const instruction = buildLanguageInstruction(detected, 'en');
    expect(instruction).toContain('in en');
    expect(instruction).toContain('may be in a different language');
  });
});
