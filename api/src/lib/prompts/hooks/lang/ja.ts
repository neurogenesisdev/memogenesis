/**
 * Japanese Language Sub-Hook
 *
 * Japanese-specific features: furigana (ruby annotations), JLPT levels,
 * pitch accent, per-kanji annotations, kana-only expressions.
 *
 * Extracted from lang-v1.2.0.ts — all 6 few-shot examples ported with
 * target_language: 'ja' added to metadata.
 */

import type { LangHook } from '../types';
import { detectJapanese } from '../detection';

export const JA_HOOK: LangHook = {
  hookKey: 'ja',
  displayName: 'Japanese-English',
  domain: 'lang',
  langCode: 'ja',
  targetScript: 'CJK + Kana',
  proficiencyLevels: ['N5', 'N4', 'N3', 'N2', 'N1'],
  isPhoneticScript: false,
  annotationSystem: 'furigana',
  annotationHtmlMethod: 'ruby',
  annotationPattern: /[(\uff08][ぁ-んァ-ヴー]{2,}[)\uff09]/,

  specializedRules: `### Rule: Structured HTML with Ruby Furigana
- All front and back fields MUST use structured HTML with \`fc-*\` CSS classes.
- Add per-kanji \`<ruby>\` annotations for furigana: \`<ruby>食<rt>た</rt></ruby>べる\`
- The \`lang_metadata.reading\` field is STILL REQUIRED (for search/programmatic access).
- Parenthesized readings like \`食べる(たべる)\` or \`食べる（たべる）\` are FORBIDDEN — use \`<ruby>\` tags instead.
- Furigana applies to ALL kanji in EVERY section of the card:
  - fc-word (front word display)
  - fc-meaning / fc-content (back meaning/answer)
  - fc-example (example sentences)
  - fc-notes (notes — when notes contain Japanese text)
  - fc-cloze (cloze sentences — but NEVER inside {{c1::}} markers)
  No kanji should EVER appear without a \`<ruby>\` annotation, regardless of which section it is in.
- For jukujikun (熟字訓) compounds where the reading applies to the whole word rather than individual kanji (e.g. 今日=きょう, 大人=おとな, 昨日=きのう), use group ruby: \`<ruby>今日<rt>きょう</rt></ruby>\`. Do NOT split the reading across individual kanji.
- Do NOT place \`<ruby>\` tags inside \`{{c1::}}\` cloze deletions — Anki cannot render HTML inside cloze markers.`,

  cardTypeRules: '',

  metadataRules: '',

  taggingRules: '',

  htmlTemplateOverrides: `### Additional CSS Classes (Japanese)
- \`fc-reading\` — kana reading display
- \`fc-jp\` — Japanese text span
- \`fc-en\` — English text span
- \`fc-register\` — register indicator

### Template: Vocabulary Recognition (Japanese → English)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word"><ruby>食<rt>た</rt></ruby>べる</div><div class="fc-reading">たべる</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to eat</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp"><ruby>毎<rt>まい</rt></ruby><ruby>朝<rt>あさ</rt></ruby>パンを<ruby>食<rt>た</rt></ruby>べます。</span><span class="fc-en">I eat bread every morning.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Ichidan (る) verb.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span></div></div>
\`\`\`

### Template: Vocabulary Production (English → Japanese)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word">to eat</div></div>
\`\`\`
Note: No furigana on the English front — production cards test recall without Japanese hints.

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><ruby>食<rt>た</rt></ruby>べる</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp"><ruby>毎<rt>まい</rt></ruby><ruby>朝<rt>あさ</rt></ruby>パンを<ruby>食<rt>た</rt></ruby>べます。</span><span class="fc-en">I eat bread every morning.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Ichidan (る) verb.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span></div></div>
\`\`\`

### Template: Grammar Cloze

Front:
\`\`\`html
<div class="fc-front"><div class="fc-cloze"><ruby>図<rt>と</rt></ruby><ruby>書<rt>しょ</rt></ruby><ruby>館<rt>かん</rt></ruby>{{c1::で}}<ruby>勉<rt>べん</rt></ruby><ruby>強<rt>きょう</rt></ruby>します。</div></div>
\`\`\`
CRITICAL: \`<ruby>\` tags MUST NOT appear inside \`{{c1::}}\` — place them before/after the cloze marker only.

### Template: Expression Card

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word">いただきます</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">"I humbly receive" — said before eating.</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">いただきます！<ruby>今日<rt>きょう</rt></ruby>の<ruby>料<rt>りょう</rt></ruby><ruby>理<rt>り</rt></ruby>はおいしそうですね。</span><span class="fc-en">Let's eat! Today's food looks delicious.</span></div></div><div class="fc-section fc-meta"><span class="fc-register">formal</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::expression</span></div></div>
\`\`\``,

  metadataSchemaExtensions: {
    jlpt_level: {
      type: ['string', 'null'],
      enum: ['N5', 'N4', 'N3', 'N2', 'N1', null],
    },
  },

  fewShotExamples: [
    {
      name: 'simple_vocabulary',
      input:
        '食べる (たべる) - to eat\nExample: 毎朝パンを食べます。(I eat bread every morning.)\nRegister: Neutral, JLPT N5',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-word"><ruby>食<rt>た</rt></ruby>べる</div><div class="fc-reading">たべる</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to eat</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp"><ruby>毎<rt>まい</rt></ruby><ruby>朝<rt>あさ</rt></ruby>パンを<ruby>食<rt>た</rt></ruby>べます。</span><span class="fc-en">I eat bread every morning.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Ichidan (る) verb. Conjugation: <ruby>食<rt>た</rt></ruby>べます (polite), <ruby>食<rt>た</rt></ruby>べない (negative).</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span></div></div>',
            card_type: 'basic',
            tags: ['jlpt::n5', 'pos::verb', 'topic::food', 'direction::recognition'],
            notes: 'Ichidan (る) verb. Conjugation: 食べます (polite), 食べない (negative).',
            source_quote: '食べる (たべる) - to eat',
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
              audio_recommended: true,
              image_recommended: true,
              image_search_query: 'person eating meal with chopsticks',
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">to eat</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><ruby>食<rt>た</rt></ruby>べる</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp"><ruby>毎<rt>まい</rt></ruby><ruby>朝<rt>あさ</rt></ruby>パンを<ruby>食<rt>た</rt></ruby>べます。</span><span class="fc-en">I eat bread every morning.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Ichidan (る) verb. Conjugation: <ruby>食<rt>た</rt></ruby>べます (polite), <ruby>食<rt>た</rt></ruby>べない (negative).</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span></div></div>',
            card_type: 'basic',
            tags: ['jlpt::n5', 'pos::verb', 'topic::food', 'direction::production'],
            notes: 'Ichidan (る) verb. Conjugation: 食べます (polite), 食べない (negative).',
            source_quote: '食べる (たべる) - to eat',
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
              audio_recommended: true,
              image_recommended: true,
              image_search_query: 'person eating meal with chopsticks',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Simple N5 vocabulary generates a bidirectional pair (recognition + production). Recognition front has <ruby> furigana and fc-reading; production front has English only. Back sides use fc-section blocks. Notes contain Japanese conjugation forms WITH furigana (<ruby> tags in fc-notes). Both cards share image_search_query.',
    },
    {
      name: 'grammar_particle',
      input:
        'で particle - location of action:\nThe particle で marks the location where an action takes place.\nExample: 図書館で勉強します。(I study at the library.)\nJLPT N5',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-cloze"><ruby>図<rt>と</rt></ruby><ruby>書<rt>しょ</rt></ruby><ruby>館<rt>かん</rt></ruby>{{c1::で}}<ruby>勉<rt>べん</rt></ruby><ruby>強<rt>きょう</rt></ruby>します。</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Explanation</div><div class="fc-content">The particle で marks the location where an action takes place.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">で = action location, に = existence location.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">grammar::particle</span></div></div>',
            card_type: 'cloze',
            tags: ['jlpt::n5', 'grammar::particle', 'pos::particle'],
            notes: 'で = action location, に = existence location.',
            source_quote: 'で particle - location of action',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'で',
              example_sentence: '図書館で勉強します。',
              example_translation: 'I study at the library.',
              register: 'neutral',
              target_language: 'ja',
              proficiency_level: 'N5',
              jlpt_level: 'N5',
              word_type: 'grammar',
              audio_recommended: true,
              image_search_query: null,
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Grammar uses cloze deletion wrapped in fc-cloze. ONE card only (no bidirectional). <ruby> tags appear OUTSIDE {{c1::で}} — never inside cloze markers. image_search_query is null for abstract grammar.',
    },
    {
      name: 'expression',
      input:
        'いただきます - said before eating\nLiteral meaning: "I humbly receive"\nRegister: Formal, JLPT N5',
      output: {
        cards: [
          {
            front: '<div class="fc-front"><div class="fc-word">いただきます</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">"I humbly receive" — said before eating to express gratitude for the food.</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">いただきます！<ruby>今日<rt>きょう</rt></ruby>の<ruby>料<rt>りょう</rt></ruby><ruby>理<rt>り</rt></ruby>はおいしそうですね。</span><span class="fc-en">Let\'s eat! Today\'s food looks delicious.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Used at the start of every meal. The humble form of もらう (to receive).</div></div><div class="fc-section fc-meta"><span class="fc-register">formal</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::expression</span></div></div>',
            card_type: 'basic',
            tags: ['jlpt::n5', 'pos::expression', 'topic::food', 'topic::manners'],
            notes: 'Used at the start of every meal. The humble form of もらう (to receive).',
            source_quote: 'いただきます - said before eating / Literal meaning: "I humbly receive"',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'いただきます',
              example_sentence: 'いただきます！今日の料理はおいしそうですね。',
              example_translation: "Let's eat! Today's food looks delicious.",
              register: 'formal',
              target_language: 'ja',
              proficiency_level: 'N5',
              jlpt_level: 'N5',
              word_type: 'expression',
              image_recommended: true,
              image_search_query: 'japanese meal table before eating',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Expressions produce ONE card (not bidirectional). Front has fc-word with plain kana. image_search_query provided for culturally visual expressions.',
    },
    {
      name: 'unsuitable_abstract',
      input:
        'The Japanese concept of 間 (ま) represents the aesthetic appreciation of empty space and silence. Understanding 間 requires experiential immersion rather than memorization.',
      output: {
        cards: [],
        unsuitable_content: [
          {
            content: 'The Japanese concept of 間 (ま) represents the aesthetic appreciation of empty space...',
            reason: 'too_abstract',
            explanation:
              'The concept of 間 is a philosophical/aesthetic principle that cannot be reduced to atomic flashcard facts.',
          },
        ],
      },
      explanation:
        'Abstract philosophical content is filtered, not converted to poor-quality cards.',
    },
    {
      name: 'insufficient_detail',
      input: '車 (くるま) - car',
      output: {
        cards: [],
        unsuitable_content: [
          {
            content: '車 (くるま) - car',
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
        '取る (とる) - multiple meanings:\n1. to take, to pick up\n   Example: テーブルからコップを取ってください。\n2. to take (a photo)\n   Example: 写真を取りましょう。\nRegister: Neutral, JLPT N5',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-word"><ruby>取<rt>と</rt></ruby>る</div><div class="fc-reading">とる — to take / pick up</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to take, to pick up (a physical object)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">テーブルからコップを<ruby>取<rt>と</rt></ruby>ってください。</span><span class="fc-en">Please take the cup from the table.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Godan verb. Also means \'to take a photo\' — see separate card.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span></div></div>',
            card_type: 'basic',
            tags: ['jlpt::n5', 'pos::verb', 'direction::recognition'],
            notes: 'Godan verb. Also means \'to take a photo\' — see separate card.',
            source_quote: '取る (とる) - 1. to take, to pick up',
            confidence_scores: { atomicity: 1.0, self_contained: 0.95 },
            lang_metadata: {
              reading: 'とる',
              example_sentence: 'テーブルからコップを取ってください。',
              example_translation: 'Please take the cup from the table.',
              register: 'neutral',
              target_language: 'ja',
              proficiency_level: 'N5',
              jlpt_level: 'N5',
              word_type: 'vocab',
              image_recommended: true,
              image_search_query: 'hand picking up cup from table',
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">to take / pick up (a physical object)</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><ruby>取<rt>と</rt></ruby>る</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">テーブルからコップを<ruby>取<rt>と</rt></ruby>ってください。</span><span class="fc-en">Please take the cup from the table.</span></div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span></div></div>',
            card_type: 'basic',
            tags: ['jlpt::n5', 'pos::verb', 'direction::production'],
            notes: 'Godan verb. Also means \'to take a photo\' — see separate card.',
            source_quote: '取る (とる) - 1. to take, to pick up',
            confidence_scores: { atomicity: 1.0, self_contained: 0.95 },
            lang_metadata: {
              reading: 'とる',
              example_sentence: 'テーブルからコップを取ってください。',
              example_translation: 'Please take the cup from the table.',
              register: 'neutral',
              target_language: 'ja',
              proficiency_level: 'N5',
              jlpt_level: 'N5',
              word_type: 'vocab',
              image_recommended: true,
              image_search_query: 'hand picking up cup from table',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Polysemous word: each meaning gets its own bidirectional pair. Both cards in a pair share image_search_query. Shows only first meaning pair for brevity.',
    },
  ],

  contentDetector: (content: string) => detectJapanese(content),
};
