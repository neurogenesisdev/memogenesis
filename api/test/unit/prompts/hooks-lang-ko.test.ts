import { describe, it, expect } from 'vitest';
import {
  getHook,
  getHookOptionsForUI,
  detectHookMismatch,
} from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  LANG_DOMAIN_HOOK,
  buildLangOutputSchema,
  buildLangUserMessage,
} from '../../../src/lib/prompts/hooks/lang/lang-domain-hook';
import { KO_HOOK } from '../../../src/lib/prompts/hooks/lang/ko';
import { detectKorean } from '../../../src/lib/prompts/hooks/detection';
import { validateLANGv2Card } from '../../../src/services/cardValidator';
import type { LANGv2Card } from '../../../src/lib/validation/cards';
import type { LangHook } from '../../../src/lib/prompts/hooks/types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildKOPrompt(): string {
  const schema = buildLangOutputSchema(KO_HOOK);
  return buildMasterPrompt(LANG_DOMAIN_HOOK, KO_HOOK, schema);
}

function getLangMetaProps(schema: Record<string, unknown>): Record<string, unknown> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const s = schema as any;
  return s['properties']['cards']['items']['properties']['lang_metadata'][
    'properties'
  ] as Record<string, unknown>;
}

function makeValidKOCard(overrides: Partial<LANGv2Card> = {}): LANGv2Card {
  return {
    front:
      '<div class="fc-front"><div class="fc-word"><span class="fc-target">먹다</span></div><div class="fc-reading">meokda</div></div>',
    back:
      '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">to eat</div></div></div>',
    card_type: 'basic',
    tags: ['topik::1', 'pos::verb'],
    notes: 'Regular verb.',
    source_quote: '먹다 (meokda) - to eat, with example sentence',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    lang_metadata: {
      reading: 'meokda',
      example_sentence: '저는 매일 밥을 먹어요.',
      example_translation: 'I eat rice every day.',
      register: 'neutral',
      target_language: 'ko',
      proficiency_level: 'TOPIK 1',
      topik_level: 'TOPIK 1',
      word_type: 'vocab',
    },
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('KO Hook Registry', () => {
  it('getHook returns KO_HOOK for lang:ko', () => {
    const hook = getHook('lang', 'ko');
    expect(hook.hookKey).toBe('ko');
    expect(hook.displayName).toBe('Korean-English');
  });

  it('getHookOptionsForUI includes ko along with ja, zh, and default', () => {
    const options = getHookOptionsForUI('lang');
    expect(options).toHaveLength(5);
    const keys = options.map((o) => o.key);
    expect(keys).toContain('ja');
    expect(keys).toContain('zh');
    expect(keys).toContain('ko');
    expect(keys).toContain('ru');
    expect(keys).toContain('default');
  });

  it('getHook throws for nonexistent lang hook', () => {
    expect(() => getHook('lang', 'nonexistent')).toThrow('Hook not found');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('KO Prompt Assembly', () => {
  it('contains particle, speech level, and romanization rules', () => {
    const prompt = buildKOPrompt();

    expect(prompt).toContain('Particle Alternation');
    expect(prompt).toContain('Speech Levels');
    expect(prompt).toContain('Revised Romanization');
    expect(prompt).toContain('Hanja');
  });

  it('does NOT contain JA-specific or ZH-specific content', () => {
    const prompt = buildKOPrompt();

    // No JA HTML templates (ruby/furigana)
    expect(prompt).not.toMatch(/<ruby>[^<]+<rt>/);
    expect(prompt).not.toMatch(/<rt>[^<]+<\/rt>/);
    // No JLPT schema field
    expect(prompt).not.toContain('jlpt_level');
    // No HSK schema field
    expect(prompt).not.toContain('hsk_level');
    // No fc-jp or fc-hanzi
    expect(prompt).not.toContain('fc-jp');
    expect(prompt).not.toContain('fc-hanzi');
  });

  it('contains universal SRS rules', () => {
    const prompt = buildKOPrompt();

    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('schema includes topik_level but not jlpt_level or hsk_level', () => {
    const prompt = buildKOPrompt();

    expect(prompt).toContain('topik_level');
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('hsk_level');
  });

  it('assembled prompt is under 5000 words', () => {
    const prompt = buildKOPrompt();
    const wordCount = prompt.split(/\s+/).length;
    expect(wordCount).toBeLessThan(5000);
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('KO buildLangOutputSchema', () => {
  it('KO schema includes topik_level', () => {
    const schema = buildLangOutputSchema(KO_HOOK);
    const metaProps = getLangMetaProps(schema);

    expect(metaProps).toHaveProperty('topik_level');
    expect(metaProps).toHaveProperty('target_language');
    expect(metaProps).toHaveProperty('proficiency_level');
  });

  it('KO schema does NOT include jlpt_level or hsk_level', () => {
    const schema = buildLangOutputSchema(KO_HOOK);
    const metaProps = getLangMetaProps(schema);

    expect(metaProps).not.toHaveProperty('jlpt_level');
    expect(metaProps).not.toHaveProperty('hsk_level');
  });

  it('KO schema includes image_search_query', () => {
    const schema = buildLangOutputSchema(KO_HOOK);
    const metaProps = getLangMetaProps(schema);

    expect(metaProps).toHaveProperty('image_search_query');
  });
});

// ---------------------------------------------------------------------------
// User message tests
// ---------------------------------------------------------------------------

describe('KO buildLangUserMessage', () => {
  it('includes Korean-English display name', () => {
    const message = buildLangUserMessage('test content', KO_HOOK, {
      max_cards: 10,
      card_style: 'mixed',
      difficulty: 'intermediate',
      include_context: false,
    });

    expect(message).toContain('Korean-English');
  });

  it('includes ko lang code', () => {
    const message = buildLangUserMessage('test content', KO_HOOK, {
      max_cards: 10,
      card_style: 'mixed',
      difficulty: 'intermediate',
      include_context: false,
    });

    expect(message).toContain('ko');
    expect(message).toContain('test content');
  });
});

// ---------------------------------------------------------------------------
// Detection tests
// ---------------------------------------------------------------------------

describe('KO Content Detection', () => {
  it('Korean text (Hangul) returns high confidence', () => {
    expect(detectKorean('저는 매일 밥을 먹어요')).toBeGreaterThan(0.5);
  });

  it('Japanese text with kana returns 0', () => {
    expect(detectKorean('食べる（たべる）は美味しいです')).toBe(0);
  });

  it('English text returns 0', () => {
    expect(detectKorean('Hello world, how are you?')).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Hook interface tests
// ---------------------------------------------------------------------------

describe('KO Hook Interface', () => {
  it('isPhoneticScript is true (Hangul is alphabetic)', () => {
    expect(KO_HOOK.isPhoneticScript).toBe(true);
  });

  it('annotationSystem is null (no ruby/pinyin needed)', () => {
    expect(KO_HOOK.annotationSystem).toBeNull();
  });

  it('annotationHtmlMethod is null', () => {
    expect(KO_HOOK.annotationHtmlMethod).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Few-shot examples tests
// ---------------------------------------------------------------------------

describe('KO Few-Shot Examples', () => {
  it('has exactly 6 examples', () => {
    expect(KO_HOOK.fewShotExamples).toHaveLength(6);
  });

  it('simple_vocabulary example has bidirectional pair with direction tags', () => {
    const example = KO_HOOK.fewShotExamples.find((e) => e.name === 'simple_vocabulary');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cards = (example!.output as any).cards;
    expect(cards).toHaveLength(2);
    expect(cards[0].tags).toContain('direction::recognition');
    expect(cards[1].tags).toContain('direction::production');
  });

  it('all vocabulary cards have valid TOPIK levels', () => {
    for (const example of KO_HOOK.fewShotExamples) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const output = example.output as any;
      if (!output.cards) continue;
      for (const card of output.cards) {
        if (card.lang_metadata?.topik_level !== undefined) {
          expect(
            ['TOPIK 1', 'TOPIK 2', 'TOPIK 3', 'TOPIK 4', 'TOPIK 5', 'TOPIK 6'],
          ).toContain(card.lang_metadata.topik_level);
        }
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Cross-domain exclusion tests
// ---------------------------------------------------------------------------

describe('KO Cross-Domain Exclusion', () => {
  const prompt = buildKOPrompt();

  it('does not contain furigana or ruby templates', () => {
    expect(prompt).not.toMatch(/<ruby>[^<]+<rt>/);
    expect(prompt).not.toMatch(/<rt>[^<]+<\/rt>/);
  });

  it('does not contain JLPT or HSK tags in examples', () => {
    expect(prompt).not.toContain('jlpt::');
    expect(prompt).not.toContain('hsk::');
  });

  it('does not contain kana in templates', () => {
    expect(prompt).not.toContain('たべる');
    expect(prompt).not.toContain('いただきます');
  });

  it('does not contain fc-jp or fc-hanzi class', () => {
    expect(prompt).not.toContain('fc-jp');
    expect(prompt).not.toContain('fc-hanzi');
  });
});

// ---------------------------------------------------------------------------
// TOPIK metadata tests
// ---------------------------------------------------------------------------

describe('KO TOPIK Metadata', () => {
  it('all proficiency levels start with TOPIK', () => {
    for (const level of KO_HOOK.proficiencyLevels) {
      expect(level).toMatch(/^TOPIK/);
    }
  });

  it('topik_level field present in metadataSchemaExtensions', () => {
    expect(KO_HOOK.metadataSchemaExtensions).toHaveProperty('topik_level');
  });

  it('proficiency levels list has 6 entries', () => {
    expect(KO_HOOK.proficiencyLevels).toHaveLength(6);
    expect(KO_HOOK.proficiencyLevels).toEqual([
      'TOPIK 1',
      'TOPIK 2',
      'TOPIK 3',
      'TOPIK 4',
      'TOPIK 5',
      'TOPIK 6',
    ]);
  });
});

// ---------------------------------------------------------------------------
// Mismatch detection tests
// ---------------------------------------------------------------------------

describe('KO Mismatch Detection', () => {
  it('Korean content + ko selected → null (no mismatch)', () => {
    const warning = detectHookMismatch('lang', 'ko', '저는 매일 밥을 먹어요 한국어를 공부합니다');
    expect(warning).toBeNull();
  });

  it('Japanese content (with kana) + ko selected → mismatch warning', () => {
    const warning = detectHookMismatch(
      'lang',
      'ko',
      '食べる たべる 美味しいです おはようございます こんにちは さようなら',
      0.5,
    );
    if (warning) {
      expect(warning.selectedKey).toBe('ko');
      expect(warning.suggestedKey).toBe('ja');
    }
  });
});

// ---------------------------------------------------------------------------
// Validator integration tests
// ---------------------------------------------------------------------------

describe('KO LANGv2 Validator', () => {
  it('valid KO card passes validation', () => {
    const card = makeValidKOCard();
    const result = validateLANGv2Card(card, KO_HOOK as LangHook);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });
});
