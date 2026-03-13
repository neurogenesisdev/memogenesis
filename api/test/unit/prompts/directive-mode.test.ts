/**
 * Directive mode tests — content_type: 'prompt'
 *
 * Tests schema validation, master prompt assembly, and user message builders
 * for directive mode across all 10 domains.
 */
import { describe, it, expect } from 'vitest';
import { GenerateRequestSchema, ContentTypeSchema } from '../../../src/lib/validation/cards';
import { buildMasterPrompt, DIRECTIVE_FIDELITY_RULE, SOURCE_FIDELITY_RULE } from '../../../src/lib/prompts/hooks/master-base';
import { GENERAL_DOMAIN_HOOK, buildGeneralUserMessage } from '../../../src/lib/prompts/hooks/general/general-domain-hook';
import { MED_DOMAIN_HOOK, buildMedUserMessage } from '../../../src/lib/prompts/hooks/med/med-domain-hook';
import { STEM_M_DOMAIN_HOOK } from '../../../src/lib/prompts/hooks/stem-m/stem-m-domain-hook';
import { LANG_DOMAIN_HOOK, buildLangUserMessage } from '../../../src/lib/prompts/hooks/lang/lang-domain-hook';
import { getHook } from '../../../src/lib/prompts/hooks/hook-registry';
import type { LangHook } from '../../../src/lib/prompts/hooks/types';

// ---------------------------------------------------------------------------
// Schema validation
// ---------------------------------------------------------------------------

describe('ContentTypeSchema — prompt value', () => {
  it('accepts "prompt"', () => {
    expect(ContentTypeSchema.safeParse('prompt').success).toBe(true);
  });

  it('still accepts "text", "url", "pdf"', () => {
    expect(ContentTypeSchema.safeParse('text').success).toBe(true);
    expect(ContentTypeSchema.safeParse('url').success).toBe(true);
    expect(ContentTypeSchema.safeParse('pdf').success).toBe(true);
  });

  it('rejects unknown values', () => {
    expect(ContentTypeSchema.safeParse('foo').success).toBe(false);
    expect(ContentTypeSchema.safeParse('directive').success).toBe(false);
  });
});

