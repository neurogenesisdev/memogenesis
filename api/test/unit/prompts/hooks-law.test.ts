import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  LAW_DOMAIN_HOOK,
  buildLawOutputSchema,
  buildLawUserMessage,
  detectLegalField,
  formatElements,
  createClozeOverlapper,
} from '../../../src/lib/prompts/hooks/law/law-domain-hook';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('LAW Hook Registry', () => {
  it('getHook returns LAW_DOMAIN_HOOK for law:law', () => {
    const hook = getHook('law', 'law');
    expect(hook.hookKey).toBe('law');
    expect(hook.displayName).toBe('Law');
    expect(hook.domain).toBe('law');
  });

  it('getHookOptionsForUI returns 1 option for law domain', () => {
    const options = getHookOptionsForUI('law');
    expect(options).toHaveLength(1);
    expect(options[0]!.key).toBe('law');
    expect(options[0]!.displayName).toBe('Law');
  });

  it('getHook throws for nonexistent law hook', () => {
    expect(() => getHook('law', 'nonexistent')).toThrow('Hook not found');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('LAW Prompt Assembly', () => {
  const schema = buildLawOutputSchema();
  const prompt = buildMasterPrompt(LAW_DOMAIN_HOOK, undefined, schema);

  it('contains universal rules (atomicity, self-containment, source fidelity)', () => {
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('contains law-specific card types', () => {
    expect(prompt).toContain('Rule Elements Cards');
    expect(prompt).toContain('Case Holding Cards');
    expect(prompt).toContain('Statute Cards');
    expect(prompt).toContain('Definition Cards');
    expect(prompt).toContain('Legal Test Cards');
    expect(prompt).toContain('Distinction Cards');
    expect(prompt).toContain('Jurisdiction Cards');
  });

  it('contains law-specific citation accuracy rule', () => {
    expect(prompt).toContain('Citation Accuracy');
    expect(prompt).toContain('*Case Name*');
    expect(prompt).toContain('U.S.C.');
  });

  it('contains law-specific jurisdiction clarity rule', () => {
    expect(prompt).toContain('Jurisdiction Clarity');
    expect(prompt).toContain('majority/minority');
    expect(prompt).toContain('mbe');
  });

  it('contains law-specific holdings vs reasoning rule', () => {
    expect(prompt).toContain('Holdings vs. Reasoning');
    expect(prompt).toContain('HOLDING');
    expect(prompt).toContain('NOT the reasoning');
  });

  it('contains law-specific unsuitable categories', () => {
    expect(prompt).toContain('policy_argument');
  });

  it('contains law-specific tagging conventions', () => {
    expect(prompt).toContain('field::torts');
    expect(prompt).toContain('jurisdiction::federal');
    expect(prompt).toContain('type::elements');
    expect(prompt).toContain('type::holding');
    expect(prompt).toContain('bar-tested');
    expect(prompt).toContain('source::case-law');
  });

  it('contains MBE tagging pattern', () => {
    expect(prompt).toContain('mbe::contracts');
    expect(prompt).toContain('mbe::torts');
    expect(prompt).toContain('mbe::evidence');
  });

  it('contains mbe_subject metadata guidance', () => {
    expect(prompt).toContain('mbe_subject');
    expect(prompt).toContain('7 MBE subjects');
    expect(prompt).toContain('Set to null for topics outside MBE scope');
  });

  it('contains image recommendation rules', () => {
    expect(prompt).toContain('image_recommended');
    expect(prompt).toContain('image_search_query');
  });

  it('contains cloze policy: preferred (unique to LAW)', () => {
    expect(prompt).toContain('CLOZE POLICY: PREFERRED');
    expect(prompt).not.toContain('CLOZE POLICY: CONDITIONAL');
    expect(prompt).not.toContain('CLOZE POLICY: PROHIBITED');
    expect(prompt).not.toContain('CLOZE POLICY: AVOID');
  });

  it('contains domain-critical strings', () => {
    expect(prompt).toContain('bar_tested');
    expect(prompt).toContain('jurisdiction');
    expect(prompt).toContain('rule_elements');
    expect(prompt).toContain('case_holding');
    expect(prompt).toContain('policy_argument');
    expect(prompt).toContain('majority_rule');
  });

  it('contains fc-source template for legal citations', () => {
    expect(prompt).toContain('fc-source');
    expect(prompt).toContain('Citation');
  });

  it('does NOT contain LANG content', () => {
    expect(prompt).not.toContain('<ruby>\u98DF<rt>\u305F</rt></ruby>');
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('furigana');
  });

  it('does NOT contain MEM content', () => {
    expect(prompt).not.toContain('requires_personal_imagery');
    expect(prompt).not.toContain('CRITICAL LIMITATION');
    expect(prompt).not.toContain('MEMORY DOMAIN CHECKLIST');
  });

  it('does NOT contain GENERAL-specific content', () => {
    expect(prompt).not.toContain('Rule 4: Answer Length');
    expect(prompt).not.toContain('CLOZE POLICY: CONDITIONAL');
  });

  it('does NOT contain SKILL content', () => {
    expect(prompt).not.toContain('situation_response');
    expect(prompt).not.toContain('safety_note');
  });

  it('does NOT contain ARTS content', () => {
    expect(prompt).not.toContain('movement_card');
    expect(prompt).not.toContain('identification_card');
  });

  it('assembled prompt is under 5000 words', () => {
    const words = prompt.split(/\s+/).length;
    expect(words).toBeLessThan(5000);
  });

  it('contains all 4 few-shot examples', () => {
    expect(prompt).toContain('rule_elements_cloze_overlapper');
    expect(prompt).toContain('case_holding');
    expect(prompt).toContain('statutory_elements');
    expect(prompt).toContain('unsuitable_policy_argument');
  });

  it('contains OUTPUT SCHEMA section with embedded JSON', () => {
    expect(prompt).toContain('## OUTPUT SCHEMA');
    expect(prompt).toContain('"law_metadata"');
    expect(prompt).toContain('"jurisdiction"');
    expect(prompt).toContain('"bar_tested"');
    expect(prompt).toContain('"citation"');
    expect(prompt).toContain('"elements"');
    expect(prompt).toContain('"majority_rule"');
    expect(prompt).toContain('"minority_rule"');
    expect(prompt).toContain('"image_search_query"');
  });

  it('contains role preamble with domain name', () => {
    expect(prompt).toContain('Law');
    expect(prompt).toContain('flashcard generator');
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('buildLawOutputSchema', () => {
  const schema = buildLawOutputSchema();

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

  it('includes law_metadata with domain-specific fields', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const cardProps = s['properties']['cards']['items']['properties'];
    expect(cardProps).toHaveProperty('law_metadata');
    const metaProps = cardProps['law_metadata']['properties'];
    expect(metaProps).toHaveProperty('jurisdiction');
    expect(metaProps).toHaveProperty('bar_tested');
    expect(metaProps).toHaveProperty('mbe_subject');
    expect(metaProps).toHaveProperty('citation');
    expect(metaProps).toHaveProperty('elements');
    expect(metaProps).toHaveProperty('majority_rule');
    expect(metaProps).toHaveProperty('minority_rule');
    expect(metaProps).toHaveProperty('image_search_query');
    expect(metaProps).toHaveProperty('image_recommended');
  });

  it('law_metadata mbe_subject has enum with 7 MBE subjects', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const metaProps = s['properties']['cards']['items']['properties']['law_metadata']['properties'];
    const mbeSubject = metaProps['mbe_subject'];
    expect(mbeSubject.enum).toContain('contracts');
    expect(mbeSubject.enum).toContain('torts');
    expect(mbeSubject.enum).toContain('evidence');
    expect(mbeSubject.enum).toContain('con-law');
    expect(mbeSubject.enum).toContain(null);
  });

  it('law_metadata requires jurisdiction', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const metaRequired = s['properties']['cards']['items']['properties']['law_metadata']['required'] as string[];
    expect(metaRequired).toContain('jurisdiction');
  });

  it('unsuitable_content includes policy_argument reason', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const unsuitableProps = s['properties']['unsuitable_content']['items']['properties'];
    const reasonEnum = unsuitableProps['reason']['enum'] as string[];
    expect(reasonEnum).toContain('policy_argument');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('buildLawUserMessage', () => {
  it('includes content and default options', () => {
    const message = buildLawUserMessage('Test content about battery elements.');
    expect(message).toContain('Test content about battery elements.');
    expect(message).toContain('legal content');
    expect(message).toContain('no limit');
    expect(message).toContain('mixed');
    expect(message).toContain('intermediate');
    expect(message).toContain('mbe');
    expect(message).toContain('Holdings only');
    expect(message).toContain('jurisdiction');
  });

  it('includes custom options', () => {
    const message = buildLawUserMessage('Content.', {
      max_cards: 5,
      card_style: 'basic',
      difficulty: '1L',
      include_context: false,
      jurisdiction: 'california',
      include_citations: false,
      bar_focus: false,
    });
    expect(message).toContain('5');
    expect(message).toContain('basic');
    expect(message).toContain('intermediate');
    expect(message).toContain('false');
    expect(message).toContain('california');
  });
});

// ---------------------------------------------------------------------------
// Helper tests
// ---------------------------------------------------------------------------

describe('LAW helpers', () => {
  it('detectLegalField detects torts from content', () => {
    expect(detectLegalField('tort negligence duty breach causation damages')).toBe('torts');
  });

  it('detectLegalField detects contracts from content', () => {
    expect(detectLegalField('contract offer acceptance consideration breach')).toBe('contracts');
  });

  it('detectLegalField detects constitutional from content', () => {
    expect(detectLegalField('constitution first amendment due process equal protection')).toBe('constitutional');
  });

  it('formatElements creates numbered list', () => {
    const result = formatElements(['Intent', 'Contact', 'Harm']);
    expect(result).toBe('1. Intent\n2. Contact\n3. Harm');
  });

  it('createClozeOverlapper creates cloze string', () => {
    const result = createClozeOverlapper('Elements of battery', ['Intent', 'Contact', 'Harm']);
    expect(result).toBe('Elements of battery: (1) {{c1::Intent}}, (2) {{c2::Contact}}, (3) {{c3::Harm}}');
  });
});
