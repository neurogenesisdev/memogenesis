/**
 * Chinese Mandarin Language Sub-Hook
 *
 * Simplified Chinese focus: pinyin romanization (no ruby tags), HSK proficiency
 * levels (2021 standard: 1-6 + 7-9), measure words, chengyu handling.
 *
 * Unlike JA, annotations use parenthesized pinyin in the reading field and
 * fc-reading div — NOT <ruby> tags.
 */

import type { LangHook } from '../types';
import { detectChinese } from '../detection';

export const ZH_HOOK: LangHook = {
  hookKey: 'zh',
  displayName: 'Chinese Mandarin-English',
  domain: 'lang',
  langCode: 'zh',
  targetScript: 'Simplified Chinese',
  proficiencyLevels: ['HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6', 'HSK 7-9'],
  isPhoneticScript: false,
  annotationSystem: null,
  annotationHtmlMethod: null,
  // Detect inline pinyin in parentheses — these should use fc-reading instead
  annotationPattern: /[(\uff08][a-zA-Z\u0101\u00e1\u01ce\u00e0\u0113\u00e9\u011b\u00e8\u012b\u00ed\u01d0\u00ec\u014d\u00f3\u01d2\u00f2\u016b\u00fa\u01d4\u00f9\u01d6\u01d8\u01da\u01dc\s]{2,}[)\uff09]/,

  specializedRules: `### Rule: Pinyin with Tone Marks
- Always use diacritical tone marks for pinyin: m\u0101m\u00e1m\u01cem\u00e0, NOT numeric tones (ma1 ma2 ma3 ma4).
- The \`lang_metadata.reading\` field MUST contain full pinyin with tone marks for every syllable.
- Parenthesized pinyin like \`\u5403(ch\u012b)\` or \`\u5403\uff08ch\u012b\uff09\` in card HTML are FORBIDDEN \u2014 use the \`fc-reading\` div instead.

### Rule: Simplified Chinese Characters
- Always use Simplified Chinese characters (\u7b80\u4f53\u5b57) \u2014 never Traditional Chinese (\u7e41\u4f53\u5b57).
- Do NOT use \`<ruby>\` tags \u2014 those are for Japanese furigana only.

### Rule: Measure Words (\u91cf\u8bcd)
- When a measure word is relevant, include it in the notes section.
- Example: \u4e00\u672c\u4e66 \u2014 \u672c is the measure word for books.
- Common measure words should be tagged with \`grammar::measure-word\` when they are the focus of the card.

### Rule: Chengyu (\u6210\u8bed) and Four-Character Idioms
- Treat chengyu as expressions (word_type: "expression"), not vocabulary \u2014 no bidirectional pair.
- Always include both the literal meaning and the figurative meaning in the back.
- Provide a natural usage example sentence.

### Rule: Character Decomposition
- Include character decomposition hints in notes when helpful for memorization.
- Example: \u597d = \u5973 (woman) + \u5b50 (child) \u2192 "good".`,

  cardTypeRules: '',

  metadataRules: '',

  taggingRules: '',

  htmlTemplateOverrides: `### Additional CSS Classes (Chinese Mandarin)
- \`fc-hanzi\` \u2014 Chinese text span
- \`fc-en\` \u2014 English text span
- \`fc-reading\` \u2014 pinyin reading display
- \`fc-register\` \u2014 register indicator

### Template: Vocabulary Recognition (Chinese \u2192 English)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word"><span class="fc-hanzi">\u5403</span></div><div class="fc-reading">ch\u012b</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to eat</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-hanzi">\u6211\u6bcf\u5929\u5403\u7c73\u996d\u3002</span><span class="fc-en">I eat rice every day.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Common verb. Measure word for meals: \u987f (d\u00f9n), e.g. \u4e00\u987f\u996d.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">hsk::1</span><span class="fc-tag">pos::verb</span></div></div>
\`\`\`

### Template: Vocabulary Production (English \u2192 Chinese)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word">to eat</div></div>
\`\`\`
Note: No Chinese characters on the English front \u2014 production cards test recall without Chinese hints.

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><span class="fc-hanzi">\u5403</span> (ch\u012b)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-hanzi">\u6211\u6bcf\u5929\u5403\u7c73\u996d\u3002</span><span class="fc-en">I eat rice every day.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Common verb. Measure word for meals: \u987f (d\u00f9n), e.g. \u4e00\u987f\u996d.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">hsk::1</span><span class="fc-tag">pos::verb</span></div></div>
\`\`\`

### Template: Grammar Cloze (Measure Words)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-cloze">\u4e00{{c1::\u672c}}\u4e66</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Explanation</div><div class="fc-content">\u672c (b\u011bn) is the measure word for books and bound volumes.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Other common measure words: \u4e2a (general), \u53ea (animals), \u5f20 (flat objects).</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">hsk::2</span><span class="fc-tag">grammar::measure-word</span></div></div>
\`\`\`

### Template: Expression Card (Chengyu)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word"><span class="fc-hanzi">\u534a\u9014\u800c\u5e9f</span></div><div class="fc-reading">b\u00e0n t\u00fa \u00e9r f\u00e8i</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">Literal: "halfway and abandon." Figurative: to give up halfway, to leave something unfinished.</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-hanzi">\u5b66\u4e60\u4e0d\u80fd\u534a\u9014\u800c\u5e9f\u3002</span><span class="fc-en">You can\u2019t give up studying halfway.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Classical four-character idiom (chengyu). Often used as advice or criticism.</div></div><div class="fc-section fc-meta"><span class="fc-register">formal</span><span class="fc-tag">hsk::5</span><span class="fc-tag">pos::expression</span><span class="fc-tag">type::chengyu</span></div></div>
\`\`\``,

  metadataSchemaExtensions: {
    hsk_level: {
      type: ['string', 'null'],
      enum: ['HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6', 'HSK 7-9', null],
    },
  },

  fewShotExamples: [
    {
      name: 'simple_vocabulary',
      input:
        '吃 (chī) - to eat\nExample: 我每天吃米饭。(I eat rice every day.)\nRegister: Neutral, HSK 1',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-word"><span class="fc-hanzi">吃</span></div><div class="fc-reading">chī</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to eat</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-hanzi">我每天吃米饭。</span><span class="fc-en">I eat rice every day.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Common verb. Measure word for meals: 顿 (dùn), e.g. 一顿饭.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">hsk::1</span><span class="fc-tag">pos::verb</span></div></div>',
            card_type: 'basic',
            tags: ['hsk::1', 'pos::verb', 'topic::food', 'direction::recognition'],
            notes: 'Common verb. Measure word for meals: 顿 (dùn), e.g. 一顿饭.',
            source_quote: '吃 (chī) - to eat',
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
              audio_recommended: true,
              image_recommended: true,
              image_search_query: 'person eating bowl of rice with chopsticks',
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">to eat</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><span class="fc-hanzi">吃</span> (chī)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-hanzi">我每天吃米饭。</span><span class="fc-en">I eat rice every day.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Common verb. Measure word for meals: 顿 (dùn), e.g. 一顿饭.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">hsk::1</span><span class="fc-tag">pos::verb</span></div></div>',
            card_type: 'basic',
            tags: ['hsk::1', 'pos::verb', 'topic::food', 'direction::production'],
            notes: 'Common verb. Measure word for meals: 顿 (dùn), e.g. 一顿饭.',
            source_quote: '吃 (chī) - to eat',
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
              audio_recommended: true,
              image_recommended: true,
              image_search_query: 'person eating bowl of rice with chopsticks',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Simple HSK 1 vocabulary generates a bidirectional pair (recognition + production). Recognition front has fc-hanzi + fc-reading with pinyin. Production front has English only. No <ruby> tags — pinyin uses fc-reading div. Both cards share image_search_query.',
    },
    {
      name: 'grammar_measure_word',
      input:
        '本 (běn) - measure word for books:\nThe measure word 本 is used for books and bound volumes.\nExample: 一本书 (yì běn shū) — one book\nHSK 2',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-cloze">一{{c1::本}}书</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Explanation</div><div class="fc-content">本 (běn) is the measure word for books and bound volumes.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Other common measure words: 个 (general), 只 (animals), 张 (flat objects).</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">hsk::2</span><span class="fc-tag">grammar::measure-word</span></div></div>',
            card_type: 'cloze',
            tags: ['hsk::2', 'grammar::measure-word'],
            notes: 'Other common measure words: 个 (general), 只 (animals), 张 (flat objects).',
            source_quote: '本 (běn) - measure word for books',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'běn',
              example_sentence: '一本书',
              example_translation: 'one book',
              register: 'neutral',
              target_language: 'zh',
              proficiency_level: 'HSK 2',
              hsk_level: 'HSK 2',
              word_type: 'grammar',
              audio_recommended: true,
              image_search_query: null,
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Measure word uses cloze deletion wrapped in fc-cloze. ONE card only (no bidirectional). image_search_query is null for abstract grammar concepts.',
    },
    {
      name: 'expression_chengyu',
      input:
        '半途而废 (bàn tú ér fèi) - to give up halfway\nLiteral meaning: "halfway and abandon"\nExample: 学习不能半途而废。(You can\'t give up studying halfway.)\nRegister: Formal, HSK 5',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-word"><span class="fc-hanzi">半途而废</span></div><div class="fc-reading">bàn tú ér fèi</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">Literal: "halfway and abandon." Figurative: to give up halfway, to leave something unfinished.</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-hanzi">学习不能半途而废。</span><span class="fc-en">You can\'t give up studying halfway.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Classical four-character idiom (chengyu). Often used as advice or criticism.</div></div><div class="fc-section fc-meta"><span class="fc-register">formal</span><span class="fc-tag">hsk::5</span><span class="fc-tag">pos::expression</span><span class="fc-tag">type::chengyu</span></div></div>',
            card_type: 'basic',
            tags: ['hsk::5', 'pos::expression', 'type::chengyu'],
            notes: 'Classical four-character idiom (chengyu). Often used as advice or criticism.',
            source_quote: '半途而废 (bàn tú ér fèi) - to give up halfway',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'bàn tú ér fèi',
              example_sentence: '学习不能半途而废。',
              example_translation: "You can't give up studying halfway.",
              register: 'formal',
              target_language: 'zh',
              proficiency_level: 'HSK 5',
              hsk_level: 'HSK 5',
              word_type: 'expression',
              audio_recommended: true,
              image_search_query: null,
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Chengyu produce ONE card (not bidirectional). Front has fc-hanzi + fc-reading. Back includes both literal and figurative meaning. image_search_query is null for abstract idioms.',
    },
    {
      name: 'unsuitable_abstract',
      input:
        'The Chinese concept of 气 (qì) encompasses vital energy, breath, and the fundamental force of the universe in traditional Chinese philosophy. Understanding 气 requires years of practice and experiential learning.',
      output: {
        cards: [],
        unsuitable_content: [
          {
            content:
              'The Chinese concept of 气 (qì) encompasses vital energy, breath, and the fundamental force...',
            reason: 'too_abstract',
            explanation:
              'The concept of 气 as a philosophical principle cannot be reduced to atomic flashcard facts.',
          },
        ],
      },
      explanation:
        'Abstract philosophical content is filtered, not converted to poor-quality cards.',
    },
    {
      name: 'insufficient_detail',
      input: '大 (dà) - big',
      output: {
        cards: [],
        unsuitable_content: [
          {
            content: '大 (dà) - big',
            reason: 'insufficient_detail',
            explanation:
              'This entry lacks an example sentence and usage context. Please provide an example sentence.',
          },
        ],
      },
      explanation:
        'Vocabulary without example sentences is rejected as insufficient_detail.',
    },
    {
      name: 'polysemous_word',
      input:
        '打 (dǎ) - multiple meanings:\n1. to hit, to strike\n   Example: 不要打人。(Don\'t hit people.)\n2. to make a phone call\n   Example: 我打电话给你。(I\'ll call you.)\nRegister: Neutral, HSK 2',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-word"><span class="fc-hanzi">打</span></div><div class="fc-reading">dǎ — to hit / strike</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to hit, to strike (a physical action)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-hanzi">不要打人。</span><span class="fc-en">Don\'t hit people.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">打 has many meanings. Also means \'to make a phone call\' — see separate card.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">hsk::2</span><span class="fc-tag">pos::verb</span></div></div>',
            card_type: 'basic',
            tags: ['hsk::2', 'pos::verb', 'direction::recognition'],
            notes: "打 has many meanings. Also means 'to make a phone call' — see separate card.",
            source_quote: '打 (dǎ) - 1. to hit, to strike',
            confidence_scores: { atomicity: 1.0, self_contained: 0.95 },
            lang_metadata: {
              reading: 'dǎ',
              example_sentence: '不要打人。',
              example_translation: "Don't hit people.",
              register: 'neutral',
              target_language: 'zh',
              proficiency_level: 'HSK 2',
              hsk_level: 'HSK 2',
              word_type: 'vocab',
              image_recommended: true,
              image_search_query: 'person hitting punching bag',
            },
          },
          {
            front:
              '<div class="fc-front"><div class="fc-word">to hit / strike (a physical action)</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><span class="fc-hanzi">打</span> (dǎ)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-hanzi">不要打人。</span><span class="fc-en">Don\'t hit people.</span></div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">hsk::2</span><span class="fc-tag">pos::verb</span></div></div>',
            card_type: 'basic',
            tags: ['hsk::2', 'pos::verb', 'direction::production'],
            notes: "打 has many meanings. Also means 'to make a phone call' — see separate card.",
            source_quote: '打 (dǎ) - 1. to hit, to strike',
            confidence_scores: { atomicity: 1.0, self_contained: 0.95 },
            lang_metadata: {
              reading: 'dǎ',
              example_sentence: '不要打人。',
              example_translation: "Don't hit people.",
              register: 'neutral',
              target_language: 'zh',
              proficiency_level: 'HSK 2',
              hsk_level: 'HSK 2',
              word_type: 'vocab',
              image_recommended: true,
              image_search_query: 'person hitting punching bag',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Polysemous word: each meaning gets its own bidirectional pair. Shows only first meaning pair for brevity. Both cards in a pair share image_search_query.',
    },
  ],

  contentDetector: (content: string) => detectChinese(content),
};
