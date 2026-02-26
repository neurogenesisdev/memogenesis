import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  STEM_M_DOMAIN_HOOK,
  buildStemMOutputSchema,
} from '../../../src/lib/prompts/hooks/stem-m/stem-m-domain-hook';
import { STEM_M_PROOFS_HOOK } from '../../../src/lib/prompts/hooks/stem-m/stem-m-proofs-hook';
import { composeWithSubHook } from '../../../src/routes/generate';
import { getGenerationConfig } from '../../../src/lib/prompts/generation';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildProofsPrompt(): string {
  const schema = buildStemMOutputSchema(STEM_M_PROOFS_HOOK);
  return buildMasterPrompt(STEM_M_DOMAIN_HOOK, STEM_M_PROOFS_HOOK, schema);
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

describe('STEM-M Proofs Hook Registry', () => {
  it('getHook returns STEM_M_PROOFS_HOOK for stem-m:proofs', () => {
    const hook = getHook('stem-m', 'proofs');
    expect(hook.hookKey).toBe('proofs');
    expect(hook.displayName).toBe('Proofs & Theorems');
    expect(hook.domain).toBe('stem-m');
  });

  it('getHookOptionsForUI includes proofs + statistics + stem-m', () => {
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

describe('STEM-M Proofs Prompt Assembly', () => {
  const prompt = buildProofsPrompt();

  it('contains universal rules (atomicity, self-containment, source fidelity)', () => {
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('contains parent STEM-M rules (LaTeX formatting, variable definitions)', () => {
    expect(prompt).toContain('LaTeX Formatting');
    expect(prompt).toContain('Variable Definitions Required');
  });

  it('contains proofs-specific rules (theorem statement cards)', () => {
    expect(prompt).toContain('Proofs & Theorems Sub-Hook Rules');
    expect(prompt).toContain('Theorem Statement Cards');
    expect(prompt).toContain('theorem_name');
  });

  it('contains proof strategy card rules', () => {
    expect(prompt).toContain('Proof Strategy Cards');
    expect(prompt).toContain('proof_strategy_card');
    expect(prompt).toContain('proof_technique');
  });

  it('contains counterexample card rules', () => {
    expect(prompt).toContain('Counterexample Cards');
    expect(prompt).toContain('counterexample_card');
  });

  it('contains epsilon-delta format rules', () => {
    expect(prompt).toContain('Epsilon-Delta Format');
    expect(prompt).toContain('\\varepsilon');
    expect(prompt).toContain('\\delta');
  });

  it('contains proof LaTeX conventions (QED, implications)', () => {
    expect(prompt).toContain('Proof LaTeX Conventions');
    expect(prompt).toContain('\\therefore');
    expect(prompt).toContain('\\Rightarrow');
    expect(prompt).toContain('\\square');
  });

  it('contains cloze policy override: PREFERRED (overrides parent CONDITIONAL)', () => {
    expect(prompt).toContain('Cloze Policy Override: PREFERRED');
    expect(prompt).toContain('Cloze is PREFERRED');
  });

  it('both parent CONDITIONAL and sub-hook PREFERRED cloze policies are present', () => {
    // Parent's CONDITIONAL cloze policy in cardTypeRules (step 5)
    expect(prompt).toContain('CLOZE POLICY: CONDITIONAL');
    // Sub-hook's PREFERRED in specializedRules (step 4) — Claude sees
    // the sub-hook's more specific policy as the authoritative override
    expect(prompt).toContain('Cloze Policy Override: PREFERRED');
    expect(prompt).toContain('Cloze is PREFERRED');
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

describe('buildStemMOutputSchema with proofs sub-hook', () => {
  it('without arg returns base schema (no proofs extensions)', () => {
    const schema = buildStemMOutputSchema();
    const metaProps = getStemMMetaProps(schema);
    expect(metaProps).toHaveProperty('card_subtype');
    expect(metaProps).toHaveProperty('field');
    expect(metaProps).not.toHaveProperty('proof_technique');
    expect(metaProps).not.toHaveProperty('theorem_name');
    expect(metaProps).not.toHaveProperty('proof_prerequisites');
  });

  it('with STEM_M_PROOFS_HOOK includes proof_technique', () => {
    const schema = buildStemMOutputSchema(STEM_M_PROOFS_HOOK);
    const metaProps = getStemMMetaProps(schema);
    expect(metaProps).toHaveProperty('proof_technique');
  });

  it('with STEM_M_PROOFS_HOOK includes theorem_name', () => {
    const schema = buildStemMOutputSchema(STEM_M_PROOFS_HOOK);
    const metaProps = getStemMMetaProps(schema);
    expect(metaProps).toHaveProperty('theorem_name');
  });

  it('with STEM_M_PROOFS_HOOK includes proof_prerequisites', () => {
    const schema = buildStemMOutputSchema(STEM_M_PROOFS_HOOK);
    const metaProps = getStemMMetaProps(schema);
    expect(metaProps).toHaveProperty('proof_prerequisites');
  });

  it('proof_technique schema has correct enum values', () => {
    const schema = buildStemMOutputSchema(STEM_M_PROOFS_HOOK);
    const metaProps = getStemMMetaProps(schema);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ptSchema = metaProps['proof_technique'] as any;
    expect(ptSchema.enum).toEqual(['direct', 'contradiction', 'induction', 'contrapositive', 'construction', null]);
  });

  it('sub-hook schema still includes base fields (card_subtype, field, formula_latex)', () => {
    const schema = buildStemMOutputSchema(STEM_M_PROOFS_HOOK);
    const metaProps = getStemMMetaProps(schema);
    expect(metaProps).toHaveProperty('card_subtype');
    expect(metaProps).toHaveProperty('field');
    expect(metaProps).toHaveProperty('formula_latex');
    expect(metaProps).toHaveProperty('prerequisites');
    expect(metaProps).toHaveProperty('image_search_query');
  });

  it('does not mutate the base schema', () => {
    buildStemMOutputSchema(STEM_M_PROOFS_HOOK);
    const baseSchema = buildStemMOutputSchema();
    const baseMetaProps = getStemMMetaProps(baseSchema);
    expect(baseMetaProps).not.toHaveProperty('proof_technique');
    expect(baseMetaProps).not.toHaveProperty('theorem_name');
  });
});

// ---------------------------------------------------------------------------
// Hook interface tests
// ---------------------------------------------------------------------------

describe('STEM-M Proofs Hook Interface', () => {
  it('has correct hookKey, displayName, domain', () => {
    expect(STEM_M_PROOFS_HOOK.hookKey).toBe('proofs');
    expect(STEM_M_PROOFS_HOOK.displayName).toBe('Proofs & Theorems');
    expect(STEM_M_PROOFS_HOOK.domain).toBe('stem-m');
  });

  it('has empty cardTypeRules/metadataRules/taggingRules/htmlTemplateOverrides', () => {
    expect(STEM_M_PROOFS_HOOK.cardTypeRules).toBe('');
    expect(STEM_M_PROOFS_HOOK.metadataRules).toBe('');
    expect(STEM_M_PROOFS_HOOK.taggingRules).toBe('');
    expect(STEM_M_PROOFS_HOOK.htmlTemplateOverrides).toBe('');
  });

  it('has non-empty specializedRules', () => {
    expect(STEM_M_PROOFS_HOOK.specializedRules.length).toBeGreaterThan(100);
  });
});

// ---------------------------------------------------------------------------
// Metadata schema extensions tests
// ---------------------------------------------------------------------------

describe('STEM-M Proofs Metadata Extensions', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ext = STEM_M_PROOFS_HOOK.metadataSchemaExtensions as Record<string, any>;

  it('has exactly 3 extension fields', () => {
    expect(Object.keys(ext)).toHaveLength(3);
  });

  it('proof_technique is an enum with null', () => {
    expect(ext['proof_technique']).toBeDefined();
    expect(ext['proof_technique'].type).toEqual(['string', 'null']);
    expect(ext['proof_technique'].enum).toEqual(['direct', 'contradiction', 'induction', 'contrapositive', 'construction', null]);
  });

  it('theorem_name accepts string or null', () => {
    expect(ext['theorem_name']).toBeDefined();
    expect(ext['theorem_name'].type).toEqual(['string', 'null']);
  });

  it('proof_prerequisites is an array of strings', () => {
    expect(ext['proof_prerequisites']).toBeDefined();
    expect(ext['proof_prerequisites'].type).toBe('array');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((ext['proof_prerequisites'] as any).items.type).toBe('string');
  });
});

// ---------------------------------------------------------------------------
// Few-shot examples tests
// ---------------------------------------------------------------------------

describe('STEM-M Proofs Few-Shot Examples', () => {
  it('has exactly 3 examples', () => {
    expect(STEM_M_PROOFS_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('theorem statement example has theorem_name populated', () => {
    const example = STEM_M_PROOFS_HOOK.fewShotExamples.find((e) => e.name === 'theorem_statement');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const card = (example!.output as any).cards[0];
    expect(card.stem_m_metadata.theorem_name).toBe('Bolzano-Weierstrass theorem');
    expect(card.stem_m_metadata.proof_prerequisites).toHaveLength(3);
  });

  it('proof strategy example has proof_technique populated', () => {
    const example = STEM_M_PROOFS_HOOK.fewShotExamples.find((e) => e.name === 'proof_strategy');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const card = (example!.output as any).cards[0];
    expect(card.stem_m_metadata.card_subtype).toBe('proof_strategy_card');
    expect(card.stem_m_metadata.proof_technique).toBe('contradiction');
  });

  it('counterexample example uses cloze format (PREFERRED policy)', () => {
    const example = STEM_M_PROOFS_HOOK.fewShotExamples.find((e) => e.name === 'counterexample_cloze');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const card = (example!.output as any).cards[0];
    expect(card.card_type).toBe('cloze');
    expect(card.stem_m_metadata.card_subtype).toBe('counterexample_card');
    expect(card.stem_m_metadata.proof_technique).toBe('construction');
  });
});

// ---------------------------------------------------------------------------
// composeWithSubHook integration tests
// ---------------------------------------------------------------------------

describe('composeWithSubHook integration (proofs)', () => {
  it('composed config buildSystemPrompt includes sub-hook specializedRules', () => {
    const parentConfig = getGenerationConfig('stem-m')!;
    const composed = composeWithSubHook(parentConfig, STEM_M_PROOFS_HOOK);
    const prompt = composed.buildSystemPrompt();
    expect(prompt).toContain('Proofs & Theorems Sub-Hook Rules');
    expect(prompt).toContain('Theorem Statement Cards');
    expect(prompt).toContain('Counterexample Cards');
  });

  it('composed config preserves parent zodSchema and promptVersion', () => {
    const parentConfig = getGenerationConfig('stem-m')!;
    const composed = composeWithSubHook(parentConfig, STEM_M_PROOFS_HOOK);
    expect(composed.zodSchema).toBe(parentConfig.zodSchema);
    expect(composed.promptVersion).toBe(parentConfig.promptVersion);
  });

  it('composed config schema includes proofs metadata extensions', () => {
    const parentConfig = getGenerationConfig('stem-m')!;
    const composed = composeWithSubHook(parentConfig, STEM_M_PROOFS_HOOK);
    const prompt = composed.buildSystemPrompt();
    expect(prompt).toContain('"proof_technique"');
    expect(prompt).toContain('"theorem_name"');
    expect(prompt).toContain('"proof_prerequisites"');
  });
});
