import { describe, it, expect } from 'vitest';
import { GenerateRequestSchema, GenerateOptionsSchema } from '../../../src/lib/validation/cards';

describe('GenerateRequestSchema — user_guidance field', () => {
  const validBase = {
    content: 'Some study material about biology',
    content_type: 'text',
    domain: 'general',
    product_source: 'web_app',
  };

  it('accepts request with valid user_guidance', () => {
    const result = GenerateRequestSchema.safeParse({
      ...validBase,
      user_guidance: 'Focus on cell biology and mitosis',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.user_guidance).toBe('Focus on cell biology and mitosis');
    }
  });

  it('accepts request without user_guidance (optional)', () => {
    const result = GenerateRequestSchema.safeParse(validBase);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.user_guidance).toBeUndefined();
    }
  });

  it('rejects user_guidance exceeding 500 characters', () => {
    const result = GenerateRequestSchema.safeParse({
      ...validBase,
      user_guidance: 'x'.repeat(501),
    });
    expect(result.success).toBe(false);
  });

  it('accepts user_guidance at exactly 500 characters', () => {
    const result = GenerateRequestSchema.safeParse({
      ...validBase,
      user_guidance: 'x'.repeat(500),
    });
    expect(result.success).toBe(true);
  });

  it('rejects non-string user_guidance', () => {
    const result = GenerateRequestSchema.safeParse({
      ...validBase,
      user_guidance: 42,
    });
    expect(result.success).toBe(false);
  });
});

describe('GenerateOptionsSchema — difficulty field', () => {
  it('defaults to intermediate when omitted', () => {
    const result = GenerateOptionsSchema.safeParse({
      max_cards: 10,
      card_style: 'mixed',
      include_context: false,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.difficulty).toBe('intermediate');
    }
  });

  it('accepts valid difficulty value (backward compat)', () => {
    const result = GenerateOptionsSchema.safeParse({
      max_cards: 10,
      card_style: 'mixed',
      difficulty: 'beginner',
      include_context: false,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.difficulty).toBe('beginner');
    }
  });

  it('rejects unknown difficulty value', () => {
    const result = GenerateOptionsSchema.safeParse({
      max_cards: 10,
      card_style: 'mixed',
      difficulty: 'expert',
      include_context: false,
    });
    expect(result.success).toBe(false);
  });
});

