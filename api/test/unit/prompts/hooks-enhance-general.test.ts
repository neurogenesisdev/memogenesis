/**
 * GENERAL Enhancement Hook Tests
 *
 * Standard hook tests for the GENERAL domain enhancement hook:
 * - Registry (3): registered, correct domain, correct promptVersion
 * - Prompt assembly (~10): contains domain-specific key phrases
 * - Cross-domain exclusion (~3): does NOT contain other domains' content
 * - Few-shot examples (2): correct count, domain-relevant card IDs
 * - User message (2): contains domain label, correct JSON structure
 */

import { describe, it, expect } from 'vitest';
import { getEnhanceHook } from '../../../src/lib/prompts/hooks/enhance-hook-registry';
import {
  buildMasterEnhancePrompt,
  buildEnhanceUserMessage,
} from '../../../src/lib/prompts/hooks/master-enhance-base';
import { GENERAL_ENHANCE_HOOK } from '../../../src/lib/prompts/hooks/general/general-enhance-hook';
import { getEnhancementConfig } from '../../../src/lib/prompts/enhancement/index';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('GENERAL Enhance Hook Registry', () => {
  it('getEnhanceHook returns GENERAL_ENHANCE_HOOK for general', () => {
    const hook = getEnhanceHook('general');
    expect(hook).toBeDefined();
    expect(hook!.domain).toBe('general');
    expect(hook!.displayName).toBe('general knowledge');
  });

  it('has promptVersion 2.0.0', () => {
    const hook = getEnhanceHook('general')!;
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

describe('GENERAL Enhancement Registry Integration', () => {
  it('getEnhancementConfig returns hook-based config for general', () => {
    const config = getEnhancementConfig('general');
    expect(config).toBeDefined();
    expect(config.promptVersion).toBe('2.0.0');
  });

  it('buildSystemPrompt returns a non-empty string', () => {
    const config = getEnhancementConfig('general');
    const prompt = config.buildSystemPrompt();
    expect(prompt.length).toBeGreaterThan(0);
    expect(prompt).toContain('general knowledge');
  });

  it('buildUserMessage returns valid message with cards', () => {
    const config = getEnhancementConfig('general');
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
    expect(message).toContain('general knowledge');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('GENERAL Enhance Prompt Assembly', () => {
  const prompt = buildMasterEnhancePrompt(GENERAL_ENHANCE_HOOK);

  it('contains role preamble with general knowledge expertise', () => {
    expect(prompt).toContain('general knowledge flashcard enhancement specialist');
    expect(prompt).toContain('History, geography, science, literature, philosophy');
    expect(prompt).toContain('Common misconceptions');
    expect(prompt).toContain('Etymology');
  });

  it('contains all 4 core principles', () => {
    expect(prompt).toContain('Principle 1: Preserve Original Meaning');
    expect(prompt).toContain('Principle 2: Selective Enhancement');
    expect(prompt).toContain('Principle 3: Smart Triage');
    expect(prompt).toContain('Principle 4: Graceful Failure');
  });

  it('contains GENERAL-specific triage example reason', () => {
    expect(prompt).toContain(
      'existing notes contain related concept link and source citation',
    );
  });

  it('contains add_context with all 5 priority items', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_context (GENERAL-specific)');
    expect(prompt).toContain('Related concepts');
    expect(prompt).toContain('Common misconceptions');
    expect(prompt).toContain('Source/origin notes');
    expect(prompt).toContain('Etymology');
    expect(prompt).toContain('Mnemonic or memory aid');
  });

  it('contains add_tags with general:: namespace', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_tags (GENERAL-specific)');
    expect(prompt).toContain('`general::`');
    expect(prompt).toContain('general::history');
    expect(prompt).toContain('general::type::definition');
    expect(prompt).toContain('general::era::classical');
  });

  it('contains fix_formatting with GENERAL CSS classes', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: fix_formatting (GENERAL-specific)');
    expect(prompt).toContain('fc-front');
    expect(prompt).toContain('fc-back');
    expect(prompt).toContain('fc-section');
    expect(prompt).toContain('fc-tag');
  });

  it('contains formatting flag rules for proper nouns and facts', () => {
    expect(prompt).toContain('Capitalization issues');
    expect(prompt).toContain('Misspelled proper nouns');
    expect(prompt).toContain('Factual inconsistencies');
  });

  it('contains image_search_query section', () => {
    expect(prompt).toContain('image_search_query');
    expect(prompt).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(prompt).toContain('Return null');
  });

  it('contains OUTPUT FORMAT with general:: namespace', () => {
    expect(prompt).toContain('OUTPUT FORMAT');
    expect(prompt).toContain('general::');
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

describe('GENERAL Enhance — Cross-Domain Exclusion', () => {
  const prompt = buildMasterEnhancePrompt(GENERAL_ENHANCE_HOOK);

  it('does NOT contain LANG-specific content (furigana, ruby templates)', () => {
    expect(prompt).not.toContain('furigana');
    expect(prompt).not.toContain('<ruby>食<rt>た</rt></ruby>');
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('lang::');
  });

  it('does NOT contain MED-specific content (drug summaries, disclaimer)', () => {
    expect(prompt).not.toContain('med::');
    expect(prompt).not.toContain('NOT a substitute for professional medical');
    expect(prompt).not.toContain('drug class');
    expect(prompt).not.toContain('fc-source');
  });

  it('does NOT contain STEM/FIN namespace prefixes', () => {
    expect(prompt).not.toContain('stem-cs::');
    expect(prompt).not.toContain('stem-m::');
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

describe('GENERAL Enhance — Few-Shot Examples', () => {
  it('has exactly 3 few-shot examples', () => {
    expect(GENERAL_ENHANCE_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('examples have domain-relevant names', () => {
    const names = GENERAL_ENHANCE_HOOK.fewShotExamples.map((e) => e.name);
    expect(names).toContain('history_full_enhancement');
    expect(names).toContain('well_formed_card_skip');
    expect(names).toContain('misspelled_proper_noun_flag');
  });

  it('examples contain domain-relevant card IDs', () => {
    const prompt = buildMasterEnhancePrompt(GENERAL_ENHANCE_HOOK);
    expect(prompt).toContain('gen-001');
    expect(prompt).toContain('gen-002');
    expect(prompt).toContain('gen-003');
  });

  it('examples include fc-* HTML in output', () => {
    const ex = GENERAL_ENHANCE_HOOK.fewShotExamples[0]!;
    const front = ex.output.enhanced_cards[0]!.front;
    expect(front).toContain('fc-front');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('GENERAL Enhance — User Message', () => {
  const cards = [
    {
      id: 'card-1',
      front: 'What is photosynthesis?',
      back: 'The process by which plants convert sunlight to energy.',
      existing_tags: ['general::science'],
      existing_notes: '',
    },
  ];
  const enhancements = {
    add_context: true,
    add_tags: true,
    fix_formatting: false,
  };

  it('contains domain label', () => {
    const message = buildEnhanceUserMessage(GENERAL_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('general knowledge');
  });

  it('contains card data as JSON', () => {
    const message = buildEnhanceUserMessage(GENERAL_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('card-1');
    expect(message).toContain('photosynthesis');
    expect(message).toContain('"add_context": true');
    expect(message).toContain('"fix_formatting": false');
  });

  it('ends with JSON-only instruction', () => {
    const message = buildEnhanceUserMessage(GENERAL_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('Output valid JSON only.');
  });
});
