import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  MED_DOMAIN_HOOK,
  buildMedOutputSchema,
} from '../../../src/lib/prompts/hooks/med/med-domain-hook';
import { MED_PHARMACOLOGY_HOOK } from '../../../src/lib/prompts/hooks/med/med-pharmacology-hook';
import { composeWithSubHook } from '../../../src/routes/generate';
import { getGenerationConfig } from '../../../src/lib/prompts/generation';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildPharmaPrompt(): string {
  const schema = buildMedOutputSchema(MED_PHARMACOLOGY_HOOK);
  return buildMasterPrompt(MED_DOMAIN_HOOK, MED_PHARMACOLOGY_HOOK, schema);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getMedMetaProps(schema: Record<string, unknown>): Record<string, any> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const s = schema as any;
  return s['properties']['cards']['items']['properties']['med_metadata']['properties'] as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('MED Pharmacology Hook Registry', () => {
  it('getHook returns MED_PHARMACOLOGY_HOOK for med:pharmacology', () => {
    const hook = getHook('med', 'pharmacology');
    expect(hook.hookKey).toBe('pharmacology');
    expect(hook.displayName).toBe('Pharmacology');
    expect(hook.domain).toBe('med');
  });

  it('getHookOptionsForUI includes pharmacology + med', () => {
    const options = getHookOptionsForUI('med');
    expect(options).toHaveLength(4);
    const keys = options.map((o) => o.key);
    expect(keys).toContain('med');
    expect(keys).toContain('pharmacology');
  });

  it('getHook throws for nonexistent med hook', () => {
    expect(() => getHook('med', 'nonexistent')).toThrow('Hook not found');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('MED Pharmacology Prompt Assembly', () => {
  const prompt = buildPharmaPrompt();

  it('contains universal rules (atomicity, self-containment, source fidelity)', () => {
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('contains parent MED rules (precise terminology, sub-domain routing)', () => {
    expect(prompt).toContain('Precise Terminology');
    expect(prompt).toContain('drug names');
    expect(prompt).toContain('Distinguish Confusables');
  });

  it('contains pharma-specific rules (drug card structure)', () => {
    expect(prompt).toContain('Pharmacology Sub-Hook Rules');
    expect(prompt).toContain('Drug Card Structure');
    expect(prompt).toContain('drug summary card');
  });

  it('contains MOA rules', () => {
    expect(prompt).toContain('MOA Rules');
    expect(prompt).toContain('mechanism_card');
  });

  it('contains adverse effect rules', () => {
    expect(prompt).toContain('Adverse Effect Rules');
    expect(prompt).toContain('adverse_effects_summary');
  });

  it('contains drug class grouping rules', () => {
    expect(prompt).toContain('Drug Class Grouping');
    expect(prompt).toContain('class-level summary cards');
  });

  it('contains contraindication precision rules', () => {
    expect(prompt).toContain('Contraindication Precision');
    expect(prompt).toContain('eGFR <30');
  });

  it('contains board relevance guidance', () => {
    expect(prompt).toContain('board_relevance');
    expect(prompt).toContain('high-yield');
  });

  it('contains pharmacology tagging conventions', () => {
    expect(prompt).toContain('subdomain::pharmacology');
    expect(prompt).toContain('class::biguanide');
    expect(prompt).toContain('class::ace-inhibitor');
  });

  it('contains cloze policy for pharmacology', () => {
    expect(prompt).toContain('Cloze Policy for Pharmacology');
    expect(prompt).toContain('USE cloze');
    expect(prompt).toContain('DO NOT use cloze');
  });

  it('contains parent MED HTML templates (drug summary bullet format)', () => {
    expect(prompt).toContain('Drug Summary');
    expect(prompt).toContain('•');
    expect(prompt).toContain('<br>');
  });

  it('contains medical disclaimer', () => {
    expect(prompt).toContain('educational purposes only');
  });

  it('does NOT contain LANG/MEM/SKILL/LAW-specific content', () => {
    expect(prompt).not.toContain('<ruby>食<rt>た</rt></ruby>');
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('furigana');
    expect(prompt).not.toContain('requires_personal_imagery');
    expect(prompt).not.toContain('situation_response');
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

describe('buildMedOutputSchema with pharmacology sub-hook', () => {
  it('without arg returns base schema (no pharma extensions)', () => {
    const schema = buildMedOutputSchema();
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('sub_domain');
    expect(metaProps).toHaveProperty('drug_class');
    expect(metaProps).not.toHaveProperty('mechanism');
    expect(metaProps).not.toHaveProperty('adverse_effects_summary');
    expect(metaProps).not.toHaveProperty('contraindications');
    expect(metaProps).not.toHaveProperty('board_relevance');
  });

  it('with MED_PHARMACOLOGY_HOOK includes mechanism', () => {
    const schema = buildMedOutputSchema(MED_PHARMACOLOGY_HOOK);
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('mechanism');
  });

  it('with MED_PHARMACOLOGY_HOOK includes adverse_effects_summary', () => {
    const schema = buildMedOutputSchema(MED_PHARMACOLOGY_HOOK);
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('adverse_effects_summary');
  });

  it('with MED_PHARMACOLOGY_HOOK includes contraindications', () => {
    const schema = buildMedOutputSchema(MED_PHARMACOLOGY_HOOK);
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('contraindications');
  });

  it('with MED_PHARMACOLOGY_HOOK includes board_relevance', () => {
    const schema = buildMedOutputSchema(MED_PHARMACOLOGY_HOOK);
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('board_relevance');
  });

  it('sub-hook schema still includes base fields (sub_domain, card_subtype, drug_class)', () => {
    const schema = buildMedOutputSchema(MED_PHARMACOLOGY_HOOK);
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('sub_domain');
    expect(metaProps).toHaveProperty('card_subtype');
    expect(metaProps).toHaveProperty('drug_class');
    expect(metaProps).toHaveProperty('source_citation');
    expect(metaProps).toHaveProperty('image_search_query');
  });

  it('does not mutate the base schema', () => {
    // Call with sub-hook, then call without — base should be unmodified
    buildMedOutputSchema(MED_PHARMACOLOGY_HOOK);
    const baseSchema = buildMedOutputSchema();
    const baseMetaProps = getMedMetaProps(baseSchema);
    expect(baseMetaProps).not.toHaveProperty('mechanism');
    expect(baseMetaProps).not.toHaveProperty('board_relevance');
  });
});

// ---------------------------------------------------------------------------
// Few-shot examples tests
// ---------------------------------------------------------------------------

describe('MED Pharmacology Few-Shot Examples', () => {
  it('has exactly 3 examples', () => {
    expect(MED_PHARMACOLOGY_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('all examples have sub_domain: pharmacology', () => {
    for (const example of MED_PHARMACOLOGY_HOOK.fewShotExamples) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const output = example.output as any;
      for (const card of output.cards) {
        expect(card.med_metadata.sub_domain).toBe('pharmacology');
      }
    }
  });

  it('all examples have drug_class populated', () => {
    for (const example of MED_PHARMACOLOGY_HOOK.fewShotExamples) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const output = example.output as any;
      for (const card of output.cards) {
        expect(card.med_metadata.drug_class).toBeDefined();
        expect(card.med_metadata.drug_class).not.toBe('');
      }
    }
  });

  it('drug summary example has atomic cards', () => {
    const example = MED_PHARMACOLOGY_HOOK.fewShotExamples.find((e) => e.name === 'pharma_drug_summary');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cards = (example!.output as any).cards;
    expect(cards.length).toBeGreaterThan(1);
    // First card is summary (drug_card), subsequent are atomic
    expect(cards[0].med_metadata.card_subtype).toBe('drug_card');
  });

  it('mechanism example uses card_type: cloze', () => {
    const example = MED_PHARMACOLOGY_HOOK.fewShotExamples.find((e) => e.name === 'pharma_mechanism_cloze');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cards = (example!.output as any).cards;
    expect(cards[0].card_type).toBe('cloze');
    expect(cards[0].med_metadata.card_subtype).toBe('mechanism_card');
  });
});

// ---------------------------------------------------------------------------
// composeWithSubHook integration tests
// ---------------------------------------------------------------------------

describe('composeWithSubHook integration', () => {
  it('composed config buildSystemPrompt includes sub-hook specializedRules', () => {
    const parentConfig = getGenerationConfig('med')!;
    const composed = composeWithSubHook(parentConfig, MED_PHARMACOLOGY_HOOK);
    const prompt = composed.buildSystemPrompt();
    expect(prompt).toContain('Pharmacology Sub-Hook Rules');
    expect(prompt).toContain('Drug Card Structure');
    expect(prompt).toContain('MOA Rules');
  });

  it('composed config preserves parent zodSchema and promptVersion', () => {
    const parentConfig = getGenerationConfig('med')!;
    const composed = composeWithSubHook(parentConfig, MED_PHARMACOLOGY_HOOK);
    expect(composed.zodSchema).toBe(parentConfig.zodSchema);
    expect(composed.promptVersion).toBe(parentConfig.promptVersion);
  });

  it('composed config schema includes pharmacology metadata extensions', () => {
    const parentConfig = getGenerationConfig('med')!;
    const composed = composeWithSubHook(parentConfig, MED_PHARMACOLOGY_HOOK);
    const prompt = composed.buildSystemPrompt();
    // The schema embedded in the prompt should include the pharma extension fields
    expect(prompt).toContain('"mechanism"');
    expect(prompt).toContain('"adverse_effects_summary"');
    expect(prompt).toContain('"contraindications"');
    expect(prompt).toContain('"board_relevance"');
  });
});
