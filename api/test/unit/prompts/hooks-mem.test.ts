import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  MEM_DOMAIN_HOOK,
  buildMemOutputSchema,
  buildMemUserMessage,
  detectTechnique,
  isPersonalImageryList,
  MAJOR_SYSTEM_REFERENCE,
} from '../../../src/lib/prompts/hooks/mem/mem-domain-hook';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('MEM Hook Registry', () => {
  it('getHook returns MEM_DOMAIN_HOOK for mem:mem', () => {
    const hook = getHook('mem', 'mem');
    expect(hook.hookKey).toBe('mem');
    expect(hook.displayName).toBe('Memory Techniques');
    expect(hook.domain).toBe('mem');
  });

  it('getHookOptionsForUI returns 1 option for mem domain', () => {
    const options = getHookOptionsForUI('mem');
    expect(options).toHaveLength(1);
    expect(options[0]!.key).toBe('mem');
    expect(options[0]!.displayName).toBe('Memory Techniques');
  });

  it('getHook throws for nonexistent mem hook', () => {
    expect(() => getHook('mem', 'nonexistent')).toThrow('Hook not found');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('MEM Prompt Assembly', () => {
  const schema = buildMemOutputSchema();
  const prompt = buildMasterPrompt(MEM_DOMAIN_HOOK, undefined, schema);

  it('contains universal rules (atomicity, self-containment, source fidelity)', () => {
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('contains MEM-specific personal imagery limitation', () => {
    expect(prompt).toContain('CRITICAL LIMITATION');
    expect(prompt).toContain('PERSONAL, VIVID IMAGERY');
    expect(prompt).toContain('requires_personal_imagery');
  });

  it('contains MEM-specific no-cloze rule', () => {
    expect(prompt).toContain('CLOZE POLICY: PROHIBITED');
    expect(prompt).toContain('No Cloze');
  });

  it('contains MEM-specific memory domain checklist', () => {
    expect(prompt).toContain('MEMORY DOMAIN CHECKLIST');
    expect(prompt).toContain('NO cloze cards');
    expect(prompt).toContain('personal_imagery');
  });

  it('contains MEM-specific card types', () => {
    expect(prompt).toContain('Technique Definition Cards');
    expect(prompt).toContain('Encoding Cards');
    expect(prompt).toContain('Technique Steps Cards');
    expect(prompt).toContain('Component Cards');
    expect(prompt).toContain('Principle Cards');
    expect(prompt).toContain('History Cards');
    expect(prompt).toContain('Comparison Cards');
    expect(prompt).toContain('Application Cards');
  });

  it('contains MEM-specific tagging conventions', () => {
    expect(prompt).toContain('technique::method-of-loci');
    expect(prompt).toContain('technique::pao');
    expect(prompt).toContain('technique::major-system');
    expect(prompt).toContain('requires-personal-imagery');
  });

  it('contains image recommendation rules', () => {
    expect(prompt).toContain('image_recommended');
    expect(prompt).toContain('image_search_query');
  });

  it('does NOT contain LANG content (furigana, JLPT, ruby templates)', () => {
    expect(prompt).not.toContain('furigana');
    expect(prompt).not.toContain('JLPT');
    // "<ruby>" appears in the instruction "Do NOT use <ruby> tags" — check for actual ruby templates instead
    expect(prompt).not.toContain('<ruby>食<rt>た</rt></ruby>');
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('jlpt::n5');
  });

  it('does NOT contain GENERAL-specific content', () => {
    // GENERAL has "Rule 4: Answer Length" — MEM does not
    expect(prompt).not.toContain('Rule 4: Answer Length');
    // GENERAL has conditional cloze policy — MEM has prohibited
    expect(prompt).not.toContain('CLOZE POLICY: CONDITIONAL');
  });

  it('assembled prompt is under 5000 words', () => {
    const words = prompt.split(/\s+/).length;
    expect(words).toBeLessThan(5000);
  });

  it('contains all 4 few-shot examples', () => {
    expect(prompt).toContain('major_system_encodings');
    expect(prompt).toContain('method_of_loci_technique');
    expect(prompt).toContain('pao_system_structure');
    expect(prompt).toContain('unsuitable_personal_pao_list');
  });

  it('contains OUTPUT SCHEMA section with embedded JSON', () => {
    expect(prompt).toContain('## OUTPUT SCHEMA');
    expect(prompt).toContain('"mem_metadata"');
    expect(prompt).toContain('"requires_personal_imagery"');
    expect(prompt).toContain('"card_subtype"');
    expect(prompt).toContain('"technique"');
  });

  it('contains domain-specific strings in assembled prompt', () => {
    expect(prompt).toContain('requires_personal_imagery');
    expect(prompt).toContain('personal_imagery');
    expect(prompt).toContain('technique_definition');
    expect(prompt).toContain('method_of_loci');
    expect(prompt).toContain('pao');
  });

  it('contains role preamble with domain name', () => {
    expect(prompt).toContain('Memory Techniques');
    expect(prompt).toContain('flashcard generator');
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('buildMemOutputSchema', () => {
  const schema = buildMemOutputSchema();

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

  it('includes mem_metadata with requires_personal_imagery and card_subtype', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const cardProps = s['properties']['cards']['items']['properties'];
    expect(cardProps).toHaveProperty('mem_metadata');
    const metaProps = cardProps['mem_metadata']['properties'];
    expect(metaProps).toHaveProperty('requires_personal_imagery');
    expect(metaProps).toHaveProperty('card_subtype');
    expect(metaProps).toHaveProperty('technique');
    expect(metaProps).toHaveProperty('image_recommended');
    expect(metaProps).toHaveProperty('image_search_query');
  });

  it('unsuitable_content includes requires_personal_imagery reason', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const unsuitableProps = s['properties']['unsuitable_content']['items']['properties'];
    const reasonEnum = unsuitableProps['reason']['enum'] as string[];
    expect(reasonEnum).toContain('requires_personal_imagery');
    expect(reasonEnum).toContain('systems_thinking');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('buildMemUserMessage', () => {
  it('includes content and MEM-specific config', () => {
    const message = buildMemUserMessage('Method of Loci explained.');
    expect(message).toContain('Method of Loci explained.');
    expect(message).toContain('memory technique');
    expect(message).toContain('Cloze is PROHIBITED');
    expect(message).toContain('requires_personal_imagery');
  });

  it('includes custom options', () => {
    const message = buildMemUserMessage('Content.', {
      max_cards: 10,
      card_style: 'basic',
      difficulty: 'advanced',
      include_context: true,
      technique_focus: 'pao_system',
      include_history: false,
      include_applications: true,
    });
    expect(message).toContain('10');
    expect(message).toContain('basic');
    expect(message).toContain('intermediate');
    expect(message).toContain('pao_system');
    expect(message).toContain('false');
  });

  it('includes cloze prohibition reminder', () => {
    const message = buildMemUserMessage('Test.');
    expect(message).toContain('NO cloze cards (prohibited)');
  });
});

// ---------------------------------------------------------------------------
// Helper function tests
// ---------------------------------------------------------------------------

describe('detectTechnique', () => {
  it('detects method of loci', () => {
    expect(detectTechnique('The method of loci is ancient')).toBe('method_of_loci');
    expect(detectTechnique('Use a memory palace to remember')).toBe('method_of_loci');
  });

  it('detects PAO system', () => {
    expect(detectTechnique('PAO system uses person-action-object')).toBe('pao_system');
  });

  it('detects major system', () => {
    expect(detectTechnique('The major system maps consonant sounds to digits')).toBe('major_system');
  });

  it('detects chunking', () => {
    expect(detectTechnique('Chunking groups information into smaller units')).toBe('chunking');
  });

  it('returns other for unknown content', () => {
    expect(detectTechnique('Random text about cooking')).toBe('other');
  });
});

describe('isPersonalImageryList', () => {
  it('detects personal PAO lists', () => {
    expect(isPersonalImageryList("Here's my PAO system: 00 = Superman")).toBe(true);
    expect(isPersonalImageryList('My peg system has 1 = bun')).toBe(true);
    expect(isPersonalImageryList('00 = Batman, 01 = Robin')).toBe(true);
  });

  it('does not flag general technique explanations', () => {
    expect(isPersonalImageryList('The Major System encodes digits as sounds')).toBe(false);
    expect(isPersonalImageryList('PAO stands for Person-Action-Object')).toBe(false);
  });
});

describe('MAJOR_SYSTEM_REFERENCE', () => {
  it('has entries for digits 0-9', () => {
    for (let i = 0; i <= 9; i++) {
      expect(MAJOR_SYSTEM_REFERENCE).toHaveProperty(String(i));
      expect(MAJOR_SYSTEM_REFERENCE[String(i)]!.sounds.length).toBeGreaterThan(0);
      expect(MAJOR_SYSTEM_REFERENCE[String(i)]!.mnemonic).toBeTruthy();
    }
  });
});
