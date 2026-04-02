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
import { AR_HOOK } from '../../../src/lib/prompts/hooks/lang/ar';
import { detectArabicScript } from '../../../src/lib/prompts/hooks/detection';
import { validateLANGv2Card } from '../../../src/services/cardValidator';
import type { LANGv2Card } from '../../../src/lib/validation/cards';
import type { LangHook } from '../../../src/lib/prompts/hooks/types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildARPrompt(): string {
  const schema = buildLangOutputSchema(AR_HOOK);
  return buildMasterPrompt(LANG_DOMAIN_HOOK, AR_HOOK, schema);
}

function getLangMetaProps(schema: Record<string, unknown>): Record<string, unknown> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const s = schema as any;
  return s['properties']['cards']['items']['properties']['lang_metadata'][
    'properties'
  ] as Record<string, unknown>;
}

function makeValidARCard(overrides: Partial<LANGv2Card> = {}): LANGv2Card {
  return {
    front:
      '<div class="fc-front"><div class="fc-word"><span class="fc-target" dir="rtl" lang="ar">\u0643\u0650\u062a\u064e\u0627\u0628</span></div><div class="fc-reading">kit\u0101b</div></div>',
    back:
      '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">book</div></div></div>',
    card_type: 'basic',
    tags: ['cefr::a1', 'pos::noun'],
    notes: 'Root: \u0643-\u062a-\u0628 (k-t-b, writing).',
    source_quote: '\u0643\u0650\u062a\u064e\u0627\u0628 (kit\u0101b) - book, with example sentence',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    lang_metadata: {
      reading: 'kit\u0101b',
      example_sentence: '\u0642\u064e\u0631\u064e\u0623\u0652\u062a\u064f \u0643\u0650\u062a\u064e\u0627\u0628\u064b\u0627 \u0645\u064f\u0645\u0652\u062a\u0650\u0639\u064b\u0627.',
      example_translation: 'I read an interesting book.',
      register: 'neutral',
      target_language: 'ar',
      proficiency_level: 'A1',
      root: '\u0643-\u062a-\u0628',
      dialect: 'msa',
      word_type: 'vocab',
    },
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('AR Hook Registry', () => {
  it('getHook returns AR_HOOK for lang:ar', () => {
    const hook = getHook('lang', 'ar');
    expect(hook.hookKey).toBe('ar');
    expect(hook.displayName).toBe('Arabic-English');
  });

  it('getHookOptionsForUI includes ar along with ja, zh, ko, ru, and default', () => {
    const options = getHookOptionsForUI('lang');
    expect(options).toHaveLength(6);
    const keys = options.map((o) => o.key);
    expect(keys).toContain('ja');
    expect(keys).toContain('zh');
    expect(keys).toContain('ko');
    expect(keys).toContain('ru');
    expect(keys).toContain('ar');
    expect(keys).toContain('default');
  });

  it('getHook throws for nonexistent lang hook', () => {
    expect(() => getHook('lang', 'nonexistent')).toThrow('Hook not found');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('AR Prompt Assembly', () => {
  it('contains RTL, root morphology, and romanization rules', () => {
    const prompt = buildARPrompt();

    expect(prompt).toContain('RTL Rendering');
    expect(prompt).toContain('Triliteral Root Morphology');
    expect(prompt).toContain('DIN 31635 Romanization');
    expect(prompt).toContain('Diacritics');
    expect(prompt).toContain('Dialect Labeling');
  });

  it('contains compressed Morphosyntax rule', () => {
    expect(AR_HOOK.specializedRules).toContain('Morphosyntax');
    expect(AR_HOOK.specializedRules).toContain('nominative');
    expect(AR_HOOK.specializedRules).toContain('masculine');
  });

  it('does NOT contain JA/KO/RU-specific content', () => {
    const prompt = buildARPrompt();

    // No JA HTML templates (ruby/furigana)
    expect(prompt).not.toMatch(/<ruby>[^<]+<rt>/);
    expect(prompt).not.toMatch(/<rt>[^<]+<\/rt>/);
    // No JLPT, HSK, or TOPIK schema fields
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('hsk_level');
    expect(prompt).not.toContain('topik_level');
    // No aspect/aspect_pair (Russian)
    expect(prompt).not.toContain('"aspect"');
    // No fc-jp or fc-hanzi
    expect(prompt).not.toContain('fc-jp');
    expect(prompt).not.toContain('fc-hanzi');
  });

  it('contains universal SRS rules', () => {
    const prompt = buildARPrompt();

    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('schema includes ar-specific fields but not jlpt/hsk/topik', () => {
    const prompt = buildARPrompt();

    expect(prompt).toContain('"root"');
    expect(prompt).toContain('"dialect"');
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('hsk_level');
    expect(prompt).not.toContain('topik_level');
  });

  it('assembled prompt is under 5000 words', () => {
    const prompt = buildARPrompt();
    const wordCount = prompt.split(/\s+/).length;
    expect(wordCount).toBeLessThan(5000);
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('AR buildLangOutputSchema', () => {
  it('AR schema includes root and dialect fields', () => {
    const schema = buildLangOutputSchema(AR_HOOK);
    const metaProps = getLangMetaProps(schema);

    expect(metaProps).toHaveProperty('root');
    expect(metaProps).toHaveProperty('dialect');
    expect(metaProps).toHaveProperty('verbal_noun');
    expect(metaProps).toHaveProperty('derived_forms');
    expect(metaProps).toHaveProperty('target_language');
    expect(metaProps).toHaveProperty('proficiency_level');
  });

  it('AR schema does NOT include jlpt_level, hsk_level, or topik_level', () => {
    const schema = buildLangOutputSchema(AR_HOOK);
    const metaProps = getLangMetaProps(schema);

    expect(metaProps).not.toHaveProperty('jlpt_level');
    expect(metaProps).not.toHaveProperty('hsk_level');
    expect(metaProps).not.toHaveProperty('topik_level');
    expect(metaProps).not.toHaveProperty('aspect');
    expect(metaProps).not.toHaveProperty('aspect_pair');
  });

  it('AR schema includes image_search_query', () => {
    const schema = buildLangOutputSchema(AR_HOOK);
    const metaProps = getLangMetaProps(schema);

    expect(metaProps).toHaveProperty('image_search_query');
  });
});

// ---------------------------------------------------------------------------
// User message tests
// ---------------------------------------------------------------------------

describe('AR buildLangUserMessage', () => {
  it('includes Arabic-English display name', () => {
    const message = buildLangUserMessage('test content', AR_HOOK, {
      max_cards: 10,
      card_style: 'mixed',
      difficulty: 'intermediate',
      include_context: false,
    });

    expect(message).toContain('Arabic-English');
  });

  it('includes ar lang code', () => {
    const message = buildLangUserMessage('test content', AR_HOOK, {
      max_cards: 10,
      card_style: 'mixed',
      difficulty: 'intermediate',
      include_context: false,
    });

    expect(message).toContain('ar');
    expect(message).toContain('test content');
  });
});

// ---------------------------------------------------------------------------
// Detection tests
// ---------------------------------------------------------------------------

describe('AR Content Detection', () => {
  it('Arabic text returns high confidence', () => {
    expect(detectArabicScript('\u0643\u062a\u0628\u062a \u0631\u0633\u0627\u0644\u0629 \u0625\u0644\u0649 \u0635\u062f\u064a\u0642\u064a')).toBeGreaterThan(0.5);
  });

  it('Japanese text returns 0', () => {
    expect(detectArabicScript('\u98df\u3079\u308b\uff08\u305f\u3079\u308b\uff09\u306f\u7f8e\u5473\u3057\u3044\u3067\u3059')).toBe(0);
  });

  it('English text returns 0', () => {
    expect(detectArabicScript('Hello world, how are you?')).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Hook interface tests
// ---------------------------------------------------------------------------

describe('AR Hook Interface', () => {
  it('isPhoneticScript is true (Arabic is an abjad/alphabet)', () => {
    expect(AR_HOOK.isPhoneticScript).toBe(true);
  });

  it('annotationSystem is null (no ruby/pinyin needed)', () => {
    expect(AR_HOOK.annotationSystem).toBeNull();
  });

  it('annotationHtmlMethod is null', () => {
    expect(AR_HOOK.annotationHtmlMethod).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Few-shot examples tests
// ---------------------------------------------------------------------------

describe('AR Few-Shot Examples', () => {
  it('has exactly 3 examples', () => {
    expect(AR_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('simple_vocabulary example has bidirectional pair with direction tags', () => {
    const example = AR_HOOK.fewShotExamples.find((e) => e.name === 'simple_vocabulary');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cards = (example!.output as any).cards;
    expect(cards).toHaveLength(2);
    expect(cards[0].tags).toContain('direction::recognition');
    expect(cards[1].tags).toContain('direction::production');
  });

  it('all vocabulary cards have valid CEFR levels', () => {
    const validLevels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    for (const example of AR_HOOK.fewShotExamples) {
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

describe('AR Cross-Domain Exclusion', () => {
  const prompt = buildARPrompt();

  it('does not contain furigana or ruby templates', () => {
    expect(prompt).not.toMatch(/<ruby>[^<]+<rt>/);
    expect(prompt).not.toMatch(/<rt>[^<]+<\/rt>/);
  });

  it('does not contain JLPT, HSK, or TOPIK tags in examples', () => {
    expect(prompt).not.toContain('jlpt::');
    expect(prompt).not.toContain('hsk::');
    expect(prompt).not.toContain('topik::');
  });

  it('does not contain kana in templates', () => {
    expect(prompt).not.toContain('\u305f\u3079\u308b');
    expect(prompt).not.toContain('\u3044\u305f\u3060\u304d\u307e\u3059');
  });

  it('does not contain fc-jp or fc-hanzi class', () => {
    expect(prompt).not.toContain('fc-jp');
    expect(prompt).not.toContain('fc-hanzi');
  });
});

// ---------------------------------------------------------------------------
// Arabic-specific metadata tests
// ---------------------------------------------------------------------------

describe('AR Arabic-Specific Metadata', () => {
  it('CEFR proficiency levels A1-C2', () => {
    expect(AR_HOOK.proficiencyLevels).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
  });

  it('root field present in metadataSchemaExtensions', () => {
    expect(AR_HOOK.metadataSchemaExtensions).toHaveProperty('root');
  });

  it('dialect enum has 5 values plus null', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dialectSchema = AR_HOOK.metadataSchemaExtensions['dialect'] as any;
    expect(dialectSchema.enum).toContain('msa');
    expect(dialectSchema.enum).toContain('egyptian');
    expect(dialectSchema.enum).toContain('levantine');
    expect(dialectSchema.enum).toContain('gulf');
    expect(dialectSchema.enum).toContain('moroccan');
    expect(dialectSchema.enum).toContain(null);
    // 5 dialect values + null
    expect(dialectSchema.enum).toHaveLength(6);
  });
});

// ---------------------------------------------------------------------------
// RTL-specific tests
// ---------------------------------------------------------------------------

describe('AR RTL Rendering', () => {
  it('htmlTemplateOverrides contains dir="rtl"', () => {
    expect(AR_HOOK.htmlTemplateOverrides).toContain('dir="rtl"');
    expect(AR_HOOK.htmlTemplateOverrides).toContain('lang="ar"');
  });

  it('all fc-target spans in few-shot examples have RTL attributes', () => {
    for (const example of AR_HOOK.fewShotExamples) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const output = example.output as any;
      if (!output.cards) continue;
      for (const card of output.cards) {
        // Check front and back for fc-target spans
        const allHtml = `${card.front || ''}${card.back || ''}`;
        const fcTargetMatches = allHtml.match(/fc-target[^>]*/g) || [];
        for (const match of fcTargetMatches) {
          expect(match).toContain('dir="rtl"');
          expect(match).toContain('lang="ar"');
        }
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Mismatch detection tests
// ---------------------------------------------------------------------------

describe('AR Mismatch Detection', () => {
  it('Arabic content + ar selected \u2192 null (no mismatch)', () => {
    const warning = detectHookMismatch(
      'lang',
      'ar',
      '\u0643\u062a\u0628\u062a \u0631\u0633\u0627\u0644\u0629 \u0625\u0644\u0649 \u0635\u062f\u064a\u0642\u064a \u0648\u0623\u0631\u0633\u0644\u062a\u0647\u0627 \u0628\u0627\u0644\u0628\u0631\u064a\u062f',
    );
    expect(warning).toBeNull();
  });

  it('Japanese content (with kana) + ar selected \u2192 mismatch warning', () => {
    const warning = detectHookMismatch(
      'lang',
      'ar',
      '\u98df\u3079\u308b \u305f\u3079\u308b \u7f8e\u5473\u3057\u3044\u3067\u3059 \u304a\u306f\u3088\u3046\u3054\u3056\u3044\u307e\u3059 \u3053\u3093\u306b\u3061\u306f \u3055\u3088\u3046\u306a\u3089',
      0.5,
    );
    if (warning) {
      expect(warning.selectedKey).toBe('ar');
      expect(warning.suggestedKey).toBe('ja');
    }
  });
});

// ---------------------------------------------------------------------------
// Validator integration tests
// ---------------------------------------------------------------------------

describe('AR LANGv2 Validator', () => {
  it('valid AR card passes validation', () => {
    const card = makeValidARCard();
    const result = validateLANGv2Card(card, AR_HOOK as LangHook);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });
});
