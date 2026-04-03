import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  MED_DOMAIN_HOOK,
  buildMedOutputSchema,
  buildMedUserMessage,
  routeMedicalContent,
} from '../../../src/lib/prompts/hooks/med/med-domain-hook';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('MED Hook Registry', () => {
  it('getHook returns MED_DOMAIN_HOOK for med:med', () => {
    const hook = getHook('med', 'med');
    expect(hook.hookKey).toBe('med');
    expect(hook.displayName).toBe('Medical (General)');
    expect(hook.domain).toBe('med');
  });

  it('getHookOptionsForUI returns 4 options for med domain', () => {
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

describe('MED Prompt Assembly', () => {
  const schema = buildMedOutputSchema();
  const prompt = buildMasterPrompt(MED_DOMAIN_HOOK, undefined, schema);

  it('contains universal rules (atomicity, self-containment, source fidelity)', () => {
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('contains MED-specific precise terminology rule', () => {
    expect(prompt).toContain('Precise Terminology');
    expect(prompt).toContain('drug names');
  });

  it('contains MED-specific distinguish confusables rule', () => {
    expect(prompt).toContain('Distinguish Confusables');
    expect(prompt).toContain('distinguishing_features');
  });

  it('contains MED card types', () => {
    expect(prompt).toContain('drug_card');
    expect(prompt).toContain('mechanism_card');
    expect(prompt).toContain('vignette_card');
    expect(prompt).toContain('finding_card');
    expect(prompt).toContain('structure_card');
    expect(prompt).toContain('clinical_pearl');
  });

  it('does NOT contain SUB-DOMAIN ROUTING heading (moved to sub-hooks)', () => {
    expect(prompt).not.toContain('SUB-DOMAIN ROUTING');
  });

  it('still references sub-domains in tagging/templates (lowercase)', () => {
    // Sub-domain names remain in tagging rules, HTML templates, and few-shot examples
    expect(prompt).toContain('subdomain::pharmacology');
    expect(prompt).toContain('subdomain::pathology');
    expect(prompt).toContain('subdomain::anatomy');
  });

  it('contains cloze policy: conditional', () => {
    expect(prompt).toContain('CLOZE POLICY: CONDITIONAL');
  });

  it('contains medical disclaimer', () => {
    expect(prompt).toContain('educational purposes only');
  });

  it('contains fc-source section (MED-unique)', () => {
    expect(prompt).toContain('fc-source');
  });

  it('contains drug summary card template with bullet format', () => {
    expect(prompt).toContain('Drug Summary');
    expect(prompt).toContain('•');
    expect(prompt).toContain('<br>');
  });

  it('contains image recommendation rules', () => {
    expect(prompt).toContain('image_recommended');
    expect(prompt).toContain('image_search_query');
  });

  it('contains MED-specific tagging conventions', () => {
    expect(prompt).toContain('subdomain::pharmacology');
    expect(prompt).toContain('system::cardiovascular');
    expect(prompt).toContain('high-yield');
  });

  it('contains all 4 few-shot examples', () => {
    expect(prompt).toContain('pharmacology_drug_card');
    expect(prompt).toContain('pathology_vignette');
    expect(prompt).toContain('mechanism_cloze');
    expect(prompt).toContain('unsuitable_complex_management');
  });

  it('contains OUTPUT SCHEMA section with MED metadata fields', () => {
    expect(prompt).toContain('## OUTPUT SCHEMA');
    expect(prompt).toContain('"med_metadata"');
    expect(prompt).toContain('"sub_domain"');
    expect(prompt).toContain('"drug_class"');
    expect(prompt).toContain('"clinical_pearl"');
    expect(prompt).toContain('"red_flag"');
  });

  it('contains role preamble with domain name', () => {
    expect(prompt).toContain('Medical');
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

  it('does NOT contain GENERAL-specific exact phrasing', () => {
    // MED uses "Rule 4b: Answer Length" which differs from GENERAL's "Rule 4: Answer Length"
    expect(prompt).not.toContain('Rule 4: Answer Length');
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('buildMedOutputSchema', () => {
  const schema = buildMedOutputSchema();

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

  it('includes med_metadata with domain-specific fields', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const cardProps = s['properties']['cards']['items']['properties'];
    expect(cardProps).toHaveProperty('med_metadata');
    const metaProps = cardProps['med_metadata']['properties'];
    expect(metaProps).toHaveProperty('sub_domain');
    expect(metaProps).toHaveProperty('card_subtype');
    expect(metaProps).toHaveProperty('source_citation');
    expect(metaProps).toHaveProperty('clinical_pearl');
    expect(metaProps).toHaveProperty('red_flag');
    expect(metaProps).toHaveProperty('drug_class');
    expect(metaProps).toHaveProperty('distinguishing_features');
    expect(metaProps).toHaveProperty('image_search_query');
    expect(metaProps).toHaveProperty('image_recommended');
  });

  it('med_metadata requires sub_domain', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const metaRequired = s['properties']['cards']['items']['properties']['med_metadata']['required'] as string[];
    expect(metaRequired).toContain('sub_domain');
  });

  it('unsuitable_content includes systems_thinking reason', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const unsuitableProps = s['properties']['unsuitable_content']['items']['properties'];
    const reasonEnum = unsuitableProps['reason']['enum'] as string[];
    expect(reasonEnum).toContain('systems_thinking');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('buildMedUserMessage', () => {
  it('includes content and default options', () => {
    const message = buildMedUserMessage('Test medical content about pharmacology.');
    expect(message).toContain('Test medical content about pharmacology.');
    expect(message).toContain('medical content');
    expect(message).toContain('no limit');
    expect(message).toContain('mixed');
    expect(message).toContain('intermediate');
    expect(message).toContain('educational');
  });

  it('includes custom options', () => {
    const message = buildMedUserMessage('Content.', {
      max_cards: 5,
      card_style: 'basic',
      difficulty: 'preclinical',
      include_clinical_pearls: false,
    });
    expect(message).toContain('5');
    expect(message).toContain('basic');
    expect(message).toContain('intermediate');
    expect(message).toContain('false');
  });
});

// ---------------------------------------------------------------------------
// Helper tests
// ---------------------------------------------------------------------------

describe('MED helpers', () => {
  it('routeMedicalContent routes pharmacology signals', () => {
    expect(routeMedicalContent('drug medication dose pharmacology')).toBe('pharmacology');
  });

  it('routeMedicalContent routes anatomy signals', () => {
    expect(routeMedicalContent('artery nerve bone structure')).toBe('anatomy');
  });

  it('routeMedicalContent defaults to pathology', () => {
    expect(routeMedicalContent('cell inflammation necrosis')).toBe('pathology');
  });
});
