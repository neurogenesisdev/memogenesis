import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  MED_DOMAIN_HOOK,
  buildMedOutputSchema,
} from '../../../src/lib/prompts/hooks/med/med-domain-hook';
import { MED_ANATOMY_HOOK } from '../../../src/lib/prompts/hooks/med/med-anatomy-hook';
import { composeWithSubHook } from '../../../src/routes/generate';
import { getGenerationConfig } from '../../../src/lib/prompts/generation';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildAnatomyPrompt(): string {
  const schema = buildMedOutputSchema(MED_ANATOMY_HOOK);
  return buildMasterPrompt(MED_DOMAIN_HOOK, MED_ANATOMY_HOOK, schema);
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

describe('MED Anatomy Hook Registry', () => {
  it('getHook returns MED_ANATOMY_HOOK for med:anatomy', () => {
    const hook = getHook('med', 'anatomy');
    expect(hook.hookKey).toBe('anatomy');
    expect(hook.displayName).toBe('Anatomy');
    expect(hook.domain).toBe('med');
  });

  it('getHookOptionsForUI includes anatomy + med + pharmacology + pathology', () => {
    const options = getHookOptionsForUI('med');
    expect(options).toHaveLength(4);
    const keys = options.map((o) => o.key);
    expect(keys).toContain('med');
    expect(keys).toContain('pharmacology');
    expect(keys).toContain('pathology');
    expect(keys).toContain('anatomy');
  });

  it('getHook throws for nonexistent med hook', () => {
    expect(() => getHook('med', 'nonexistent')).toThrow('Hook not found');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('MED Anatomy Prompt Assembly', () => {
  const prompt = buildAnatomyPrompt();

  it('contains universal rules (atomicity, self-containment, source fidelity)', () => {
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('contains parent MED rules (precise terminology)', () => {
    expect(prompt).toContain('Precise Terminology');
    expect(prompt).toContain('drug names');
    expect(prompt).toContain('Distinguish Confusables');
  });

  it('contains anatomy-specific rules (structure-focused cards)', () => {
    expect(prompt).toContain('Anatomy Sub-Hook Rules');
    expect(prompt).toContain('Structure-Focused Cards');
    expect(prompt).toContain('structure_card');
  });

  it('contains innervation format rules', () => {
    expect(prompt).toContain('Innervation Format');
    expect(prompt).toContain('Musculocutaneous nerve');
    expect(prompt).toContain('root levels');
  });

  it('contains blood supply format rules', () => {
    expect(prompt).toContain('Blood Supply Format');
    expect(prompt).toContain('branch of left coronary artery');
  });

  it('contains spatial relationship rules', () => {
    expect(prompt).toContain('Spatial Relationships');
    expect(prompt).toContain('proximal/distal');
    expect(prompt).toContain('medial/lateral');
  });

  it('contains clinical relevance rules', () => {
    expect(prompt).toContain('Clinical Relevance');
    expect(prompt).toContain('injury patterns');
    expect(prompt).toContain('surgical landmarks');
  });

  it('contains structure type classification rules', () => {
    expect(prompt).toContain('Structure Type Classification');
    expect(prompt).toContain('structure_type');
  });

  it('contains anatomy cloze policy (DO NOT use cloze)', () => {
    expect(prompt).toContain('Cloze Policy for Anatomy');
    expect(prompt).toContain('DO NOT use cloze');
  });

  it('contains medical disclaimer from parent', () => {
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

describe('buildMedOutputSchema with anatomy sub-hook', () => {
  it('without arg returns base schema (no anatomy extensions)', () => {
    const schema = buildMedOutputSchema();
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('sub_domain');
    expect(metaProps).toHaveProperty('drug_class');
    expect(metaProps).not.toHaveProperty('structure_type');
    expect(metaProps).not.toHaveProperty('innervation');
    expect(metaProps).not.toHaveProperty('blood_supply');
    expect(metaProps).not.toHaveProperty('clinical_relevance');
  });

  it('with MED_ANATOMY_HOOK includes structure_type', () => {
    const schema = buildMedOutputSchema(MED_ANATOMY_HOOK);
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('structure_type');
  });

  it('with MED_ANATOMY_HOOK includes innervation', () => {
    const schema = buildMedOutputSchema(MED_ANATOMY_HOOK);
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('innervation');
  });

  it('with MED_ANATOMY_HOOK includes blood_supply', () => {
    const schema = buildMedOutputSchema(MED_ANATOMY_HOOK);
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('blood_supply');
  });

  it('with MED_ANATOMY_HOOK includes clinical_relevance', () => {
    const schema = buildMedOutputSchema(MED_ANATOMY_HOOK);
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('clinical_relevance');
  });

  it('sub-hook schema still includes base fields (sub_domain, card_subtype)', () => {
    const schema = buildMedOutputSchema(MED_ANATOMY_HOOK);
    const metaProps = getMedMetaProps(schema);
    expect(metaProps).toHaveProperty('sub_domain');
    expect(metaProps).toHaveProperty('card_subtype');
    expect(metaProps).toHaveProperty('drug_class');
    expect(metaProps).toHaveProperty('source_citation');
    expect(metaProps).toHaveProperty('image_search_query');
  });

  it('does not mutate the base schema', () => {
    buildMedOutputSchema(MED_ANATOMY_HOOK);
    const baseSchema = buildMedOutputSchema();
    const baseMetaProps = getMedMetaProps(baseSchema);
    expect(baseMetaProps).not.toHaveProperty('structure_type');
    expect(baseMetaProps).not.toHaveProperty('innervation');
  });
});

// ---------------------------------------------------------------------------
// Hook interface tests
// ---------------------------------------------------------------------------

describe('MED Anatomy Hook Interface', () => {
  it('has correct hookKey, displayName, domain', () => {
    expect(MED_ANATOMY_HOOK.hookKey).toBe('anatomy');
    expect(MED_ANATOMY_HOOK.displayName).toBe('Anatomy');
    expect(MED_ANATOMY_HOOK.domain).toBe('med');
  });

  it('has empty cardTypeRules/metadataRules/taggingRules/htmlTemplateOverrides', () => {
    expect(MED_ANATOMY_HOOK.cardTypeRules).toBe('');
    expect(MED_ANATOMY_HOOK.metadataRules).toBe('');
    expect(MED_ANATOMY_HOOK.taggingRules).toBe('');
    expect(MED_ANATOMY_HOOK.htmlTemplateOverrides).toBe('');
  });

  it('has non-empty specializedRules', () => {
    expect(MED_ANATOMY_HOOK.specializedRules.length).toBeGreaterThan(100);
  });
});

// ---------------------------------------------------------------------------
// Metadata schema extensions tests
// ---------------------------------------------------------------------------

describe('MED Anatomy Metadata Extensions', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ext = MED_ANATOMY_HOOK.metadataSchemaExtensions as Record<string, any>;

  it('has exactly 4 extension fields', () => {
    expect(Object.keys(ext)).toHaveLength(4);
  });

  it('structure_type accepts string or null', () => {
    expect(ext['structure_type']).toBeDefined();
    expect(ext['structure_type'].type).toEqual(['string', 'null']);
  });

  it('innervation accepts string or null', () => {
    expect(ext['innervation']).toBeDefined();
    expect(ext['innervation'].type).toEqual(['string', 'null']);
  });

  it('blood_supply accepts string or null', () => {
    expect(ext['blood_supply']).toBeDefined();
    expect(ext['blood_supply'].type).toEqual(['string', 'null']);
  });

  it('clinical_relevance accepts string or null', () => {
    expect(ext['clinical_relevance']).toBeDefined();
    expect(ext['clinical_relevance'].type).toEqual(['string', 'null']);
  });
});

// ---------------------------------------------------------------------------
// Few-shot examples tests
// ---------------------------------------------------------------------------

describe('MED Anatomy Few-Shot Examples', () => {
  it('has exactly 3 examples', () => {
    expect(MED_ANATOMY_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('all examples have sub_domain: anatomy', () => {
    for (const example of MED_ANATOMY_HOOK.fewShotExamples) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const output = example.output as any;
      for (const card of output.cards) {
        expect(card.med_metadata.sub_domain).toBe('anatomy');
      }
    }
  });

  it('all examples have structure_card subtype', () => {
    for (const example of MED_ANATOMY_HOOK.fewShotExamples) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const output = example.output as any;
      for (const card of output.cards) {
        expect(card.med_metadata.card_subtype).toBe('structure_card');
      }
    }
  });

  it('brachial plexus example has innervation populated', () => {
    const example = MED_ANATOMY_HOOK.fewShotExamples.find((e) => e.name === 'anatomy_brachial_plexus');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const card = (example!.output as any).cards[0];
    expect(card.med_metadata.innervation).toContain('Musculocutaneous');
    expect(card.med_metadata.structure_type).toBe('nerve');
  });
});

// ---------------------------------------------------------------------------
// composeWithSubHook integration tests
// ---------------------------------------------------------------------------

describe('composeWithSubHook integration (anatomy)', () => {
  it('composed config buildSystemPrompt includes sub-hook specializedRules', () => {
    const parentConfig = getGenerationConfig('med')!;
    const composed = composeWithSubHook(parentConfig, MED_ANATOMY_HOOK);
    const prompt = composed.buildSystemPrompt();
    expect(prompt).toContain('Anatomy Sub-Hook Rules');
    expect(prompt).toContain('Structure-Focused Cards');
    expect(prompt).toContain('Innervation Format');
  });

  it('composed config preserves parent zodSchema and promptVersion', () => {
    const parentConfig = getGenerationConfig('med')!;
    const composed = composeWithSubHook(parentConfig, MED_ANATOMY_HOOK);
    expect(composed.zodSchema).toBe(parentConfig.zodSchema);
    expect(composed.promptVersion).toBe(parentConfig.promptVersion);
  });

  it('composed config schema includes anatomy metadata extensions', () => {
    const parentConfig = getGenerationConfig('med')!;
    const composed = composeWithSubHook(parentConfig, MED_ANATOMY_HOOK);
    const prompt = composed.buildSystemPrompt();
    expect(prompt).toContain('"structure_type"');
    expect(prompt).toContain('"innervation"');
    expect(prompt).toContain('"blood_supply"');
    expect(prompt).toContain('"clinical_relevance"');
  });
});
