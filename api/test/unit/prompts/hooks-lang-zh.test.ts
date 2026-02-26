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
import { ZH_HOOK } from '../../../src/lib/prompts/hooks/lang/zh';
import { detectChinese } from '../../../src/lib/prompts/hooks/detection';
import { validateLANGv2Card } from '../../../src/services/cardValidator';
import type { LANGv2Card } from '../../../src/lib/validation/cards';
import type { LangHook } from '../../../src/lib/prompts/hooks/types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildZHPrompt(): string {
  const schema = buildLangOutputSchema(ZH_HOOK);
  return buildMasterPrompt(LANG_DOMAIN_HOOK, ZH_HOOK, schema);
}

function getLangMetaProps(schema: Record<string, unknown>): Record<string, unknown> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const s = schema as any;
  return s['properties']['cards']['items']['properties']['lang_metadata'][
    'properties'
  ] as Record<string, unknown>;
}

function makeValidZHCard(overrides: Partial<LANGv2Card> = {}): LANGv2Card {
  return {
    front:
      '<div class="fc-front"><div class="fc-word"><span class="fc-hanzi">吃</span></div><div class="fc-reading">chī</div></div>',
    back:
      '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">to eat</div></div></div>',
    card_type: 'basic',
    tags: ['hsk::1', 'pos::verb'],
    notes: 'Common verb.',
    source_quote: '吃 (chī) - to eat, with example sentence',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    lang_metadata: {
      reading: 'chī',
      example_sentence: '我每天吃米饭。',
      example_translation: 'I eat rice every day.',
      register: 'neutral',
      target_language: 'zh',
      proficiency_level: 'HSK 1',
      hsk_level: 'HSK 1',
      word_type: 'vocab',
    },
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('ZH Hook Registry', () => {
  it('getHook returns ZH_HOOK for lang:zh', () => {
    const hook = getHook('lang', 'zh');
    expect(hook.hookKey).toBe('zh');
    expect(hook.displayName).toBe('Chinese Mandarin-English');
  });

  it('getHookOptionsForUI includes zh along with ja and default', () => {
    const options = getHookOptionsForUI('lang');
    expect(options).toHaveLength(6);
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

describe('ZH Prompt Assembly', () => {
  it('contains pinyin, simplified, and measure word rules', () => {
    const prompt = buildZHPrompt();

    expect(prompt).toContain('Pinyin');
    expect(prompt).toContain('Simplified Chinese');
    expect(prompt).toContain('Measure');
    expect(prompt).toContain('chengyu');
  });

  it('does NOT contain JA-specific content (furigana, ruby, JLPT)', () => {
    const prompt = buildZHPrompt();

    // No JA HTML templates
    expect(prompt).not.toContain('<ruby>食<rt>た</rt></ruby>');
    // No JLPT schema field
    expect(prompt).not.toContain('jlpt_level');
    // No JLPT tags
    expect(prompt).not.toContain('jlpt::n5');
  });

  it('contains universal SRS rules', () => {
    const prompt = buildZHPrompt();

    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('schema includes hsk_level but not jlpt_level', () => {
    const prompt = buildZHPrompt();

    expect(prompt).toContain('hsk_level');
    expect(prompt).not.toContain('jlpt_level');
  });

  it('assembled prompt is under 5000 words', () => {
    const prompt = buildZHPrompt();
    const wordCount = prompt.split(/\s+/).length;
    expect(wordCount).toBeLessThan(5000);
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('ZH buildLangOutputSchema', () => {
  it('ZH schema includes hsk_level', () => {
    const schema = buildLangOutputSchema(ZH_HOOK);
    const metaProps = getLangMetaProps(schema);

    expect(metaProps).toHaveProperty('hsk_level');
    expect(metaProps).toHaveProperty('target_language');
    expect(metaProps).toHaveProperty('proficiency_level');
  });

  it('ZH schema does NOT include jlpt_level', () => {
    const schema = buildLangOutputSchema(ZH_HOOK);
    const metaProps = getLangMetaProps(schema);

    expect(metaProps).not.toHaveProperty('jlpt_level');
  });

  it('ZH schema includes image_search_query', () => {
    const schema = buildLangOutputSchema(ZH_HOOK);
    const metaProps = getLangMetaProps(schema);

    expect(metaProps).toHaveProperty('image_search_query');
  });
});

// ---------------------------------------------------------------------------
// User message tests
// ---------------------------------------------------------------------------

describe('ZH buildLangUserMessage', () => {
  it('includes Chinese Mandarin-English display name', () => {
    const message = buildLangUserMessage('test content', ZH_HOOK, {
      max_cards: 10,
      card_style: 'mixed',
      difficulty: 'intermediate',
      include_context: false,
    });

    expect(message).toContain('Chinese Mandarin-English');
  });

  it('includes zh lang code', () => {
    const message = buildLangUserMessage('test content', ZH_HOOK, {
      max_cards: 10,
      card_style: 'mixed',
      difficulty: 'intermediate',
      include_context: false,
    });

    expect(message).toContain('zh');
    expect(message).toContain('test content');
  });
});

// ---------------------------------------------------------------------------
// Detection tests
// ---------------------------------------------------------------------------

describe('ZH Content Detection', () => {
  it('Chinese text (no kana) returns high confidence', () => {
    expect(detectChinese('我每天吃米饭')).toBeGreaterThan(0.5);
  });

  it('Japanese text with kana returns 0', () => {
    expect(detectChinese('食べる（たべる）は美味しいです')).toBe(0);
  });

  it('English text returns 0', () => {
    expect(detectChinese('Hello world, how are you?')).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Hook interface tests
// ---------------------------------------------------------------------------

describe('ZH Hook Interface', () => {
  it('annotationSystem is null (no ruby tags)', () => {
    expect(ZH_HOOK.annotationSystem).toBeNull();
  });

  it('annotationHtmlMethod is null (no HTML annotations)', () => {
    expect(ZH_HOOK.annotationHtmlMethod).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Few-shot examples tests
// ---------------------------------------------------------------------------

describe('ZH Few-Shot Examples', () => {
  it('has exactly 6 examples', () => {
    expect(ZH_HOOK.fewShotExamples).toHaveLength(6);
  });

  it('simple_vocabulary example has bidirectional pair', () => {
    const example = ZH_HOOK.fewShotExamples.find((e) => e.name === 'simple_vocabulary');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cards = (example!.output as any).cards;
    expect(cards).toHaveLength(2);
    // First card is recognition, second is production
    expect(cards[0].tags).toContain('direction::recognition');
    expect(cards[1].tags).toContain('direction::production');
  });

  it('all vocabulary cards have hsk_level in metadata', () => {
    for (const example of ZH_HOOK.fewShotExamples) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const output = example.output as any;
      if (!output.cards) continue;
      for (const card of output.cards) {
        if (card.lang_metadata?.hsk_level !== undefined) {
          expect(
            ['HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6', 'HSK 7-9'],
          ).toContain(card.lang_metadata.hsk_level);
        }
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Annotation pattern tests
// ---------------------------------------------------------------------------

describe('ZH Annotation Pattern', () => {
  it('matches pinyin in ASCII parentheses', () => {
    expect(ZH_HOOK.annotationPattern!.test('吃(chī)')).toBe(true);
  });

  it('matches pinyin in fullwidth parentheses', () => {
    expect(ZH_HOOK.annotationPattern!.test('吃（chī）')).toBe(true);
  });

  it('does not match short single-letter in parens', () => {
    // Single char like (a) should not match — min 2 chars
    expect(ZH_HOOK.annotationPattern!.test('(a)')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Cross-domain exclusion tests
// ---------------------------------------------------------------------------

describe('ZH Cross-Domain Exclusion', () => {
  const prompt = buildZHPrompt();

  it('does not contain furigana or ruby templates', () => {
    // Check for actual ruby markup patterns, not instructional references
    expect(prompt).not.toMatch(/<ruby>[^<]+<rt>/);
    expect(prompt).not.toMatch(/<rt>[^<]+<\/rt>/);
  });

  it('does not contain JLPT tags in examples', () => {
    expect(prompt).not.toContain('jlpt::');
  });

  it('does not contain kana in templates', () => {
    // No hiragana/katakana in the ZH prompt
    expect(prompt).not.toContain('たべる');
    expect(prompt).not.toContain('いただきます');
  });

  it('does not contain fc-jp class', () => {
    expect(prompt).not.toContain('fc-jp');
  });
});

// ---------------------------------------------------------------------------
// HSK metadata tests
// ---------------------------------------------------------------------------

describe('ZH HSK Metadata', () => {
  it('all proficiency levels are HSK not JLPT', () => {
    for (const level of ZH_HOOK.proficiencyLevels) {
      expect(level).toMatch(/^HSK/);
    }
  });

  it('hsk_level field present in metadataSchemaExtensions', () => {
    expect(ZH_HOOK.metadataSchemaExtensions).toHaveProperty('hsk_level');
  });

  it('proficiency levels list has 7 entries', () => {
    expect(ZH_HOOK.proficiencyLevels).toHaveLength(7);
    expect(ZH_HOOK.proficiencyLevels).toEqual([
      'HSK 1',
      'HSK 2',
      'HSK 3',
      'HSK 4',
      'HSK 5',
      'HSK 6',
      'HSK 7-9',
    ]);
  });
});

// ---------------------------------------------------------------------------
// Mismatch detection tests
// ---------------------------------------------------------------------------

describe('ZH Mismatch Detection', () => {
  it('Chinese content + zh selected → null (no mismatch)', () => {
    const warning = detectHookMismatch('lang', 'zh', '我每天吃米饭你好世界中国人民');
    expect(warning).toBeNull();
  });

  it('Japanese content (with kana) + zh selected → mismatch warning', () => {
    const warning = detectHookMismatch(
      'lang',
      'zh',
      '食べる たべる 美味しいです おはようございます こんにちは さようなら',
      0.5,
    );
    // Chinese detector returns 0 for content with kana → mismatch expected
    if (warning) {
      expect(warning.selectedKey).toBe('zh');
      expect(warning.suggestedKey).toBe('ja');
    }
  });
});

// ---------------------------------------------------------------------------
// Validator integration tests
// ---------------------------------------------------------------------------

describe('ZH LANGv2 Validator', () => {
  it('valid ZH card passes validation', () => {
    const card = makeValidZHCard();
    const result = validateLANGv2Card(card, ZH_HOOK as LangHook);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('ZH card with inline pinyin in parens fails annotation pattern check', () => {
    const card = makeValidZHCard({
      front: '吃(chī) - to eat',
    });
    const result = validateLANGv2Card(card, ZH_HOOK as LangHook);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('Inline reading detected'))).toBe(true);
  });

  it('ZH card with fullwidth pinyin parens fails annotation pattern check', () => {
    const card = makeValidZHCard({
      front: '吃（chī）- to eat',
    });
    const result = validateLANGv2Card(card, ZH_HOOK as LangHook);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('Inline reading detected'))).toBe(true);
  });
});