describe('GenerateRequestSchema — directive mode validation', () => {
  const directiveBase = {
    content_type: 'prompt' as const,
    domain: 'general' as const,
    product_source: 'web_app' as const,
  };

  it('accepts directive with content >= 10 chars', () => {
    const result = GenerateRequestSchema.safeParse({
      ...directiveBase,
      content: 'Japanese directions vocabulary',
    });
    expect(result.success).toBe(true);
  });

  it('accepts directive with exactly 10 chars', () => {
    const result = GenerateRequestSchema.safeParse({
      ...directiveBase,
      content: '1234567890',
    });
    expect(result.success).toBe(true);
  });

  it('rejects directive with content < 10 chars', () => {
    const result = GenerateRequestSchema.safeParse({
      ...directiveBase,
      content: 'short',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const contentIssue = result.error.issues.find((i) => i.path.includes('content'));
      expect(contentIssue?.message).toContain('Directive must be at least 10 characters');
    }
  });

  it('rejects content_type text with content < 10 chars', () => {
    const result = GenerateRequestSchema.safeParse({
      content: 'short',
      content_type: 'text',
      domain: 'general',
      product_source: 'web_app',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const contentIssue = result.error.issues.find((i) => i.path.includes('content'));
      expect(contentIssue?.message).toContain('Content must be at least 10 characters');
    }
  });

  it('allows content_type text with content >= 10 chars', () => {
    const result = GenerateRequestSchema.safeParse({
      content: '1234567890',
      content_type: 'text',
      domain: 'general',
      product_source: 'web_app',
    });
    expect(result.success).toBe(true);
  });

  it('allows content_type url with valid URL (no min-10 enforcement)', () => {
    const result = GenerateRequestSchema.safeParse({
      content: 'https://example.com',
      content_type: 'url',
      domain: 'general',
      product_source: 'web_app',
    });
    expect(result.success).toBe(true);
  });

  it('allows content_type pdf with sufficient base64 (no min-10 enforcement)', () => {
    const result = GenerateRequestSchema.safeParse({
      content: 'A'.repeat(200),
      content_type: 'pdf',
      domain: 'general',
      product_source: 'web_app',
    });
    expect(result.success).toBe(true);
  });

  it('rejects unknown content_type', () => {
    const result = GenerateRequestSchema.safeParse({
      content: 'some content here',
      content_type: 'foo',
      domain: 'general',
      product_source: 'web_app',
    });
    expect(result.success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Master prompt assembly
// ---------------------------------------------------------------------------

describe('buildMasterPrompt — directive mode', () => {
  it('emits DIRECTIVE_FIDELITY_RULE when isDirective is true', () => {
    const prompt = buildMasterPrompt(GENERAL_DOMAIN_HOOK, undefined, undefined, { isDirective: true });
    expect(prompt).toContain('Directive Fidelity');
    expect(prompt).toContain('source_quote to an empty string');
    expect(prompt).not.toContain('Source Fidelity');
  });

  it('emits SOURCE_FIDELITY_RULE when isDirective is false', () => {
    const prompt = buildMasterPrompt(GENERAL_DOMAIN_HOOK, undefined, undefined, { isDirective: false });
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).not.toContain('Directive Fidelity');
  });

  it('emits SOURCE_FIDELITY_RULE when options is undefined (regression guard)', () => {
    const prompt = buildMasterPrompt(GENERAL_DOMAIN_HOOK);
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).not.toContain('Directive Fidelity');
  });

  it('changes role preamble for directive mode', () => {
    const prompt = buildMasterPrompt(GENERAL_DOMAIN_HOOK, undefined, undefined, { isDirective: true });
    expect(prompt).toContain("Generate general knowledge flashcards based on the user's directive");
    expect(prompt).not.toContain('Transform');
  });

  it('uses Transform preamble in normal mode', () => {
    const prompt = buildMasterPrompt(GENERAL_DOMAIN_HOOK);
    expect(prompt).toContain('Transform general knowledge learning content');
  });

  it('works with sub-hooks in directive mode', () => {
    const subHook = getHook('lang', 'ja');
    const prompt = buildMasterPrompt(LANG_DOMAIN_HOOK, subHook, undefined, { isDirective: true });
    expect(prompt).toContain('Directive Fidelity');
    expect(prompt).toContain("Generate language learning flashcards based on the user's directive");
  });
});

// ---------------------------------------------------------------------------
// Domain user message builders — directive mode
// ---------------------------------------------------------------------------

describe('buildGeneralUserMessage — directive mode', () => {
  it('uses "directive" framing when isDirective is true', () => {
    const msg = buildGeneralUserMessage('WWII key battles', {}, undefined, { isDirective: true });
    expect(msg).toContain('based on the following general knowledge directive');
    expect(msg).toContain('Directive:');
    expect(msg).not.toContain('Source content:');
    expect(msg).toContain('WWII key battles');
  });

  it('uses "content" framing when isDirective is false', () => {
    const msg = buildGeneralUserMessage('Some text about WWII', {}, undefined, { isDirective: false });
    expect(msg).toContain('from the following general knowledge content');
    expect(msg).toContain('Source content:');
    expect(msg).not.toContain('Directive:');
  });

  it('uses "content" framing when directiveOptions is undefined (regression)', () => {
    const msg = buildGeneralUserMessage('Some text');
    expect(msg).toContain('from the following general knowledge content');
    expect(msg).toContain('Source content:');
  });
});

describe('buildMedUserMessage — directive mode', () => {
  it('uses "directive" framing when isDirective is true', () => {
    const msg = buildMedUserMessage('Pharmacology basics', {}, undefined, { isDirective: true });
    expect(msg).toContain('based on the following medical directive');
    expect(msg).toContain('Directive:');
    expect(msg).not.toContain('Source content:');
  });

  it('preserves medical disclaimer in directive mode', () => {
    const msg = buildMedUserMessage('Pharmacology basics', {}, undefined, { isDirective: true });
    expect(msg).toContain('educational purposes only');
  });
});

describe('buildLangUserMessage — directive mode', () => {
  const jaHook = getHook('lang', 'ja') as LangHook;
  const defaultOptions = { max_cards: 10, card_style: 'mixed', difficulty: 'intermediate', include_context: true };

  it('uses "directive" framing when isDirective is true', () => {
    const msg = buildLangUserMessage('Japanese directions vocabulary', jaHook, defaultOptions, undefined, { isDirective: true });
    expect(msg).toContain('based on the following');
    expect(msg).toContain('directive');
    expect(msg).toContain('Directive:');
    expect(msg).not.toContain('Source content:');
  });

  it('preserves target language info in directive mode', () => {
    const msg = buildLangUserMessage('Japanese directions vocabulary', jaHook, defaultOptions, undefined, { isDirective: true });
    expect(msg).toContain('Target language:');
    expect(msg).toContain('(ja)');
    expect(msg).toContain('The directive describes what');
  });

  it('preserves source language in directive mode', () => {
    const msg = buildLangUserMessage('Japanese directions vocabulary', jaHook, defaultOptions, 'es', { isDirective: true });
    expect(msg).toContain('Source/explanation language: es');
  });

  it('uses "content" framing in normal mode (regression)', () => {
    const msg = buildLangUserMessage('日本語のテキスト', jaHook, defaultOptions);
    expect(msg).toContain('from the following');
    expect(msg).toContain('learning content');
    expect(msg).toContain('Source content:');
    expect(msg).toContain('Input content may be in any language');
  });
});
