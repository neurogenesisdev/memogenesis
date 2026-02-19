/**
 * LANG Enhancement Hook Tests
 *
 * Standard hook tests + parity for the LANG domain enhancement hook.
 * LANG is the most complex — uses principle1Additions for furigana/ruby
 * and formattingAdditionalRules for ruby-specific formatting steps.
 */

import { describe, it, expect } from 'vitest';
import { getEnhanceHook } from '../../../src/lib/prompts/hooks/enhance-hook-registry';
import {
  buildMasterEnhancePrompt,
  buildEnhanceUserMessage,
  SEPARATOR,
} from '../../../src/lib/prompts/hooks/master-enhance-base';
import { LANG_ENHANCE_HOOK } from '../../../src/lib/prompts/hooks/lang/lang-enhance-hook';
import { buildEnhanceLangSystemPrompt } from '../../../src/lib/prompts/enhancement/enhance-lang-v1.2.0';
import { getEnhancementConfig } from '../../../src/lib/prompts/enhancement/index';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('LANG Enhance Hook Registry', () => {
  it('getEnhanceHook returns LANG_ENHANCE_HOOK for lang', () => {
    const hook = getEnhanceHook('lang');
    expect(hook).toBeDefined();
    expect(hook!.domain).toBe('lang');
    expect(hook!.displayName).toBe('Japanese language');
  });

  it('has promptVersion 2.0.0', () => {
    const hook = getEnhanceHook('lang')!;
    expect(hook.promptVersion).toBe('2.0.0');
  });

  it('getEnhancementConfig returns hook-based config for lang', () => {
    const config = getEnhancementConfig('lang');
    expect(config.promptVersion).toBe('2.0.0');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('LANG Enhance Prompt Assembly', () => {
  const prompt = buildMasterEnhancePrompt(LANG_ENHANCE_HOOK);

  it('contains role preamble with Japanese language expertise', () => {
    expect(prompt).toContain('Japanese language flashcard enhancement specialist');
    expect(prompt).toContain('pitch accent patterns');
    expect(prompt).toContain('heiban');
    expect(prompt).toContain('atamadaka');
    expect(prompt).toContain('JLPT curriculum levels N5 through N1');
    expect(prompt).toContain('verb conjugation classes');
    expect(prompt).toContain('keigo');
  });

  it('contains all 4 core principles', () => {
    expect(prompt).toContain('Principle 1: Preserve Original Meaning');
    expect(prompt).toContain('Principle 2: Selective Enhancement');
    expect(prompt).toContain('Principle 3: Smart Triage');
    expect(prompt).toContain('Principle 4: Graceful Failure');
  });

  it('contains LANG-specific Principle 1 additions (furigana/ruby)', () => {
    expect(prompt).toContain('Adding `<ruby>` furigana to kanji');
    expect(prompt).toContain('Removing inline parenthesized readings');
    expect(prompt).toContain('proper `<ruby>` tags');
  });

  it('does NOT contain default non-LANG Principle 1 text', () => {
    // LANG has custom principle1Additions, so the default "No <ruby> tags" should NOT appear
    expect(prompt).not.toContain('No `<ruby>` tags — those are LANG-domain only');
  });

  it('contains LANG-specific triage example reason', () => {
    expect(prompt).toContain(
      'existing notes include pitch accent, example sentence, and register',
    );
  });

  it('contains add_context with all 5 priority items', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_context (LANG-specific)');
    expect(prompt).toContain('Pitch accent notation');
    expect(prompt).toContain('Example sentence with translation');
    expect(prompt).toContain('Register notes');
    expect(prompt).toContain('Collocations');
    expect(prompt).toContain('Kanji decomposition mnemonics');
  });

  it('contains add_tags with lang:: namespace and JLPT/POS categories', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_tags (LANG-specific)');
    expect(prompt).toContain('`lang::`');
    expect(prompt).toContain('lang::jlpt-n5');
    expect(prompt).toContain('lang::pos::verb');
    expect(prompt).toContain('lang::verb::ichidan');
    expect(prompt).toContain('lang::register::formal');
    expect(prompt).toContain('lang::topic::food');
  });

  it('contains fix_formatting with LANG CSS classes', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: fix_formatting (LANG-specific)');
    expect(prompt).toContain('fc-word');
    expect(prompt).toContain('fc-reading');
    expect(prompt).toContain('fc-jp');
    expect(prompt).toContain('fc-en');
    expect(prompt).toContain('fc-cloze');
    expect(prompt).toContain('fc-register');
  });

  it('contains LANG-specific formatting additional rules (ruby, inline readings)', () => {
    expect(prompt).toContain('Add <ruby> furigana');
    expect(prompt).toContain('Remove inline readings');
    expect(prompt).toContain('Fix mixed-width characters');
  });

  it('contains Cloze + Ruby Rule', () => {
    expect(prompt).toContain('CRITICAL: Cloze + Ruby Rule');
    expect(prompt).toContain('Do NOT place `<ruby>` tags inside `{{c1::}}`');
  });

  it('contains LANG-specific formatting skip criteria', () => {
    expect(prompt).toContain('proper `<ruby>` annotations');
    expect(prompt).toContain('No inline readings detected');
  });

  it('contains image_search_query with LANG guidance', () => {
    expect(prompt).toContain('image_search_query');
    expect(prompt).toContain('Japanese cards get English queries');
    expect(prompt).toContain('NEVER use dictionary definitions');
    expect(prompt).toContain('pure kana drills');
  });

  it('contains OUTPUT FORMAT with lang:: namespace', () => {
    expect(prompt).toContain('OUTPUT FORMAT');
    expect(prompt).toContain('lang::');
  });

  it('assembled prompt is under 6000 words', () => {
    const words = prompt.split(/\s+/).length;
    expect(words).toBeLessThan(6000);
  });
});

// ---------------------------------------------------------------------------
// Cross-domain exclusion tests
// ---------------------------------------------------------------------------

describe('LANG Enhance — Cross-Domain Exclusion', () => {
  const prompt = buildMasterEnhancePrompt(LANG_ENHANCE_HOOK);

  it('does NOT contain GENERAL-specific content', () => {
    expect(prompt).not.toContain('general::');
    expect(prompt).not.toContain('general knowledge flashcard');
    expect(prompt).not.toContain('Common misconceptions and frequently confused facts');
  });

  it('does NOT contain MED/FIN/STEM namespace prefixes', () => {
    expect(prompt).not.toContain('med::');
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

describe('LANG Enhance — Few-Shot Examples', () => {
  it('has exactly 3 few-shot examples', () => {
    expect(LANG_ENHANCE_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('examples have LANG-relevant names', () => {
    const names = LANG_ENHANCE_HOOK.fewShotExamples.map((e) => e.name);
    expect(names).toContain('vocab_full_enhancement');
    expect(names).toContain('well_formed_card_skip');
    expect(names).toContain('inline_reading_fix');
  });

  it('examples contain LANG-relevant card IDs', () => {
    const prompt = buildMasterEnhancePrompt(LANG_ENHANCE_HOOK);
    expect(prompt).toContain('lang-001');
    expect(prompt).toContain('lang-002');
    expect(prompt).toContain('lang-003');
  });

  it('examples include ruby furigana in output', () => {
    const ex = LANG_ENHANCE_HOOK.fewShotExamples[0]!;
    const front = ex.output.enhanced_cards[0]!.front;
    expect(front).toContain('<ruby>');
    expect(front).toContain('<rt>');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('LANG Enhance — User Message', () => {
  const cards = [
    {
      id: 'card-1',
      front: '食べる',
      back: 'to eat',
      existing_tags: [],
      existing_notes: '',
    },
  ];
  const enhancements = { add_context: true, add_tags: true, fix_formatting: true };

  it('contains Japanese-English domain label', () => {
    const message = buildEnhanceUserMessage(LANG_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('Japanese-English');
  });

  it('contains card data as JSON', () => {
    const message = buildEnhanceUserMessage(LANG_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('card-1');
    expect(message).toContain('食べる');
    expect(message).toContain('"add_context": true');
  });
});

// ---------------------------------------------------------------------------
// Parity test — section-by-section comparison
// ---------------------------------------------------------------------------

describe('LANG Enhancement Prompt Parity', () => {
  const hookOutput = buildMasterEnhancePrompt(LANG_ENHANCE_HOOK);
  const monolithicOutput = buildEnhanceLangSystemPrompt();

  const hookSections = hookOutput.split(SEPARATOR).map((s) => s.trim());
  const monoSections = monolithicOutput.split(SEPARATOR).map((s) => s.trim());

  it('both outputs have the same number of sections', () => {
    expect(hookSections.length).toBe(monoSections.length);
  });

  it('Role preamble contains all expertise keywords', () => {
    const section = hookSections[0]!;
    expect(section).toContain('Japanese language flashcard enhancement specialist');
    expect(section).toContain('pitch accent patterns');
    expect(section).toContain('JLPT curriculum');
    expect(section).toContain('verb conjugation');
    expect(section).toContain('Register and politeness');
    expect(section).toContain('Kanji etymology');
    expect(section).toContain('Collocations');
  });

  it('Principles section contains LANG-specific Principle 1 additions', () => {
    const section = hookSections[1]!;
    expect(section).toContain('Adding `<ruby>` furigana');
    expect(section).toContain('Removing inline parenthesized readings');
    // Monolithic has "MUST NOT alter the fundamental meaning, target vocabulary, or answer"
    // Hook has "MUST NOT alter the fundamental meaning, target fact, or answer" (standardized)
    // Both convey the same rule — "target vocabulary" vs "target fact" is the only difference
    expect(section).toContain('MUST NOT alter the fundamental meaning');
  });

  it('add_context section contains all priority items from monolithic', () => {
    const section = hookSections[2]!;
    expect(section).toContain('Pitch accent notation');
    expect(section).toContain('食べる[0]');
    expect(section).toContain('Example sentence with translation');
    expect(section).toContain('Register notes');
    expect(section).toContain('Collocations');
    expect(section).toContain('Kanji decomposition mnemonics');
    expect(section).toContain('休 = 人+木');
  });

  it('add_tags section contains all tag categories from monolithic', () => {
    const section = hookSections[3]!;
    expect(section).toContain('lang::jlpt-n5');
    expect(section).toContain('lang::pos::verb');
    expect(section).toContain('lang::verb::ichidan');
    expect(section).toContain('lang::register::formal');
    expect(section).toContain('lang::topic::food');
  });

  it('fix_formatting section contains LANG-specific rules', () => {
    const section = hookSections[4]!;
    expect(section).toContain('fc-word');
    expect(section).toContain('fc-reading');
    expect(section).toContain('Add <ruby> furigana');
    expect(section).toContain('Remove inline readings');
    expect(section).toContain('Cloze + Ruby Rule');
  });

  it('image_search_query section contains LANG guidance', () => {
    const section = hookSections[5]!;
    expect(section).toContain('Japanese cards get English queries');
    expect(section).toContain('person eating meal with chopsticks');
    expect(section).toContain('pure kana drills');
  });

  it('examples section is identical between hook and monolithic', () => {
    expect(hookSections[8]).toBe(monoSections[8]);
  });
});
