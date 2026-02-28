import { describe, it, expect } from 'vitest';
import { DeleteAccountSchema } from '../../../src/lib/validation/account';

describe('DeleteAccountSchema', () => {
  it('accepts valid request with confirm: true', () => {
    const result = DeleteAccountSchema.safeParse({
      product_source: 'web_app',
      confirm: true,
    });
    expect(result.success).toBe(true);
  });

  it('rejects request without confirm', () => {
    const result = DeleteAccountSchema.safeParse({
      product_source: 'web_app',
    });
    expect(result.success).toBe(false);
  });

  it('rejects request with confirm: false', () => {
    const result = DeleteAccountSchema.safeParse({
      product_source: 'web_app',
      confirm: false,
    });
    expect(result.success).toBe(false);
  });

  it('rejects request without product_source', () => {
    const result = DeleteAccountSchema.safeParse({
      confirm: true,
    });
    expect(result.success).toBe(false);
  });

  it('rejects unknown fields (strict mode)', () => {
    const result = DeleteAccountSchema.safeParse({
      product_source: 'web_app',
      confirm: true,
      extra: 'field',
    });
    expect(result.success).toBe(false);
  });

  it('accepts all valid product_source values', () => {
    for (const source of ['anki_addon', 'browser_extension', 'android_app', 'api', 'web_app']) {
      const result = DeleteAccountSchema.safeParse({
        product_source: source,
        confirm: true,
      });
      expect(result.success).toBe(true);
    }
  });
});
