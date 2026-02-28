import { describe, it, expect } from 'vitest';
import { GenerateRequestSchema } from '../../../src/lib/validation/cards';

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
