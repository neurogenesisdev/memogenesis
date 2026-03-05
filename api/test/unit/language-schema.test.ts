import { describe, it, expect } from 'vitest';
import { GenerateRequestSchema, Bcp47Schema } from '../../src/lib/validation/cards';

describe('Bcp47Schema', () => {
  it('accepts simple two-letter codes', () => {
    expect(Bcp47Schema.safeParse('en').success).toBe(true);
    expect(Bcp47Schema.safeParse('ja').success).toBe(true);
    expect(Bcp47Schema.safeParse('fr').success).toBe(true);
  });

  it('accepts three-letter codes', () => {
    expect(Bcp47Schema.safeParse('yue').success).toBe(true);
  });

  it('accepts codes with region subtags', () => {
    expect(Bcp47Schema.safeParse('zh-TW').success).toBe(true);
    expect(Bcp47Schema.safeParse('pt-BR').success).toBe(true);
    expect(Bcp47Schema.safeParse('en-US').success).toBe(true);
  });

  it('rejects invalid codes', () => {
    expect(Bcp47Schema.safeParse('').success).toBe(false);
    expect(Bcp47Schema.safeParse('x').success).toBe(false);
    expect(Bcp47Schema.safeParse('toolong').success).toBe(false);
    expect(Bcp47Schema.safeParse('en_US').success).toBe(false); // underscore not allowed
    expect(Bcp47Schema.safeParse('EN').success).toBe(false); // uppercase not allowed for primary
  });
});

describe('GenerateRequestSchema — language fields', () => {
  const baseRequest = {
    content: 'Test content',
    content_type: 'text',
    domain: 'general',
    product_source: 'web_app',
  };

  it('accepts request without language fields (backward compatible)', () => {
    const result = GenerateRequestSchema.safeParse(baseRequest);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.source_language).toBeUndefined();
      expect(result.data.output_language).toBeUndefined();
    }
  });

  it('accepts request with source_language', () => {
    const result = GenerateRequestSchema.safeParse({
      ...baseRequest,
      source_language: 'ja',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.source_language).toBe('ja');
    }
  });

  it('accepts request with output_language', () => {
    const result = GenerateRequestSchema.safeParse({
      ...baseRequest,
      output_language: 'es',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.output_language).toBe('es');
    }
  });

  it('accepts request with both language fields', () => {
    const result = GenerateRequestSchema.safeParse({
      ...baseRequest,
      source_language: 'en',
      output_language: 'ja',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.source_language).toBe('en');
      expect(result.data.output_language).toBe('ja');
    }
  });

  it('rejects invalid source_language', () => {
    const result = GenerateRequestSchema.safeParse({
      ...baseRequest,
      source_language: 'not-valid-123',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid output_language', () => {
    const result = GenerateRequestSchema.safeParse({
      ...baseRequest,
      output_language: '',
    });
    expect(result.success).toBe(false);
  });

  it('accepts BCP-47 with region subtag', () => {
    const result = GenerateRequestSchema.safeParse({
      ...baseRequest,
      output_language: 'zh-TW',
    });
    expect(result.success).toBe(true);
  });
});
