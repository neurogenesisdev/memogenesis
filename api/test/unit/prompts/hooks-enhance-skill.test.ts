/**
 * SKILL Enhancement Hook Tests
 *
 * Standard hook tests + parity for the SKILL domain enhancement hook.
 * SKILL uses formattingFlagRules (inconsistent measurements, unnumbered steps,
 * inconsistent terminology). No disclaimer, no formattingAdditionalRules,
 * no custom formattingSkipCriteria (uses defaults).
 */

import { describe, it, expect } from 'vitest';
import { getEnhanceHook } from '../../../src/lib/prompts/hooks/enhance-hook-registry';
import {
  buildMasterEnhancePrompt,
  buildEnhanceUserMessage,
  SEPARATOR,
} from '../../../src/lib/prompts/hooks/master-enhance-base';
import { SKILL_ENHANCE_HOOK } from '../../../src/lib/prompts/hooks/skill/skill-enhance-hook';
import { buildEnhanceSkillSystemPrompt } from '../../../src/lib/prompts/enhancement/enhance-skill-v1.2.0';
import { getEnhancementConfig } from '../../../src/lib/prompts/enhancement/index';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('SKILL Enhance Hook Registry', () => {
  it('getEnhanceHook returns SKILL_ENHANCE_HOOK for skill', () => {
    const hook = getEnhanceHook('skill');
    expect(hook).toBeDefined();
    expect(hook!.domain).toBe('skill');
    expect(hook!.displayName).toBe('practical skills');
  });

  it('has promptVersion 2.0.0', () => {
    const hook = getEnhanceHook('skill')!;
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

describe('SKILL Enhancement Registry Integration', () => {
  it('getEnhancementConfig returns hook-based config for skill', () => {
    const config = getEnhancementConfig('skill');
    expect(config).toBeDefined();
    expect(config.promptVersion).toBe('2.0.0');
  });

  it('buildSystemPrompt returns a non-empty string', () => {
    const config = getEnhancementConfig('skill');
    const prompt = config.buildSystemPrompt();
    expect(prompt.length).toBeGreaterThan(0);
    expect(prompt).toContain('practical skills');
  });

  it('buildUserMessage returns valid message with cards', () => {
    const config = getEnhancementConfig('skill');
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
    expect(message).toContain('practical skills');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('SKILL Enhance Prompt Assembly', () => {
  const prompt = buildMasterEnhancePrompt(SKILL_ENHANCE_HOOK);

  it('contains role preamble with practical skills expertise', () => {
    expect(prompt).toContain('practical skills flashcard enhancement specialist');
    expect(prompt).toContain('Cooking: techniques, food safety');
    expect(prompt).toContain('Sports: form, training principles');
    expect(prompt).toContain('Crafts: woodworking, knitting, sewing');
    expect(prompt).toContain('Music performance: instrument technique');
    expect(prompt).toContain('Gardening: plant care, soil science');
    expect(prompt).toContain('DIY/Home improvement: tools, safety');
    expect(prompt).toContain('Photography: exposure triangle, composition');
  });

  it('does NOT contain a disclaimer (SKILL has no disclaimer)', () => {
    expect(SKILL_ENHANCE_HOOK.disclaimer).toBeUndefined();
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

  it('contains SKILL-specific triage example reason', () => {
    expect(prompt).toContain(
      'existing notes contain safety warning and practice tip for knife grip',
    );
  });

  it('contains add_context with all 5 priority items', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_context (SKILL-specific)');
    expect(prompt).toContain('Safety warnings');
    expect(prompt).toContain('Equipment needs');
    expect(prompt).toContain('Common mistakes');
    expect(prompt).toContain('Practice tips');
    expect(prompt).toContain('Related techniques');
  });

  it('contains add_tags with skill:: namespace', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_tags (SKILL-specific)');
    expect(prompt).toContain('`skill::`');
    expect(prompt).toContain('skill::cooking');
    expect(prompt).toContain('skill::difficulty::beginner');
    expect(prompt).toContain('skill::equipment::knife');
    expect(prompt).toContain('skill::type::technique');
  });

  it('contains fix_formatting with SKILL CSS classes', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: fix_formatting (SKILL-specific)');
    expect(prompt).toContain('fc-front');
    expect(prompt).toContain('fc-back');
    expect(prompt).toContain('fc-section');
    expect(prompt).toContain('fc-tag');
  });

  it('does NOT contain formattingAdditionalRules (SKILL has none)', () => {
    expect(SKILL_ENHANCE_HOOK.formattingAdditionalRules).toBeUndefined();
    // No LaTeX rules like FIN
    expect(prompt).not.toContain('Financial LaTeX');
    expect(prompt).not.toContain('fc-formula');
  });

  it('contains formatting flag rules for measurements, steps, terminology', () => {
    expect(prompt).toContain('Inconsistent measurements');
    expect(prompt).toContain('Unnumbered steps');
    expect(prompt).toContain('Inconsistent terminology');
  });

  it('contains image_search_query section', () => {
    expect(prompt).toContain('image_search_query');
    expect(prompt).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(prompt).toContain('Return null');
  });

  it('contains OUTPUT FORMAT with skill:: namespace', () => {
    expect(prompt).toContain('OUTPUT FORMAT');
    expect(prompt).toContain('skill::');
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

describe('SKILL Enhance — Cross-Domain Exclusion', () => {
  const prompt = buildMasterEnhancePrompt(SKILL_ENHANCE_HOOK);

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

  it('does NOT contain MED/STEM/FIN/LAW/ARTS/MEM namespace prefixes', () => {
    expect(prompt).not.toContain('med::');
    expect(prompt).not.toContain('stem-cs::');
    expect(prompt).not.toContain('stem-m::');
    expect(prompt).not.toContain('fin::');
    expect(prompt).not.toContain('law::');
    expect(prompt).not.toContain('arts::');
    expect(prompt).not.toContain('mem::');
  });
});

// ---------------------------------------------------------------------------
// Few-shot example tests
// ---------------------------------------------------------------------------

describe('SKILL Enhance — Few-Shot Examples', () => {
  it('has exactly 3 few-shot examples', () => {
    expect(SKILL_ENHANCE_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('examples have domain-relevant names', () => {
    const names = SKILL_ENHANCE_HOOK.fewShotExamples.map((e) => e.name);
    expect(names).toContain('cooking_technique_plain_to_html');
    expect(names).toContain('well_formed_woodworking_card_skip');
    expect(names).toContain('mixed_measurements_flag_plain_to_html');
  });

  it('examples contain domain-relevant card IDs', () => {
    const prompt = buildMasterEnhancePrompt(SKILL_ENHANCE_HOOK);
    expect(prompt).toContain('skill-001');
    expect(prompt).toContain('skill-002');
    expect(prompt).toContain('skill-003');
  });

  it('examples include fc-* HTML in output', () => {
    const ex = SKILL_ENHANCE_HOOK.fewShotExamples[0]!;
    const front = ex.output.enhanced_cards[0]!.front;
    expect(front).toContain('fc-front');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('SKILL Enhance — User Message', () => {
  const cards = [
    {
      id: 'card-1',
      front: 'What is the proper technique for dicing an onion?',
      back: 'Cut in half, make horizontal cuts, then vertical cuts, then slice across',
      existing_tags: ['skill::cooking'],
      existing_notes: '',
    },
  ];
  const enhancements = {
    add_context: true,
    add_tags: true,
    fix_formatting: false,
  };

  it('contains domain label', () => {
    const message = buildEnhanceUserMessage(SKILL_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('practical skills');
  });

  it('does NOT contain educational disclaimer (SKILL has no userMessageExtra)', () => {
    const message = buildEnhanceUserMessage(SKILL_ENHANCE_HOOK, cards, enhancements);
    expect(message).not.toContain('educational purposes only');
    expect(message).not.toContain('clinical decision-making');
  });

  it('contains card data as JSON', () => {
    const message = buildEnhanceUserMessage(SKILL_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('card-1');
    expect(message).toContain('dicing an onion');
    expect(message).toContain('"add_context": true');
    expect(message).toContain('"fix_formatting": false');
  });

  it('ends with JSON-only instruction', () => {
    const message = buildEnhanceUserMessage(SKILL_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('Output valid JSON only.');
  });
});

// ---------------------------------------------------------------------------
// Parity test — section-by-section comparison
// ---------------------------------------------------------------------------

describe('SKILL Enhancement Prompt Parity', () => {
  const hookOutput = buildMasterEnhancePrompt(SKILL_ENHANCE_HOOK);
  const monolithicOutput = buildEnhanceSkillSystemPrompt();

  const hookSections = hookOutput.split(SEPARATOR).map((s) => s.trim());
  const monoSections = monolithicOutput.split(SEPARATOR).map((s) => s.trim());

  it('both outputs have the same number of sections', () => {
    expect(hookSections.length).toBe(monoSections.length);
  });

  it('Role preamble contains all expertise keywords', () => {
    const section = hookSections[0]!;
    expect(section).toContain('practical skills flashcard enhancement specialist');
    expect(section).toContain('Cooking');
    expect(section).toContain('Sports');
    expect(section).toContain('Crafts');
    expect(section).toContain('Music performance');
    expect(section).toContain('Gardening');
    expect(section).toContain('DIY/Home improvement');
    expect(section).toContain('Photography');
  });

  it('Principles section contains SKILL-specific Principle 3 triage reason', () => {
    const section = hookSections[1]!;
    expect(section).toContain(
      'existing notes contain safety warning and practice tip for knife grip',
    );
    expect(section).toContain('MUST NOT alter the fundamental meaning');
  });

  it('add_context section contains all priority items from monolithic', () => {
    const section = hookSections[2]!;
    expect(section).toContain('Safety warnings');
    expect(section).toContain('always cut away from body');
    expect(section).toContain('Equipment needs');
    expect(section).toContain('Common mistakes');
    expect(section).toContain('overcrowding the pan');
    expect(section).toContain('Practice tips');
    expect(section).toContain('Related techniques');
    expect(section).toContain('julienne');
  });

  it('add_tags section contains all tag categories from monolithic', () => {
    const section = hookSections[3]!;
    expect(section).toContain('skill::cooking');
    expect(section).toContain('skill::woodworking');
    expect(section).toContain('skill::difficulty::beginner');
    expect(section).toContain('skill::equipment::knife');
    expect(section).toContain('skill::type::technique');
    expect(section).toContain('skill::type::safety');
  });

  it('fix_formatting section contains SKILL-specific flag rules', () => {
    const section = hookSections[4]!;
    expect(section).toContain('fc-front');
    expect(section).toContain('fc-back');
    expect(section).toContain('Inconsistent measurements');
    expect(section).toContain('Unnumbered steps');
    expect(section).toContain('Inconsistent terminology');
  });

  it('image_search_query section contains SKILL guidance', () => {
    const section = hookSections[5]!;
    expect(section).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(section).toContain('chef cutting vegetables kitchen');
    expect(section).toContain('rules, strategies, or abstract concepts');
  });

  it('examples section is identical between hook and monolithic', () => {
    expect(hookSections[8]).toBe(monoSections[8]);
  });
});
