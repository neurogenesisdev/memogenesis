import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  GENERAL_DOMAIN_HOOK,
  buildGeneralOutputSchema,
  buildGeneralUserMessage,
} from '../../../src/lib/prompts/hooks/general/general-domain-hook';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('GENERAL Hook Registry', () => {
  it('getHook returns GENERAL_DOMAIN_HOOK for general:general', () => {
    const hook = getHook('general', 'general');
    expect(hook.hookKey).toBe('general');
    expect(hook.displayName).toBe('General Knowledge');
    expect(hook.domain).toBe('general');
  });

  it('getHookOptionsForUI returns 1 option for general domain', () => {
    const options = getHookOptionsForUI('general');
    expect(options).toHaveLength(1);
    expect(options[0]!.key).toBe('general');
    expect(options[0]!.displayName).toBe('General Knowledge');
  });

  it('getHook throws for nonexistent general hook', () => {
    expect(() => getHook('general', 'nonexistent')).toThrow('Hook not found');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('GENERAL Prompt Assembly', () => {
  const schema = buildGeneralOutputSchema();
  const prompt = buildMasterPrompt(GENERAL_DOMAIN_HOOK, undefined, schema);

  it('contains universal rules (atomicity, self-containment, source fidelity)', () => {
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('contains general-specific answer length rule', () => {
    expect(prompt).toContain('Answer Length');
    expect(prompt).toContain('15 words');
    expect(prompt).toContain('20 words');
  });

  it('contains general-specific card types', () => {
    expect(prompt).toContain('Definition Cards');
    expect(prompt).toContain('Fact Cards');
    expect(prompt).toContain('Relationship Cards');
    expect(prompt).toContain('Enumeration Cards');
    expect(prompt).toContain('Pattern Completion Cards');
  });

  it('contains general-specific unsuitable categories', () => {
    expect(prompt).toContain('systems_thinking');
    expect(prompt).toContain('open_ended');
    expect(prompt).toContain('opinion');
  });

  it('contains general-specific tagging conventions', () => {
    expect(prompt).toContain('category::');
    expect(prompt).toContain('difficulty::');
    expect(prompt).toContain('type::definition');
    expect(prompt).toContain('topic::');
  });

  it('contains image recommendation rules', () => {
    expect(prompt).toContain('image_recommended');
    expect(prompt).toContain('image_search_query');
  });

  it('contains cloze policy: conditional', () => {
    expect(prompt).toContain('CLOZE POLICY: CONDITIONAL');
  });

  it('does NOT contain LANG content (furigana, JLPT, ruby templates)', () => {
    expect(prompt).not.toContain('furigana');
    expect(prompt).not.toContain('JLPT');
    // "<ruby>" appears in the instruction "Do NOT use <ruby> tags" — check for actual ruby templates instead
    expect(prompt).not.toContain('<ruby>食<rt>た</rt></ruby>');
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('jlpt::n5');
  });

  it('does NOT contain MEM content (personal imagery, PAO)', () => {
    expect(prompt).not.toContain('requires_personal_imagery');
    expect(prompt).not.toContain('CRITICAL LIMITATION');
    expect(prompt).not.toContain('MEMORY DOMAIN CHECKLIST');
  });

  it('assembled prompt is under 5000 words', () => {
    const words = prompt.split(/\s+/).length;
    expect(words).toBeLessThan(5000);
  });

  it('contains all 4 few-shot examples', () => {
    expect(prompt).toContain('simple_definition');
    expect(prompt).toContain('list_splitting');
    expect(prompt).toContain('cloze_pattern');
    expect(prompt).toContain('unsuitable_systems_thinking');
  });

  it('contains OUTPUT SCHEMA section with embedded JSON', () => {
    expect(prompt).toContain('## OUTPUT SCHEMA');
    expect(prompt).toContain('"general_metadata"');
    expect(prompt).toContain('"image_search_query"');
    expect(prompt).toContain('"difficulty_level"');
  });

  it('contains role preamble with domain name', () => {
    expect(prompt).toContain('General Knowledge');
    expect(prompt).toContain('flashcard generator');
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('buildGeneralOutputSchema', () => {
  const schema = buildGeneralOutputSchema();

  it('returns the inner schema without name/strict wrapper', () => {
    expect(schema).toHaveProperty('type', 'object');
    expect(schema).toHaveProperty('properties');
    expect(schema).toHaveProperty('required');
    expect(schema).not.toHaveProperty('name');
    expect(schema).not.toHaveProperty('strict');
  });

  it('includes cards and unsuitable_content arrays', () => {
    const required = schema['required'] as string[];
    expect(required).toContain('cards');
    expect(required).toContain('unsuitable_content');
  });

  it('includes general_metadata with image_search_query', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const cardProps = s['properties']['cards']['items']['properties'];
    expect(cardProps).toHaveProperty('general_metadata');
    const metaProps = cardProps['general_metadata']['properties'];
    expect(metaProps).toHaveProperty('image_search_query');
    expect(metaProps).toHaveProperty('image_recommended');
    expect(metaProps).toHaveProperty('category');
    expect(metaProps).toHaveProperty('difficulty_level');
  });

  it('unsuitable_content includes systems_thinking reason', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const unsuitableProps = s['properties']['unsuitable_content']['items']['properties'];
    const reasonEnum = unsuitableProps['reason']['enum'] as string[];
    expect(reasonEnum).toContain('systems_thinking');
    expect(reasonEnum).toContain('open_ended');
    expect(reasonEnum).toContain('opinion');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('buildGeneralUserMessage', () => {
  it('includes content and default options', () => {
    const message = buildGeneralUserMessage('Test content about history.');
    expect(message).toContain('Test content about history.');
    expect(message).toContain('general knowledge');
    expect(message).toContain('no limit');
    expect(message).toContain('basic');
    expect(message).toContain('intermediate');
  });

  it('includes custom options', () => {
    const message = buildGeneralUserMessage('Content.', {
      max_cards: 5,
      card_style: 'mixed',
      difficulty: 'advanced',
      include_context: false,
    });
    expect(message).toContain('5');
    expect(message).toContain('mixed');
    expect(message).toContain('intermediate');
    expect(message).toContain('false');
  });
});
