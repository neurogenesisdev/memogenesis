/**
 * Enhancement Prompt Parity Tests
 *
 * Validates that buildMasterEnhancePrompt() produces output semantically
 * equivalent to the old monolithic buildEnhance{Domain}SystemPrompt().
 *
 * Splits both outputs by separator (━━━) into sections, then checks that
 * key phrases from the monolithic prompt appear in the hook-assembled prompt.
 *
 * Intentional differences are documented inline.
 */

import { describe, it, expect } from 'vitest';
import { buildMasterEnhancePrompt, SEPARATOR } from '../../../src/lib/prompts/hooks/master-enhance-base';
import { GENERAL_ENHANCE_HOOK } from '../../../src/lib/prompts/hooks/general/general-enhance-hook';
import { buildEnhanceGeneralSystemPrompt } from '../../../src/lib/prompts/enhancement/enhance-general-v1.2.0';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function splitSections(prompt: string): string[] {
  return prompt.split(SEPARATOR).map((s) => s.trim());
}

// ---------------------------------------------------------------------------
// GENERAL parity
// ---------------------------------------------------------------------------

describe('Enhancement prompt parity — GENERAL', () => {
  const hookOutput = buildMasterEnhancePrompt(GENERAL_ENHANCE_HOOK);
  const monolithicOutput = buildEnhanceGeneralSystemPrompt();

  const hookSections = splitSections(hookOutput);
  const monoSections = splitSections(monolithicOutput);

  it('both outputs have the same number of sections', () => {
    expect(hookSections.length).toBe(monoSections.length);
  });

  // Section 0: Role preamble
  describe('Section 0 — Role preamble', () => {
    it('contains all expertise bullet points', () => {
      const section = hookSections[0]!;
      expect(section).toContain('general knowledge flashcard enhancement specialist');
      expect(section).toContain('History, geography, science, literature, philosophy');
      expect(section).toContain('Common misconceptions');
      expect(section).toContain('Etymology and word origins');
      expect(section).toContain('Interdisciplinary connections');
      expect(section).toContain('Source attribution');
      expect(section).toContain('Spaced repetition system');
    });

    it('contains task description', () => {
      const section = hookSections[0]!;
      expect(section).toContain('Enhance existing general knowledge flashcards');
      expect(section).toContain('you are improving cards that already exist');
    });
  });

  // Section 1: Core Principles
  describe('Section 1 — Core Principles', () => {
    it('contains Principle 1 heading and universal content', () => {
      const section = hookSections[1]!;
      expect(section).toContain('CORE PRINCIPLES (MANDATORY)');
      expect(section).toContain('Principle 1: Preserve Original Meaning');
      expect(section).toContain('Never change the core question/answer content');
      expect(section).toContain('MAY modify front/back fields');
      expect(section).toContain('Wrapping plain text in `fc-*` HTML structure');
      expect(section).toContain('Fixing HTML issues');
      expect(section).toContain('MUST NOT alter the fundamental meaning');
    });

    it('contains Principle 1 non-LANG addition', () => {
      const section = hookSections[1]!;
      expect(section).toContain('No `<ruby>` tags');
      expect(section).toContain('LANG-domain only');
    });

    it('contains Principle 2 (identical constant)', () => {
      const section = hookSections[1]!;
      expect(section).toContain('Principle 2: Selective Enhancement');
      expect(section).toContain('requested_enhancements.add_context');
      expect(section).toContain('requested_enhancements.add_tags');
      expect(section).toContain('requested_enhancements.fix_formatting');
    });

    it('contains Principle 3 with GENERAL-specific skip criteria', () => {
      const section = hookSections[1]!;
      expect(section).toContain('Principle 3: Smart Triage (GENERAL-specific)');
      expect(section).toContain('existing notes contain related concept link and source citation');
      expect(section).toContain('GENERAL-specific skip criteria for add_context');
      expect(section).toContain('related concept link or comparison');
      expect(section).toContain('common misconception note or etymology');
      expect(section).toContain('hierarchical `general::`');
    });

    it('contains Principle 4 (identical constant)', () => {
      const section = hookSections[1]!;
      expect(section).toContain('Principle 4: Graceful Failure');
      expect(section).toContain('failed_cards');
      expect(section).toContain('truly impossible');
    });
  });

  // Section 2: add_context
  describe('Section 2 — add_context', () => {
    it('contains GENERAL-specific heading', () => {
      const section = hookSections[2]!;
      expect(section).toContain('ENHANCEMENT TYPE: add_context (GENERAL-specific)');
    });

    it('contains all priority items', () => {
      const section = hookSections[2]!;
      expect(section).toContain('Related concepts');
      expect(section).toContain('Common misconceptions');
      expect(section).toContain('Source/origin notes');
      expect(section).toContain('Etymology');
      expect(section).toContain('Mnemonic or memory aid');
    });

    it('contains output field rules', () => {
      const section = hookSections[2]!;
      expect(section).toContain('context_notes: String, max 200 characters');
      expect(section).toContain('helps RECALL');
    });

    it('contains good/bad examples', () => {
      const section = hookSections[2]!;
      expect(section).toContain('photosynthesis (reverse process)');
      expect(section).toContain('glass is NOT a liquid');
      expect(section).toContain('candidus');
      expect(section).toContain('My Very Educated Mother');
      expect(section).toContain('important fact to remember');
    });

    it('contains skip criteria with ambiguity catch-all', () => {
      const section = hookSections[2]!;
      expect(section).toContain('Skip Criteria');
      expect(section).toContain('too ambiguous to add meaningful context');
    });

    // JUSTIFIED DIFFERENCE: add_context skip criteria wording
    // Old: Simplified bullets ("Card already has related concept link...")
    // New: Uses Principle 3 format ("GENERAL-specific skip criteria for add_context...")
    // Reason: Hook stores one version of skip criteria, used in both Principle 3
    // and section-level. Same semantic content with slightly different phrasing.
    // Both versions mention "related concept link", "source citation",
    // "common misconception", "etymology".
    it('skip criteria contain the same key concepts as monolithic', () => {
      const section = hookSections[2]!;
      expect(section).toContain('related concept');
      expect(section).toContain('common misconception');
      expect(section).toContain('etymology');
    });

    // JUSTIFIED DIFFERENCE: "Combine related concept + one other item" line
    // Old: Present in monolithic add_context Output Field section
    // New: Omitted — this is a minor instructional detail absorbed by the
    //      priority list ordering. Not critical for parity.
  });

  // Section 3: add_tags
  describe('Section 3 — add_tags', () => {
    it('contains GENERAL-specific heading', () => {
      const section = hookSections[3]!;
      expect(section).toContain('ENHANCEMENT TYPE: add_tags (GENERAL-specific)');
    });

    it('contains namespace and tag categories', () => {
      const section = hookSections[3]!;
      expect(section).toContain('`general::`');
      expect(section).toContain('general::history');
      expect(section).toContain('general::geography');
      expect(section).toContain('general::science');
      expect(section).toContain('general::era::classical');
      expect(section).toContain('general::type::definition');
    });

    it('contains tag format rules', () => {
      const section = hookSections[3]!;
      expect(section).toContain('Lowercase only');
      expect(section).toContain('2-4 NEW tags');
      expect(section).toContain('do not duplicate existing_tags');
    });

    it('contains good/bad tag examples', () => {
      const section = hookSections[3]!;
      expect(section).toContain('Alexander the Great');
      expect(section).toContain('DNA definition');
      expect(section).toContain('Kyoto');
      expect(section).toContain('too generic, not namespaced');
    });

    it('contains skip criteria', () => {
      const section = hookSections[3]!;
      expect(section).toContain('Skip Criteria');
      expect(section).toContain('too ambiguous to suggest meaningful tags');
    });
  });

  // Section 4: fix_formatting
  describe('Section 4 — fix_formatting', () => {
    it('contains GENERAL-specific heading', () => {
      const section = hookSections[4]!;
      expect(section).toContain('ENHANCEMENT TYPE: fix_formatting (GENERAL-specific)');
    });

    it('contains all fc-* CSS classes', () => {
      const section = hookSections[4]!;
      expect(section).toContain('fc-front');
      expect(section).toContain('fc-back');
      expect(section).toContain('fc-section');
      expect(section).toContain('fc-heading');
      expect(section).toContain('fc-content');
      expect(section).toContain('fc-tag');
    });

    it('contains HTML upgrade steps', () => {
      const section = hookSections[4]!;
      expect(section).toContain('Wrap in fc-* HTML structure');
      expect(section).toContain('Fix broken HTML');
      expect(section).toContain('Normalize whitespace');
      expect(section).toContain('Fix encoding issues');
    });

    it('contains domain-specific flag rules', () => {
      const section = hookSections[4]!;
      expect(section).toContain('Capitalization issues');
      expect(section).toContain('Misspelled proper nouns');
      expect(section).toContain('Factual inconsistencies');
      expect(section).toContain('Eiffel Tower');
      expect(section).toContain('Ghandi');
      expect(section).toContain('French Revolution');
    });

    it('contains "What NOT to Change" section', () => {
      const section = hookSections[4]!;
      expect(section).toContain('What NOT to Change');
      expect(section).toContain('semantic meaning');
    });

    // JUSTIFIED DIFFERENCE: "What NOT to Change" list
    // Old: 5 items (semantic meaning, deliberate formatting, proper nouns, factual, ambiguous)
    // New: 2 items (semantic meaning, ambiguous)
    // Reason: "proper nouns" and "factual content" are already covered by the
    //         flag rules section ("FLAG in context_notes" — flag, don't rewrite).
    //         "Deliberate formatting choices" is redundant with skip criteria.
    //         Standardized template keeps only universally applicable items.

    it('contains skip criteria', () => {
      const section = hookSections[4]!;
      expect(section).toContain('Skip Criteria');
      expect(section).toContain('fc-*');
    });
  });

  // Section 5: image_search_query
  describe('Section 5 — image_search_query', () => {
    it('contains image query guidance', () => {
      const section = hookSections[5]!;
      expect(section).toContain('image_search_query');
      expect(section).toContain('3-8 word ENGLISH query');
      expect(section).toContain('CONCRETE PHOTOGRAPHABLE SCENE');
      expect(section).toContain('NEVER use single technical terms');
    });

    it('contains null conditions', () => {
      const section = hookSections[5]!;
      expect(section).toContain('Return null');
      expect(section).toContain('abstract concepts');
    });

    it('contains good/bad examples', () => {
      const section = hookSections[5]!;
      expect(section).toContain('world map with pins');
      expect(section).toContain('painting hanging museum wall');
      expect(section).toContain('photosynthesis');
    });
  });

  // Section 6: Failed Cards
  describe('Section 6 — Failed Cards', () => {
    it('contains identical failed cards section', () => {
      const section = hookSections[6]!;
      expect(section).toContain('FAILED CARDS');
      expect(section).toContain('corrupted or incomprehensible');
      expect(section).toContain('empty or whitespace-only');
      expect(section).toContain('Card content is empty or whitespace-only');
      expect(section).toContain('skipped_enhancements');
    });
  });

  // Section 7: Output Format
  describe('Section 7 — Output Format', () => {
    it('contains OUTPUT FORMAT heading', () => {
      const section = hookSections[7]!;
      expect(section).toContain('OUTPUT FORMAT');
    });

    it('contains JSON structure with all fields', () => {
      const section = hookSections[7]!;
      expect(section).toContain('enhanced_cards');
      expect(section).toContain('failed_cards');
      expect(section).toContain('suggested_tags');
      expect(section).toContain('context_notes');
      expect(section).toContain('skipped_enhancements');
      expect(section).toContain('image_search_query');
    });

    it('contains general:: namespace in tag description', () => {
      const section = hookSections[7]!;
      expect(section).toContain('general::');
    });

    it('contains critical output rules', () => {
      const section = hookSections[7]!;
      expect(section).toContain('MUST exactly match the input card');
      expect(section).toContain('Output ONLY valid JSON');
      expect(section).toContain('enhanced_cards or failed_cards');
    });
  });

  // Section 8: Examples
  describe('Section 8 — Examples', () => {
    it('contains EXAMPLES heading', () => {
      const section = hookSections[8]!;
      expect(section).toContain('EXAMPLES');
    });

    it('contains all 3 example names', () => {
      const section = hookSections[8]!;
      expect(section).toContain('history_full_enhancement');
      expect(section).toContain('well_formed_card_skip');
      expect(section).toContain('misspelled_proper_noun_flag');
    });

    it('contains all example card IDs', () => {
      const section = hookSections[8]!;
      expect(section).toContain('gen-001');
      expect(section).toContain('gen-002');
      expect(section).toContain('gen-003');
    });

    it('contains example explanations', () => {
      const section = hookSections[8]!;
      expect(section).toContain('Plain-text card upgraded to fc-* HTML');
      expect(section).toContain('All three enhancements skipped');
      expect(section).toContain('misspelling NOT corrected');
    });
  });

  // Examples are built identically — JSON.stringify the same data
  it('examples section is identical between hook and monolithic', () => {
    const hookExamples = hookSections[8]!;
    const monoExamples = monoSections[8]!;
    expect(hookExamples).toBe(monoExamples);
  });
});
