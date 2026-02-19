/**
 * STEM-CS Enhancement Hook Tests
 *
 * Standard hook tests + parity for the STEM-CS domain enhancement hook.
 * STEM-CS uses formattingAdditionalRules (code block HTML format requirement),
 * formattingFlagRules (syntax errors, non-idiomatic code, deprecated APIs),
 * and NO custom formattingSkipCriteria (uses default). No disclaimer.
 */

import { describe, it, expect } from 'vitest';
import { getEnhanceHook } from '../../../src/lib/prompts/hooks/enhance-hook-registry';
import {
  buildMasterEnhancePrompt,
  buildEnhanceUserMessage,
  SEPARATOR,
} from '../../../src/lib/prompts/hooks/master-enhance-base';
import { STEM_CS_ENHANCE_HOOK } from '../../../src/lib/prompts/hooks/stem-cs/stem-cs-enhance-hook';
import { buildEnhanceStemCSSystemPrompt } from '../../../src/lib/prompts/enhancement/enhance-stem-cs-v1.2.0';
import { getEnhancementConfig } from '../../../src/lib/prompts/enhancement/index';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('STEM-CS Enhance Hook Registry', () => {
  it('getEnhanceHook returns STEM_CS_ENHANCE_HOOK for stem-cs', () => {
    const hook = getEnhanceHook('stem-cs');
    expect(hook).toBeDefined();
    expect(hook!.domain).toBe('stem-cs');
    expect(hook!.displayName).toBe('computer science');
  });

  it('has promptVersion 2.0.0', () => {
    const hook = getEnhanceHook('stem-cs')!;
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

describe('STEM-CS Enhancement Registry Integration', () => {
  it('getEnhancementConfig returns hook-based config for stem-cs', () => {
    const config = getEnhancementConfig('stem-cs');
    expect(config).toBeDefined();
    expect(config.promptVersion).toBe('2.0.0');
  });

  it('buildSystemPrompt returns a non-empty string', () => {
    const config = getEnhancementConfig('stem-cs');
    const prompt = config.buildSystemPrompt();
    expect(prompt.length).toBeGreaterThan(0);
    expect(prompt).toContain('computer science');
  });

  it('buildUserMessage returns valid message with cards', () => {
    const config = getEnhancementConfig('stem-cs');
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
    expect(message).toContain('computer science');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('STEM-CS Enhance Prompt Assembly', () => {
  const prompt = buildMasterEnhancePrompt(STEM_CS_ENHANCE_HOOK);

  it('contains role preamble with computer science expertise', () => {
    expect(prompt).toContain('computer science flashcard enhancement specialist');
    expect(prompt).toContain('Algorithms: sorting, searching');
    expect(prompt).toContain('Data structures: arrays, linked lists');
    expect(prompt).toContain('System design: distributed systems');
    expect(prompt).toContain('Design patterns: creational, structural');
    expect(prompt).toContain('Complexity analysis: Big-O');
  });

  it('does NOT contain a disclaimer (STEM-CS has no disclaimer)', () => {
    expect(STEM_CS_ENHANCE_HOOK.disclaimer).toBeUndefined();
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

  it('contains STEM-CS-specific triage example reason', () => {
    expect(prompt).toContain(
      'existing notes contain O(n log n) complexity and edge case warning',
    );
  });

  it('contains add_context with all 5 priority items', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_context (STEM-CS-specific)');
    expect(prompt).toContain('Time/space complexity');
    expect(prompt).toContain('Common gotchas');
    expect(prompt).toContain('Version notes');
    expect(prompt).toContain('Expected output');
    expect(prompt).toContain('Related concepts');
  });

  it('contains add_tags with stem-cs:: namespace', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_tags (STEM-CS-specific)');
    expect(prompt).toContain('`stem-cs::`');
    expect(prompt).toContain('stem-cs::python');
    expect(prompt).toContain('stem-cs::complexity::o-n-log-n');
    expect(prompt).toContain('stem-cs::pattern::singleton');
    expect(prompt).toContain('stem-cs::ds::hash-table');
    expect(prompt).toContain('stem-cs::topic::sorting');
  });

  it('contains fix_formatting with STEM-CS CSS classes including fc-code', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: fix_formatting (STEM-CS-specific)');
    expect(prompt).toContain('fc-front');
    expect(prompt).toContain('fc-back');
    expect(prompt).toContain('fc-section');
    expect(prompt).toContain('fc-tag');
    expect(prompt).toContain('fc-code');
  });

  it('contains formattingAdditionalRules for code blocks', () => {
    expect(prompt).toContain('Code blocks MUST use');
    expect(prompt).toContain('<pre><code class="language-{lang}">');
    expect(prompt).toContain('NOT markdown fences');
  });

  it('contains formatting flag rules for syntax, style, deprecated APIs', () => {
    expect(prompt).toContain('Syntax errors in code');
    expect(prompt).toContain('Non-idiomatic code');
    expect(prompt).toContain('Deprecated APIs');
  });

  it('contains NO formattingSkipCriteria (uses default skip criteria)', () => {
    expect(STEM_CS_ENHANCE_HOOK.formattingSkipCriteria).toBeUndefined();
    // Default skip criteria from master-enhance-base
    expect(prompt).toContain('fc-* HTML structure');
    expect(prompt).toContain('No formatting issues detected');
  });

  it('contains image_search_query section', () => {
    expect(prompt).toContain('image_search_query');
    expect(prompt).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(prompt).toContain('Return null');
  });

  it('contains OUTPUT FORMAT with stem-cs:: namespace', () => {
    expect(prompt).toContain('OUTPUT FORMAT');
    expect(prompt).toContain('stem-cs::');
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

describe('STEM-CS Enhance — Cross-Domain Exclusion', () => {
  const prompt = buildMasterEnhancePrompt(STEM_CS_ENHANCE_HOOK);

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

  it('does NOT contain med::, stem-m::, fin::, law::, arts::, skill::, mem:: namespace prefixes', () => {
    expect(prompt).not.toContain('med::');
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

describe('STEM-CS Enhance — Few-Shot Examples', () => {
  it('has exactly 3 few-shot examples', () => {
    expect(STEM_CS_ENHANCE_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('examples have domain-relevant names', () => {
    const names = STEM_CS_ENHANCE_HOOK.fewShotExamples.map((e) => e.name);
    expect(names).toContain('algorithm_full_enhancement');
    expect(names).toContain('well_formed_ds_card_skip');
    expect(names).toContain('code_syntax_flag');
  });

  it('examples contain domain-relevant card IDs', () => {
    const prompt = buildMasterEnhancePrompt(STEM_CS_ENHANCE_HOOK);
    expect(prompt).toContain('cs-001');
    expect(prompt).toContain('cs-002');
    expect(prompt).toContain('cs-003');
  });

  it('examples include fc-* HTML in output', () => {
    const ex = STEM_CS_ENHANCE_HOOK.fewShotExamples[0]!;
    const front = ex.output.enhanced_cards[0]!.front;
    expect(front).toContain('fc-front');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('STEM-CS Enhance — User Message', () => {
  const cards = [
    {
      id: 'card-1',
      front: 'What is the time complexity of binary search?',
      back: 'O(log n)',
      existing_tags: ['stem-cs::topic::searching'],
      existing_notes: '',
    },
  ];
  const enhancements = {
    add_context: true,
    add_tags: true,
    fix_formatting: false,
  };

  it('contains domain label', () => {
    const message = buildEnhanceUserMessage(STEM_CS_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('computer science');
  });

  it('does NOT contain educational disclaimer (STEM-CS has no userMessageExtra)', () => {
    const message = buildEnhanceUserMessage(STEM_CS_ENHANCE_HOOK, cards, enhancements);
    expect(message).not.toContain('educational purposes only');
    expect(message).not.toContain('clinical decision-making');
  });

  it('contains card data as JSON', () => {
    const message = buildEnhanceUserMessage(STEM_CS_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('card-1');
    expect(message).toContain('binary search');
    expect(message).toContain('"add_context": true');
    expect(message).toContain('"fix_formatting": false');
  });

  it('ends with JSON-only instruction', () => {
    const message = buildEnhanceUserMessage(STEM_CS_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('Output valid JSON only.');
  });
});

// ---------------------------------------------------------------------------
// Parity test — section-by-section comparison
// ---------------------------------------------------------------------------

describe('STEM-CS Enhancement Prompt Parity', () => {
  const hookOutput = buildMasterEnhancePrompt(STEM_CS_ENHANCE_HOOK);
  const monolithicOutput = buildEnhanceStemCSSystemPrompt();

  const hookSections = hookOutput.split(SEPARATOR).map((s) => s.trim());
  const monoSections = monolithicOutput.split(SEPARATOR).map((s) => s.trim());

  it('both outputs have the same number of sections', () => {
    expect(hookSections.length).toBe(monoSections.length);
  });

  it('Role preamble contains all expertise keywords', () => {
    const section = hookSections[0]!;
    expect(section).toContain('computer science flashcard enhancement specialist');
    expect(section).toContain('Algorithms: sorting, searching');
    expect(section).toContain('Data structures: arrays, linked lists');
    expect(section).toContain('System design');
    expect(section).toContain('Design patterns');
    expect(section).toContain('Complexity analysis');
  });

  it('Principles section contains STEM-CS-specific Principle 3 triage reason', () => {
    const section = hookSections[1]!;
    expect(section).toContain(
      'existing notes contain O(n log n) complexity and edge case warning',
    );
    expect(section).toContain('MUST NOT alter the fundamental meaning');
  });

  it('add_context section contains all priority items from monolithic', () => {
    const section = hookSections[2]!;
    expect(section).toContain('Time/space complexity');
    expect(section).toContain('O(n log n)');
    expect(section).toContain('Common gotchas');
    expect(section).toContain('off-by-one');
    expect(section).toContain('Version notes');
    expect(section).toContain('Python 3.10+');
    expect(section).toContain('Expected output');
    expect(section).toContain('mergeSort');
    expect(section).toContain('Related concepts');
  });

  it('add_tags section contains all tag categories from monolithic', () => {
    const section = hookSections[3]!;
    expect(section).toContain('stem-cs::python');
    expect(section).toContain('stem-cs::complexity::o-1');
    expect(section).toContain('stem-cs::pattern::singleton');
    expect(section).toContain('stem-cs::ds::hash-table');
    expect(section).toContain('stem-cs::topic::sorting');
  });

  it('fix_formatting section contains STEM-CS-specific code block and flag rules', () => {
    const section = hookSections[4]!;
    expect(section).toContain('fc-code');
    expect(section).toContain('<pre><code class="language-{lang}">');
    expect(section).toContain('Syntax errors in code');
    expect(section).toContain('Non-idiomatic code');
    expect(section).toContain('Deprecated APIs');
  });

  it('image_search_query section contains STEM-CS guidance', () => {
    const section = hookSections[5]!;
    expect(section).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(section).toContain('programmer debugging code monitor');
    expect(section).toContain('code snippets, syntax rules');
  });

  it('examples section is identical between hook and monolithic', () => {
    expect(hookSections[8]).toBe(monoSections[8]);
  });
});
