/**
 * LAW Enhancement Hook Tests
 *
 * Standard hook tests + parity for the LAW domain enhancement hook.
 * LAW uses formattingFlagRules (improper citations, un-enumerated elements,
 * inconsistent case name formatting). No formattingAdditionalRules or
 * custom formattingSkipCriteria (uses defaults). No disclaimer.
 */

import { describe, it, expect } from 'vitest';
import { getEnhanceHook } from '../../../src/lib/prompts/hooks/enhance-hook-registry';
import {
  buildMasterEnhancePrompt,
  buildEnhanceUserMessage,
  SEPARATOR,
} from '../../../src/lib/prompts/hooks/master-enhance-base';
import { LAW_ENHANCE_HOOK } from '../../../src/lib/prompts/hooks/law/law-enhance-hook';
import { buildEnhanceLawSystemPrompt } from '../../../src/lib/prompts/enhancement/enhance-law-v1.2.0';
import { getEnhancementConfig } from '../../../src/lib/prompts/enhancement/index';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('LAW Enhance Hook Registry', () => {
  it('getEnhanceHook returns LAW_ENHANCE_HOOK for law', () => {
    const hook = getEnhanceHook('law');
    expect(hook).toBeDefined();
    expect(hook!.domain).toBe('law');
    expect(hook!.displayName).toBe('legal education');
  });

  it('has promptVersion 2.0.0', () => {
    const hook = getEnhanceHook('law')!;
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

describe('LAW Enhancement Registry Integration', () => {
  it('getEnhancementConfig returns hook-based config for law', () => {
    const config = getEnhancementConfig('law');
    expect(config).toBeDefined();
    expect(config.promptVersion).toBe('2.0.0');
  });

  it('buildSystemPrompt returns a non-empty string', () => {
    const config = getEnhancementConfig('law');
    const prompt = config.buildSystemPrompt();
    expect(prompt.length).toBeGreaterThan(0);
    expect(prompt).toContain('legal education');
  });

  it('buildUserMessage returns valid message with cards', () => {
    const config = getEnhancementConfig('law');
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
    expect(message).toContain('legal');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('LAW Enhance Prompt Assembly', () => {
  const prompt = buildMasterEnhancePrompt(LAW_ENHANCE_HOOK);

  it('contains role preamble with legal education expertise', () => {
    expect(prompt).toContain('legal education flashcard enhancement specialist');
    expect(prompt).toContain('Constitutional law: fundamental rights');
    expect(prompt).toContain('Criminal law and procedure: elements of crimes');
    expect(prompt).toContain('Civil procedure: jurisdiction, pleading');
    expect(prompt).toContain('Contracts: formation, consideration');
    expect(prompt).toContain('Torts: negligence, strict liability');
    expect(prompt).toContain('Property: estates, future interests');
    expect(prompt).toContain('Evidence: relevance, hearsay');
    expect(prompt).toContain('Bar exam: MBE (Multistate Bar Examination)');
    expect(prompt).toContain('Bluebook citation format');
  });

  it('does NOT contain a disclaimer (LAW has no disclaimer)', () => {
    expect(LAW_ENHANCE_HOOK.disclaimer).toBeUndefined();
    // Ensure no educational disclaimer like MED
    expect(prompt).not.toContain('NOT a substitute for professional');
    expect(prompt).not.toContain('educational purposes only');
  });

  it('contains all 4 core principles', () => {
    expect(prompt).toContain('Principle 1: Preserve Original Meaning');
    expect(prompt).toContain('Principle 2: Selective Enhancement');
    expect(prompt).toContain('Principle 3: Smart Triage');
    expect(prompt).toContain('Principle 4: Graceful Failure');
  });

  it('contains LAW-specific triage example reason', () => {
    expect(prompt).toContain(
      'existing notes contain jurisdiction note (federal) and element list for fraud',
    );
  });

  it('contains add_context with all 5 priority items', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_context (LAW-specific)');
    expect(prompt).toContain('Jurisdiction notes');
    expect(prompt).toContain('Element enumeration');
    expect(prompt).toContain('Related rules');
    expect(prompt).toContain('Bar exam relevance');
    expect(prompt).toContain('Key case');
  });

  it('contains add_tags with law:: namespace', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_tags (LAW-specific)');
    expect(prompt).toContain('`law::`');
    expect(prompt).toContain('law::constitutional');
    expect(prompt).toContain('law::jurisdiction::federal');
    expect(prompt).toContain('law::mbe');
    expect(prompt).toContain('law::type::rule');
  });

  it('contains fix_formatting with LAW CSS classes including fc-source', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: fix_formatting (LAW-specific)');
    expect(prompt).toContain('fc-front');
    expect(prompt).toContain('fc-back');
    expect(prompt).toContain('fc-section');
    expect(prompt).toContain('fc-tag');
    expect(prompt).toContain('fc-source');
  });

  it('contains formatting flag rules for citations, un-enumerated elements, case names', () => {
    expect(prompt).toContain('Improper citation format');
    expect(prompt).toContain('Un-enumerated elements');
    expect(prompt).toContain('Inconsistent case name formatting');
  });

  it('does NOT contain formattingAdditionalRules (LAW has none)', () => {
    expect(LAW_ENHANCE_HOOK.formattingAdditionalRules).toBeUndefined();
  });

  it('does NOT contain custom formattingSkipCriteria (uses defaults)', () => {
    expect(LAW_ENHANCE_HOOK.formattingSkipCriteria).toBeUndefined();
    expect(prompt).toContain('Card already uses `fc-*` HTML structure');
    expect(prompt).toContain('No formatting issues detected');
  });

  it('contains image_search_query section', () => {
    expect(prompt).toContain('image_search_query');
    expect(prompt).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(prompt).toContain('Return null');
  });

  it('contains OUTPUT FORMAT with law:: namespace', () => {
    expect(prompt).toContain('OUTPUT FORMAT');
    expect(prompt).toContain('law::');
    expect(prompt).toContain('enhanced_cards');
    expect(prompt).toContain('failed_cards');
  });

  it('assembled prompt is under 5000 words', () => {
    const words = prompt.split(/\s+/).length;
    expect(words).toBeLessThan(5000);
  });
});

// ---------------------------------------------------------------------------
// Cross-domain exclusion tests
// ---------------------------------------------------------------------------

describe('LAW Enhance — Cross-Domain Exclusion', () => {
  const prompt = buildMasterEnhancePrompt(LAW_ENHANCE_HOOK);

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

  it('does NOT contain MED/STEM/FIN/ARTS/SKILL/MEM namespace prefixes', () => {
    expect(prompt).not.toContain('med::');
    expect(prompt).not.toContain('stem-cs::');
    expect(prompt).not.toContain('stem-m::');
    expect(prompt).not.toContain('fin::');
    expect(prompt).not.toContain('arts::');
    expect(prompt).not.toContain('skill::');
    expect(prompt).not.toContain('mem::');
  });
});

// ---------------------------------------------------------------------------
// Few-shot example tests
// ---------------------------------------------------------------------------

describe('LAW Enhance — Few-Shot Examples', () => {
  it('has exactly 3 few-shot examples', () => {
    expect(LAW_ENHANCE_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('examples have domain-relevant names', () => {
    const names = LAW_ENHANCE_HOOK.fewShotExamples.map((e) => e.name);
    expect(names).toContain('contract_element_enhancement');
    expect(names).toContain('well_formed_negligence_card_skip');
    expect(names).toContain('improper_citation_flag');
  });

  it('examples contain domain-relevant card IDs', () => {
    const prompt = buildMasterEnhancePrompt(LAW_ENHANCE_HOOK);
    expect(prompt).toContain('law-001');
    expect(prompt).toContain('law-002');
    expect(prompt).toContain('law-003');
  });

  it('examples include fc-* HTML in output', () => {
    const ex = LAW_ENHANCE_HOOK.fewShotExamples[0]!;
    const front = ex.output.enhanced_cards[0]!.front;
    expect(front).toContain('fc-front');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('LAW Enhance — User Message', () => {
  const cards = [
    {
      id: 'card-1',
      front: 'What are the elements of negligence?',
      back: 'Duty, breach, causation, damages',
      existing_tags: ['law::torts'],
      existing_notes: '',
    },
  ];
  const enhancements = {
    add_context: true,
    add_tags: true,
    fix_formatting: false,
  };

  it('contains domain label', () => {
    const message = buildEnhanceUserMessage(LAW_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('legal');
  });

  it('does NOT contain educational disclaimer (LAW has no userMessageExtra)', () => {
    const message = buildEnhanceUserMessage(LAW_ENHANCE_HOOK, cards, enhancements);
    expect(message).not.toContain('educational purposes only');
    expect(message).not.toContain('clinical decision-making');
  });

  it('contains card data as JSON', () => {
    const message = buildEnhanceUserMessage(LAW_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('card-1');
    expect(message).toContain('negligence');
    expect(message).toContain('"add_context": true');
    expect(message).toContain('"fix_formatting": false');
  });

  it('ends with JSON-only instruction', () => {
    const message = buildEnhanceUserMessage(LAW_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('Output valid JSON only.');
  });
});

// ---------------------------------------------------------------------------
// Parity test — section-by-section comparison
// ---------------------------------------------------------------------------

describe('LAW Enhancement Prompt Parity', () => {
  const hookOutput = buildMasterEnhancePrompt(LAW_ENHANCE_HOOK);
  const monolithicOutput = buildEnhanceLawSystemPrompt();

  const hookSections = hookOutput.split(SEPARATOR).map((s) => s.trim());
  const monoSections = monolithicOutput.split(SEPARATOR).map((s) => s.trim());

  it('both outputs have the same number of sections', () => {
    expect(hookSections.length).toBe(monoSections.length);
  });

  it('Role preamble contains all expertise keywords', () => {
    const section = hookSections[0]!;
    expect(section).toContain('legal education flashcard enhancement specialist');
    expect(section).toContain('Constitutional law');
    expect(section).toContain('Criminal law and procedure');
    expect(section).toContain('Civil procedure');
    expect(section).toContain('Contracts');
    expect(section).toContain('Torts');
    expect(section).toContain('Property');
    expect(section).toContain('Evidence');
    expect(section).toContain('Bar exam');
    expect(section).toContain('Bluebook citation format');
  });

  it('Principles section contains LAW-specific Principle 3 triage reason', () => {
    const section = hookSections[1]!;
    expect(section).toContain(
      'existing notes contain jurisdiction note (federal) and element list for fraud',
    );
    expect(section).toContain('MUST NOT alter the fundamental meaning');
  });

  it('add_context section contains all priority items from monolithic', () => {
    const section = hookSections[2]!;
    expect(section).toContain('Jurisdiction notes');
    expect(section).toContain('Federal/state, majority/minority');
    expect(section).toContain('Element enumeration');
    expect(section).toContain('Related rules');
    expect(section).toContain('Bar exam relevance');
    expect(section).toContain('Key case');
    expect(section).toContain('Palsgraf v. LIRR');
  });

  it('add_tags section contains all tag categories from monolithic', () => {
    const section = hookSections[3]!;
    expect(section).toContain('law::constitutional');
    expect(section).toContain('law::criminal');
    expect(section).toContain('law::jurisdiction::federal');
    expect(section).toContain('law::mbe');
    expect(section).toContain('law::type::rule');
    expect(section).toContain('law::type::case');
  });

  it('fix_formatting section contains LAW-specific flag rules', () => {
    const section = hookSections[4]!;
    expect(section).toContain('fc-source');
    expect(section).toContain('Improper citation format');
    expect(section).toContain('Un-enumerated elements');
    expect(section).toContain('Inconsistent case name formatting');
    expect(section).toContain('Bluebook');
  });

  it('image_search_query section contains LAW guidance', () => {
    const section = hookSections[5]!;
    expect(section).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(section).toContain('courtroom judge gaveling bench');
    expect(section).toContain('rules, statutes, case holdings, or definitions');
  });

  it('examples section is identical between hook and monolithic', () => {
    expect(hookSections[8]).toBe(monoSections[8]);
  });
});
