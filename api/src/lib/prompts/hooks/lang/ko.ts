/**
 * Korean Language Sub-Hook
 *
 * Hangul-based: no annotation system needed (phonetic script).
 * TOPIK proficiency levels (1-6), speech level tracking, particle alternation,
 * Revised Romanization in fc-reading, Hanja notes for Sino-Korean words.
 */

import type { LangHook } from '../types';
import { detectKorean } from '../detection';

export const KO_HOOK: LangHook = {
  hookKey: 'ko',
  displayName: 'Korean-English',
  domain: 'lang',
  langCode: 'ko',
  targetScript: 'Hangul',
  proficiencyLevels: ['TOPIK 1', 'TOPIK 2', 'TOPIK 3', 'TOPIK 4', 'TOPIK 5', 'TOPIK 6'],
  isPhoneticScript: true,
  annotationSystem: null,
  annotationHtmlMethod: null,
  annotationPattern: undefined,

  specializedRules: `### Rule: Revised Romanization
- Always use Revised Romanization of Korean (RR) in the \`fc-reading\` div and \`lang_metadata.reading\` field.
- Example: 먹다 → meokda, 학교 → hakgyo, 한국어 → hangugeo.
- Do NOT use McCune-Reischauer or Yale romanization.

### Rule: Particle Alternation (Batchim-Dependent)
- Korean particles alternate based on whether the preceding syllable ends in a consonant (batchim) or vowel.
- 은/는 (topic): 은 after batchim, 는 after vowel.
- 이/가 (subject): 이 after batchim, 가 after vowel.
- 을/를 (object): 을 after batchim, 를 after vowel.
- When a particle is the focus of a card, always explain the alternation rule and provide examples of both forms.

### Rule: Speech Levels (존댓말 / 반말)
- Korean has 6 speech levels. Track the relevant speech level in \`lang_metadata.speech_level\`:
  - 해요체 (polite informal) — most common in daily conversation
  - 합쇼체 (formal polite) — news, business, official settings
  - 해체 (casual) — close friends, younger people
  - 하게체 (semi-formal) — literary, older speakers
  - 하오체 (formal archaic) — historical/literary contexts
  - 해라체 (plain/literary) — writing, proverbs, reported speech
- For vocabulary cards, show the 해요체 form in the example sentence by default.

### Rule: Number Systems
- Korean uses two number systems: native Korean (하나, 둘, 셋...) and Sino-Korean (일, 이, 삼...).
- Native Korean numbers are used with counters for small quantities (개, 명, 마리, etc.).
- Sino-Korean numbers are used for dates, money, phone numbers, and large quantities.
- When a number or counter is the focus of a card, specify which system it belongs to.

### Rule: Hanja (漢字)
- When a Sino-Korean word has a commonly tested Hanja form, include it in the notes section.
- Example: 학교 (學校, hakgyo) — school. The Hanja 學 (learn) + 校 (school) aids memorization.
- Do NOT require Hanja knowledge — it is supplementary information for advanced learners.`,

  cardTypeRules: '',

  metadataRules: '',

  taggingRules: '',

  htmlTemplateOverrides: `### Additional CSS Classes (Korean)
- \`fc-target\` — Korean text span
- \`fc-reading\` — Revised Romanization display
- \`fc-register\` — register indicator

### Template: Vocabulary Recognition (Korean → English)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word"><span class="fc-target">먹다</span></div><div class="fc-reading">meokda</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to eat</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">저는 매일 밥을 먹어요.</span><span class="fc-en">I eat rice every day.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Regular verb. 해요체: 먹어요, 합쇼체: 먹습니다.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">topik::1</span><span class="fc-tag">pos::verb</span></div></div>
\`\`\`

### Template: Vocabulary Production (English → Korean)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word">to eat</div></div>
\`\`\`
Note: No Korean text on the English front — production cards test recall without Korean hints.

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><span class="fc-target">먹다</span> (meokda)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">저는 매일 밥을 먹어요.</span><span class="fc-en">I eat rice every day.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Regular verb. 해요체: 먹어요, 합쇼체: 먹습니다.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">topik::1</span><span class="fc-tag">pos::verb</span></div></div>
\`\`\`

### Template: Grammar Cloze (Particle)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-cloze">저는 밥{{c1::을}} 먹어요.</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Explanation</div><div class="fc-content">을 is the object particle used after a syllable ending in a consonant (batchim). After a vowel, use 를 instead.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">을/를 alternation: 밥을 (batchim ㅂ → 을), 나를 (vowel → 를).</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">topik::1</span><span class="fc-tag">grammar::particle</span></div></div>
\`\`\`

### Template: Expression Card

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word"><span class="fc-target">잘 먹겠습니다</span></div><div class="fc-reading">jal meokgesseumnida</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">"I will eat well" — said before eating to express gratitude for the meal.</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">잘 먹겠습니다! 오늘 음식이 정말 맛있어 보여요.</span><span class="fc-en">Thank you for the meal! Today's food looks really delicious.</span></div></div><div class="fc-section fc-meta"><span class="fc-register">formal</span><span class="fc-tag">topik::1</span><span class="fc-tag">pos::expression</span></div></div>
\`\`\``,

  metadataSchemaExtensions: {
    topik_level: {
      type: ['string', 'null'],
      enum: ['TOPIK 1', 'TOPIK 2', 'TOPIK 3', 'TOPIK 4', 'TOPIK 5', 'TOPIK 6', null],
    },
    speech_level: {
      type: ['string', 'null'],
      enum: ['해요체', '합쇼체', '해체', '하게체', '하오체', '해라체', null],
    },
    hanja_form: {
      type: ['string', 'null'],
    },
  },

  fewShotExamples: [
    {
      name: 'simple_vocabulary',
      input:
        '먹다 (meokda) - to eat\nExample: 저는 매일 밥을 먹어요. (I eat rice every day.)\nRegister: Neutral, TOPIK 1',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-word"><span class="fc-target">먹다</span></div><div class="fc-reading">meokda</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to eat</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">저는 매일 밥을 먹어요.</span><span class="fc-en">I eat rice every day.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Regular verb. 해요체: 먹어요, 합쇼체: 먹습니다.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">topik::1</span><span class="fc-tag">pos::verb</span></div></div>',
            card_type: 'basic',
            tags: ['topik::1', 'pos::verb', 'topic::food', 'direction::recognition'],
            notes: 'Regular verb. 해요체: 먹어요, 합쇼체: 먹습니다.',
            source_quote: '먹다 (meokda) - to eat',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'meokda',
              example_sentence: '저는 매일 밥을 먹어요.',
              example_translation: 'I eat rice every day.',
              register: 'neutral',
              target_language: 'ko',
              proficiency_level: 'TOPIK 1',
              topik_level: 'TOPIK 1',
              speech_level: '해요체',
              word_type: 'vocab',
              audio_recommended: true,
              image_recommended: true,
              image_search_query: 'person eating bowl of rice with spoon',
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">to eat</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><span class="fc-target">먹다</span> (meokda)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">저는 매일 밥을 먹어요.</span><span class="fc-en">I eat rice every day.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Regular verb. 해요체: 먹어요, 합쇼체: 먹습니다.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">topik::1</span><span class="fc-tag">pos::verb</span></div></div>',
            card_type: 'basic',
            tags: ['topik::1', 'pos::verb', 'topic::food', 'direction::production'],
            notes: 'Regular verb. 해요체: 먹어요, 합쇼체: 먹습니다.',
            source_quote: '먹다 (meokda) - to eat',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'meokda',
              example_sentence: '저는 매일 밥을 먹어요.',
              example_translation: 'I eat rice every day.',
              register: 'neutral',
              target_language: 'ko',
              proficiency_level: 'TOPIK 1',
              topik_level: 'TOPIK 1',
              speech_level: '해요체',
              word_type: 'vocab',
              audio_recommended: true,
              image_recommended: true,
              image_search_query: 'person eating bowl of rice with spoon',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Simple TOPIK 1 vocabulary generates a bidirectional pair (recognition + production). Recognition front has fc-target + fc-reading with Revised Romanization. Production front has English only. No <ruby> tags — Hangul is phonetic. Both cards share image_search_query.',
    },
    {
      name: 'grammar_particle',
      input:
        '을/를 (eul/reul) - object particle:\nThe object particle 을 is used after a consonant (batchim), 를 after a vowel.\nExample: 저는 밥을 먹어요. (I eat rice.)\nTOPIK 1',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-cloze">저는 밥{{c1::을}} 먹어요.</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Explanation</div><div class="fc-content">을 is the object particle used after a syllable ending in a consonant (batchim). After a vowel, use 를 instead.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">을/를 alternation: 밥을 (batchim ㅂ → 을), 나를 (vowel → 를).</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">topik::1</span><span class="fc-tag">grammar::particle</span></div></div>',
            card_type: 'cloze',
            tags: ['topik::1', 'grammar::particle'],
            notes: '을/를 alternation: 밥을 (batchim ㅂ → 을), 나를 (vowel → 를).',
            source_quote: '을/를 (eul/reul) - object particle',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'eul/reul',
              example_sentence: '저는 밥을 먹어요.',
              example_translation: 'I eat rice.',
              register: 'neutral',
              target_language: 'ko',
              proficiency_level: 'TOPIK 1',
              topik_level: 'TOPIK 1',
              word_type: 'grammar',
              audio_recommended: true,
              image_search_query: null,
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Particle grammar uses cloze deletion. ONE card only (no bidirectional). image_search_query is null for abstract grammar concepts.',
    },
    {
      name: 'expression',
      input:
        '잘 먹겠습니다 (jal meokgesseumnida) - said before eating\nLiteral meaning: "I will eat well"\nRegister: Formal (합쇼체), TOPIK 1',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-word"><span class="fc-target">잘 먹겠습니다</span></div><div class="fc-reading">jal meokgesseumnida</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">"I will eat well" — said before eating to express gratitude for the meal.</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">잘 먹겠습니다! 오늘 음식이 정말 맛있어 보여요.</span><span class="fc-en">Thank you for the meal! Today\'s food looks really delicious.</span></div></div><div class="fc-section fc-meta"><span class="fc-register">formal</span><span class="fc-tag">topik::1</span><span class="fc-tag">pos::expression</span></div></div>',
            card_type: 'basic',
            tags: ['topik::1', 'pos::expression', 'topic::food', 'topic::manners'],
            notes: 'Used before meals in formal/polite settings. 합쇼체 speech level.',
            source_quote: '잘 먹겠습니다 (jal meokgesseumnida) - said before eating',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'jal meokgesseumnida',
              example_sentence: '잘 먹겠습니다! 오늘 음식이 정말 맛있어 보여요.',
              example_translation: "Thank you for the meal! Today's food looks really delicious.",
              register: 'formal',
              target_language: 'ko',
              proficiency_level: 'TOPIK 1',
              topik_level: 'TOPIK 1',
              speech_level: '합쇼체',
              word_type: 'expression',
              image_recommended: true,
              image_search_query: 'korean meal table before eating',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Expressions produce ONE card (not bidirectional). Front has fc-target + fc-reading. Speech level tracked in metadata.',
    },
    {
      name: 'unsuitable_abstract',
      input:
        'The Korean concept of 정 (jeong) represents a deep emotional bond that develops over time between people. Understanding 정 requires lived experience within Korean social relationships.',
      output: {
        cards: [],
        unsuitable_content: [
          {
            content:
              'The Korean concept of 정 (jeong) represents a deep emotional bond that develops over time...',
            reason: 'too_abstract',
            explanation:
              'The concept of 정 as an emotional/cultural principle cannot be reduced to atomic flashcard facts.',
          },
        ],
      },
      explanation:
        'Abstract cultural content is filtered, not converted to poor-quality cards.',
    },
    {
      name: 'insufficient_detail',
      input: '큰 (keun) - big',
      output: {
        cards: [],
        unsuitable_content: [
          {
            content: '큰 (keun) - big',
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
        '타다 (tada) - multiple meanings:\n1. to ride (a vehicle)\n   Example: 버스를 타다. (To ride the bus.)\n2. to burn\n   Example: 불에 타다. (To burn in fire.)\nRegister: Neutral, TOPIK 2',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-word"><span class="fc-target">타다</span></div><div class="fc-reading">tada — to ride</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to ride (a vehicle, transportation)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">저는 매일 버스를 타요.</span><span class="fc-en">I ride the bus every day.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">타다 has multiple meanings. Also means \'to burn\' — see separate card.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">topik::2</span><span class="fc-tag">pos::verb</span></div></div>',
            card_type: 'basic',
            tags: ['topik::2', 'pos::verb', 'direction::recognition'],
            notes: "타다 has multiple meanings. Also means 'to burn' — see separate card.",
            source_quote: '타다 (tada) - 1. to ride (a vehicle)',
            confidence_scores: { atomicity: 1.0, self_contained: 0.95 },
            lang_metadata: {
              reading: 'tada',
              example_sentence: '저는 매일 버스를 타요.',
              example_translation: 'I ride the bus every day.',
              register: 'neutral',
              target_language: 'ko',
              proficiency_level: 'TOPIK 2',
              topik_level: 'TOPIK 2',
              speech_level: '해요체',
              word_type: 'vocab',
              image_recommended: true,
              image_search_query: 'person boarding city bus',
            },
          },
          {
            front:
              '<div class="fc-front"><div class="fc-word">to ride (a vehicle, transportation)</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><span class="fc-target">타다</span> (tada)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">저는 매일 버스를 타요.</span><span class="fc-en">I ride the bus every day.</span></div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">topik::2</span><span class="fc-tag">pos::verb</span></div></div>',
            card_type: 'basic',
            tags: ['topik::2', 'pos::verb', 'direction::production'],
            notes: "타다 has multiple meanings. Also means 'to burn' — see separate card.",
            source_quote: '타다 (tada) - 1. to ride (a vehicle)',
            confidence_scores: { atomicity: 1.0, self_contained: 0.95 },
            lang_metadata: {
              reading: 'tada',
              example_sentence: '저는 매일 버스를 타요.',
              example_translation: 'I ride the bus every day.',
              register: 'neutral',
              target_language: 'ko',
              proficiency_level: 'TOPIK 2',
              topik_level: 'TOPIK 2',
              speech_level: '해요체',
              word_type: 'vocab',
              image_recommended: true,
              image_search_query: 'person boarding city bus',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Polysemous word: each meaning gets its own bidirectional pair. Shows only first meaning pair for brevity. Both cards in a pair share image_search_query.',
    },
  ],

  contentDetector: (content: string) => detectKorean(content),
};