describe('GenerateRequestSchema — content_type-specific validation', () => {
  const base = {
    domain: 'general',
    product_source: 'web_app',
  };

  describe('text content_type', () => {
    it('enforces min 10 characters', () => {
      const result = GenerateRequestSchema.safeParse({
        ...base,
        content: 'short',
        content_type: 'text',
      });
      expect(result.success).toBe(false);
    });

    it('enforces 100KB max', () => {
      const result = GenerateRequestSchema.safeParse({
        ...base,
        content: 'a'.repeat(102_401),
        content_type: 'text',
      });
      expect(result.success).toBe(false);
    });

    it('accepts valid text content', () => {
      const result = GenerateRequestSchema.safeParse({
        ...base,
        content: 'Some study material about biology that is long enough',
        content_type: 'text',
      });
      expect(result.success).toBe(true);
    });
  });

  describe('prompt content_type', () => {
    it('enforces min 10 characters', () => {
      const result = GenerateRequestSchema.safeParse({
        ...base,
        content: 'short',
        content_type: 'prompt',
      });
      expect(result.success).toBe(false);
    });

    it('enforces 100KB max', () => {
      const result = GenerateRequestSchema.safeParse({
        ...base,
        content: 'a'.repeat(102_401),
        content_type: 'prompt',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('url content_type', () => {
    it('accepts valid http URL', () => {
      const result = GenerateRequestSchema.safeParse({
        ...base,
        content: 'http://example.com/article',
        content_type: 'url',
      });
      expect(result.success).toBe(true);
    });

    it('accepts valid https URL', () => {
      const result = GenerateRequestSchema.safeParse({
        ...base,
        content: 'https://example.com/article',
        content_type: 'url',
      });
      expect(result.success).toBe(true);
    });

    it('rejects ftp URL', () => {
      const result = GenerateRequestSchema.safeParse({
        ...base,
        content: 'ftp://example.com/file',
        content_type: 'url',
      });
      expect(result.success).toBe(false);
    });

    it('rejects javascript: URL', () => {
      const result = GenerateRequestSchema.safeParse({
        ...base,
        content: 'javascript:alert(1)',
        content_type: 'url',
      });
      expect(result.success).toBe(false);
    });

    it('rejects data: URL', () => {
      const result = GenerateRequestSchema.safeParse({
        ...base,
        content: 'data:text/html,<h1>hi</h1>',
        content_type: 'url',
      });
      expect(result.success).toBe(false);
    });

    it('rejects URL exceeding 2048 chars', () => {
      const result = GenerateRequestSchema.safeParse({
        ...base,
        content: 'https://example.com/' + 'a'.repeat(2040),
        content_type: 'url',
      });
      expect(result.success).toBe(false);
    });

    it('rejects non-URL string', () => {
      const result = GenerateRequestSchema.safeParse({
        ...base,
        content: 'not a url at all',
        content_type: 'url',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('pdf content_type', () => {
    it('accepts valid base64 string of sufficient length', () => {
      // Generate a valid-looking base64 string (100+ chars)
      const result = GenerateRequestSchema.safeParse({
        ...base,
        content: 'A'.repeat(200),
        content_type: 'pdf',
      });
      expect(result.success).toBe(true);
    });

    it('rejects content shorter than 100 chars', () => {
      const result = GenerateRequestSchema.safeParse({
        ...base,
        content: 'A'.repeat(50),
        content_type: 'pdf',
      });
      expect(result.success).toBe(false);
    });

    it('rejects oversized content (>~13.9MB)', () => {
      const result = GenerateRequestSchema.safeParse({
        ...base,
        content: 'A'.repeat(14_680_065),
        content_type: 'pdf',
      });
      expect(result.success).toBe(false);
    });
  });
});

describe('GenerateRequestSchema — target_language field', () => {
  const validBase = {
    content: 'Some study material about biology',
    content_type: 'text',
    domain: 'general',
    product_source: 'web_app',
  };

  it('accepts valid BCP-47 language code "fr"', () => {
    const result = GenerateRequestSchema.safeParse({
      ...validBase,
      target_language: 'fr',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.target_language).toBe('fr');
    }
  });

  it('accepts valid BCP-47 language code with region subtag "zh-TW"', () => {
    const result = GenerateRequestSchema.safeParse({
      ...validBase,
      target_language: 'zh-TW',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.target_language).toBe('zh-TW');
    }
  });

  it('target_language is optional — undefined when omitted', () => {
    const result = GenerateRequestSchema.safeParse(validBase);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.target_language).toBeUndefined();
    }
  });

  it('rejects invalid BCP-47 code with special characters', () => {
    const result = GenerateRequestSchema.safeParse({
      ...validBase,
      target_language: 'invalid!',
    });
    expect(result.success).toBe(false);
  });

  it('rejects empty string', () => {
    const result = GenerateRequestSchema.safeParse({
      ...validBase,
      target_language: '',
    });
    expect(result.success).toBe(false);
  });
});

describe('GenerateRequestSchema — existing_card_fronts field', () => {
  const validBase = {
    content: 'Some study material about biology',
    content_type: 'text',
    domain: 'general',
    product_source: 'anki_addon',
  };

  it('accepts request with valid existing_card_fronts array', () => {
    const result = GenerateRequestSchema.safeParse({
      ...validBase,
      existing_card_fronts: ['What is mitosis?', 'Define osmosis'],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.existing_card_fronts).toEqual([
        'What is mitosis?',
        'Define osmosis',
      ]);
    }
  });

  it('accepts request without existing_card_fronts (optional)', () => {
    const result = GenerateRequestSchema.safeParse(validBase);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.existing_card_fronts).toBeUndefined();
    }
  });

  it('accepts empty array', () => {
    const result = GenerateRequestSchema.safeParse({
      ...validBase,
      existing_card_fronts: [],
    });
    expect(result.success).toBe(true);
  });

  it('rejects array exceeding 200 items', () => {
    const fronts = Array.from({ length: 201 }, (_, i) => `Card ${i}`);
    const result = GenerateRequestSchema.safeParse({
      ...validBase,
      existing_card_fronts: fronts,
    });
    expect(result.success).toBe(false);
  });

  it('accepts array at exactly 200 items', () => {
    const fronts = Array.from({ length: 200 }, (_, i) => `Card ${i}`);
    const result = GenerateRequestSchema.safeParse({
      ...validBase,
      existing_card_fronts: fronts,
    });
    expect(result.success).toBe(true);
  });

  it('rejects individual front exceeding 500 characters', () => {
    const result = GenerateRequestSchema.safeParse({
      ...validBase,
      existing_card_fronts: ['x'.repeat(501)],
    });
    expect(result.success).toBe(false);
  });

  it('accepts individual front at exactly 500 characters', () => {
    const result = GenerateRequestSchema.safeParse({
      ...validBase,
      existing_card_fronts: ['x'.repeat(500)],
    });
    expect(result.success).toBe(true);
  });

  it('rejects non-array value', () => {
    const result = GenerateRequestSchema.safeParse({
      ...validBase,
      existing_card_fronts: 'not an array',
    });
    expect(result.success).toBe(false);
  });
});
