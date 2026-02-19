/**
 * ARTS Enhancement Hook Tests
 *
 * Standard hook tests + parity for the ARTS domain enhancement hook.
 * ARTS uses formattingFlagRules (non-italicized artwork titles, inconsistent
 * date formats, misspelled artist names). No disclaimer, no formattingAdditionalRules,
 * no custom formattingSkipCriteria (uses defaults).
 */

import { describe, it, expect } from 'vitest';
import { getEnhanceHook } from '../../../src/lib/prompts/hooks/enhance-hook-registry';
import {
  buildMasterEnhancePrompt,
  buildEnhanceUserMessage,
  SEPARATOR,
} from '../../../src/lib/prompts/hooks/master-enhance-base';
import { ARTS_ENHANCE_HOOK } from '../../../src/lib/prompts/hooks/arts/arts-enhance-hook';
import { buildEnhanceArtsSystemPrompt } from '../../../src/lib/prompts/enhancement/enhance-arts-v1.2.0';
import { getEnhancementConfig } from '../../../src/lib/prompts/enhancement/index';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('ARTS Enhance Hook Registry', () => {
  it('getEnhanceHook returns ARTS_ENHANCE_HOOK for arts', () => {
    const hook = getEnhanceHook('arts');
    expect(hook).toBeDefined();
    expect(hook!.domain).toBe('arts');
    expect(hook!.displayName).toBe('arts and humanities');
  });

  it('has promptVersion 2.0.0', () => {
    const hook = getEnhanceHook('arts')!;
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

describe('ARTS Enhancement Registry Integration', () => {
  it('getEnhancementConfig returns hook-based config for arts', () => {
    const config = getEnhancementConfig('arts');
    expect(config).toBeDefined();
    expect(config.promptVersion).toBe('2.0.0');
  });

  it('buildSystemPrompt returns a non-empty string', () => {
    const config = getEnhancementConfig('arts');
    const prompt = config.buildSystemPrompt();
    expect(prompt.length).toBeGreaterThan(0);
    expect(prompt).toContain('arts and humanities');
  });

  it('buildUserMessage returns valid message with cards', () => {
    const config = getEnhancementConfig('arts');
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
    expect(message).toContain('arts');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('ARTS Enhance Prompt Assembly', () => {
  const prompt = buildMasterEnhancePrompt(ARTS_ENHANCE_HOOK);

  it('contains role preamble with arts and humanities expertise', () => {
    expect(prompt).toContain('arts and humanities flashcard enhancement specialist');
    expect(prompt).toContain('Visual arts: painting, sculpture, architecture');
    expect(prompt).toContain('Art history: movements (Renaissance, Baroque, Impressionism');
    expect(prompt).toContain('Music: theory, composition, genres, instruments');
    expect(prompt).toContain('Literature: periods, genres, literary devices');
    expect(prompt).toContain('Film: directors, movements (French New Wave');
    expect(prompt).toContain('Museum collections and artwork locations worldwide');
    expect(prompt).toContain('Artistic techniques, media, and materials');
  });

  it('does NOT contain a disclaimer (ARTS has no disclaimer)', () => {
    expect(ARTS_ENHANCE_HOOK.disclaimer).toBeUndefined();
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

  it('contains ARTS-specific triage example reason', () => {
    expect(prompt).toContain(
      'existing notes contain period/movement context and artist biographical note',
    );
  });

  it('contains add_context with all 5 priority items', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_context (ARTS-specific)');
    expect(prompt).toContain('Period/movement context');
    expect(prompt).toContain('Artist biographical notes');
    expect(prompt).toContain('Medium/technique details');
    expect(prompt).toContain('Museum/collection location');
    expect(prompt).toContain('Influence/connections');
  });

  it('contains add_tags with arts:: namespace', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_tags (ARTS-specific)');
    expect(prompt).toContain('`arts::`');
    expect(prompt).toContain('arts::visual');
    expect(prompt).toContain('arts::movement::renaissance');
    expect(prompt).toContain('arts::period::ancient');
    expect(prompt).toContain('arts::artist::van-gogh');
    expect(prompt).toContain('arts::medium::oil');
  });

  it('contains fix_formatting with ARTS CSS classes', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: fix_formatting (ARTS-specific)');
    expect(prompt).toContain('fc-front');
    expect(prompt).toContain('fc-back');
    expect(prompt).toContain('fc-section');
    expect(prompt).toContain('fc-tag');
  });

  it('does NOT contain formattingAdditionalRules (ARTS has none)', () => {
    expect(ARTS_ENHANCE_HOOK.formattingAdditionalRules).toBeUndefined();
    // No LaTeX-related rules like FIN or STEM-M
    expect(prompt).not.toContain('Financial LaTeX');
    expect(prompt).not.toContain('\\(formula\\)');
  });

  it('contains formatting flag rules for titles, dates, artist names', () => {
    expect(prompt).toContain('Non-italicized artwork titles');
    expect(prompt).toContain('Inconsistent date formats');
    expect(prompt).toContain('Misspelled artist names');
  });

  it('uses default formattingSkipCriteria (ARTS has no custom)', () => {
    expect(ARTS_ENHANCE_HOOK.formattingSkipCriteria).toBeUndefined();
    // Default skip criteria should still be present
    expect(prompt).toContain('Card already uses `fc-*` HTML structure');
    expect(prompt).toContain('No formatting issues detected');
  });

  it('contains image_search_query section', () => {
    expect(prompt).toContain('image_search_query');
    expect(prompt).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(prompt).toContain('Return null');
  });

  it('contains OUTPUT FORMAT with arts:: namespace', () => {
    expect(prompt).toContain('OUTPUT FORMAT');
    expect(prompt).toContain('arts::');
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

describe('ARTS Enhance — Cross-Domain Exclusion', () => {
  const prompt = buildMasterEnhancePrompt(ARTS_ENHANCE_HOOK);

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

  it('does NOT contain other domain namespace prefixes (med::, stem-cs::, stem-m::, fin::, law::, skill::, mem::)', () => {
    expect(prompt).not.toContain('med::');
    expect(prompt).not.toContain('stem-cs::');
    expect(prompt).not.toContain('stem-m::');
    expect(prompt).not.toContain('fin::');
    expect(prompt).not.toContain('law::');
    expect(prompt).not.toContain('skill::');
    expect(prompt).not.toContain('mem::');
  });
});

// ---------------------------------------------------------------------------
// Few-shot example tests
// ---------------------------------------------------------------------------

describe('ARTS Enhance — Few-Shot Examples', () => {
  it('has exactly 3 few-shot examples', () => {
    expect(ARTS_ENHANCE_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('examples have domain-relevant names', () => {
    const names = ARTS_ENHANCE_HOOK.fewShotExamples.map((e) => e.name);
    expect(names).toContain('painting_full_enhancement');
    expect(names).toContain('well_formed_music_card_skip');
    expect(names).toContain('non_italicized_title_flag');
  });

  it('examples contain domain-relevant card IDs', () => {
    const prompt = buildMasterEnhancePrompt(ARTS_ENHANCE_HOOK);
    expect(prompt).toContain('arts-001');
    expect(prompt).toContain('arts-002');
    expect(prompt).toContain('arts-003');
  });

  it('examples include fc-* HTML in output', () => {
    const ex = ARTS_ENHANCE_HOOK.fewShotExamples[0]!;
    const front = ex.output.enhanced_cards[0]!.front;
    expect(front).toContain('fc-front');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('ARTS Enhance — User Message', () => {
  const cards = [
    {
      id: 'card-1',
      front: 'Who painted Starry Night?',
      back: 'Vincent van Gogh',
      existing_tags: ['arts::visual'],
      existing_notes: '',
    },
  ];
  const enhancements = {
    add_context: true,
    add_tags: true,
    fix_formatting: false,
  };

  it('contains domain label', () => {
    const message = buildEnhanceUserMessage(ARTS_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('arts and humanities');
  });

  it('does NOT contain educational disclaimer (ARTS has no userMessageExtra)', () => {
    const message = buildEnhanceUserMessage(ARTS_ENHANCE_HOOK, cards, enhancements);
    expect(message).not.toContain('educational purposes only');
    expect(message).not.toContain('clinical decision-making');
  });

  it('contains card data as JSON', () => {
    const message = buildEnhanceUserMessage(ARTS_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('card-1');
    expect(message).toContain('Starry Night');
    expect(message).toContain('"add_context": true');
    expect(message).toContain('"fix_formatting": false');
  });

  it('ends with JSON-only instruction', () => {
    const message = buildEnhanceUserMessage(ARTS_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('Output valid JSON only.');
  });
});

// ---------------------------------------------------------------------------
// Parity test — section-by-section comparison
// ---------------------------------------------------------------------------

describe('ARTS Enhancement Prompt Parity', () => {
  const hookOutput = buildMasterEnhancePrompt(ARTS_ENHANCE_HOOK);
  const monolithicOutput = buildEnhanceArtsSystemPrompt();

  const hookSections = hookOutput.split(SEPARATOR).map((s) => s.trim());
  const monoSections = monolithicOutput.split(SEPARATOR).map((s) => s.trim());

  it('both outputs have the same number of sections', () => {
    expect(hookSections.length).toBe(monoSections.length);
  });

  it('Role preamble contains all expertise keywords', () => {
    const section = hookSections[0]!;
    expect(section).toContain('arts and humanities flashcard enhancement specialist');
    expect(section).toContain('Visual arts');
    expect(section).toContain('Art history');
    expect(section).toContain('Music');
    expect(section).toContain('Literature');
    expect(section).toContain('Film');
    expect(section).toContain('Museum collections');
    expect(section).toContain('Artistic techniques');
  });

  it('Principles section contains ARTS-specific Principle 3 triage reason', () => {
    const section = hookSections[1]!;
    expect(section).toContain(
      'existing notes contain period/movement context and artist biographical note',
    );
    expect(section).toContain('MUST NOT alter the fundamental meaning');
  });

  it('add_context section contains all priority items from monolithic', () => {
    const section = hookSections[2]!;
    expect(section).toContain('Period/movement context');
    expect(section).toContain('Post-Impressionism (1886-1905)');
    expect(section).toContain('Artist biographical notes');
    expect(section).toContain('Van Gogh (1853-1890)');
    expect(section).toContain('Medium/technique details');
    expect(section).toContain('Museum/collection location');
    expect(section).toContain('Influence/connections');
    expect(section).toContain('Japanese woodblock prints');
  });

  it('add_tags section contains all tag categories from monolithic', () => {
    const section = hookSections[3]!;
    expect(section).toContain('arts::visual');
    expect(section).toContain('arts::music');
    expect(section).toContain('arts::movement::renaissance');
    expect(section).toContain('arts::period::ancient');
    expect(section).toContain('arts::artist::van-gogh');
    expect(section).toContain('arts::medium::oil');
  });

  it('fix_formatting section contains ARTS-specific flag rules', () => {
    const section = hookSections[4]!;
    expect(section).toContain('fc-front');
    expect(section).toContain('fc-back');
    expect(section).toContain('Non-italicized artwork titles');
    expect(section).toContain('Inconsistent date formats');
    expect(section).toContain('Misspelled artist names');
  });

  it('image_search_query section contains ARTS guidance', () => {
    const section = hookSections[5]!;
    expect(section).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(section).toContain('oil painting on canvas easel');
    expect(section).toContain('philosophical concepts or literary analysis');
  });

  it('examples section is identical between hook and monolithic', () => {
    expect(hookSections[8]).toBe(monoSections[8]);
  });
});
