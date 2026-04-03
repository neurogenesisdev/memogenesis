import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  STEM_M_DOMAIN_HOOK,
  buildStemMOutputSchema,
  buildStemMUserMessage,
  detectMathField,
} from '../../../src/lib/prompts/hooks/stem-m/stem-m-domain-hook';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('STEM-M Hook Registry', () => {
  it('getHook returns STEM_M_DOMAIN_HOOK for stem-m:stem-m', () => {
    const hook = getHook('stem-m', 'stem-m');
    expect(hook.hookKey).toBe('stem-m');
    expect(hook.displayName).toBe('Mathematics (General)');
    expect(hook.domain).toBe('stem-m');
  });

  it('getHookOptionsForUI returns 3 options for stem-m domain', () => {
    const options = getHookOptionsForUI('stem-m');
    expect(options).toHaveLength(3);
    const keys = options.map((o) => o.key);
    expect(keys).toContain('stem-m');
    expect(keys).toContain('statistics');
    expect(keys).toContain('proofs');
  });

  it('getHook throws for nonexistent stem-m hook', () => {
    expect(() => getHook('stem-m', 'nonexistent')).toThrow('Hook not found');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('STEM-M Prompt Assembly', () => {
  const schema = buildStemMOutputSchema();
  const prompt = buildMasterPrompt(STEM_M_DOMAIN_HOOK, undefined, schema);

  it('contains universal rules (atomicity, self-containment, source fidelity)', () => {
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('contains STEM-M-specific LaTeX formatting rule', () => {
    expect(prompt).toContain('LaTeX Formatting');
    expect(prompt).toContain('\\frac{');
  });

  it('contains variable definitions required rule', () => {
    expect(prompt).toContain('Variable Definitions Required');
    expect(prompt).toContain('NEVER present a formula without explaining');
  });

  it('contains domain restrictions rule', () => {
    expect(prompt).toContain('Domain Restrictions');
    expect(prompt).toContain('domain_restrictions');
  });

  it('contains all 6 card types', () => {
    expect(prompt).toContain('formula_card');
    expect(prompt).toContain('application_card');
    expect(prompt).toContain('variable_card');
    expect(prompt).toContain('definition_card');
    expect(prompt).toContain('theorem_card');
    expect(prompt).toContain('property_card');
  });

  it('contains cloze policy: CONDITIONAL', () => {
    expect(prompt).toContain('CLOZE POLICY: CONDITIONAL');
    expect(prompt).not.toContain('CLOZE POLICY: AVOID');
    expect(prompt).not.toContain('CLOZE POLICY: PREFERRED');
  });

  it('contains math field taxonomy', () => {
    expect(prompt).toContain('calculus');
    expect(prompt).toContain('linear_algebra');
    expect(prompt).toContain('statistics');
  });

  it('contains difficulty levels', () => {
    expect(prompt).toContain('precalculus');
    expect(prompt).toContain('undergraduate');
    expect(prompt).toContain('graduate');
  });

  it('contains fc-formula section', () => {
    expect(prompt).toContain('fc-formula');
  });

  it('contains requires_calculation unsuitable (STEM-M unique)', () => {
    expect(prompt).toContain('requires_calculation');
  });

  it('contains image recommendation rules', () => {
    expect(prompt).toContain('image_recommended');
    expect(prompt).toContain('image_search_query');
  });

  it('contains STEM-M-specific tagging conventions', () => {
    expect(prompt).toContain('field::calculus');
    expect(prompt).toContain('difficulty::undergraduate');
    expect(prompt).toContain('type::formula');
    expect(prompt).toContain('topic::');
  });

  it('contains all 4 few-shot examples', () => {
    expect(prompt).toContain('formula_with_application_split');
    expect(prompt).toContain('calculus_derivative_cloze');
    expect(prompt).toContain('statistics_formula_with_variables');
    expect(prompt).toContain('unsuitable_calculation_request');
  });

  it('contains OUTPUT SCHEMA section with STEM-M metadata fields', () => {
    expect(prompt).toContain('## OUTPUT SCHEMA');
    expect(prompt).toContain('"stem_m_metadata"');
    expect(prompt).toContain('"formula_latex"');
    expect(prompt).toContain('"variables"');
    expect(prompt).toContain('"domain_restrictions"');
    expect(prompt).toContain('"application_context"');
  });

  it('contains role preamble with domain name', () => {
    expect(prompt).toContain('Mathematics');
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

  it('does NOT contain STEM-CS content', () => {
    expect(prompt).not.toContain('output_prediction');
    expect(prompt).not.toContain('ide_answerable');
    expect(prompt).not.toContain('runnable');
    expect(prompt).not.toContain('CLOZE POLICY: AVOID');
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('buildStemMOutputSchema', () => {
  const schema = buildStemMOutputSchema();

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

  it('includes stem_m_metadata with domain-specific fields', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const cardProps = s['properties']['cards']['items']['properties'];
    expect(cardProps).toHaveProperty('stem_m_metadata');
    const metaProps = cardProps['stem_m_metadata']['properties'];
    expect(metaProps).toHaveProperty('card_subtype');
    expect(metaProps).toHaveProperty('field');
    expect(metaProps).toHaveProperty('difficulty_level');
    expect(metaProps).toHaveProperty('formula_latex');
    expect(metaProps).toHaveProperty('variables');
    expect(metaProps).toHaveProperty('domain_restrictions');
    expect(metaProps).toHaveProperty('application_context');
    expect(metaProps).toHaveProperty('related_formulas');
    expect(metaProps).toHaveProperty('prerequisites');
    expect(metaProps).toHaveProperty('image_search_query');
    expect(metaProps).toHaveProperty('image_recommended');
  });

  it('stem_m_metadata requires card_subtype, field, difficulty_level', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const metaRequired = s['properties']['cards']['items']['properties']['stem_m_metadata']['required'] as string[];
    expect(metaRequired).toContain('card_subtype');
    expect(metaRequired).toContain('field');
    expect(metaRequired).toContain('difficulty_level');
  });

  it('unsuitable_content reason enum contains requires_calculation', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const unsuitableProps = s['properties']['unsuitable_content']['items']['properties'];
    const reasonEnum = unsuitableProps['reason']['enum'] as string[];
    expect(reasonEnum).toContain('requires_calculation');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('buildStemMUserMessage', () => {
  it('includes content and default options', () => {
    const message = buildStemMUserMessage('Test math content about derivatives.');
    expect(message).toContain('Test math content about derivatives.');
    expect(message).toContain('mathematics');
    expect(message).toContain('no limit');
    expect(message).toContain('mixed');
    expect(message).toContain('intermediate');
    expect(message).toContain('true');
  });

  it('includes custom options', () => {
    const message = buildStemMUserMessage('Content.', {
      max_cards: 8,
      difficulty: 'graduate',
      include_applications: false,
      latex_format: 'display',
    });
    expect(message).toContain('8');
    expect(message).toContain('intermediate');
    expect(message).toContain('false');
    expect(message).toContain('display');
  });
});

// ---------------------------------------------------------------------------
// Helper tests
// ---------------------------------------------------------------------------

describe('STEM-M helpers', () => {
  it('detectMathField detects calculus from signals', () => {
    expect(detectMathField('derivative integral limit calculus')).toBe('calculus');
  });

  it('detectMathField detects linear_algebra from signals', () => {
    expect(detectMathField('matrix vector eigenvalue')).toBe('linear_algebra');
  });
});
