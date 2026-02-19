/**
 * FIN Enhancement Hook Tests
 *
 * Standard hook tests + parity for the FIN domain enhancement hook.
 * FIN uses formattingAdditionalRules (Financial LaTeX), formattingFlagRules
 * (currency symbols, mixed notation, imprecise percentages), and custom
 * formattingSkipCriteria. No disclaimer.
 */

import { describe, it, expect } from 'vitest';
import { getEnhanceHook } from '../../../src/lib/prompts/hooks/enhance-hook-registry';
import {
  buildMasterEnhancePrompt,
  buildEnhanceUserMessage,
  SEPARATOR,
} from '../../../src/lib/prompts/hooks/master-enhance-base';
import { FIN_ENHANCE_HOOK } from '../../../src/lib/prompts/hooks/fin/fin-enhance-hook';
import { buildEnhanceFinSystemPrompt } from '../../../src/lib/prompts/enhancement/enhance-fin-v1.2.0';
import { getEnhancementConfig } from '../../../src/lib/prompts/enhancement/index';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('FIN Enhance Hook Registry', () => {
  it('getEnhanceHook returns FIN_ENHANCE_HOOK for fin', () => {
    const hook = getEnhanceHook('fin');
    expect(hook).toBeDefined();
    expect(hook!.domain).toBe('fin');
    expect(hook!.displayName).toBe('finance and accounting');
  });

  it('has promptVersion 2.0.0', () => {
    const hook = getEnhanceHook('fin')!;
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

describe('FIN Enhancement Registry Integration', () => {
  it('getEnhancementConfig returns hook-based config for fin', () => {
    const config = getEnhancementConfig('fin');
    expect(config).toBeDefined();
    expect(config.promptVersion).toBe('2.0.0');
  });

  it('buildSystemPrompt returns a non-empty string', () => {
    const config = getEnhancementConfig('fin');
    const prompt = config.buildSystemPrompt();
    expect(prompt.length).toBeGreaterThan(0);
    expect(prompt).toContain('finance and accounting');
  });

  it('buildUserMessage returns valid message with cards', () => {
    const config = getEnhancementConfig('fin');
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
    expect(message).toContain('finance');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('FIN Enhance Prompt Assembly', () => {
  const prompt = buildMasterEnhancePrompt(FIN_ENHANCE_HOOK);

  it('contains role preamble with finance and accounting expertise', () => {
    expect(prompt).toContain('finance and accounting flashcard enhancement specialist');
    expect(prompt).toContain('GAAP vs IFRS differences');
    expect(prompt).toContain('Corporate finance: capital budgeting');
    expect(prompt).toContain('Derivatives: options pricing (Black-Scholes)');
    expect(prompt).toContain('CFA curriculum (Levels I-III) and CPA exam');
    expect(prompt).toContain('Ethics and professional standards (CFA Institute Code)');
  });

  it('does NOT contain a disclaimer (FIN has no disclaimer)', () => {
    expect(FIN_ENHANCE_HOOK.disclaimer).toBeUndefined();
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

  it('contains FIN-specific triage example reason', () => {
    expect(prompt).toContain(
      'existing notes contain GAAP/IFRS comparison and CFA Level I relevance note',
    );
  });

  it('contains add_context with all 5 priority items', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_context (FIN-specific)');
    expect(prompt).toContain('GAAP vs IFRS differences');
    expect(prompt).toContain('CFA/CPA exam relevance');
    expect(prompt).toContain('Formula variable definitions');
    expect(prompt).toContain('Ethical considerations');
    expect(prompt).toContain('Related concepts');
  });

  it('contains add_tags with fin:: namespace', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_tags (FIN-specific)');
    expect(prompt).toContain('`fin::`');
    expect(prompt).toContain('fin::accounting');
    expect(prompt).toContain('fin::cfa-level-1');
    expect(prompt).toContain('fin::type::formula');
    expect(prompt).toContain('fin::gaap');
    expect(prompt).toContain('fin::ifrs');
  });

  it('contains fix_formatting with FIN CSS classes including fc-formula', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: fix_formatting (FIN-specific)');
    expect(prompt).toContain('fc-front');
    expect(prompt).toContain('fc-back');
    expect(prompt).toContain('fc-section');
    expect(prompt).toContain('fc-tag');
    expect(prompt).toContain('fc-formula');
  });

  it('contains formattingAdditionalRules for Financial LaTeX', () => {
    expect(prompt).toContain('Financial LaTeX');
    expect(prompt).toContain('fc-formula');
    expect(prompt).toContain('\\(formula\\)');
  });

  it('contains formatting flag rules for currency, notation, percentages', () => {
    expect(prompt).toContain('Inconsistent currency symbols');
    expect(prompt).toContain('Mixed notation');
    expect(prompt).toContain('Imprecise percentages');
  });

  it('contains custom formattingSkipCriteria', () => {
    expect(prompt).toContain('Consistent currency notation throughout');
    expect(prompt).toContain('No mixed number formatting');
  });

  it('contains image_search_query section', () => {
    expect(prompt).toContain('image_search_query');
    expect(prompt).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(prompt).toContain('Return null');
  });

  it('contains OUTPUT FORMAT with fin:: namespace', () => {
    expect(prompt).toContain('OUTPUT FORMAT');
    expect(prompt).toContain('fin::');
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

describe('FIN Enhance — Cross-Domain Exclusion', () => {
  const prompt = buildMasterEnhancePrompt(FIN_ENHANCE_HOOK);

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

  it('does NOT contain MED/STEM/LAW/ARTS/SKILL/MEM namespace prefixes', () => {
    expect(prompt).not.toContain('med::');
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

describe('FIN Enhance — Few-Shot Examples', () => {
  it('has exactly 3 few-shot examples', () => {
    expect(FIN_ENHANCE_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('examples have domain-relevant names', () => {
    const names = FIN_ENHANCE_HOOK.fewShotExamples.map((e) => e.name);
    expect(names).toContain('ratio_full_enhancement');
    expect(names).toContain('well_formed_cfa_card_skip');
    expect(names).toContain('inconsistent_notation_flag');
  });

  it('examples contain domain-relevant card IDs', () => {
    const prompt = buildMasterEnhancePrompt(FIN_ENHANCE_HOOK);
    expect(prompt).toContain('fin-001');
    expect(prompt).toContain('fin-002');
    expect(prompt).toContain('fin-003');
  });

  it('examples include fc-* HTML in output', () => {
    const ex = FIN_ENHANCE_HOOK.fewShotExamples[0]!;
    const front = ex.output.enhanced_cards[0]!.front;
    expect(front).toContain('fc-front');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('FIN Enhance — User Message', () => {
  const cards = [
    {
      id: 'card-1',
      front: 'What is the current ratio formula?',
      back: 'Current Assets / Current Liabilities',
      existing_tags: ['fin::accounting'],
      existing_notes: '',
    },
  ];
  const enhancements = {
    add_context: true,
    add_tags: true,
    fix_formatting: false,
  };

  it('contains domain label', () => {
    const message = buildEnhanceUserMessage(FIN_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('finance');
  });

  it('does NOT contain educational disclaimer (FIN has no userMessageExtra)', () => {
    const message = buildEnhanceUserMessage(FIN_ENHANCE_HOOK, cards, enhancements);
    expect(message).not.toContain('educational purposes only');
    expect(message).not.toContain('clinical decision-making');
  });

  it('contains card data as JSON', () => {
    const message = buildEnhanceUserMessage(FIN_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('card-1');
    expect(message).toContain('current ratio');
    expect(message).toContain('"add_context": true');
    expect(message).toContain('"fix_formatting": false');
  });

  it('ends with JSON-only instruction', () => {
    const message = buildEnhanceUserMessage(FIN_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('Output valid JSON only.');
  });
});

// ---------------------------------------------------------------------------
// Parity test — section-by-section comparison
// ---------------------------------------------------------------------------

describe('FIN Enhancement Prompt Parity', () => {
  const hookOutput = buildMasterEnhancePrompt(FIN_ENHANCE_HOOK);
  const monolithicOutput = buildEnhanceFinSystemPrompt();

  const hookSections = hookOutput.split(SEPARATOR).map((s) => s.trim());
  const monoSections = monolithicOutput.split(SEPARATOR).map((s) => s.trim());

  it('both outputs have the same number of sections', () => {
    expect(hookSections.length).toBe(monoSections.length);
  });

  it('Role preamble contains all expertise keywords', () => {
    const section = hookSections[0]!;
    expect(section).toContain('finance and accounting flashcard enhancement specialist');
    expect(section).toContain('GAAP vs IFRS differences');
    expect(section).toContain('Corporate finance');
    expect(section).toContain('Equity analysis');
    expect(section).toContain('Fixed income');
    expect(section).toContain('Derivatives');
    expect(section).toContain('CFA curriculum');
    expect(section).toContain('Ethics and professional standards');
  });

  it('Principles section contains FIN-specific Principle 3 triage reason', () => {
    const section = hookSections[1]!;
    expect(section).toContain(
      'existing notes contain GAAP/IFRS comparison and CFA Level I relevance note',
    );
    expect(section).toContain('MUST NOT alter the fundamental meaning');
  });

  it('add_context section contains all priority items from monolithic', () => {
    const section = hookSections[2]!;
    expect(section).toContain('GAAP vs IFRS differences');
    expect(section).toContain('GAAP: LIFO allowed. IFRS: LIFO prohibited');
    expect(section).toContain('CFA/CPA exam relevance');
    expect(section).toContain('Formula variable definitions');
    expect(section).toContain('Ethical considerations');
    expect(section).toContain('Related concepts');
    expect(section).toContain('WACC');
  });

  it('add_tags section contains all tag categories from monolithic', () => {
    const section = hookSections[3]!;
    expect(section).toContain('fin::accounting');
    expect(section).toContain('fin::corporate');
    expect(section).toContain('fin::cfa-level-1');
    expect(section).toContain('fin::type::formula');
    expect(section).toContain('fin::gaap');
    expect(section).toContain('fin::ifrs');
  });

  it('fix_formatting section contains FIN-specific LaTeX and flag rules', () => {
    const section = hookSections[4]!;
    expect(section).toContain('fc-formula');
    expect(section).toContain('Financial LaTeX');
    expect(section).toContain('\\(formula\\)');
    expect(section).toContain('Inconsistent currency symbols');
    expect(section).toContain('Mixed notation');
    expect(section).toContain('Imprecise percentages');
  });

  it('image_search_query section contains FIN guidance', () => {
    const section = hookSections[5]!;
    expect(section).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(section).toContain('stock market trading floor screens');
    expect(section).toContain('formulas, ratios, definitions');
  });

  it('examples section is identical between hook and monolithic', () => {
    expect(hookSections[8]).toBe(monoSections[8]);
  });
});
