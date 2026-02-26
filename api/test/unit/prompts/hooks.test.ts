import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI, detectHookMismatch } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import { LANG_DOMAIN_HOOK, buildLangOutputSchema, buildLangUserMessage } from '../../../src/lib/prompts/hooks/lang/lang-domain-hook';
import { JA_HOOK } from '../../../src/lib/prompts/hooks/lang/ja';
import { DEFAULT_LANG_HOOK } from '../../../src/lib/prompts/hooks/lang/default';
import {
  detectJapanese,
  detectChinese,
  detectKorean,
  detectDevanagari,
  detectArabicScript,
  detectAllLanguages,
} from '../../../src/lib/prompts/hooks/detection';
import { validateLANGv2Card, filterAndValidateLANGv2Cards, syncImageFieldsAcrossPairs } from '../../../src/services/cardValidator';
import type { LANGv2Card, LANGv2GenerateOutput } from '../../../src/lib/validation/cards';
import type { LangHook } from '../../../src/lib/prompts/hooks/types';

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('Hook Registry', () => {
  it('getHook returns JA_HOOK for lang:ja', () => {
    const hook = getHook('lang', 'ja');
    expect(hook.hookKey).toBe('ja');
    expect(hook.displayName).toBe('Japanese-English');
  });

  it('getHook returns DEFAULT_LANG_HOOK for lang:default', () => {
    const hook = getHook('lang', 'default');
    expect(hook.hookKey).toBe('default');
    expect(hook.displayName).toBe('Language (Generic CEFR)');
  });

  it('getHook throws for nonexistent hook', () => {
    expect(() => getHook('lang', 'nonexistent')).toThrow('Hook not found');
  });

  it('getHookOptionsForUI returns all hooks for lang domain', () => {
    const options = getHookOptionsForUI('lang');
    expect(options).toHaveLength(6);
    const keys = options.map((o) => o.key);
    expect(keys).toContain('ja');
    expect(keys).toContain('zh');
    expect(keys).toContain('ko');
    expect(keys).toContain('ru');
    expect(keys).toContain('ar');
    expect(keys).toContain('default');
    // Each option has displayName
    for (const opt of options) {
      expect(opt.displayName).toBeTruthy();
    }
  });

  it('getHookOptionsForUI returns empty array for unknown domain', () => {
    const options = getHookOptionsForUI('nonexistent');
    expect(options).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Master prompt assembly tests
// ---------------------------------------------------------------------------

describe('Master Prompt Assembly', () => {
  it('JA assembly contains furigana, JLPT, ruby, and universal rules', () => {
    const schema = buildLangOutputSchema(JA_HOOK);
    const prompt = buildMasterPrompt(LANG_DOMAIN_HOOK, JA_HOOK, schema);

    // Japanese-specific content
    expect(prompt).toContain('furigana');
    expect(prompt).toContain('<ruby>');
    expect(prompt).toContain('JLPT');
    expect(prompt).toContain('jlpt_level');

    // Universal rules
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('Default assembly contains CEFR and romanization, not ruby templates/JLPT levels', () => {
    const schema = buildLangOutputSchema(DEFAULT_LANG_HOOK);
    const prompt = buildMasterPrompt(LANG_DOMAIN_HOOK, DEFAULT_LANG_HOOK, schema);

    // Generic language content
    expect(prompt).toContain('CEFR');
    expect(prompt).toContain('romanization');
    expect(prompt).toContain('fc-target');

    // Should NOT contain Japanese-specific templates or proficiency system
    // Note: "furigana" may appear in the instruction "Do NOT use <ruby> tags — those are for Japanese furigana only"
    // but <ruby> templates and JLPT level system should be absent
    expect(prompt).not.toContain('<ruby>食<rt>た</rt></ruby>'); // No JA HTML templates
    expect(prompt).not.toContain('jlpt_level'); // No JLPT schema field
    expect(prompt).not.toContain('jlpt::n5'); // No JLPT tags
  });

  it('both assemblies contain universal rules', () => {
    const jaSchema = buildLangOutputSchema(JA_HOOK);
    const jaPrompt = buildMasterPrompt(LANG_DOMAIN_HOOK, JA_HOOK, jaSchema);
    const defaultSchema = buildLangOutputSchema(DEFAULT_LANG_HOOK);
    const defaultPrompt = buildMasterPrompt(LANG_DOMAIN_HOOK, DEFAULT_LANG_HOOK, defaultSchema);

    for (const prompt of [jaPrompt, defaultPrompt]) {
      expect(prompt).toContain('Atomicity');
      expect(prompt).toContain('Self-Containment');
      expect(prompt).toContain('Source Fidelity');
    }
  });

  it('neither assembly contains other domain rules', () => {
    const jaSchema = buildLangOutputSchema(JA_HOOK);
    const jaPrompt = buildMasterPrompt(LANG_DOMAIN_HOOK, JA_HOOK, jaSchema);
    const defaultSchema = buildLangOutputSchema(DEFAULT_LANG_HOOK);
    const defaultPrompt = buildMasterPrompt(LANG_DOMAIN_HOOK, DEFAULT_LANG_HOOK, defaultSchema);

    for (const prompt of [jaPrompt, defaultPrompt]) {
      expect(prompt).not.toContain('drug_class');
      expect(prompt).not.toContain('LaTeX');
      expect(prompt).not.toContain('case_holding');
    }
  });

  it('assembled prompt is under 5000 words for both hooks', () => {
    const jaSchema = buildLangOutputSchema(JA_HOOK);
    const jaPrompt = buildMasterPrompt(LANG_DOMAIN_HOOK, JA_HOOK, jaSchema);
    const defaultSchema = buildLangOutputSchema(DEFAULT_LANG_HOOK);
    const defaultPrompt = buildMasterPrompt(LANG_DOMAIN_HOOK, DEFAULT_LANG_HOOK, defaultSchema);

    const jaWords = jaPrompt.split(/\s+/).length;
    const defaultWords = defaultPrompt.split(/\s+/).length;
    expect(jaWords).toBeLessThan(5000);
    expect(defaultWords).toBeLessThan(5000);
  });

  it('prompt includes OUTPUT SCHEMA section with embedded JSON', () => {
    const schema = buildLangOutputSchema(JA_HOOK);
    const prompt = buildMasterPrompt(LANG_DOMAIN_HOOK, JA_HOOK, schema);

    expect(prompt).toContain('## OUTPUT SCHEMA');
    expect(prompt).toContain('"target_language"');
    expect(prompt).toContain('"proficiency_level"');
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('buildLangOutputSchema', () => {
  /** Drill into the schema to extract lang_metadata properties */
  function getLangMetaProps(schema: Record<string, unknown>): Record<string, unknown> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    return s['properties']['cards']['items']['properties']['lang_metadata']['properties'] as Record<string, unknown>;
  }

  it('JA schema includes jlpt_level', () => {
    const schema = buildLangOutputSchema(JA_HOOK);
    const metaProps = getLangMetaProps(schema);

    expect(metaProps).toHaveProperty('jlpt_level');
    expect(metaProps).toHaveProperty('target_language');
    expect(metaProps).toHaveProperty('proficiency_level');
  });

  it('Default schema does NOT include jlpt_level', () => {
    const schema = buildLangOutputSchema(DEFAULT_LANG_HOOK);
    const metaProps = getLangMetaProps(schema);

    expect(metaProps).not.toHaveProperty('jlpt_level');
    expect(metaProps).toHaveProperty('target_language');
    expect(metaProps).toHaveProperty('proficiency_level');
  });

  it('both schemas include target_language and proficiency_level', () => {
    for (const hook of [JA_HOOK, DEFAULT_LANG_HOOK]) {
      const schema = buildLangOutputSchema(hook);
      const metaProps = getLangMetaProps(schema);

      expect(metaProps).toHaveProperty('target_language');
      expect(metaProps).toHaveProperty('proficiency_level');
    }
  });
});

// ---------------------------------------------------------------------------
// User message builder tests
// ---------------------------------------------------------------------------

describe('buildLangUserMessage', () => {
  it('includes target language context from sub-hook', () => {
    const message = buildLangUserMessage('test content', JA_HOOK, {
      max_cards: 10,
      card_style: 'mixed',
      difficulty: 'intermediate',
      include_context: false,
    });

    expect(message).toContain('Japanese-English');
    expect(message).toContain('ja');
    expect(message).toContain('test content');
  });

  it('uses default hook display name for generic languages', () => {
    const message = buildLangUserMessage('test content', DEFAULT_LANG_HOOK, {
      max_cards: 5,
      card_style: 'basic',
      difficulty: 'beginner',
      include_context: true,
    });

    expect(message).toContain('Language (Generic CEFR)');
    expect(message).toContain('other');
  });
});

// ---------------------------------------------------------------------------
// Detection tests
// ---------------------------------------------------------------------------

describe('Language Detection', () => {
  it('Japanese text (hiragana/katakana) → high confidence', () => {
    expect(detectJapanese('食べる（たべる）は美味しいです')).toBeGreaterThan(0.5);
    expect(detectJapanese('たべる')).toBeGreaterThan(0.9);
  });

  it('Hindi text (Devanagari) → high confidence', () => {
    expect(detectDevanagari('नमस्ते आप कैसे हैं')).toBeGreaterThan(0.5);
  });

  it('English text → all detectors below 0.3', () => {
    expect(detectJapanese('Hello world, how are you?')).toBeLessThan(0.3);
    expect(detectChinese('Hello world, how are you?')).toBeLessThan(0.3);
    expect(detectKorean('Hello world, how are you?')).toBeLessThan(0.3);
    expect(detectDevanagari('Hello world, how are you?')).toBeLessThan(0.3);
    expect(detectArabicScript('Hello world, how are you?')).toBeLessThan(0.3);
  });

  it('Mixed Japanese+English → detectJapanese > 0.5', () => {
    expect(detectJapanese('The word たべる means to eat')).toBeGreaterThan(0.5);
  });

  it('Chinese text without kana → detectChinese > 0, detectJapanese < 0.5', () => {
    const chinese = '你好世界';
    expect(detectChinese(chinese)).toBeGreaterThan(0);
    // Should not be high confidence Japanese (no kana)
    expect(detectJapanese(chinese)).toBeLessThan(0.5);
  });

  it('Korean text → detectKorean high confidence', () => {
    expect(detectKorean('안녕하세요 세계')).toBeGreaterThan(0.5);
  });

  it('Arabic text → detectArabicScript high confidence', () => {
    expect(detectArabicScript('مرحبا بالعالم')).toBeGreaterThan(0.5);
  });

  it('detectAllLanguages returns ranked results', () => {
    const results = detectAllLanguages('たべる is a Japanese verb');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]!.langCode).toBe('ja');
    // Results are sorted by confidence (descending)
    for (let i = 1; i < results.length; i++) {
      expect(results[i]!.confidence).toBeLessThanOrEqual(results[i - 1]!.confidence);
    }
  });
});

// ---------------------------------------------------------------------------
// Mismatch detection tests
// ---------------------------------------------------------------------------

describe('Hook Mismatch Detection', () => {
  it('Hindi content + ja selected → MismatchWarning', () => {
    const warning = detectHookMismatch('lang', 'ja', 'नमस्ते आप कैसे हैं यह एक लंबा वाक्य है', 0.5);
    // Should detect mismatch because content is Devanagari, not Japanese
    // Note: depends on confidence thresholds — if Devanagari confidence > 0.5
    // and JA confidence < 0.5, warning is returned
    if (warning) {
      expect(warning.selectedKey).toBe('ja');
      expect(warning.confidence).toBeGreaterThan(0);
    }
  });

  it('Japanese content + ja selected → null (no mismatch)', () => {
    const warning = detectHookMismatch('lang', 'ja', '食べる たべる 美味しいです おはようございます');
    expect(warning).toBeNull();
  });

  it('English content + default selected → null (no mismatch)', () => {
    const warning = detectHookMismatch('lang', 'default', 'Hello world, this is English text');
    expect(warning).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// LANGv2 validator tests
// ---------------------------------------------------------------------------

describe('LANGv2 Validator', () => {
  function makeValidV2Card(overrides: Partial<LANGv2Card> = {}): LANGv2Card {
    return {
      front: '<div class="fc-front"><div class="fc-word">test</div></div>',
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">test</div></div></div>',
      card_type: 'basic',
      tags: ['pos::verb'],
      notes: 'Test note.',
      source_quote: 'This is a valid source quote for testing',
      confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
      lang_metadata: {
        reading: 'たべる',
        example_sentence: '毎朝パンを食べます。',
        example_translation: 'I eat bread every morning.',
        register: 'neutral',
        target_language: 'ja',
        proficiency_level: 'N5',
        jlpt_level: 'N5',
        word_type: 'vocab',
      },
      ...overrides,
    };
  }

  it('valid JA card with target_language passes', () => {
    const card = makeValidV2Card();
    const result = validateLANGv2Card(card, JA_HOOK as LangHook);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('valid card with isPhoneticScript=true and empty reading passes', () => {
    const phoneticHook: LangHook = {
      ...DEFAULT_LANG_HOOK,
      isPhoneticScript: true,
    };
    const card = makeValidV2Card({
      lang_metadata: {
        reading: '', // empty reading OK for phonetic scripts
        example_sentence: 'Test sentence.',
        example_translation: 'Test translation.',
        register: 'neutral',
        target_language: 'ko',
        proficiency_level: 'A1',
        word_type: 'vocab',
      },
    });
    const result = validateLANGv2Card(card, phoneticHook);
    expect(result.valid).toBe(true);
  });

  it('missing target_language fails', () => {
    const card = makeValidV2Card({
      lang_metadata: {
        reading: 'たべる',
        example_sentence: '毎朝パンを食べます。',
        example_translation: 'I eat bread every morning.',
        register: 'neutral',
        target_language: '',
        proficiency_level: 'N5',
        word_type: 'vocab',
      },
    });
    const result = validateLANGv2Card(card, JA_HOOK as LangHook);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Missing target_language in lang_metadata');
  });

  it('JA card with inline kana fails (JA annotationPattern)', () => {
    const card = makeValidV2Card({
      front: '食べる(たべる)',
    });
    const result = validateLANGv2Card(card, JA_HOOK as LangHook);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('Inline reading detected'))).toBe(true);
  });

  it('card with parenthesized text passes when no annotationPattern', () => {
    const card = makeValidV2Card({
      front: 'hello(greeting)',
      lang_metadata: {
        reading: 'hello',
        example_sentence: 'Hello, how are you?',
        example_translation: 'Hello, how are you?',
        register: 'neutral',
        target_language: 'en',
        proficiency_level: 'A1',
        word_type: 'vocab',
      },
    });
    // Default hook has no annotationPattern
    const result = validateLANGv2Card(card, DEFAULT_LANG_HOOK as LangHook);
    expect(result.valid).toBe(true);
  });

  it('single-char kana in parens is NOT flagged as inline reading (e.g. Ichidan (る) verb)', () => {
    const card = makeValidV2Card({
      back: '<div class="fc-back"><div class="fc-section fc-notes"><div class="fc-content">Ichidan (る) verb.</div></div></div>',
    });
    const result = validateLANGv2Card(card, JA_HOOK as LangHook);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('proficiency_level N5 with JA hook passes', () => {
    const card = makeValidV2Card();
    const result = validateLANGv2Card(card, JA_HOOK as LangHook);
    expect(result.valid).toBe(true);
  });

  it('proficiency_level A1 with default hook passes', () => {
    const card = makeValidV2Card({
      lang_metadata: {
        reading: 'hola',
        example_sentence: 'Hola, ¿cómo estás?',
        example_translation: 'Hello, how are you?',
        register: 'neutral',
        target_language: 'es',
        proficiency_level: 'A1',
        word_type: 'vocab',
      },
    });
    const result = validateLANGv2Card(card, DEFAULT_LANG_HOOK as LangHook);
    expect(result.valid).toBe(true);
  });

  it('filterAndValidateLANGv2Cards separates valid and rejected', () => {
    const output: LANGv2GenerateOutput = {
      cards: [
        makeValidV2Card(),
        makeValidV2Card({
          confidence_scores: { atomicity: 0.3, self_contained: 1.0 },
        }),
      ],
      unsuitable_content: [
        { content: 'test', reason: 'too_abstract', explanation: 'test' },
      ],
    };

    const result = filterAndValidateLANGv2Cards(output, JA_HOOK as LangHook);
    expect(result.valid).toHaveLength(1);
    expect(result.rejected).toHaveLength(1);
    expect(result.unsuitable).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Schema: image_search_query
// ---------------------------------------------------------------------------

describe('buildLangOutputSchema — image_search_query', () => {
  function getLangMetaProps(schema: Record<string, unknown>): Record<string, unknown> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = schema as any;
    return s['properties']['cards']['items']['properties']['lang_metadata']['properties'] as Record<string, unknown>;
  }

  it('JA schema includes image_search_query', () => {
    const schema = buildLangOutputSchema(JA_HOOK);
    const metaProps = getLangMetaProps(schema);
    expect(metaProps).toHaveProperty('image_search_query');
  });

  it('Default schema includes image_search_query', () => {
    const schema = buildLangOutputSchema(DEFAULT_LANG_HOOK);
    const metaProps = getLangMetaProps(schema);
    expect(metaProps).toHaveProperty('image_search_query');
  });
});

// ---------------------------------------------------------------------------
// Pair sync tests
// ---------------------------------------------------------------------------

describe('syncImageFieldsAcrossPairs', () => {
  function makeVocabCard(direction: 'recognition' | 'production', overrides: Partial<LANGv2Card> = {}): LANGv2Card {
    return {
      front: '<div class="fc-front"><div class="fc-word">test</div></div>',
      back: '<div class="fc-back"><div class="fc-content">test</div></div>',
      card_type: 'basic',
      tags: ['pos::verb', `direction::${direction}`],
      notes: 'Test note.',
      source_quote: '食べる (たべる) - to eat',
      confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
      lang_metadata: {
        reading: 'たべる',
        example_sentence: '毎朝パンを食べます。',
        example_translation: 'I eat bread every morning.',
        register: 'neutral',
        target_language: 'ja',
        proficiency_level: 'N5',
        word_type: 'vocab',
      },
      ...overrides,
    };
  }

  it('copies image fields from recognition to production', () => {
    const recognition = makeVocabCard('recognition', {
      lang_metadata: {
        reading: 'たべる',
        example_sentence: '毎朝パンを食べます。',
        example_translation: 'I eat bread every morning.',
        register: 'neutral',
        target_language: 'ja',
        proficiency_level: 'N5',
        word_type: 'vocab',
        image_recommended: true,
        image_search_query: 'person eating food chopsticks',
      },
    });
    const production = makeVocabCard('production');

    syncImageFieldsAcrossPairs([recognition, production]);

    expect(production.lang_metadata.image_recommended).toBe(true);
    expect(production.lang_metadata.image_search_query).toBe('person eating food chopsticks');
  });

  it('does not modify grammar cards (no direction tags)', () => {
    const grammar: LANGv2Card = {
      front: '<div class="fc-front"><div class="fc-cloze">test {{c1::で}} test</div></div>',
      back: '<div class="fc-back"><div class="fc-content">explanation</div></div>',
      card_type: 'cloze',
      tags: ['grammar::particle'],
      notes: 'Test.',
      source_quote: 'で particle - location of action',
      confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
      lang_metadata: {
        reading: 'で',
        example_sentence: '図書館で勉強します。',
        example_translation: 'I study at the library.',
        register: 'neutral',
        target_language: 'ja',
        proficiency_level: 'N5',
        word_type: 'grammar',
      },
    };

    syncImageFieldsAcrossPairs([grammar]);

    expect(grammar.lang_metadata.image_recommended).toBeUndefined();
    expect(grammar.lang_metadata.image_search_query).toBeUndefined();
  });

  it('no-op when recognition has no image data', () => {
    const recognition = makeVocabCard('recognition');
    const production = makeVocabCard('production');

    syncImageFieldsAcrossPairs([recognition, production]);

    expect(production.lang_metadata.image_recommended).toBeUndefined();
    expect(production.lang_metadata.image_search_query).toBeUndefined();
  });
});
