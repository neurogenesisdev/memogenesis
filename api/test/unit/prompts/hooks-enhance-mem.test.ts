/**
 * MEM Enhancement Hook Tests
 *
 * Standard hook tests + parity for the MEM domain enhancement hook.
 * MEM uses formattingFlagRules (inconsistent mnemonic notation, mismatched
 * number/letter associations, ambiguous encoding). No formattingAdditionalRules,
 * no custom formattingSkipCriteria (uses defaults). No disclaimer.
 */

import { describe, it, expect } from 'vitest';
import { getEnhanceHook } from '../../../src/lib/prompts/hooks/enhance-hook-registry';
import {
  buildMasterEnhancePrompt,
  buildEnhanceUserMessage,
  SEPARATOR,
} from '../../../src/lib/prompts/hooks/master-enhance-base';
import { MEM_ENHANCE_HOOK } from '../../../src/lib/prompts/hooks/mem/mem-enhance-hook';
import { buildEnhanceMemSystemPrompt } from '../../../src/lib/prompts/enhancement/enhance-mem-v1.2.0';
import { getEnhancementConfig } from '../../../src/lib/prompts/enhancement/index';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('MEM Enhance Hook Registry', () => {
  it('getEnhanceHook returns MEM_ENHANCE_HOOK for mem', () => {
    const hook = getEnhanceHook('mem');
    expect(hook).toBeDefined();
    expect(hook!.domain).toBe('mem');
    expect(hook!.displayName).toBe('memory techniques');
  });

  it('has promptVersion 2.0.0', () => {
    const hook = getEnhanceHook('mem')!;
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

describe('MEM Enhancement Registry Integration', () => {
  it('getEnhancementConfig returns hook-based config for mem', () => {
    const config = getEnhancementConfig('mem');
    expect(config).toBeDefined();
    expect(config.promptVersion).toBe('2.0.0');
  });

  it('buildSystemPrompt returns a non-empty string', () => {
    const config = getEnhancementConfig('mem');
    const prompt = config.buildSystemPrompt();
    expect(prompt.length).toBeGreaterThan(0);
    expect(prompt).toContain('memory techniques');
  });

  it('buildUserMessage returns valid message with cards', () => {
    const config = getEnhancementConfig('mem');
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
    expect(message).toContain('memory technique');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('MEM Enhance Prompt Assembly', () => {
  const prompt = buildMasterEnhancePrompt(MEM_ENHANCE_HOOK);

  it('contains role preamble with memory techniques expertise', () => {
    expect(prompt).toContain('memory techniques flashcard enhancement specialist');
    expect(prompt).toContain('Method of Loci (memory palace)');
    expect(prompt).toContain('Major System: number-to-consonant mapping (0=S/Z, 1=T/D');
    expect(prompt).toContain('PAO System (Person-Action-Object)');
    expect(prompt).toContain('Peg System: rhyming pegs, shape pegs');
    expect(prompt).toContain('Linking/Story Method');
    expect(prompt).toContain('Memory competition events');
    expect(prompt).toContain('Encoding principles: vividness, action, emotion');
  });

  it('does NOT contain a disclaimer (MEM has no disclaimer)', () => {
    expect(MEM_ENHANCE_HOOK.disclaimer).toBeUndefined();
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

  it('contains MEM-specific triage example reason', () => {
    expect(prompt).toContain(
      'existing notes contain encoding strategy suggestion and personal imagery prompt',
    );
  });

  it('contains add_context with all 5 priority items', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_context (MEM-specific)');
    expect(prompt).toContain('Encoding strategy suggestions');
    expect(prompt).toContain('Personal imagery prompts');
    expect(prompt).toContain('Technique variations');
    expect(prompt).toContain('Competition tips');
    expect(prompt).toContain('System cross-references');
  });

  it('contains add_tags with mem:: namespace', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: add_tags (MEM-specific)');
    expect(prompt).toContain('`mem::`');
    expect(prompt).toContain('mem::method-of-loci');
    expect(prompt).toContain('mem::major-system');
    expect(prompt).toContain('mem::pao');
    expect(prompt).toContain('mem::competition');
    expect(prompt).toContain('mem::type::number');
  });

  it('contains fix_formatting with MEM CSS classes', () => {
    expect(prompt).toContain('ENHANCEMENT TYPE: fix_formatting (MEM-specific)');
    expect(prompt).toContain('fc-front');
    expect(prompt).toContain('fc-back');
    expect(prompt).toContain('fc-section');
    expect(prompt).toContain('fc-tag');
  });

  it('contains formatting flag rules for mnemonic notation, number/letter, ambiguous encoding', () => {
    expect(prompt).toContain('Inconsistent mnemonic notation');
    expect(prompt).toContain('Mismatched number/letter associations');
    expect(prompt).toContain('Ambiguous encoding');
  });

  it('does NOT contain formattingAdditionalRules (MEM has none)', () => {
    expect(MEM_ENHANCE_HOOK.formattingAdditionalRules).toBeUndefined();
  });

  it('uses default formattingSkipCriteria (MEM has no custom)', () => {
    expect(MEM_ENHANCE_HOOK.formattingSkipCriteria).toBeUndefined();
    // Default skip criteria from master-enhance-base
    expect(prompt).toContain('Card already uses `fc-*` HTML structure');
    expect(prompt).toContain('No formatting issues detected');
  });

  it('contains image_search_query section', () => {
    expect(prompt).toContain('image_search_query');
    expect(prompt).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(prompt).toContain('Return null');
  });

  it('contains OUTPUT FORMAT with mem:: namespace', () => {
    expect(prompt).toContain('OUTPUT FORMAT');
    expect(prompt).toContain('mem::');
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

describe('MEM Enhance — Cross-Domain Exclusion', () => {
  const prompt = buildMasterEnhancePrompt(MEM_ENHANCE_HOOK);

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

  it('does NOT contain other domain namespace prefixes (med::, stem-cs::, stem-m::, fin::, law::, arts::, skill::)', () => {
    expect(prompt).not.toContain('med::');
    expect(prompt).not.toContain('stem-cs::');
    expect(prompt).not.toContain('stem-m::');
    expect(prompt).not.toContain('fin::');
    expect(prompt).not.toContain('law::');
    expect(prompt).not.toContain('arts::');
    expect(prompt).not.toContain('skill::');
  });
});

// ---------------------------------------------------------------------------
// Few-shot example tests
// ---------------------------------------------------------------------------

describe('MEM Enhance — Few-Shot Examples', () => {
  it('has exactly 3 few-shot examples', () => {
    expect(MEM_ENHANCE_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('examples have domain-relevant names', () => {
    const names = MEM_ENHANCE_HOOK.fewShotExamples.map((e) => e.name);
    expect(names).toContain('major_system_number_image_html_upgrade');
    expect(names).toContain('well_formed_pao_card_skip');
    expect(names).toContain('incomplete_mapping_flag_html_upgrade');
  });

  it('examples contain domain-relevant card IDs', () => {
    const prompt = buildMasterEnhancePrompt(MEM_ENHANCE_HOOK);
    expect(prompt).toContain('mem-001');
    expect(prompt).toContain('mem-002');
    expect(prompt).toContain('mem-003');
  });

  it('examples include fc-* HTML in output', () => {
    const ex = MEM_ENHANCE_HOOK.fewShotExamples[0]!;
    const front = ex.output.enhanced_cards[0]!.front;
    expect(front).toContain('fc-front');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('MEM Enhance — User Message', () => {
  const cards = [
    {
      id: 'card-1',
      front: 'Major System: What image represents 42?',
      back: 'RaiN (R=4, N=2)',
      existing_tags: ['mem::major-system'],
      existing_notes: '',
    },
  ];
  const enhancements = {
    add_context: true,
    add_tags: true,
    fix_formatting: false,
  };

  it('contains domain label', () => {
    const message = buildEnhanceUserMessage(MEM_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('memory technique');
  });

  it('does NOT contain educational disclaimer (MEM has no userMessageExtra)', () => {
    const message = buildEnhanceUserMessage(MEM_ENHANCE_HOOK, cards, enhancements);
    expect(message).not.toContain('educational purposes only');
    expect(message).not.toContain('clinical decision-making');
  });

  it('contains card data as JSON', () => {
    const message = buildEnhanceUserMessage(MEM_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('card-1');
    expect(message).toContain('Major System');
    expect(message).toContain('"add_context": true');
    expect(message).toContain('"fix_formatting": false');
  });

  it('ends with JSON-only instruction', () => {
    const message = buildEnhanceUserMessage(MEM_ENHANCE_HOOK, cards, enhancements);
    expect(message).toContain('Output valid JSON only.');
  });
});

// ---------------------------------------------------------------------------
// Parity test — section-by-section comparison
// ---------------------------------------------------------------------------

describe('MEM Enhancement Prompt Parity', () => {
  const hookOutput = buildMasterEnhancePrompt(MEM_ENHANCE_HOOK);
  const monolithicOutput = buildEnhanceMemSystemPrompt();

  const hookSections = hookOutput.split(SEPARATOR).map((s) => s.trim());
  const monoSections = monolithicOutput.split(SEPARATOR).map((s) => s.trim());

  it('both outputs have the same number of sections', () => {
    expect(hookSections.length).toBe(monoSections.length);
  });

  it('Role preamble contains all expertise keywords', () => {
    const section = hookSections[0]!;
    expect(section).toContain('memory techniques flashcard enhancement specialist');
    expect(section).toContain('Method of Loci');
    expect(section).toContain('Major System');
    expect(section).toContain('PAO System');
    expect(section).toContain('Peg System');
    expect(section).toContain('Linking/Story Method');
    expect(section).toContain('Memory competition events');
    expect(section).toContain('Encoding principles');
  });

  it('Principles section contains MEM-specific Principle 3 triage reason', () => {
    const section = hookSections[1]!;
    expect(section).toContain(
      'existing notes contain encoding strategy suggestion and personal imagery prompt',
    );
    expect(section).toContain('MUST NOT alter the fundamental meaning');
  });

  it('add_context section contains all priority items from monolithic', () => {
    const section = hookSections[2]!;
    expect(section).toContain('Encoding strategy suggestions');
    expect(section).toContain('visualize a TIGER (T=1, G=7)');
    expect(section).toContain('Personal imagery prompts');
    expect(section).toContain('Technique variations');
    expect(section).toContain('Competition tips');
    expect(section).toContain('System cross-references');
    expect(section).toContain('Major System: 7=K,G');
  });

  it('add_tags section contains all tag categories from monolithic', () => {
    const section = hookSections[3]!;
    expect(section).toContain('mem::method-of-loci');
    expect(section).toContain('mem::major-system');
    expect(section).toContain('mem::pao');
    expect(section).toContain('mem::competition');
    expect(section).toContain('mem::type::number');
    expect(section).toContain('mem::type::name');
  });

  it('fix_formatting section contains MEM-specific flag rules', () => {
    const section = hookSections[4]!;
    expect(section).toContain('fc-front');
    expect(section).toContain('fc-back');
    expect(section).toContain('Inconsistent mnemonic notation');
    expect(section).toContain('Mismatched number/letter associations');
    expect(section).toContain('Ambiguous encoding');
  });

  it('image_search_query section contains MEM guidance', () => {
    const section = hookSections[5]!;
    expect(section).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
    expect(section).toContain('person walking through doorway memory palace');
    expect(section).toContain('abstract principles, definitions');
  });

  it('examples section is identical between hook and monolithic', () => {
    expect(hookSections[8]).toBe(monoSections[8]);
  });
});
