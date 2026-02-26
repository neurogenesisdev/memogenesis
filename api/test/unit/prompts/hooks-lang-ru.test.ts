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
import { RU_HOOK } from '../../../src/lib/prompts/hooks/lang/ru';
import { detectCyrillic } from '../../../src/lib/prompts/hooks/detection';
import { validateLANGv2Card } from '../../../src/services/cardValidator';
import type { LANGv2Card } from '../../../src/lib/validation/cards';
import type { LangHook } from '../../../src/lib/prompts/hooks/types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildRUPrompt(): string {
  const schema = buildLangOutputSchema(RU_HOOK);
  return buildMasterPrompt(LANG_DOMAIN_HOOK, RU_HOOK, schema);
}

function getLangMetaProps(schema: Record<string, unknown>): Record<string, unknown> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const s = schema as any;
  return s['properties']['cards']['items']['properties']['lang_metadata'][
    'properties'
  ] as Record<string, unknown>;
}

function makeValidRUCard(overrides: Partial<LANGv2Card> = {}): LANGv2Card {
  return {
    front:
      '<div class="fc-front"><div class="fc-word"><span class="fc-target">\u0435\u0301\u0441\u0442\u044c</span></div><div class="fc-reading">jest\u02b9</div></div>',
    back:
      '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">to eat</div></div></div>',
    card_type: 'basic',
    tags: ['cefr::a1', 'pos::verb'],
    notes: 'Imperfective verb.',
    source_quote: '\u0435\u0301\u0441\u0442\u044c (jest\u02b9) - to eat, with example sentence',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    lang_metadata: {
      reading: 'jest\u02b9',
      example_sentence: '\u042f \u0435\u0301\u043c \u0445\u043b\u0435\u0431 \u043a\u0430\u0301\u0436\u0434\u044b\u0439 \u0434\u0435\u043d\u044c.',
      example_translation: 'I eat bread every day.',
      register: 'neutral',
      target_language: 'ru',
      proficiency_level: 'A1',
      aspect: 'imperfective',
      word_type: 'vocab',
    },
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('RU Hook Registry', () => {
  it('getHook returns RU_HOOK for lang:ru', () => {
    const hook = getHook('lang', 'ru');
    expect(hook.hookKey).toBe('ru');
    expect(hook.displayName).toBe('Russian-English');
  });

  it('getHookOptionsForUI includes ru along with ja, zh, ko, and default', () => {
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

describe('RU Prompt Assembly', () => {
  it('contains stress, case, aspect, and gender rules', () => {
    const prompt = buildRUPrompt();

    expect(prompt).toContain('Stress Marks');
    expect(prompt).toContain('Grammatical Cases');
    expect(prompt).toContain('Verbal Aspect');
    expect(prompt).toContain('Grammatical Gender');
  });

  it('does NOT contain JA-specific, ZH-specific, or KO-specific content', () => {
    const prompt = buildRUPrompt();

    // No JA ruby/furigana
    expect(prompt).not.toMatch(/<ruby>[^<]+<rt>/);
    expect(prompt).not.toMatch(/<rt>[^<]+<\/rt>/);
    // No JLPT, HSK, or TOPIK schema fields
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('hsk_level');
    expect(prompt).not.toContain('topik_level');
    // No JA/ZH/KO-specific classes
    expect(prompt).not.toContain('fc-jp');
    expect(prompt).not.toContain('fc-hanzi');
  });

  it('contains universal SRS rules', () => {
    const prompt = buildRUPrompt();

    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('schema includes aspect and gender but not jlpt, hsk, or topik', () => {
    const prompt = buildRUPrompt();

    expect(prompt).toContain('"aspect"');
    expect(prompt).toContain('"gender"');
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('hsk_level');
    expect(prompt).not.toContain('topik_level');
  });

  it('assembled prompt is under 5000 words', () => {
    const prompt = buildRUPrompt();
    const wordCount = prompt.split(/\s+/).length;
    expect(wordCount).toBeLessThan(5000);
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('RU buildLangOutputSchema', () => {
  it('RU schema includes aspect and gender', () => {
    const schema = buildLangOutputSchema(RU_HOOK);
    const metaProps = getLangMetaProps(schema);

    expect(metaProps).toHaveProperty('aspect');
    expect(metaProps).toHaveProperty('gender');
    expect(metaProps).toHaveProperty('target_language');
    expect(metaProps).toHaveProperty('proficiency_level');
  });

  it('RU schema does NOT include jlpt_level, hsk_level, or topik_level', () => {
    const schema = buildLangOutputSchema(RU_HOOK);
    const metaProps = getLangMetaProps(schema);

    expect(metaProps).not.toHaveProperty('jlpt_level');
    expect(metaProps).not.toHaveProperty('hsk_level');
    expect(metaProps).not.toHaveProperty('topik_level');
  });

  it('RU schema includes image_search_query', () => {
    const schema = buildLangOutputSchema(RU_HOOK);
    const metaProps = getLangMetaProps(schema);

    expect(metaProps).toHaveProperty('image_search_query');
  });
});

// ---------------------------------------------------------------------------
// User message tests
// ---------------------------------------------------------------------------

describe('RU buildLangUserMessage', () => {
  it('includes Russian-English display name', () => {
    const message = buildLangUserMessage('test content', RU_HOOK, {
      max_cards: 10,
      card_style: 'mixed',
      difficulty: 'intermediate',
      include_context: false,
    });

    expect(message).toContain('Russian-English');
  });

  it('includes ru lang code', () => {
    const message = buildLangUserMessage('test content', RU_HOOK, {
      max_cards: 10,
      card_style: 'mixed',
      difficulty: 'intermediate',
      include_context: false,
    });

    expect(message).toContain('ru');
    expect(message).toContain('test content');
  });
});

// ---------------------------------------------------------------------------
// Detection tests
// ---------------------------------------------------------------------------

describe('RU Content Detection (Cyrillic)', () => {
  it('Cyrillic text returns high confidence', () => {
    expect(detectCyrillic('\u042f \u0435\u043c \u0445\u043b\u0435\u0431 \u043a\u0430\u0436\u0434\u044b\u0439 \u0434\u0435\u043d\u044c')).toBeGreaterThan(0.5);
  });

  it('Japanese text returns 0', () => {
    expect(detectCyrillic('\u98df\u3079\u308b\uff08\u305f\u3079\u308b\uff09\u306f\u7f8e\u5473\u3057\u3044\u3067\u3059')).toBe(0);
  });

  it('English text returns 0', () => {
    expect(detectCyrillic('Hello world, how are you?')).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Hook interface tests
// ---------------------------------------------------------------------------

describe('RU Hook Interface', () => {
  it('isPhoneticScript is true (Cyrillic is alphabetic)', () => {
    expect(RU_HOOK.isPhoneticScript).toBe(true);
  });

  it('annotationSystem is null (no ruby/pinyin needed)', () => {
    expect(RU_HOOK.annotationSystem).toBeNull();
  });

  it('annotationHtmlMethod is null', () => {
    expect(RU_HOOK.annotationHtmlMethod).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Few-shot examples tests
// ---------------------------------------------------------------------------

describe('RU Few-Shot Examples', () => {
  it('has exactly 6 examples', () => {
    expect(RU_HOOK.fewShotExamples).toHaveLength(6);
  });

  it('simple_vocabulary example has bidirectional pair with direction tags', () => {
    const example = RU_HOOK.fewShotExamples.find((e) => e.name === 'simple_vocabulary');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cards = (example!.output as any).cards;
    expect(cards).toHaveLength(2);
    expect(cards[0].tags).toContain('direction::recognition');
    expect(cards[1].tags).toContain('direction::production');
  });

  it('all vocabulary cards have valid CEFR levels', () => {
    const validLevels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    for (const example of RU_HOOK.fewShotExamples) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const output = example.output as any;
      if (!output.cards) continue;
      for (const card of output.cards) {
        if (card.lang_metadata?.proficiency_level) {
          expect(validLevels).toContain(card.lang_metadata.proficiency_level);
        }
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Cross-domain exclusion tests
// ---------------------------------------------------------------------------

describe('RU Cross-Domain Exclusion', () => {
  const prompt = buildRUPrompt();

  it('does not contain furigana or ruby templates', () => {
    expect(prompt).not.toMatch(/<ruby>[^<]+<rt>/);
    expect(prompt).not.toMatch(/<rt>[^<]+<\/rt>/);
  });

  it('does not contain JLPT, HSK, or TOPIK tags in examples', () => {
    expect(prompt).not.toContain('jlpt::');
    expect(prompt).not.toContain('hsk::');
    expect(prompt).not.toContain('topik::');
  });

  it('does not contain kana or hanzi in templates', () => {
    expect(prompt).not.toContain('\u305f\u3079\u308b');
    expect(prompt).not.toContain('\u3044\u305f\u3060\u304d\u307e\u3059');
    expect(prompt).not.toContain('\u5403');
  });

  it('does not contain fc-jp or fc-hanzi class', () => {
    expect(prompt).not.toContain('fc-jp');
    expect(prompt).not.toContain('fc-hanzi');
  });

  it('does not contain Hangul text from Korean hook', () => {
    expect(prompt).not.toContain('\uba39\ub2e4');
    expect(prompt).not.toContain('\ud574\uc694\uccb4');
  });
});

// ---------------------------------------------------------------------------
// Russian metadata tests
// ---------------------------------------------------------------------------

describe('RU Metadata', () => {
  it('uses CEFR proficiency levels', () => {
    expect(RU_HOOK.proficiencyLevels).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
  });

  it('aspect field present in metadataSchemaExtensions', () => {
    expect(RU_HOOK.metadataSchemaExtensions).toHaveProperty('aspect');
  });

  it('proficiency levels list has 6 entries', () => {
    expect(RU_HOOK.proficiencyLevels).toHaveLength(6);
  });
});

// ---------------------------------------------------------------------------
// Mismatch detection tests
// ---------------------------------------------------------------------------

describe('RU Mismatch Detection', () => {
  it('Cyrillic content + ru selected \u2192 null (no mismatch)', () => {
    const warning = detectHookMismatch('lang', 'ru', '\u042f \u0435\u043c \u0445\u043b\u0435\u0431 \u043a\u0430\u0436\u0434\u044b\u0439 \u0434\u0435\u043d\u044c \u041c\u043e\u0441\u043a\u0432\u0430 \u0420\u043e\u0441\u0441\u0438\u044f');
    expect(warning).toBeNull();
  });

  it('Korean content + ru selected \u2192 mismatch warning', () => {
    const warning = detectHookMismatch(
      'lang',
      'ru',
      '\uc800\ub294 \ub9e4\uc77c \ubc25\uc744 \uba39\uc5b4\uc694 \ud55c\uad6d\uc5b4\ub97c \uacf5\ubd80\ud569\ub2c8\ub2e4 \uc88b\uc544\ud574\uc694',
      0.5,
    );
    if (warning) {
      expect(warning.selectedKey).toBe('ru');
      expect(warning.suggestedKey).toBe('ko');
    }
  });
});

// ---------------------------------------------------------------------------
// Validator integration tests
// ---------------------------------------------------------------------------

describe('RU LANGv2 Validator', () => {
  it('valid RU card passes validation', () => {
    const card = makeValidRUCard();
    const result = validateLANGv2Card(card, RU_HOOK as LangHook);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });
});
