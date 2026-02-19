/**
 * MED Enhancement Hook Tests
 *
 * Standard hook tests + parity for the MED domain enhancement hook.
 * MED uses disclaimer (educational purposes only), userMessageExtra,
 * and formattingFlagRules (brand names, abbreviations, terminology).
 */

import { describe, it, expect } from 'vitest';
import { getEnhanceHook } from '../../../src/lib/prompts/hooks/enhance-hook-registry';
import {
  buildMasterEnhancePrompt,
  buildEnhanceUserMessage,
  SEPARATOR,
} from '../../../src/lib/prompts/hooks/master-enhance-base';
import { MED_ENHANCE_HOOK } from '../../../src/lib/prompts/hooks/med/med-enhance-hook';
import { buildEnhanceMedSystemPrompt } from '../../../src/lib/prompts/enhancement/enhance-med-v1.2.0';
import { getEnhancementConfig } from '../../../src/lib/prompts/enhancement/index';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('MED Enhance Hook Registry', () => {
  it('getEnhanceHook returns MED_ENHANCE_HOOK for med', () => {
    const hook = getEnhanceHook('med');
    expect(hook).toBeDefined();
    expect(hook!.domain).toBe('med');
    expect(hook!.displayName).toBe('medical education');
  });

  it('has promptVersion 2.0.0', () => {
    const hook = getEnhanceHook('med')!;
    expect(hook.promptVersion).toBe('2.0.0');
  });

  it('returns undefined for nonexistent domain', () => {
    const hook = getEnhanceHook('nonexistent');
    expect(hook).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Enhancement registry integration
// ---------------------------------------------------------------------------

describe('MED Enhancement Registry Integration', () => {
  it('getEnhancementConfig returns hook-based config for med', () => {
    const config = getEnhancementConfig('med');
    expect(config).toBeDefined();
    expect(config.promptVersion).toBe('2.0.0');
  });

  it('buildSystemPrompt returns a non-empty string', () => {
    const config = getEnhancementConfig('med');
    const prompt = config.buildSystemPrompt();
    expect(prompt.length).toBeGreaterThan(0);
    expect(prompt).toContain('medical education');
  });

  it('buildUserMessage returns valid message with cards', () => {
    const config = getEnhancementConfig('med');
    const cards = [
      {
        id: 'test-1',
        front: 'Q?',
        back: 'A.',
        existing_tags: [],
        existing_notes: '',
      },
    ];
    const enhancements = { add_context: true, add_tags: true, fix_formatting: false };
    const message = config.buildUserMessage(cards, enhancements);
    expect(message).toContain('test-1');
    expect(message).toContain('medical');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('MED Enhance Prompt Assembly', () => {
  const prompt = buildMasterEnhancePrompt(MED_ENHANCE_HOOK);

  it('contains role preamble with medical education expertise', () => {
    expect(prompt).toContain('medical education flashcard enhancement specialist');
    expect(prompt).toContain('USMLE Step 1/2 and COMLEX');
    expect(prompt).toContain('AnKing deck organization');
    expect(prompt).toContain('Pharmacology: drug classes, mechanisms, interactions');
    expect(prompt).toContain('Pathology: clinical presentations');
    expect(prompt).toContain('Anatomy: structures, innervation');
    expect(prompt).toContain('First Aid, Sketchy, Pathoma, and Boards & Beyond');
  });

  it('contains disclaimer in role preamble', () => {
    expect(prompt).toContain(
      'DISCLAIMER: All enhancements are for educational purposes only. Not for clinical decision-making.',
    );
  });

  it('contains all 4 core principles', () => {
    expect(prompt).toContain('Principle 1: Preserve Original Meaning');
    expect(prompt).toContain('Principle 2: Selective Enhancement');
    expect(prompt).toContain('Principle 3: Smart Triage');
    expect(prompt).toContain('Principle 4: Graceful Failure');
  });

  it('contains MED-specific triage example reason', () => {
    expect(prompt).toContain(
      'existing notes contain clinical pearl about lactic acidosis risk and drug interaction with contrast',
    );
  });

  it('contains add_context with all 5 priority items', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_context (MED-specific)');
    expect(prompt).toContain('Clinical pearl');
    expect(prompt).toContain('Drug interactions');
    expect(prompt).toContain('Red flags / safety warnings');
    expect(prompt).toContain('Differential diagnosis hint');
    expect(prompt).toContain('Mechanism clarification');
  });

  it('contains add_tags with med:: namespace', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_tags (MED-specific)');
    expect(prompt).toContain('`med::`');
    expect(prompt).toContain('med::pharmacology');
    expect(prompt).toContain('med::system::cardiovascular');
    expect(prompt).toContain('med::sketchy');
    expect(prompt).toContain('med::high-yield');
    expect(prompt).toContain('med::type::drug-card');
  });

  it('contains fix_formatting with MED CSS classes', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: fix_formatting (MED-specific)');
    expect(prompt).toContain('fc-front');
    expect(prompt).toContain('fc-back');
    expect(prompt).toContain('fc-section');
    expect(prompt).toContain('fc-tag');
    expect(prompt).toContain('fc-source');
  });

  it('contains formatting flag rules for brand names, abbreviations, terminology', () => {
    expect(prompt).toContain('Brand names that should be generic');
    expect(prompt).toContain('Glucophage');
    expect(prompt).toContain('Unexpanded abbreviations');
    expect(prompt).toContain('ACEi');
    expect(prompt).toContain('Inconsistent terminology');
  });

  it('contains image_search_query section', () => {
    expect(prompt).toContain('image_search_query');
    expect(prompt).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(prompt).toContain('Return null');
  });

  it('contains OUTPUT FORMAT with med:: namespace', () => {
    expect(prompt).toContain('OUTPUT FORMAT');
    expect(prompt).toContain('med::');
    expect(prompt).toContain('enhanced_cards');
    expect(prompt).toContain('failed_cards');
  });

  it('contains disclaimer in OUTPUT FORMAT section', () => {
    // The disclaimer is appended to the CRITICAL block in the output format
    const outputSection = prompt.split(SEPARATOR).find((s) => s.includes('OUTPUT FORMAT'));
    expect(outputSection).toBeDefined();
    expect(outputSection).toContain('educational purposes only');
  });

  it('assembled prompt is under 5000 words', () => {
    const words = prompt.split(/\s+/).length;
    expect(words).toBeLessThan(5000);
  });
});

// ---------------------------------------------------------------------------
// Cross-domain exclusion tests
// ---------------------------------------------------------------------------

describe('MED Enhance — Cross-Domain Exclusion', () => {
  const prompt = buildMasterEnhancePrompt(MED_ENHANCE_HOOK);

  it('does NOT contain GENERAL-specific content', () => {
    expect(prompt).not.toContain('general::');
    expect(prompt).not.toContain('general knowledge flashcard');
    expect(prompt).not.toContain('Etymology');
  });

  it('does NOT contain LANG-specific content (furigana, ruby templates)', () => {
    expect(prompt).not.toContain('furigana');
    expect(prompt).not.toContain('<ruby>食<rt>た</rt></ruby>');
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('lang::');
  });

  it('does NOT contain FIN/STEM/LAW/ARTS/SKILL/MEM namespace prefixes', () => {
    expect(prompt).not.toContain('fin::');
    expect(prompt).not.toContain('stem-cs::');
    expect(prompt).not.toContain('stem-m::');
    expect(prompt).not.toContain('law::');
    expect(prompt).not.toContain('arts::');
    expect(prompt).not.toContain('skill::');
    expect(prompt).not.toContain('mem::');
  });
});

// ---------------------------------------------------------------------------
// Few-shot example tests
// ---------------------------------------------------------------------------

describe('MED Enhance — Few-Shot Examples', () => {
  it('has exactly 3 few-shot examples', () => {
    expect(MED_ENHANCE_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('examples have domain-relevant names', () => {
    const names = MED_ENHANCE_HOOK.fewShotExamples.map((e) => e.name);
    expect(names).toContain('pharmacology_enhancement');
    expect(names).toContain('well_formed_card_skip');
    expect(names).toContain('brand_name_formatting_flag');
  });

  it('examples contain domain-relevant card IDs', () => {
    const prompt = buildMasterEnhancePrompt(MED_ENHANCE_HOOK);
    expect(prompt).toContain('med-001');
    expect(prompt).toContain('med-002');
    expect(prompt).toContain('med-003');
  });

  it('examples include fc-* HTML in output', () => {
    const ex = MED_ENHANCE_HOOK.fewShotExamples[0]!;
    const front = ex.output.enhanced_cards[0]!.front;
    expect(front).toContain('fc-front');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('MED Enhance — User Message', () => {
  const cards = [
    {
      id: 'card-1',
      front: 'What is the mechanism of action of metformin?',
      back: 'Decreases hepatic gluconeogenesis and increases insulin sensitivity',
      existing_tags: ['med::pharmacology'],
      existing_notes: '',
    },
  ];
  const enhancements = {
    add_context: true,
    add_tags: true,
    fix_formatting: false,
  };

  it('contains domain label', () => {
    const message = buildEnhanceUserMessage(MED_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('medical');
  });

  it('contains educational disclaimer in user message', () => {
    const message = buildEnhanceUserMessage(MED_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain(
      'All enhancements are for educational purposes only. Not for clinical decision-making.',
    );
  });

  it('contains card data as JSON', () => {
    const message = buildEnhanceUserMessage(MED_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('card-1');
    expect(message).toContain('metformin');
    expect(message).toContain('"add_context": true');
    expect(message).toContain('"fix_formatting": false');
  });

  it('ends with JSON-only instruction', () => {
    const message = buildEnhanceUserMessage(MED_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('Output valid JSON only.');
  });
});

// ---------------------------------------------------------------------------
// Parity test — section-by-section comparison
// ---------------------------------------------------------------------------

describe('MED Enhancement Prompt Parity', () => {
  const hookOutput = buildMasterEnhancePrompt(MED_ENHANCE_HOOK);
  const monolithicOutput = buildEnhanceMedSystemPrompt();

  const hookSections = hookOutput.split(SEPARATOR).map((s) => s.trim());
  const monoSections = monolithicOutput.split(SEPARATOR).map((s) => s.trim());

  it('both outputs have the same number of sections', () => {
    expect(hookSections.length).toBe(monoSections.length);
  });

  it('Role preamble contains all expertise keywords', () => {
    const section = hookSections[0]!;
    expect(section).toContain('medical education flashcard enhancement specialist');
    expect(section).toContain('USMLE Step 1/2 and COMLEX');
    expect(section).toContain('AnKing deck organization');
    expect(section).toContain('Pharmacology');
    expect(section).toContain('Pathology');
    expect(section).toContain('Anatomy');
    expect(section).toContain('First Aid, Sketchy, Pathoma');
    expect(section).toContain('DISCLAIMER');
  });

  it('Principles section contains MED-specific Principle 3 triage reason', () => {
    const section = hookSections[1]!;
    expect(section).toContain(
      'existing notes contain clinical pearl about lactic acidosis risk and drug interaction with contrast',
    );
    expect(section).toContain('MUST NOT alter the fundamental meaning');
  });

  it('add_context section contains all priority items from monolithic', () => {
    const section = hookSections[2]!;
    expect(section).toContain('Clinical pearl');
    expect(section).toContain('Metformin: hold 48h before/after iodinated contrast');
    expect(section).toContain('Drug interactions');
    expect(section).toContain('ACEi + K-sparing diuretic');
    expect(section).toContain('Red flags / safety warnings');
    expect(section).toContain('Differential diagnosis hint');
    expect(section).toContain('Mechanism clarification');
  });

  it('add_tags section contains all tag categories from monolithic', () => {
    const section = hookSections[3]!;
    expect(section).toContain('med::pharmacology');
    expect(section).toContain('med::system::cardiovascular');
    expect(section).toContain('med::first-aid');
    expect(section).toContain('med::sketchy');
    expect(section).toContain('med::type::drug-card');
    expect(section).toContain('med::high-yield');
  });

  it('fix_formatting section contains MED-specific flag rules', () => {
    const section = hookSections[4]!;
    expect(section).toContain('fc-source');
    expect(section).toContain('Brand names that should be generic');
    expect(section).toContain('Glucophage');
    expect(section).toContain('Unexpanded abbreviations');
    expect(section).toContain('Inconsistent terminology');
  });

  it('image_search_query section contains MED guidance', () => {
    const section = hookSections[5]!;
    expect(section).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(section).toContain('doctor examining patient stethoscope');
    expect(section).toContain('drug interactions, pharmacokinetics');
  });

  it('examples section is identical between hook and monolithic', () => {
    expect(hookSections[8]).toBe(monoSections[8]);
  });
});
