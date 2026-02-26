import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  FIN_DOMAIN_HOOK,
  buildFinOutputSchema,
} from '../../../src/lib/prompts/hooks/fin/fin-domain-hook';
import { FIN_EXAM_PREP_HOOK } from '../../../src/lib/prompts/hooks/fin/fin-exam-prep-hook';
import { composeWithSubHook } from '../../../src/routes/generate';
import { getGenerationConfig } from '../../../src/lib/prompts/generation';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildExamPrepPrompt(): string {
  const schema = buildFinOutputSchema(FIN_EXAM_PREP_HOOK);
  return buildMasterPrompt(FIN_DOMAIN_HOOK, FIN_EXAM_PREP_HOOK, schema);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getFinMetaProps(schema: Record<string, unknown>): Record<string, any> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const s = schema as any;
  return s['properties']['cards']['items']['properties']['fin_metadata']['properties'] as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('FIN Exam Prep Hook Registry', () => {
  it('getHook returns FIN_EXAM_PREP_HOOK for fin:exam-prep', () => {
    const hook = getHook('fin', 'exam-prep');
    expect(hook.hookKey).toBe('exam-prep');
    expect(hook.displayName).toBe('Exam Prep');
    expect(hook.domain).toBe('fin');
  });

  it('getHookOptionsForUI includes exam-prep + fin', () => {
    const options = getHookOptionsForUI('fin');
    expect(options).toHaveLength(2);
    const keys = options.map((o) => o.key);
    expect(keys).toContain('fin');
    expect(keys).toContain('exam-prep');
  });

  it('FIN parent displayName updated to Finance (General)', () => {
    expect(FIN_DOMAIN_HOOK.displayName).toBe('Finance (General)');
  });

  it('getHook throws for nonexistent fin hook', () => {
    expect(() => getHook('fin', 'nonexistent')).toThrow('Hook not found');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('FIN Exam Prep Prompt Assembly', () => {
  const prompt = buildExamPrepPrompt();

  it('contains universal rules (atomicity, self-containment, source fidelity)', () => {
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('contains parent FIN rules (formula formatting, standard specificity)', () => {
    expect(prompt).toContain('Formula Formatting');
    expect(prompt).toContain('Standard Specificity');
    expect(prompt).toContain('GAAP vs. IFRS');
  });

  it('contains exam prep-specific rules (certification routing)', () => {
    expect(prompt).toContain('Exam Prep Sub-Hook Rules');
    expect(prompt).toContain('Certification Routing');
    expect(prompt).toContain('certification_focus');
  });

  it('contains LOS reference format rules', () => {
    expect(prompt).toContain('LOS Reference Format');
    expect(prompt).toContain('los_reference');
    expect(prompt).toContain('LOS 7.a');
  });

  it('contains IRAC structure rules for ethics', () => {
    expect(prompt).toContain('IRAC Structure');
    expect(prompt).toContain('Issue');
    expect(prompt).toContain('Rule');
    expect(prompt).toContain('Analysis');
    expect(prompt).toContain('Conclusion');
  });

  it('contains journal entry debit/credit format rules', () => {
    expect(prompt).toContain('Journal Entry Debit/Credit Format');
    expect(prompt).toContain('journal_entry_card');
    expect(prompt).toContain('debits = credits');
  });

  it('contains exam weight tagging rules', () => {
    expect(prompt).toContain('Exam Weight Tagging');
    expect(prompt).toContain('exam-weight::high');
  });

  it('contains parent FIN cloze policy (CONDITIONAL)', () => {
    expect(prompt).toContain('CLOZE POLICY: CONDITIONAL');
  });

  it('does NOT contain LANG/MED/MEM-specific content', () => {
    expect(prompt).not.toContain('<ruby>食<rt>た</rt></ruby>');
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('furigana');
    expect(prompt).not.toContain('requires_personal_imagery');
    expect(prompt).not.toContain('drug_class');
    expect(prompt).not.toContain('bar_tested');
  });

  it('assembled prompt is under 6000 words', () => {
    const words = prompt.split(/\s+/).length;
    expect(words).toBeLessThan(6000);
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('buildFinOutputSchema with exam-prep sub-hook', () => {
  it('without arg returns base schema (no exam-prep extensions)', () => {
    const schema = buildFinOutputSchema();
    const metaProps = getFinMetaProps(schema);
    expect(metaProps).toHaveProperty('card_subtype');
    expect(metaProps).toHaveProperty('field');
    expect(metaProps).toHaveProperty('certification_focus');
    expect(metaProps).not.toHaveProperty('exam_subject');
    expect(metaProps).not.toHaveProperty('los_reference');
  });

  it('with FIN_EXAM_PREP_HOOK includes exam_subject', () => {
    const schema = buildFinOutputSchema(FIN_EXAM_PREP_HOOK);
    const metaProps = getFinMetaProps(schema);
    expect(metaProps).toHaveProperty('exam_subject');
  });

  it('with FIN_EXAM_PREP_HOOK includes los_reference', () => {
    const schema = buildFinOutputSchema(FIN_EXAM_PREP_HOOK);
    const metaProps = getFinMetaProps(schema);
    expect(metaProps).toHaveProperty('los_reference');
  });

  it('sub-hook schema still includes base fields (card_subtype, field, certification_focus)', () => {
    const schema = buildFinOutputSchema(FIN_EXAM_PREP_HOOK);
    const metaProps = getFinMetaProps(schema);
    expect(metaProps).toHaveProperty('card_subtype');
    expect(metaProps).toHaveProperty('field');
    expect(metaProps).toHaveProperty('certification_focus');
    expect(metaProps).toHaveProperty('formula_latex');
    expect(metaProps).toHaveProperty('image_search_query');
  });

  it('does not mutate the base schema', () => {
    buildFinOutputSchema(FIN_EXAM_PREP_HOOK);
    const baseSchema = buildFinOutputSchema();
    const baseMetaProps = getFinMetaProps(baseSchema);
    expect(baseMetaProps).not.toHaveProperty('exam_subject');
    expect(baseMetaProps).not.toHaveProperty('los_reference');
  });
});

// ---------------------------------------------------------------------------
// Hook interface tests
// ---------------------------------------------------------------------------

describe('FIN Exam Prep Hook Interface', () => {
  it('has correct hookKey, displayName, domain', () => {
    expect(FIN_EXAM_PREP_HOOK.hookKey).toBe('exam-prep');
    expect(FIN_EXAM_PREP_HOOK.displayName).toBe('Exam Prep');
    expect(FIN_EXAM_PREP_HOOK.domain).toBe('fin');
  });

  it('has empty cardTypeRules/metadataRules/taggingRules/htmlTemplateOverrides', () => {
    expect(FIN_EXAM_PREP_HOOK.cardTypeRules).toBe('');
    expect(FIN_EXAM_PREP_HOOK.metadataRules).toBe('');
    expect(FIN_EXAM_PREP_HOOK.taggingRules).toBe('');
    expect(FIN_EXAM_PREP_HOOK.htmlTemplateOverrides).toBe('');
  });

  it('has non-empty specializedRules', () => {
    expect(FIN_EXAM_PREP_HOOK.specializedRules.length).toBeGreaterThan(100);
  });
});

// ---------------------------------------------------------------------------
// Metadata schema extensions tests
// ---------------------------------------------------------------------------

describe('FIN Exam Prep Metadata Extensions', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ext = FIN_EXAM_PREP_HOOK.metadataSchemaExtensions as Record<string, any>;

  it('has exactly 2 extension fields', () => {
    expect(Object.keys(ext)).toHaveLength(2);
  });

  it('exam_subject accepts string or null', () => {
    expect(ext['exam_subject']).toBeDefined();
    expect(ext['exam_subject'].type).toEqual(['string', 'null']);
  });

  it('los_reference accepts string or null', () => {
    expect(ext['los_reference']).toBeDefined();
    expect(ext['los_reference'].type).toEqual(['string', 'null']);
  });
});

// ---------------------------------------------------------------------------
// Few-shot examples tests
// ---------------------------------------------------------------------------

describe('FIN Exam Prep Few-Shot Examples', () => {
  it('has exactly 3 examples', () => {
    expect(FIN_EXAM_PREP_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('CFA formula example has los_reference populated', () => {
    const example = FIN_EXAM_PREP_HOOK.fewShotExamples.find((e) => e.name === 'cfa_formula_with_los');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const card = (example!.output as any).cards[0];
    expect(card.fin_metadata.los_reference).toBe('LOS 7.a');
    expect(card.fin_metadata.exam_subject).toBe('Quantitative Methods');
    expect(card.fin_metadata.certification_focus).toBe('cfa_level1');
  });

  it('ethics scenario example uses ethics_scenario_card subtype', () => {
    const example = FIN_EXAM_PREP_HOOK.fewShotExamples.find((e) => e.name === 'ethics_scenario_irac');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const card = (example!.output as any).cards[0];
    expect(card.fin_metadata.card_subtype).toBe('ethics_scenario_card');
    expect(card.fin_metadata.ethical_violation).toContain('Standard II(A)');
  });

  it('journal entry example uses journal_entry_card subtype', () => {
    const example = FIN_EXAM_PREP_HOOK.fewShotExamples.find((e) => e.name === 'cpa_journal_entry');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const card = (example!.output as any).cards[0];
    expect(card.fin_metadata.card_subtype).toBe('journal_entry_card');
    expect(card.fin_metadata.certification_focus).toBe('cpa');
  });
});

// ---------------------------------------------------------------------------
// composeWithSubHook integration tests
// ---------------------------------------------------------------------------

describe('composeWithSubHook integration (exam-prep)', () => {
  it('composed config buildSystemPrompt includes sub-hook specializedRules', () => {
    const parentConfig = getGenerationConfig('fin')!;
    const composed = composeWithSubHook(parentConfig, FIN_EXAM_PREP_HOOK);
    const prompt = composed.buildSystemPrompt();
    expect(prompt).toContain('Exam Prep Sub-Hook Rules');
    expect(prompt).toContain('Certification Routing');
    expect(prompt).toContain('IRAC Structure');
  });

  it('composed config preserves parent zodSchema and promptVersion', () => {
    const parentConfig = getGenerationConfig('fin')!;
    const composed = composeWithSubHook(parentConfig, FIN_EXAM_PREP_HOOK);
    expect(composed.zodSchema).toBe(parentConfig.zodSchema);
    expect(composed.promptVersion).toBe(parentConfig.promptVersion);
  });

  it('composed config schema includes exam-prep metadata extensions', () => {
    const parentConfig = getGenerationConfig('fin')!;
    const composed = composeWithSubHook(parentConfig, FIN_EXAM_PREP_HOOK);
    const prompt = composed.buildSystemPrompt();
    expect(prompt).toContain('"exam_subject"');
    expect(prompt).toContain('"los_reference"');
  });
});
