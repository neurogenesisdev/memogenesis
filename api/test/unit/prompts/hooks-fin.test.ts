import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  FIN_DOMAIN_HOOK,
  buildFinOutputSchema,
  buildFinUserMessage,
  detectFinField,
  detectStandard,
} from '../../../src/lib/prompts/hooks/fin/fin-domain-hook';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('FIN Hook Registry', () => {
  it('getHook returns FIN_DOMAIN_HOOK for fin:fin', () => {
    const hook = getHook('fin', 'fin');
    expect(hook.hookKey).toBe('fin');
    expect(hook.displayName).toBe('Finance (General)');
    expect(hook.domain).toBe('fin');
  });

  it('getHookOptionsForUI returns 2 options for fin domain', () => {
    const options = getHookOptionsForUI('fin');
    expect(options).toHaveLength(2);
    const keys = options.map((o) => o.key);
    expect(keys).toContain('fin');
    expect(keys).toContain('exam-prep');
  });

  it('getHook throws for nonexistent fin hook', () => {
    expect(() => getHook('fin', 'nonexistent')).toThrow('Hook not found');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('FIN Prompt Assembly', () => {
  const schema = buildFinOutputSchema();
  const prompt = buildMasterPrompt(FIN_DOMAIN_HOOK, undefined, schema);

  it('contains universal rules (atomicity, self-containment, source fidelity)', () => {
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('contains FIN-specific formula formatting rule', () => {
    expect(prompt).toContain('Formula Formatting');
    expect(prompt).toContain('LaTeX');
  });

  it('contains FIN-specific standard specificity rule', () => {
    expect(prompt).toContain('Standard Specificity');
    expect(prompt).toContain('GAAP');
    expect(prompt).toContain('IFRS');
  });

  it('contains certification awareness', () => {
    expect(prompt).toContain('CFA');
    expect(prompt).toContain('CPA');
    expect(prompt).toContain('Series 7');
  });

  it('contains FIN card types', () => {
    expect(prompt).toContain('formula_card');
    expect(prompt).toContain('ratio_card');
    expect(prompt).toContain('ethics_card');
    expect(prompt).toContain('comparison_card');
    expect(prompt).toContain('scenario_card');
  });

  it('contains cloze policy: conditional', () => {
    expect(prompt).toContain('CLOZE POLICY: CONDITIONAL');
  });

  it('contains market_prediction unsuitable (FIN-unique)', () => {
    expect(prompt).toContain('market_prediction');
  });

  it('contains fc-formula section (FIN-unique)', () => {
    expect(prompt).toContain('fc-formula');
  });

  it('contains image recommendation rules', () => {
    expect(prompt).toContain('image_recommended');
    expect(prompt).toContain('image_search_query');
  });

  it('contains FIN-specific tagging conventions', () => {
    expect(prompt).toContain('field::accounting');
    expect(prompt).toContain('standard::gaap');
    expect(prompt).toContain('cert::cfa');
    expect(prompt).toContain('exam-weight');
  });

  it('contains all 4 few-shot examples', () => {
    expect(prompt).toContain('financial_ratio_with_interpretation');
    expect(prompt).toContain('ethics_violation_scenario');
    expect(prompt).toContain('gaap_ifrs_comparison');
    expect(prompt).toContain('unsuitable_market_prediction');
  });

  it('contains OUTPUT SCHEMA section with FIN metadata fields', () => {
    expect(prompt).toContain('## OUTPUT SCHEMA');
    expect(prompt).toContain('"fin_metadata"');
    expect(prompt).toContain('"formula_latex"');
    expect(prompt).toContain('"ethical_violation"');
    expect(prompt).toContain('"gaap_ifrs_difference"');
    expect(prompt).toContain('"exam_weight"');
  });

  it('contains role preamble with domain name', () => {
    expect(prompt).toContain('Finance');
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
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('buildFinOutputSchema', () => {
  const schema = buildFinOutputSchema();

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

  it('includes fin_metadata with domain-specific fields', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const cardProps = s['properties']['cards']['items']['properties'];
    expect(cardProps).toHaveProperty('fin_metadata');
    const metaProps = cardProps['fin_metadata']['properties'];
    expect(metaProps).toHaveProperty('card_subtype');
    expect(metaProps).toHaveProperty('field');
    expect(metaProps).toHaveProperty('difficulty_level');
    expect(metaProps).toHaveProperty('standard');
    expect(metaProps).toHaveProperty('certification_focus');
    expect(metaProps).toHaveProperty('formula_latex');
    expect(metaProps).toHaveProperty('variables');
    expect(metaProps).toHaveProperty('ethical_violation');
    expect(metaProps).toHaveProperty('gaap_ifrs_difference');
    expect(metaProps).toHaveProperty('exam_weight');
    expect(metaProps).toHaveProperty('image_search_query');
    expect(metaProps).toHaveProperty('image_recommended');
  });

  it('fin_metadata requires card_subtype, field, difficulty_level', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const metaRequired = s['properties']['cards']['items']['properties']['fin_metadata']['required'] as string[];
    expect(metaRequired).toContain('card_subtype');
    expect(metaRequired).toContain('field');
    expect(metaRequired).toContain('difficulty_level');
  });

  it('unsuitable_content includes market_prediction reason', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const unsuitableProps = s['properties']['unsuitable_content']['items']['properties'];
    const reasonEnum = unsuitableProps['reason']['enum'] as string[];
    expect(reasonEnum).toContain('market_prediction');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('buildFinUserMessage', () => {
  it('includes content and default options', () => {
    const message = buildFinUserMessage('Test finance content about ROE.');
    expect(message).toContain('Test finance content about ROE.');
    expect(message).toContain('finance');
    expect(message).toContain('no limit');
    expect(message).toContain('mixed');
    expect(message).toContain('intermediate');
    expect(message).toContain('general');
    expect(message).toContain('auto-detect');
  });

  it('includes custom options', () => {
    const message = buildFinUserMessage('Content.', {
      max_cards: 10,
      certification_focus: 'cfa_level1',
      standard_preference: 'gaap',
      include_formulas: false,
    });
    expect(message).toContain('10');
    expect(message).toContain('cfa_level1');
    expect(message).toContain('gaap');
    expect(message).toContain('false');
  });
});

// ---------------------------------------------------------------------------
// Helper tests
// ---------------------------------------------------------------------------

describe('FIN helpers', () => {
  it('detectFinField detects accounting from content', () => {
    expect(detectFinField('gaap revenue recognition depreciation')).toBe('accounting');
  });

  it('detectFinField detects fixed_income from content', () => {
    expect(detectFinField('bond yield duration coupon')).toBe('fixed_income');
  });

  it('detectStandard detects GAAP', () => {
    expect(detectStandard('Under GAAP, LIFO is permitted')).toBe('gaap');
  });

  it('detectStandard returns undefined for generic content', () => {
    expect(detectStandard('generic finance content')).toBeUndefined();
  });
});
