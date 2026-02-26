import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  STEM_M_DOMAIN_HOOK,
  buildStemMOutputSchema,
} from '../../../src/lib/prompts/hooks/stem-m/stem-m-domain-hook';
import { STEM_M_STATISTICS_HOOK } from '../../../src/lib/prompts/hooks/stem-m/stem-m-statistics-hook';
import { composeWithSubHook } from '../../../src/routes/generate';
import { getGenerationConfig } from '../../../src/lib/prompts/generation';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildStatisticsPrompt(): string {
  const schema = buildStemMOutputSchema(STEM_M_STATISTICS_HOOK);
  return buildMasterPrompt(STEM_M_DOMAIN_HOOK, STEM_M_STATISTICS_HOOK, schema);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getStemMMetaProps(schema: Record<string, unknown>): Record<string, any> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const s = schema as any;
  return s['properties']['cards']['items']['properties']['stem_m_metadata']['properties'] as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('STEM-M Statistics Hook Registry', () => {
  it('getHook returns STEM_M_STATISTICS_HOOK for stem-m:statistics', () => {
    const hook = getHook('stem-m', 'statistics');
    expect(hook.hookKey).toBe('statistics');
    expect(hook.displayName).toBe('Statistics');
    expect(hook.domain).toBe('stem-m');
  });

  it('getHookOptionsForUI includes statistics + stem-m', () => {
    const options = getHookOptionsForUI('stem-m');
    expect(options.length).toBeGreaterThanOrEqual(2);
    const keys = options.map((o) => o.key);
    expect(keys).toContain('stem-m');
    expect(keys).toContain('statistics');
  });

  it('STEM-M parent displayName updated to Mathematics (General)', () => {
    expect(STEM_M_DOMAIN_HOOK.displayName).toBe('Mathematics (General)');
  });

  it('getHook throws for nonexistent stem-m hook', () => {
    expect(() => getHook('stem-m', 'nonexistent')).toThrow('Hook not found');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('STEM-M Statistics Prompt Assembly', () => {
  const prompt = buildStatisticsPrompt();

  it('contains universal rules (atomicity, self-containment, source fidelity)', () => {
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('contains parent STEM-M rules (LaTeX formatting, variable definitions)', () => {
    expect(prompt).toContain('LaTeX Formatting');
    expect(prompt).toContain('Variable Definitions Required');
    expect(prompt).toContain('\\frac{a}{b}');
  });

  it('contains statistics-specific rules (hypothesis test card structure)', () => {
    expect(prompt).toContain('Statistics Sub-Hook Rules');
    expect(prompt).toContain('Hypothesis Test Card Structure');
    expect(prompt).toContain('hypothesis_test_card');
  });

  it('contains distribution parameter card rules', () => {
    expect(prompt).toContain('Distribution Parameter Cards');
    expect(prompt).toContain('distribution_card');
  });

  it('contains p-value interpretation card rules', () => {
    expect(prompt).toContain('P-Value Interpretation Cards');
    expect(prompt).toContain('p_value_card');
    expect(prompt).toContain('p-value ≠ P(H₀ is true)');
  });

  it('contains test type routing rules', () => {
    expect(prompt).toContain('Test Type Routing');
    expect(prompt).toContain('test_type');
    expect(prompt).toContain('chi2');
    expect(prompt).toContain('anova');
  });

  it('contains statistical LaTeX notation rules', () => {
    expect(prompt).toContain('Statistical LaTeX Notation');
    expect(prompt).toContain('\\bar{x}');
    expect(prompt).toContain('\\hat{p}');
  });

  it('contains statistics cloze policy', () => {
    expect(prompt).toContain('Cloze Policy for Statistics');
    expect(prompt).toContain('USE cloze');
    expect(prompt).toContain('DO NOT use cloze');
  });

  it('contains parent STEM-M cloze policy (CONDITIONAL)', () => {
    expect(prompt).toContain('CLOZE POLICY: CONDITIONAL');
  });

  it('does NOT contain LANG/MED/FIN-specific content', () => {
    expect(prompt).not.toContain('<ruby>食<rt>た</rt></ruby>');
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('furigana');
    expect(prompt).not.toContain('drug_class');
    expect(prompt).not.toContain('bar_tested');
    expect(prompt).not.toContain('certification_focus');
  });

  it('assembled prompt is under 6000 words', () => {
    const words = prompt.split(/\s+/).length;
    expect(words).toBeLessThan(6000);
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('buildStemMOutputSchema with statistics sub-hook', () => {
  it('without arg returns base schema (no statistics extensions)', () => {
    const schema = buildStemMOutputSchema();
    const metaProps = getStemMMetaProps(schema);
    expect(metaProps).toHaveProperty('card_subtype');
    expect(metaProps).toHaveProperty('field');
    expect(metaProps).toHaveProperty('formula_latex');
    expect(metaProps).not.toHaveProperty('test_type');
    expect(metaProps).not.toHaveProperty('distribution');
    expect(metaProps).not.toHaveProperty('significance_level');
  });

  it('with STEM_M_STATISTICS_HOOK includes test_type', () => {
    const schema = buildStemMOutputSchema(STEM_M_STATISTICS_HOOK);
    const metaProps = getStemMMetaProps(schema);
    expect(metaProps).toHaveProperty('test_type');
  });

  it('with STEM_M_STATISTICS_HOOK includes distribution', () => {
    const schema = buildStemMOutputSchema(STEM_M_STATISTICS_HOOK);
    const metaProps = getStemMMetaProps(schema);
    expect(metaProps).toHaveProperty('distribution');
  });

  it('with STEM_M_STATISTICS_HOOK includes significance_level', () => {
    const schema = buildStemMOutputSchema(STEM_M_STATISTICS_HOOK);
    const metaProps = getStemMMetaProps(schema);
    expect(metaProps).toHaveProperty('significance_level');
  });

  it('sub-hook schema still includes base fields (card_subtype, field, formula_latex)', () => {
    const schema = buildStemMOutputSchema(STEM_M_STATISTICS_HOOK);
    const metaProps = getStemMMetaProps(schema);
    expect(metaProps).toHaveProperty('card_subtype');
    expect(metaProps).toHaveProperty('field');
    expect(metaProps).toHaveProperty('formula_latex');
    expect(metaProps).toHaveProperty('variables');
    expect(metaProps).toHaveProperty('image_search_query');
  });

  it('does not mutate the base schema', () => {
    buildStemMOutputSchema(STEM_M_STATISTICS_HOOK);
    const baseSchema = buildStemMOutputSchema();
    const baseMetaProps = getStemMMetaProps(baseSchema);
    expect(baseMetaProps).not.toHaveProperty('test_type');
    expect(baseMetaProps).not.toHaveProperty('distribution');
  });
});

// ---------------------------------------------------------------------------
// Hook interface tests
// ---------------------------------------------------------------------------

describe('STEM-M Statistics Hook Interface', () => {
  it('has correct hookKey, displayName, domain', () => {
    expect(STEM_M_STATISTICS_HOOK.hookKey).toBe('statistics');
    expect(STEM_M_STATISTICS_HOOK.displayName).toBe('Statistics');
    expect(STEM_M_STATISTICS_HOOK.domain).toBe('stem-m');
  });

  it('has empty cardTypeRules/metadataRules/taggingRules/htmlTemplateOverrides', () => {
    expect(STEM_M_STATISTICS_HOOK.cardTypeRules).toBe('');
    expect(STEM_M_STATISTICS_HOOK.metadataRules).toBe('');
    expect(STEM_M_STATISTICS_HOOK.taggingRules).toBe('');
    expect(STEM_M_STATISTICS_HOOK.htmlTemplateOverrides).toBe('');
  });

  it('has non-empty specializedRules', () => {
    expect(STEM_M_STATISTICS_HOOK.specializedRules.length).toBeGreaterThan(100);
  });
});

// ---------------------------------------------------------------------------
// Metadata schema extensions tests
// ---------------------------------------------------------------------------

describe('STEM-M Statistics Metadata Extensions', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ext = STEM_M_STATISTICS_HOOK.metadataSchemaExtensions as Record<string, any>;

  it('has exactly 3 extension fields', () => {
    expect(Object.keys(ext)).toHaveLength(3);
  });

  it('test_type is an enum with null', () => {
    expect(ext['test_type']).toBeDefined();
    expect(ext['test_type'].type).toEqual(['string', 'null']);
    expect(ext['test_type'].enum).toEqual(['z', 't', 'chi2', 'f', 'anova', null]);
  });

  it('distribution accepts string or null', () => {
    expect(ext['distribution']).toBeDefined();
    expect(ext['distribution'].type).toEqual(['string', 'null']);
  });

  it('significance_level accepts string or null', () => {
    expect(ext['significance_level']).toBeDefined();
    expect(ext['significance_level'].type).toEqual(['string', 'null']);
  });
});

// ---------------------------------------------------------------------------
// Few-shot examples tests
// ---------------------------------------------------------------------------

describe('STEM-M Statistics Few-Shot Examples', () => {
  it('has exactly 3 examples', () => {
    expect(STEM_M_STATISTICS_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('hypothesis test example has test_type populated', () => {
    const example = STEM_M_STATISTICS_HOOK.fewShotExamples.find((e) => e.name === 'two_sample_t_test');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const card = (example!.output as any).cards[0];
    expect(card.stem_m_metadata.card_subtype).toBe('hypothesis_test_card');
    expect(card.stem_m_metadata.test_type).toBe('t');
  });

  it('distribution example has distribution populated', () => {
    const example = STEM_M_STATISTICS_HOOK.fewShotExamples.find((e) => e.name === 'normal_distribution');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const card = (example!.output as any).cards[0];
    expect(card.stem_m_metadata.card_subtype).toBe('distribution_card');
    expect(card.stem_m_metadata.distribution).toContain('Normal');
  });

  it('p-value example uses p_value_card subtype', () => {
    const example = STEM_M_STATISTICS_HOOK.fewShotExamples.find((e) => e.name === 'p_value_interpretation');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const card = (example!.output as any).cards[0];
    expect(card.stem_m_metadata.card_subtype).toBe('p_value_card');
    expect(card.stem_m_metadata.significance_level).toBe('0.05');
  });
});

// ---------------------------------------------------------------------------
// composeWithSubHook integration tests
// ---------------------------------------------------------------------------

describe('composeWithSubHook integration (statistics)', () => {
  it('composed config buildSystemPrompt includes sub-hook specializedRules', () => {
    const parentConfig = getGenerationConfig('stem-m')!;
    const composed = composeWithSubHook(parentConfig, STEM_M_STATISTICS_HOOK);
    const prompt = composed.buildSystemPrompt();
    expect(prompt).toContain('Statistics Sub-Hook Rules');
    expect(prompt).toContain('Hypothesis Test Card Structure');
    expect(prompt).toContain('Distribution Parameter Cards');
  });

  it('composed config preserves parent zodSchema and promptVersion', () => {
    const parentConfig = getGenerationConfig('stem-m')!;
    const composed = composeWithSubHook(parentConfig, STEM_M_STATISTICS_HOOK);
    expect(composed.zodSchema).toBe(parentConfig.zodSchema);
    expect(composed.promptVersion).toBe(parentConfig.promptVersion);
  });

  it('composed config schema includes statistics metadata extensions', () => {
    const parentConfig = getGenerationConfig('stem-m')!;
    const composed = composeWithSubHook(parentConfig, STEM_M_STATISTICS_HOOK);
    const prompt = composed.buildSystemPrompt();
    expect(prompt).toContain('"test_type"');
    expect(prompt).toContain('"distribution"');
    expect(prompt).toContain('"significance_level"');
  });
});
