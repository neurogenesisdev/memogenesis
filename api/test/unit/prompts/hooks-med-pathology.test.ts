import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  MED_DOMAIN_HOOK,
  buildMedOutputSchema,
} from '../../../src/lib/prompts/hooks/med/med-domain-hook';
import { MED_PATHOLOGY_HOOK } from '../../../src/lib/prompts/hooks/med/med-pathology-hook';
import { composeWithSubHook } from '../../../src/routes/generate';
import { getGenerationConfig } from '../../../src/lib/prompts/generation';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildPathologyPrompt(): string {
  const schema = buildMedOutputSchema(MED_PATHOLOGY_HOOK);
  return buildMasterPrompt(MED_DOMAIN_HOOK, MED_PATHOLOGY_HOOK, schema);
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

describe('MED Pathology Hook Registry', () => {
  it('getHook returns MED_PATHOLOGY_HOOK for med:pathology', () => {
    const hook = getHook('med', 'pathology');
    expect(hook.hookKey).toBe('pathology');
    expect(hook.displayName).toBe('Pathology');
    expect(hook.domain).toBe('med');
  });

  it('getHookOptionsForUI includes pathology + pharmacology + med', () => {
    const options = getHookOptionsForUI('med');
    expect(options).toHaveLength(4);
    const keys = options.map((o) => o.key);
    expect(keys).toContain('med');
    expect(keys).toContain('pharmacology');
    expect(keys).toContain('anatomy');
    expect(keys).toContain('pathology');
  });

  it('getHook throws for nonexistent med hook', () => {
    expect(() => getHook('med', 'nonexistent')).toThrow('Hook not found');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('MED Pathology Prompt Assembly', () => {
  const prompt = buildPathologyPrompt();

  it('contains universal rules (atomicity, self-containment, source fidelity)', () => {
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('contains parent MED rules (precise terminology, distinguish confusables)', () => {
    expect(prompt).toContain('Precise Terminology');
    expect(prompt).toContain('drug names');
    expect(prompt).toContain('Distinguish Confusables');
  });

  it('contains pathology-specific rules heading', () => {
    expect(prompt).toContain('Pathology Sub-Hook Rules');
  });

  it('contains vignette construction rules', () => {
    expect(prompt).toContain('Vignette Card Construction');
    expect(prompt).toContain('most likely diagnosis');
    expect(prompt).toContain("card_subtype: 'vignette_card'");
  });

  it('contains finding association rules', () => {
    expect(prompt).toContain('Finding → Association Rules');
    expect(prompt).toContain('classically associated with');
    expect(prompt).toContain("card_subtype: 'finding_card'");
  });

  it('contains clinical pearl extraction rules', () => {
    expect(prompt).toContain('Clinical Pearl Extraction');
    expect(prompt).toContain("card_subtype: 'clinical_pearl'");
  });

  it('contains lab value interpretation rules', () => {
    expect(prompt).toContain('Lab Value Interpretation');
    expect(prompt).toContain('reference ranges');
  });

  it('contains pathology metadata population rules', () => {
    expect(prompt).toContain('Pathology Metadata Population');
    expect(prompt).toContain('`system`');
    expect(prompt).toContain('`buzzword`');
    expect(prompt).toContain('`classic_presentation`');
  });

  it('contains pathology tagging conventions', () => {
    expect(prompt).toContain('subdomain::pathology');
    expect(prompt).toContain('type::vignette');
    expect(prompt).toContain('type::finding');
  });

  it('contains cloze policy for pathology', () => {
    expect(prompt).toContain('Cloze Policy for Pathology');
    expect(prompt).toContain('DO NOT use cloze');
    expect(prompt).toContain('Pathophysiology pathway steps MAY use cloze');
  });

  it('contains parent MED HTML templates (fc-source, bullet format)', () => {
    expect(prompt).toContain('fc-source');
    expect(prompt).toContain('Drug Summary');
    expect(prompt).toContain('•');
    expect(prompt).toContain('<br>');
  });

  it('contains medical disclaimer', () => {
    expect(prompt).toContain('educational purposes only');
  });

  it('does NOT contain pharmacology-specific content', () => {
    // Pharmacology sub-hook rules should not leak into pathology prompt
    expect(prompt).not.toContain('Pharmacology Sub-Hook Rules');
    expect(prompt).not.toContain('Drug Card Structure');
    expect(prompt).not.toContain('MOA Rules');
    expect(prompt).not.toContain('Adverse Effect Rules');
    expect(prompt).not.toContain('class::biguanide');
  });

  it('assembled prompt is under 6000 words', () => {
    const words = prompt.split(/\s+/).length;
    expect(words).toBeLessThan(6000);
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('buildMedOutputSchema with pathology sub-hook', () => {
  it('without arg returns base schema (no pathology extensions)', () => {
    const schema = buildMedOutputSchema();
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('sub_domain');
    expect(metaProps).toHaveProperty('drug_class');
    expect(metaProps).not.toHaveProperty('system');
    expect(metaProps).not.toHaveProperty('buzzword');
    expect(metaProps).not.toHaveProperty('classic_presentation');
    expect(metaProps).not.toHaveProperty('board_relevance');
  });

  it('with MED_PATHOLOGY_HOOK includes system', () => {
    const schema = buildMedOutputSchema(MED_PATHOLOGY_HOOK);
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('system');
  });

  it('with MED_PATHOLOGY_HOOK includes buzzword', () => {
    const schema = buildMedOutputSchema(MED_PATHOLOGY_HOOK);
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('buzzword');
  });

  it('with MED_PATHOLOGY_HOOK includes classic_presentation', () => {
    const schema = buildMedOutputSchema(MED_PATHOLOGY_HOOK);
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('classic_presentation');
  });

  it('with MED_PATHOLOGY_HOOK includes board_relevance', () => {
    const schema = buildMedOutputSchema(MED_PATHOLOGY_HOOK);
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('board_relevance');
  });

  it('sub-hook schema still includes base fields (sub_domain, card_subtype, drug_class, distinguishing_features, image_search_query)', () => {
    const schema = buildMedOutputSchema(MED_PATHOLOGY_HOOK);
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('sub_domain');
    expect(metaProps).toHaveProperty('card_subtype');
    expect(metaProps).toHaveProperty('drug_class');
    expect(metaProps).toHaveProperty('distinguishing_features');
    expect(metaProps).toHaveProperty('image_search_query');
  });

  it('does not mutate the base schema', () => {
    // Call with sub-hook, then call without — base should be unmodified
    buildMedOutputSchema(MED_PATHOLOGY_HOOK);
    const baseSchema = buildMedOutputSchema();
    const baseMetaProps = getMedMetaProps(baseSchema);
    expect(baseMetaProps).not.toHaveProperty('system');
    expect(baseMetaProps).not.toHaveProperty('buzzword');
    expect(baseMetaProps).not.toHaveProperty('board_relevance');
  });
});

// ---------------------------------------------------------------------------
// Few-shot examples tests
// ---------------------------------------------------------------------------

describe('MED Pathology Few-Shot Examples', () => {
  it('has exactly 3 examples', () => {
    expect(MED_PATHOLOGY_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('all examples have sub_domain: pathology', () => {
    for (const example of MED_PATHOLOGY_HOOK.fewShotExamples) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const output = example.output as any;
      for (const card of output.cards) {
        expect(card.med_metadata.sub_domain).toBe('pathology');
      }
    }
  });

  it('vignette example uses card_subtype: vignette_card', () => {
    const example = MED_PATHOLOGY_HOOK.fewShotExamples.find((e) => e.name === 'pathology_clinical_vignette');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cards = (example!.output as any).cards;
    expect(cards[0].med_metadata.card_subtype).toBe('vignette_card');
  });

  it('finding example uses card_subtype: finding_card', () => {
    const example = MED_PATHOLOGY_HOOK.fewShotExamples.find((e) => e.name === 'pathology_finding_association');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cards = (example!.output as any).cards;
    expect(cards[0].med_metadata.card_subtype).toBe('finding_card');
  });

  it('clinical pearl example uses card_subtype: clinical_pearl', () => {
    const example = MED_PATHOLOGY_HOOK.fewShotExamples.find((e) => e.name === 'pathology_clinical_pearl');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cards = (example!.output as any).cards;
    expect(cards[0].med_metadata.card_subtype).toBe('clinical_pearl');
  });
});

// ---------------------------------------------------------------------------
// composeWithSubHook integration tests
// ---------------------------------------------------------------------------

describe('composeWithSubHook integration (pathology)', () => {
  it('composed config buildSystemPrompt includes pathology sub-hook specializedRules', () => {
    const parentConfig = getGenerationConfig('med')!;
    const composed = composeWithSubHook(parentConfig, MED_PATHOLOGY_HOOK);
    const prompt = composed.buildSystemPrompt();
    expect(prompt).toContain('Pathology Sub-Hook Rules');
    expect(prompt).toContain('Vignette Card Construction');
    expect(prompt).toContain('Finding → Association Rules');
  });

  it('composed config preserves parent zodSchema and promptVersion', () => {
    const parentConfig = getGenerationConfig('med')!;
    const composed = composeWithSubHook(parentConfig, MED_PATHOLOGY_HOOK);
    expect(composed.zodSchema).toBe(parentConfig.zodSchema);
    expect(composed.promptVersion).toBe(parentConfig.promptVersion);
  });

  it('composed config schema includes pathology metadata extensions', () => {
    const parentConfig = getGenerationConfig('med')!;
    const composed = composeWithSubHook(parentConfig, MED_PATHOLOGY_HOOK);
    const prompt = composed.buildSystemPrompt();
    // The schema embedded in the prompt should include the pathology extension fields
    expect(prompt).toContain('"system"');
    expect(prompt).toContain('"buzzword"');
    expect(prompt).toContain('"classic_presentation"');
    expect(prompt).toContain('"board_relevance"');
  });
});
