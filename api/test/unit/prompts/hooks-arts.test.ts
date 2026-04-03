import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  ARTS_DOMAIN_HOOK,
  buildArtsOutputSchema,
  buildArtsUserMessage,
  detectArtsField,
  detectMovement,
} from '../../../src/lib/prompts/hooks/arts/arts-domain-hook';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('ARTS Hook Registry', () => {
  it('getHook returns ARTS_DOMAIN_HOOK for arts:arts', () => {
    const hook = getHook('arts', 'arts');
    expect(hook.hookKey).toBe('arts');
    expect(hook.displayName).toBe('Arts & Humanities (General)');
    expect(hook.domain).toBe('arts');
  });

  it('getHookOptionsForUI returns 2 options for arts domain', () => {
    const options = getHookOptionsForUI('arts');
    expect(options).toHaveLength(2);
    const keys = options.map((o) => o.key);
    expect(keys).toContain('arts');
    expect(keys).toContain('music-theory');
  });

  it('getHook throws for nonexistent arts hook', () => {
    expect(() => getHook('arts', 'nonexistent')).toThrow('Hook not found');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('ARTS Prompt Assembly', () => {
  const schema = buildArtsOutputSchema();
  const prompt = buildMasterPrompt(ARTS_DOMAIN_HOOK, undefined, schema);

  it('contains universal rules (atomicity, self-containment, source fidelity)', () => {
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('contains arts-specific card types', () => {
    expect(prompt).toContain('Identification Cards');
    expect(prompt).toContain('Artist Cards');
    expect(prompt).toContain('Work Cards');
    expect(prompt).toContain('Movement Cards');
    expect(prompt).toContain('Period Cards');
    expect(prompt).toContain('Term Cards');
    expect(prompt).toContain('Comparison Cards');
    expect(prompt).toContain('Context Cards');
  });

  it('contains arts-specific factual focus rule', () => {
    expect(prompt).toContain('Factual Focus');
    expect(prompt).toContain('NOT interpretations');
  });

  it('contains arts-specific unsuitable categories', () => {
    expect(prompt).toContain('subjective_interpretation');
  });

  it('contains arts-specific tagging conventions', () => {
    expect(prompt).toContain('field::visual-arts');
    expect(prompt).toContain('movement::impressionism');
    expect(prompt).toContain('period::19th-century');
    expect(prompt).toContain('medium::painting');
    expect(prompt).toContain('region::french');
  });

  it('contains audio and image recommendation rules', () => {
    expect(prompt).toContain('audio_recommended');
    expect(prompt).toContain('image_recommended');
    expect(prompt).toContain('image_search_query');
  });

  it('contains cloze policy: avoid', () => {
    expect(prompt).toContain('CLOZE POLICY: AVOID');
  });

  it('contains domain-critical strings', () => {
    expect(prompt).toContain('identification_card');
    expect(prompt).toContain('movement');
    expect(prompt).toContain('period');
    expect(prompt).toContain('medium');
    expect(prompt).toContain('subjective_interpretation');
  });

  it('does NOT contain LANG content', () => {
    expect(prompt).not.toContain('<ruby>\u98DF<rt>\u305F</rt></ruby>');
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('furigana');
  });

  it('does NOT contain MEM content', () => {
    expect(prompt).not.toContain('requires_personal_imagery');
    expect(prompt).not.toContain('CRITICAL LIMITATION');
    expect(prompt).not.toContain('MEMORY DOMAIN CHECKLIST');
    expect(prompt).not.toContain('CLOZE POLICY: PROHIBITED');
  });

  it('does NOT contain GENERAL-specific content', () => {
    expect(prompt).not.toContain('Rule 4: Answer Length');
    expect(prompt).not.toContain('CLOZE POLICY: CONDITIONAL');
  });

  it('does NOT contain SKILL content', () => {
    expect(prompt).not.toContain('situation_response');
    expect(prompt).not.toContain('safety_note');
  });

  it('does NOT contain LAW content', () => {
    expect(prompt).not.toContain('bar_tested');
    expect(prompt).not.toContain('CLOZE POLICY: PREFERRED');
    expect(prompt).not.toContain('jurisdiction');
  });

  it('assembled prompt is under 5000 words', () => {
    const words = prompt.split(/\s+/).length;
    expect(words).toBeLessThan(5000);
  });

  it('contains all 4 few-shot examples', () => {
    expect(prompt).toContain('artwork_identification_split');
    expect(prompt).toContain('art_movement_characteristics');
    expect(prompt).toContain('music_composer_facts');
    expect(prompt).toContain('unsuitable_subjective_interpretation');
  });

  it('contains OUTPUT SCHEMA section with embedded JSON', () => {
    expect(prompt).toContain('## OUTPUT SCHEMA');
    expect(prompt).toContain('"arts_metadata"');
    expect(prompt).toContain('"movement"');
    expect(prompt).toContain('"period"');
    expect(prompt).toContain('"medium"');
    expect(prompt).toContain('"location"');
    expect(prompt).toContain('"artist"');
    expect(prompt).toContain('"work_title"');
    expect(prompt).toContain('"image_search_query"');
  });

  it('contains role preamble with domain name', () => {
    expect(prompt).toContain('Arts & Humanities (General)');
    expect(prompt).toContain('flashcard generator');
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('buildArtsOutputSchema', () => {
  const schema = buildArtsOutputSchema();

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

  it('includes arts_metadata with domain-specific fields', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const cardProps = s['properties']['cards']['items']['properties'];
    expect(cardProps).toHaveProperty('arts_metadata');
    const metaProps = cardProps['arts_metadata']['properties'];
    expect(metaProps).toHaveProperty('movement');
    expect(metaProps).toHaveProperty('period');
    expect(metaProps).toHaveProperty('artist');
    expect(metaProps).toHaveProperty('work_title');
    expect(metaProps).toHaveProperty('medium');
    expect(metaProps).toHaveProperty('location');
    expect(metaProps).toHaveProperty('image_recommended');
    expect(metaProps).toHaveProperty('audio_recommended');
    expect(metaProps).toHaveProperty('image_search_query');
  });

  it('unsuitable_content includes subjective_interpretation reason', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const unsuitableProps = s['properties']['unsuitable_content']['items']['properties'];
    const reasonEnum = unsuitableProps['reason']['enum'] as string[];
    expect(reasonEnum).toContain('subjective_interpretation');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('buildArtsUserMessage', () => {
  it('includes content and default options', () => {
    const message = buildArtsUserMessage('Test content about Impressionism.');
    expect(message).toContain('Test content about Impressionism.');
    expect(message).toContain('arts/humanities');
    expect(message).toContain('no limit');
    expect(message).toContain('basic');
    expect(message).toContain('intermediate');
    expect(message).toContain('auto-detect');
    expect(message).toContain('Facts only');
  });

  it('includes custom options', () => {
    const message = buildArtsUserMessage('Content.', {
      max_cards: 5,
      card_style: 'mixed',
      difficulty: 'specialized',
      include_context: false,
      field_focus: 'music',
      include_dates: false,
      include_locations: false,
    });
    expect(message).toContain('5');
    expect(message).toContain('mixed');
    expect(message).toContain('intermediate');
    expect(message).toContain('false');
    expect(message).toContain('music');
  });
});

// ---------------------------------------------------------------------------
// Helper tests
// ---------------------------------------------------------------------------

describe('ARTS helpers', () => {
  it('detectArtsField detects visual_arts from content', () => {
    expect(detectArtsField('painting oil canvas landscape')).toBe('visual_arts');
  });

  it('detectArtsField detects music from content', () => {
    expect(detectArtsField('composer symphony orchestra concerto')).toBe('music');
  });

  it('detectMovement detects impressionism', () => {
    expect(detectMovement('This Impressionist painting shows light')).toBe('impressionism');
  });

  it('detectMovement detects baroque', () => {
    expect(detectMovement('The Baroque period emphasized drama')).toBe('baroque');
  });

  it('detectMovement returns undefined for no match', () => {
    expect(detectMovement('lorem ipsum dolor sit amet')).toBeUndefined();
  });
});
