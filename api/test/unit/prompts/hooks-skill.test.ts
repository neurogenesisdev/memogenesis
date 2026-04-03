import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  SKILL_DOMAIN_HOOK,
  buildSkillOutputSchema,
  buildSkillUserMessage,
  detectSkillCategory,
  extractSpecificSkill,
} from '../../../src/lib/prompts/hooks/skill/skill-domain-hook';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('SKILL Hook Registry', () => {
  it('getHook returns SKILL_DOMAIN_HOOK for skill:skill', () => {
    const hook = getHook('skill', 'skill');
    expect(hook.hookKey).toBe('skill');
    expect(hook.displayName).toBe('Practical Skills');
    expect(hook.domain).toBe('skill');
  });

  it('getHookOptionsForUI returns 1 option for skill domain', () => {
    const options = getHookOptionsForUI('skill');
    expect(options).toHaveLength(1);
    expect(options[0]!.key).toBe('skill');
    expect(options[0]!.displayName).toBe('Practical Skills');
  });

  it('getHook throws for nonexistent skill hook', () => {
    expect(() => getHook('skill', 'nonexistent')).toThrow('Hook not found');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('SKILL Prompt Assembly', () => {
  const schema = buildSkillOutputSchema();
  const prompt = buildMasterPrompt(SKILL_DOMAIN_HOOK, undefined, schema);

  it('contains universal rules (atomicity, self-containment, source fidelity)', () => {
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('contains skill-specific card types', () => {
    expect(prompt).toContain('Situation -> Response Cards');
    expect(prompt).toContain('Pattern Recognition Cards');
    expect(prompt).toContain('Technique Cards');
    expect(prompt).toContain('Rule Cards');
    expect(prompt).toContain('Term Cards');
    expect(prompt).toContain('Equipment Cards');
    expect(prompt).toContain('Troubleshooting Cards');
    expect(prompt).toContain('Sequence Cards');
  });

  it('contains skill-specific actionable knowledge rule', () => {
    expect(prompt).toContain('Actionable Knowledge');
    expect(prompt).toContain('decision-making');
  });

  it('contains skill-specific safety rule', () => {
    expect(prompt).toContain('safety_note');
    expect(prompt).toContain('Safety First');
  });

  it('contains skill-specific unsuitable categories', () => {
    expect(prompt).toContain('requires_practice');
    expect(prompt).toContain('subjective_preference');
  });

  it('contains skill-specific tagging conventions', () => {
    expect(prompt).toContain('category::');
    expect(prompt).toContain('skill::chess');
    expect(prompt).toContain('type::situation');
    expect(prompt).toContain('difficulty::');
    expect(prompt).toContain('topic::');
  });

  it('contains image recommendation rules', () => {
    expect(prompt).toContain('image_recommended');
    expect(prompt).toContain('image_search_query');
  });

  it('contains cloze policy: avoid', () => {
    expect(prompt).toContain('CLOZE POLICY: AVOID');
  });

  it('contains domain-critical strings', () => {
    expect(prompt).toContain('situation_response');
    expect(prompt).toContain('equipment');
    expect(prompt).toContain('troubleshooting');
  });

  it('does NOT contain LANG content', () => {
    expect(prompt).not.toContain('<ruby>\u98DF<rt>\u305F</rt></ruby>');
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('furigana');
  });

  it('does NOT contain MEM content', () => {
    expect(prompt).not.toContain('requires_personal_imagery');
    expect(prompt).not.toContain('CRITICAL LIMITATION');
    expect(prompt).not.toContain('MEMORY DOMAIN CHECKLIST');
    expect(prompt).not.toContain('CLOZE POLICY: PROHIBITED');
  });

  it('does NOT contain GENERAL-specific content', () => {
    expect(prompt).not.toContain('Rule 4: Answer Length');
    expect(prompt).not.toContain('CLOZE POLICY: CONDITIONAL');
  });

  it('does NOT contain ARTS content', () => {
    expect(prompt).not.toContain('movement_card');
    expect(prompt).not.toContain('identification_card');
  });

  it('does NOT contain LAW content', () => {
    expect(prompt).not.toContain('bar_tested');
    expect(prompt).not.toContain('CLOZE POLICY: PREFERRED');
    expect(prompt).not.toContain('jurisdiction');
  });

  it('assembled prompt is under 5000 words', () => {
    const words = prompt.split(/\s+/).length;
    expect(words).toBeLessThan(5000);
  });

  it('contains all 3 few-shot examples', () => {
    expect(prompt).toContain('chess_situation_response');
    expect(prompt).toContain('cooking_situation_response');
    expect(prompt).toContain('unsuitable_requires_practice');
  });

  it('does not contain removed photography_technique example', () => {
    expect(prompt).not.toContain('photography_technique');
  });

  it('contains OUTPUT SCHEMA section with embedded JSON', () => {
    expect(prompt).toContain('## OUTPUT SCHEMA');
    expect(prompt).toContain('"skill_metadata"');
    expect(prompt).toContain('"specific_skill"');
    expect(prompt).toContain('"situation_context"');
    expect(prompt).toContain('"safety_note"');
    expect(prompt).toContain('"image_search_query"');
  });

  it('contains role preamble with domain name', () => {
    expect(prompt).toContain('Practical Skills');
    expect(prompt).toContain('flashcard generator');
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('buildSkillOutputSchema', () => {
  const schema = buildSkillOutputSchema();

  it('returns the inner schema without name/strict wrapper', () => {
    expect(schema).toHaveProperty('type', 'object');
    expect(schema).toHaveProperty('properties');
    expect(schema).toHaveProperty('required');
    expect(schema).not.toHaveProperty('name');
    expect(schema).not.toHaveProperty('strict');
  });

  it('includes cards and unsuitable_content arrays', () => {
    const required = schema['required'] as string[];
    expect(required).toContain('cards');
    expect(required).toContain('unsuitable_content');
  });

  it('includes skill_metadata with domain-specific fields', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const cardProps = s['properties']['cards']['items']['properties'];
    expect(cardProps).toHaveProperty('skill_metadata');
    const metaProps = cardProps['skill_metadata']['properties'];
    expect(metaProps).toHaveProperty('specific_skill');
    expect(metaProps).toHaveProperty('situation_context');
    expect(metaProps).toHaveProperty('safety_note');
    expect(metaProps).toHaveProperty('image_search_query');
    expect(metaProps).toHaveProperty('image_recommended');
    expect(metaProps).toHaveProperty('equipment_needed');
    expect(metaProps).toHaveProperty('common_mistakes');
  });

  it('unsuitable_content includes requires_practice reason', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    const unsuitableProps = s['properties']['unsuitable_content']['items']['properties'];
    const reasonEnum = unsuitableProps['reason']['enum'] as string[];
    expect(reasonEnum).toContain('requires_practice');
    expect(reasonEnum).toContain('subjective_preference');
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('buildSkillUserMessage', () => {
  it('includes content and default options', () => {
    const message = buildSkillUserMessage('Test content about chess.');
    expect(message).toContain('Test content about chess.');
    expect(message).toContain('skills/hobbies');
    expect(message).toContain('no limit');
    expect(message).toContain('basic');
    expect(message).toContain('intermediate');
    expect(message).toContain('auto-detect');
    expect(message).toContain('situation');
  });

  it('includes custom options', () => {
    const message = buildSkillUserMessage('Content.', {
      max_cards: 5,
      card_style: 'mixed',
      difficulty: 'advanced',
      include_context: false,
      category: 'cooking',
      include_safety_notes: false,
      include_common_mistakes: false,
    });
    expect(message).toContain('5');
    expect(message).toContain('mixed');
    expect(message).toContain('intermediate');
    expect(message).toContain('false');
    expect(message).toContain('cooking');
  });
});

// ---------------------------------------------------------------------------
// Helper tests
// ---------------------------------------------------------------------------

describe('SKILL helpers', () => {
  it('detectSkillCategory detects chess from content', () => {
    expect(detectSkillCategory('chess checkmate pawn bishop')).toBe('board_games');
  });

  it('detectSkillCategory detects cooking from content', () => {
    expect(detectSkillCategory('cook bake recipe oven temperature')).toBe('cooking');
  });

  it('detectSkillCategory returns other for unknown content', () => {
    expect(detectSkillCategory('lorem ipsum dolor sit amet')).toBe('other');
  });

  it('extractSpecificSkill finds chess', () => {
    expect(extractSpecificSkill('chess endgame strategy', 'board_games')).toBe('chess');
  });

  it('extractSpecificSkill falls back to category name', () => {
    expect(extractSpecificSkill('random content', 'cooking')).toBe('cooking');
  });
});
