/**
 * STEM-M Enhancement Hook Tests
 *
 * Standard hook tests + parity for the STEM-M domain enhancement hook.
 * STEM-M uses formattingAdditionalRules (LaTeX in HTML), formattingFlagRules
 * (malformed LaTeX, inconsistent notation, missing variable definitions), and
 * custom formattingSkipCriteria. No disclaimer.
 */

import { describe, it, expect } from 'vitest';
import { getEnhanceHook } from '../../../src/lib/prompts/hooks/enhance-hook-registry';
import {
  buildMasterEnhancePrompt,
  buildEnhanceUserMessage,
  SEPARATOR,
} from '../../../src/lib/prompts/hooks/master-enhance-base';
import { STEM_M_ENHANCE_HOOK } from '../../../src/lib/prompts/hooks/stem-m/stem-m-enhance-hook';
import { buildEnhanceStemMSystemPrompt } from '../../../src/lib/prompts/enhancement/enhance-stem-m-v1.2.0';
import { getEnhancementConfig } from '../../../src/lib/prompts/enhancement/index';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('STEM-M Enhance Hook Registry', () => {
  it('getEnhanceHook returns STEM_M_ENHANCE_HOOK for stem-m', () => {
    const hook = getEnhanceHook('stem-m');
    expect(hook).toBeDefined();
    expect(hook!.domain).toBe('stem-m');
    expect(hook!.displayName).toBe('mathematics and physics');
  });

  it('has promptVersion 2.0.0', () => {
    const hook = getEnhanceHook('stem-m')!;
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

describe('STEM-M Enhancement Registry Integration', () => {
  it('getEnhancementConfig returns hook-based config for stem-m', () => {
    const config = getEnhancementConfig('stem-m');
    expect(config).toBeDefined();
    expect(config.promptVersion).toBe('2.0.0');
  });

  it('buildSystemPrompt returns a non-empty string containing mathematics and physics', () => {
    const config = getEnhancementConfig('stem-m');
    const prompt = config.buildSystemPrompt();
    expect(prompt.length).toBeGreaterThan(0);
    expect(prompt).toContain('mathematics and physics');
  });

  it('buildUserMessage returns valid message with cards containing math/physics', () => {
    const config = getEnhancementConfig('stem-m');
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
    expect(message).toContain('math/physics');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('STEM-M Enhance Prompt Assembly', () => {
  const prompt = buildMasterEnhancePrompt(STEM_M_ENHANCE_HOOK);

  it('contains role preamble with mathematics and physics expertise', () => {
    expect(prompt).toContain('mathematics and physics flashcard enhancement specialist');
    expect(prompt).toContain('Calculus (single/multivariable), differential equations');
    expect(prompt).toContain('Linear algebra, abstract algebra');
    expect(prompt).toContain('Statistics, probability, stochastic processes');
    expect(prompt).toContain('Classical mechanics, electromagnetism');
    expect(prompt).toContain('LaTeX notation and mathematical typesetting conventions');
    expect(prompt).toContain('Common mistakes students make with formulas and proofs');
  });

  it('does NOT contain a disclaimer (STEM-M has none)', () => {
    expect(STEM_M_ENHANCE_HOOK.disclaimer).toBeUndefined();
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

  it('contains STEM-M-specific triage example reason', () => {
    expect(prompt).toContain(
      'existing notes contain variable definitions and domain restrictions',
    );
  });

  it('contains add_context with all 5 priority items', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_context (STEM-M-specific)');
    expect(prompt).toContain('Variable definitions');
    expect(prompt).toContain('Domain restrictions');
    expect(prompt).toContain('Application context');
    expect(prompt).toContain('Related formulas');
    expect(prompt).toContain('Common mistakes');
  });

  it('contains add_tags with stem-m:: namespace', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_tags (STEM-M-specific)');
    expect(prompt).toContain('`stem-m::`');
    expect(prompt).toContain('stem-m::calculus');
    expect(prompt).toContain('stem-m::theorem::pythagorean');
    expect(prompt).toContain('stem-m::formula');
    expect(prompt).toContain('stem-m::physics::mechanics');
  });

  it('contains fix_formatting with STEM-M CSS classes including fc-formula', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: fix_formatting (STEM-M-specific)');
    expect(prompt).toContain('fc-front');
    expect(prompt).toContain('fc-back');
    expect(prompt).toContain('fc-section');
    expect(prompt).toContain('fc-tag');
    expect(prompt).toContain('fc-formula');
  });

  it('contains formattingAdditionalRules for LaTeX in HTML', () => {
    expect(prompt).toContain('LaTeX in HTML');
    expect(prompt).toContain('\\(...\\)');
    expect(prompt).toContain('fc-formula');
  });

  it('contains formatting flag rules for malformed LaTeX, inconsistent notation, missing variable definitions', () => {
    expect(prompt).toContain('Malformed LaTeX');
    expect(prompt).toContain('Inconsistent notation');
    expect(prompt).toContain('Missing variable definitions');
  });

  it('contains custom formattingSkipCriteria', () => {
    expect(prompt).toContain('fc-* HTML structure with proper LaTeX notation');
  });

  it('contains image_search_query section', () => {
    expect(prompt).toContain('image_search_query');
    expect(prompt).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(prompt).toContain('Return null');
  });

  it('contains OUTPUT FORMAT with stem-m:: namespace', () => {
    expect(prompt).toContain('OUTPUT FORMAT');
    expect(prompt).toContain('stem-m::');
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

describe('STEM-M Enhance — Cross-Domain Exclusion', () => {
  const prompt = buildMasterEnhancePrompt(STEM_M_ENHANCE_HOOK);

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

  it('does NOT contain med/stem-cs/fin/law/arts/skill/mem namespace prefixes', () => {
    expect(prompt).not.toContain('med::');
    expect(prompt).not.toContain('stem-cs::');
    expect(prompt).not.toContain('fin::');
    expect(prompt).not.toContain('law::');
    expect(prompt).not.toContain('arts::');
    expect(prompt).not.toContain('skill::');
    expect(prompt).not.toContain('mem::');
  });
});

// ---------------------------------------------------------------------------
// Few-shot example tests
// ---------------------------------------------------------------------------

describe('STEM-M Enhance — Few-Shot Examples', () => {
  it('has exactly 3 few-shot examples', () => {
    expect(STEM_M_ENHANCE_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('examples have domain-relevant names', () => {
    const names = STEM_M_ENHANCE_HOOK.fewShotExamples.map((e) => e.name);
    expect(names).toContain('formula_full_enhancement');
    expect(names).toContain('well_formed_theorem_skip');
    expect(names).toContain('malformed_latex_flag');
  });

  it('examples contain domain-relevant card IDs', () => {
    const prompt = buildMasterEnhancePrompt(STEM_M_ENHANCE_HOOK);
    expect(prompt).toContain('stemm-001');
    expect(prompt).toContain('stemm-002');
    expect(prompt).toContain('stemm-003');
  });

  it('examples include fc-* HTML in output', () => {
    const ex = STEM_M_ENHANCE_HOOK.fewShotExamples[0]!;
    const front = ex.output.enhanced_cards[0]!.front;
    expect(front).toContain('fc-front');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('STEM-M Enhance — User Message', () => {
  const cards = [
    {
      id: 'card-1',
      front: 'State the Pythagorean theorem.',
      back: 'a^2 + b^2 = c^2',
      existing_tags: ['stem-m::geometry'],
      existing_notes: '',
    },
  ];
  const enhancements = {
    add_context: true,
    add_tags: true,
    fix_formatting: false,
  };

  it('contains domain label', () => {
    const message = buildEnhanceUserMessage(STEM_M_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('math/physics');
  });

  it('does NOT contain educational disclaimer (STEM-M has no userMessageExtra)', () => {
    const message = buildEnhanceUserMessage(STEM_M_ENHANCE_HOOK, cards, enhancements);
    expect(message).not.toContain('educational purposes only');
    expect(message).not.toContain('clinical decision-making');
  });

  it('contains card data as JSON', () => {
    const message = buildEnhanceUserMessage(STEM_M_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('card-1');
    expect(message).toContain('Pythagorean theorem');
    expect(message).toContain('"add_context": true');
    expect(message).toContain('"fix_formatting": false');
  });

  it('ends with JSON-only instruction', () => {
    const message = buildEnhanceUserMessage(STEM_M_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('Output valid JSON only.');
  });
});

// ---------------------------------------------------------------------------
// Parity test — section-by-section comparison
// ---------------------------------------------------------------------------

describe('STEM-M Enhancement Prompt Parity', () => {
  const hookOutput = buildMasterEnhancePrompt(STEM_M_ENHANCE_HOOK);
  const monolithicOutput = buildEnhanceStemMSystemPrompt();

  const hookSections = hookOutput.split(SEPARATOR).map((s) => s.trim());
  const monoSections = monolithicOutput.split(SEPARATOR).map((s) => s.trim());

  it('both outputs have the same number of sections', () => {
    expect(hookSections.length).toBe(monoSections.length);
  });

  it('Role preamble contains all expertise keywords', () => {
    const section = hookSections[0]!;
    expect(section).toContain('mathematics and physics flashcard enhancement specialist');
    expect(section).toContain('Calculus');
    expect(section).toContain('Linear algebra');
    expect(section).toContain('Statistics, probability');
    expect(section).toContain('Classical mechanics');
    expect(section).toContain('LaTeX notation');
    expect(section).toContain('Common mistakes students make');
  });

  it('Principles section contains STEM-M-specific Principle 3 triage reason', () => {
    const section = hookSections[1]!;
    expect(section).toContain(
      'existing notes contain variable definitions and domain restrictions',
    );
    expect(section).toContain('MUST NOT alter the fundamental meaning');
  });

  it('add_context section contains all priority items from monolithic', () => {
    const section = hookSections[2]!;
    expect(section).toContain('Variable definitions');
    expect(section).toContain('where \\lambda');
    expect(section).toContain('Domain restrictions');
    expect(section).toContain('Valid for n > 0');
    expect(section).toContain('Application context');
    expect(section).toContain('signal processing');
    expect(section).toContain('Related formulas');
    expect(section).toContain('chain rule');
    expect(section).toContain('Common mistakes');
    expect(section).toContain('forgetting the +C');
  });

  it('add_tags section contains all tag categories from monolithic', () => {
    const section = hookSections[3]!;
    expect(section).toContain('stem-m::calculus');
    expect(section).toContain('stem-m::theorem::pythagorean');
    expect(section).toContain('stem-m::theorem::ftc');
    expect(section).toContain('stem-m::formula');
    expect(section).toContain('stem-m::physics::mechanics');
  });

  it('fix_formatting section contains STEM-M-specific LaTeX and flag rules', () => {
    const section = hookSections[4]!;
    expect(section).toContain('fc-formula');
    expect(section).toContain('LaTeX in HTML');
    expect(section).toContain('\\(...\\)');
    expect(section).toContain('Malformed LaTeX');
    expect(section).toContain('Inconsistent notation');
    expect(section).toContain('Missing variable definitions');
  });

  it('image_search_query section contains STEM-M guidance', () => {
    const section = hookSections[5]!;
    expect(section).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(section).toContain('geometric shapes drawn on whiteboard');
    expect(section).toContain('pure formulas, algebraic manipulations');
  });

  it('examples section is identical between hook and monolithic', () => {
    expect(hookSections[8]).toBe(monoSections[8]);
  });
});
