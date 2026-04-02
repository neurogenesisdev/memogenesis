import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  STEM_CS_DOMAIN_HOOK,
  buildStemCSOutputSchema,
  buildStemCSUserMessage,
  detectLanguage,
  detectCSField,
} from '../../../src/lib/prompts/hooks/stem-cs/stem-cs-domain-hook';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('STEM-CS Hook Registry', () => {
  it('getHook returns STEM_CS_DOMAIN_HOOK for stem-cs:stem-cs', () => {
    const hook = getHook('stem-cs', 'stem-cs');
    expect(hook.hookKey).toBe('stem-cs');
    expect(hook.displayName).toBe('Computer Science');
    expect(hook.domain).toBe('stem-cs');
  });

  it('getHookOptionsForUI returns 1 option for stem-cs domain', () => {
    const options = getHookOptionsForUI('stem-cs');
    expect(options).toHaveLength(1);
    expect(options[0]!.key).toBe('stem-cs');
    expect(options[0]!.displayName).toBe('Computer Science');
  });

  it('getHook throws for nonexistent stem-cs hook', () => {
    expect(() => getHook('stem-cs', 'nonexistent')).toThrow('Hook not found');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('STEM-CS Prompt Assembly', () => {
  const schema = buildStemCSOutputSchema();
  const prompt = buildMasterPrompt(STEM_CS_DOMAIN_HOOK, undefined, schema);

  it('contains universal rules (atomicity, self-containment, source fidelity)', () => {
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('contains STEM-CS-specific code formatting rule', () => {
    expect(prompt).toContain('Code Formatting');
    expect(prompt).toContain('<pre><code');
  });

  it('contains version specificity rule', () => {
    expect(prompt).toContain('Version Specificity');
    expect(prompt).toContain('python::3.11');
  });

  it('contains IDE-answerable trivia rule', () => {
    expect(prompt).toContain('IDE-Answerable');
    expect(prompt).toContain('subprocess.run()');
  });

  it('contains all 6 card types', () => {
    expect(prompt).toContain('output_prediction');
    expect(prompt).toContain('syntax_recall');
    expect(prompt).toContain('gotcha_card');
    expect(prompt).toContain('concept_card');
    expect(prompt).toContain('complexity_card');
    expect(prompt).toContain('comparison_card');
  });

  it('contains cloze policy: AVOID', () => {
    expect(prompt).toContain('CLOZE POLICY: AVOID');
    expect(prompt).not.toContain('CLOZE POLICY: CONDITIONAL');
    expect(prompt).not.toContain('CLOZE POLICY: PREFERRED');
    expect(prompt).not.toContain('CLOZE POLICY: PROHIBITED');
  });

  it('contains fc-code section (STEM-CS unique)', () => {
    expect(prompt).toContain('fc-code');
  });

  it('contains runnable metadata mention', () => {
    expect(prompt).toContain('runnable');
  });

  it('contains image recommendation rules', () => {
    expect(prompt).toContain('image_recommended');
    expect(prompt).toContain('image_search_query');
  });

  it('contains STEM-CS-specific tagging conventions', () => {
    expect(prompt).toContain('language::python');
    expect(prompt).toContain('field::algorithms');
    expect(prompt).toContain('type::output-prediction');
    expect(prompt).toContain('topic::');
  });

  it('contains complexity and algorithm-class tagging patterns', () => {
    expect(prompt).toContain('complexity::O(n)');
    expect(prompt).toContain('complexity::O(log n)');
    expect(prompt).toContain('algo-class::sorting');
    expect(prompt).toContain('algo-class::graph-traversal');
    expect(prompt).toContain('algo-class::dynamic-programming');
  });

  it('contains algorithm_class metadata guidance', () => {
    expect(prompt).toContain('algorithm_class');
    expect(prompt).toContain('sorting');
    expect(prompt).toContain('backtracking');
    expect(prompt).toContain('Set to null for general CS concepts');
  });

  it('contains all 3 few-shot examples', () => {
    expect(prompt).toContain('output_prediction_list_reference');
    expect(prompt).toContain('complexity_card');
    expect(prompt).toContain('unsuitable_ide_trivia');
  });

  it('does not contain removed gotcha_card_float_comparison example', () => {
    expect(prompt).not.toContain('gotcha_card_float_comparison');
  });

  it('contains JSON escaping instruction for code blocks', () => {
    expect(prompt).toContain('JSON String Escaping for Code');
    expect(prompt).toContain('escaped newlines');
  });

  it('contains OUTPUT SCHEMA section with STEM-CS metadata fields', () => {
    expect(prompt).toContain('## OUTPUT SCHEMA');
    expect(prompt).toContain('"stem_cs_metadata"');
    expect(prompt).toContain('"language"');
    expect(prompt).toContain('"runnable"');
    expect(prompt).toContain('"expected_output"');
    expect(prompt).toContain('"time_complexity"');
  });

  it('contains role preamble with domain name', () => {
    expect(prompt).toContain('Computer Science');
    expect(prompt).toContain('flashcard generator');
  });

  it('assembled prompt is under 5000 words', () => {
    const words = prompt.split(/\s+/).length;
    expect(words).toBeLessThan(5000);
  });

  // Cross-domain exclusion tests
  it('does NOT contain LANG content', () => {
    expect(prompt).not.toContain('<ruby>食<rt>た</rt></ruby>');
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('furigana');
  });

  it('does NOT contain MEM content', () => {
    expect(prompt).not.toContain('requires_personal_imagery');
    expect(prompt).not.toContain('CRITICAL LIMITATION');
    expect(prompt).not.toContain('MEMORY DOMAIN CHECKLIST');
  });

  it('does NOT contain SKILL content', () => {
    expect(prompt).not.toContain('situation_response');
    expect(prompt).not.toContain('safety_note');
  });

  it('does NOT contain ARTS content', () => {
    expect(prompt).not.toContain('identification_card');
    expect(prompt).not.toContain('movement_card');
  });

  it('does NOT contain LAW content', () => {
    expect(prompt).not.toContain('bar_tested');
    expect(prompt).not.toContain('CLOZE POLICY: PREFERRED');
  });

  it('does NOT contain MED content', () => {
    expect(prompt).not.toContain('drug_card');
    expect(prompt).not.toContain('vignette_card');
    expect(prompt).not.toContain('clinical_pearl');
  });

  it('does NOT contain FIN content', () => {
    expect(prompt).not.toContain('ethical_violation');
    expect(prompt).not.toContain('gaap_ifrs_difference');
  });

  it('does NOT contain STEM-M content', () => {
    expect(prompt).not.toContain('Variable Definitions Required');
    expect(prompt).not.toContain('domain_restrictions');
    expect(prompt).not.toContain('requires_calculation');
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('buildStemCSOutputSchema', () => {
  const schema = buildStemCSOutputSchema();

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

  it('includes stem_cs_metadata with domain-specific fields', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const cardProps = s['properties']['cards']['items']['properties'];
    expect(cardProps).toHaveProperty('stem_cs_metadata');
    const metaProps = cardProps['stem_cs_metadata']['properties'];
    expect(metaProps).toHaveProperty('card_subtype');
    expect(metaProps).toHaveProperty('field');
    expect(metaProps).toHaveProperty('language');
    expect(metaProps).toHaveProperty('language_version');
    expect(metaProps).toHaveProperty('difficulty_level');
    expect(metaProps).toHaveProperty('runnable');
    expect(metaProps).toHaveProperty('expected_output');
    expect(metaProps).toHaveProperty('common_mistake');
    expect(metaProps).toHaveProperty('time_complexity');
    expect(metaProps).toHaveProperty('space_complexity');
    expect(metaProps).toHaveProperty('algorithm_class');
    expect(metaProps).toHaveProperty('image_search_query');
    expect(metaProps).toHaveProperty('image_recommended');
  });

  it('stem_cs_metadata requires card_subtype, field, difficulty_level', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const metaRequired = s['properties']['cards']['items']['properties']['stem_cs_metadata']['required'] as string[];
    expect(metaRequired).toContain('card_subtype');
    expect(metaRequired).toContain('field');
    expect(metaRequired).toContain('difficulty_level');
  });

  it('unsuitable_content reason enum contains ide_answerable', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const unsuitableProps = s['properties']['unsuitable_content']['items']['properties'];
    const reasonEnum = unsuitableProps['reason']['enum'] as string[];
    expect(reasonEnum).toContain('ide_answerable');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('buildStemCSUserMessage', () => {
  it('includes content and default options', () => {
    const message = buildStemCSUserMessage('Test CS content about Python lists.');
    expect(message).toContain('Test CS content about Python lists.');
    expect(message).toContain('programming/CS content');
    expect(message).toContain('no limit');
    expect(message).toContain('basic');
    expect(message).toContain('intermediate');
    expect(message).toContain('auto-detect');
    expect(message).toContain('true');
  });

  it('includes custom options', () => {
    const message = buildStemCSUserMessage('Content.', {
      max_cards: 10,
      target_language: 'python',
      include_gotchas: false,
    });
    expect(message).toContain('10');
    expect(message).toContain('python');
    expect(message).toContain('false');
  });
});

// ---------------------------------------------------------------------------
// Helper tests
// ---------------------------------------------------------------------------

describe('STEM-CS helpers', () => {
  it('detectLanguage detects Python from code', () => {
    expect(detectLanguage('def foo(): print("hello")')).toBe('python');
  });

  it('detectCSField detects algorithms from signals', () => {
    expect(detectCSField('sort algorithm binary search')).toBe('algorithms');
  });

  it('detectCSField detects databases from signals', () => {
    expect(detectCSField('SELECT FROM database')).toBe('databases');
  });
});
