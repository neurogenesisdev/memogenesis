/**
 * Russian Language Sub-Hook
 *
 * Cyrillic-based: no annotation system needed (phonetic/alphabetic script).
 * CEFR proficiency levels (A1-C2), stress marks (combining acute U+0301),
 * verbal aspect (perfective/imperfective pairs), six grammatical cases,
 * grammatical gender, scientific transliteration in fc-reading.
 */

import type { LangHook } from '../types';
import { detectCyrillic } from '../detection';

export const RU_HOOK: LangHook = {
  hookKey: 'ru',
  displayName: 'Russian-English',
  domain: 'lang',
  langCode: 'ru',
  targetScript: 'Cyrillic',
  proficiencyLevels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  isPhoneticScript: true,
  annotationSystem: null,
  annotationHtmlMethod: null,
  annotationPattern: undefined,

  specializedRules: `### Rule: Stress Marks
- Russian word stress is unpredictable and must be marked for learners.
- Use the combining acute accent (U+0301) on the stressed vowel in \`fc-target\` spans: е\u0301сть, молоко\u0301.
- Stress marks are essential because stress changes meaning: за\u0301мок (castle) vs замо\u0301к (lock).
- The \`lang_metadata.reading\` field contains the scientific transliteration WITH stress marked by an acute accent on the transliterated vowel.
- Do NOT use stress marks on monosyllabic words (they are unambiguous).

### Rule: Grammatical Cases
- Russian has six grammatical cases: nominative, genitive, dative, accusative, instrumental, prepositional.
- When a noun or case usage is the focus of a card, identify the case in the notes or in \`lang_metadata.case_form\`.
- For prepositions that govern specific cases, always specify which case(s) they require.
- Example: в + prepositional (location) vs в + accusative (direction).

### Rule: Verbal Aspect (Perfective / Imperfective)
- Almost every Russian verb exists as a perfective/imperfective pair.
- Always identify the aspect in \`lang_metadata.aspect\`: \`'perfective'\` or \`'imperfective'\`.
- Always provide the aspect pair in \`lang_metadata.aspect_pair\` when one exists.
- Example: де\u0301лать (imperfective) / сде\u0301лать (perfective) — "to do/make".
- Aspect pairs should generate separate bidirectional card sets when both appear in the source.

### Rule: Grammatical Gender
- Russian nouns have three genders: masculine, feminine, neuter.
- Always include gender in \`lang_metadata.gender\` for noun cards.
- Include the gender indicator in notes: (м.) masculine, (ж.) feminine, (ср.) neuter.
- For adjective cards, show all three gender forms in notes when relevant.

### Rule: Scientific Transliteration
- Use scientific transliteration (ISO 9) in \`fc-reading\` for non-Latin display.
- Example: молоко\u0301 \u2192 moloko\u0301, де\u0301лать \u2192 de\u0301lat\u02b9.
- Transliteration is optional for advanced learners (B2+) but always include it for A1-B1.`,

  cardTypeRules: '',

  metadataRules: '',

  taggingRules: '',

  htmlTemplateOverrides: `### Additional CSS Classes (Russian)
- \`fc-target\` \u2014 Russian text span
- \`fc-reading\` \u2014 scientific transliteration display
- \`fc-register\` \u2014 register indicator

### Template: Vocabulary Recognition (Russian \u2192 English)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word"><span class="fc-target">\u0435\u0301\u0441\u0442\u044c</span></div><div class="fc-reading">jest\u02b9</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to eat</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">\u042f \u0435\u0301\u043c \u0445\u043b\u0435\u0431 \u043a\u0430\u0301\u0436\u0434\u044b\u0439 \u0434\u0435\u043d\u044c.</span><span class="fc-en">I eat bread every day.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Imperfective. Aspect pair: \u0441\u044a\u0435\u0301\u0441\u0442\u044c (perfective). Irregular conjugation: \u0435\u043c, \u0435\u0441\u0442\u0438, \u0435\u0441\u0442\u044c, \u0435\u0434\u0438\u043c, \u0435\u0434\u0438\u0442\u0435, \u0435\u0434\u044f\u0442.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::verb</span><span class="fc-tag">aspect::imperfective</span></div></div>
\`\`\`

### Template: Vocabulary Production (English \u2192 Russian)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word">to eat</div></div>
\`\`\`
Note: No Russian text on the English front \u2014 production cards test recall without Russian hints.

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><span class="fc-target">\u0435\u0301\u0441\u0442\u044c</span> (jest\u02b9)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">\u042f \u0435\u0301\u043c \u0445\u043b\u0435\u0431 \u043a\u0430\u0301\u0436\u0434\u044b\u0439 \u0434\u0435\u043d\u044c.</span><span class="fc-en">I eat bread every day.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Imperfective. Aspect pair: \u0441\u044a\u0435\u0301\u0441\u0442\u044c (perfective). Irregular conjugation.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::verb</span><span class="fc-tag">aspect::imperfective</span></div></div>
\`\`\`

### Template: Grammar Cloze (Prepositional Case)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-cloze">\u042f \u0436\u0438\u0432\u0443\u0301 \u0432 {{c1::\u041c\u043e\u0441\u043a\u0432\u0435\u0301}}.</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Explanation</div><div class="fc-content">\u0432 + prepositional case for location. \u041c\u043e\u0441\u043a\u0432\u0430\u0301 (nominative) \u2192 \u041c\u043e\u0441\u043a\u0432\u0435\u0301 (prepositional).</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">\u0432 + prepositional = location ("in Moscow"). \u0432 + accusative = direction ("to Moscow").</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">grammar::case</span><span class="fc-tag">case::prepositional</span></div></div>
\`\`\`

### Template: Expression Card

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word"><span class="fc-target">\u041f\u0440\u0438\u044f\u0301\u0442\u043d\u043e\u0433\u043e \u0430\u043f\u043f\u0435\u0442\u0438\u0301\u0442\u0430!</span></div><div class="fc-reading">Prija\u0301tnogo appeti\u0301ta!</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">"Bon appetit!" \u2014 said before a meal to wish someone a good appetite.</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">\u041f\u0440\u0438\u044f\u0301\u0442\u043d\u043e\u0433\u043e \u0430\u043f\u043f\u0435\u0442\u0438\u0301\u0442\u0430! \u0421\u0435\u0433\u043e\u0301\u0434\u043d\u044f \u043e\u0447\u0435\u043d\u044c \u0432\u043a\u0443\u0301\u0441\u043d\u043e \u0432\u044b\u0301\u0433\u043b\u044f\u0434\u0438\u0442.</span><span class="fc-en">Bon appetit! Today it looks very delicious.</span></div></div><div class="fc-section fc-meta"><span class="fc-register">formal</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::expression</span></div></div>
\`\`\``,

  metadataSchemaExtensions: {
    aspect: {
      type: ['string', 'null'],
      enum: ['perfective', 'imperfective', null],
    },
    aspect_pair: {
      type: ['string', 'null'],
    },
    case_form: {
      type: ['string', 'null'],
    },
    gender: {
      type: ['string', 'null'],
      enum: ['masculine', 'feminine', 'neuter', null],
    },
  },

  fewShotExamples: [
    {
      name: 'simple_vocabulary',
      input:
        '\u0435\u0301\u0441\u0442\u044c (jest\u02b9) - to eat\nExample: \u042f \u0435\u0301\u043c \u0445\u043b\u0435\u0431 \u043a\u0430\u0301\u0436\u0434\u044b\u0439 \u0434\u0435\u043d\u044c. (I eat bread every day.)\nRegister: Neutral, CEFR A1',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-word"><span class="fc-target">\u0435\u0301\u0441\u0442\u044c</span></div><div class="fc-reading">jest\u02b9</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to eat</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">\u042f \u0435\u0301\u043c \u0445\u043b\u0435\u0431 \u043a\u0430\u0301\u0436\u0434\u044b\u0439 \u0434\u0435\u043d\u044c.</span><span class="fc-en">I eat bread every day.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Imperfective. Aspect pair: \u0441\u044a\u0435\u0301\u0441\u0442\u044c (perfective). Irregular conjugation: \u0435\u043c, \u0435\u0441\u0442\u0438, \u0435\u0441\u0442\u044c, \u0435\u0434\u0438\u043c, \u0435\u0434\u0438\u0442\u0435, \u0435\u0434\u044f\u0442.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::verb</span><span class="fc-tag">aspect::imperfective</span></div></div>',
            card_type: 'basic',
            tags: ['cefr::a1', 'pos::verb', 'topic::food', 'aspect::imperfective', 'direction::recognition'],
            notes: 'Imperfective. Aspect pair: \u0441\u044a\u0435\u0301\u0441\u0442\u044c (perfective). Irregular conjugation.',
            source_quote: '\u0435\u0301\u0441\u0442\u044c (jest\u02b9) - to eat',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'jest\u02b9',
              example_sentence: '\u042f \u0435\u0301\u043c \u0445\u043b\u0435\u0431 \u043a\u0430\u0301\u0436\u0434\u044b\u0439 \u0434\u0435\u043d\u044c.',
              example_translation: 'I eat bread every day.',
              register: 'neutral',
              target_language: 'ru',
              proficiency_level: 'A1',
              aspect: 'imperfective',
              aspect_pair: '\u0441\u044a\u0435\u0301\u0441\u0442\u044c',
              word_type: 'vocab',
              audio_recommended: true,
              image_recommended: true,
              image_search_query: 'person eating bread at kitchen table',
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">to eat</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><span class="fc-target">\u0435\u0301\u0441\u0442\u044c</span> (jest\u02b9)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">\u042f \u0435\u0301\u043c \u0445\u043b\u0435\u0431 \u043a\u0430\u0301\u0436\u0434\u044b\u0439 \u0434\u0435\u043d\u044c.</span><span class="fc-en">I eat bread every day.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Imperfective. Aspect pair: \u0441\u044a\u0435\u0301\u0441\u0442\u044c (perfective). Irregular conjugation.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::verb</span><span class="fc-tag">aspect::imperfective</span></div></div>',
            card_type: 'basic',
            tags: ['cefr::a1', 'pos::verb', 'topic::food', 'aspect::imperfective', 'direction::production'],
            notes: 'Imperfective. Aspect pair: \u0441\u044a\u0435\u0301\u0441\u0442\u044c (perfective). Irregular conjugation.',
            source_quote: '\u0435\u0301\u0441\u0442\u044c (jest\u02b9) - to eat',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'jest\u02b9',
              example_sentence: '\u042f \u0435\u0301\u043c \u0445\u043b\u0435\u0431 \u043a\u0430\u0301\u0436\u0434\u044b\u0439 \u0434\u0435\u043d\u044c.',
              example_translation: 'I eat bread every day.',
              register: 'neutral',
              target_language: 'ru',
              proficiency_level: 'A1',
              aspect: 'imperfective',
              aspect_pair: '\u0441\u044a\u0435\u0301\u0441\u0442\u044c',
              word_type: 'vocab',
              audio_recommended: true,
              image_recommended: true,
              image_search_query: 'person eating bread at kitchen table',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Simple A1 vocabulary generates a bidirectional pair (recognition + production). Recognition front has fc-target with stress marks + fc-reading with transliteration. Production front has English only. Aspect and aspect_pair tracked in metadata. Both cards share image_search_query.',
    },
    {
      name: 'grammar_case',
      input:
        'Prepositional case with \u0432:\n\u0432 + prepositional for location. \u041c\u043e\u0441\u043a\u0432\u0430\u0301 \u2192 \u041c\u043e\u0441\u043a\u0432\u0435\u0301.\nExample: \u042f \u0436\u0438\u0432\u0443\u0301 \u0432 \u041c\u043e\u0441\u043a\u0432\u0435\u0301. (I live in Moscow.)\nCEFR A1',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-cloze">\u042f \u0436\u0438\u0432\u0443\u0301 \u0432 {{c1::\u041c\u043e\u0441\u043a\u0432\u0435\u0301}}.</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Explanation</div><div class="fc-content">\u0432 + prepositional case for location. \u041c\u043e\u0441\u043a\u0432\u0430\u0301 (nominative) \u2192 \u041c\u043e\u0441\u043a\u0432\u0435\u0301 (prepositional).</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">\u0432 + prepositional = location ("in Moscow"). \u0432 + accusative = direction ("to Moscow").</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">grammar::case</span><span class="fc-tag">case::prepositional</span></div></div>',
            card_type: 'cloze',
            tags: ['cefr::a1', 'grammar::case', 'case::prepositional'],
            notes: '\u0432 + prepositional = location ("in Moscow"). \u0432 + accusative = direction ("to Moscow").',
            source_quote: 'Prepositional case with \u0432',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'Moskve\u0301',
              example_sentence: '\u042f \u0436\u0438\u0432\u0443\u0301 \u0432 \u041c\u043e\u0441\u043a\u0432\u0435\u0301.',
              example_translation: 'I live in Moscow.',
              register: 'neutral',
              target_language: 'ru',
              proficiency_level: 'A1',
              case_form: 'prepositional',
              word_type: 'grammar',
              audio_recommended: true,
              image_search_query: null,
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Case grammar uses cloze deletion. ONE card only (no bidirectional). case_form tracked in metadata. image_search_query is null for abstract grammar.',
    },
    {
      name: 'expression',
      input:
        '\u041f\u0440\u0438\u044f\u0301\u0442\u043d\u043e\u0433\u043e \u0430\u043f\u043f\u0435\u0442\u0438\u0301\u0442\u0430! (Prija\u0301tnogo appeti\u0301ta!) - bon appetit\nLiteral meaning: "Pleasant appetite!"\nRegister: Formal, CEFR A1',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-word"><span class="fc-target">\u041f\u0440\u0438\u044f\u0301\u0442\u043d\u043e\u0433\u043e \u0430\u043f\u043f\u0435\u0442\u0438\u0301\u0442\u0430!</span></div><div class="fc-reading">Prija\u0301tnogo appeti\u0301ta!</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">"Bon appetit!" \u2014 said before a meal to wish someone a good appetite.</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">\u041f\u0440\u0438\u044f\u0301\u0442\u043d\u043e\u0433\u043e \u0430\u043f\u043f\u0435\u0442\u0438\u0301\u0442\u0430! \u0421\u0435\u0433\u043e\u0301\u0434\u043d\u044f \u043e\u0447\u0435\u043d\u044c \u0432\u043a\u0443\u0301\u0441\u043d\u043e \u0432\u044b\u0301\u0433\u043b\u044f\u0434\u0438\u0442.</span><span class="fc-en">Bon appetit! Today it looks very delicious.</span></div></div><div class="fc-section fc-meta"><span class="fc-register">formal</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::expression</span></div></div>',
            card_type: 'basic',
            tags: ['cefr::a1', 'pos::expression', 'topic::food', 'topic::manners'],
            notes: 'Common mealtime expression. Uses genitive case (\u0430\u043f\u043f\u0435\u0442\u0438\u0301\u0442\u0430 from \u0430\u043f\u043f\u0435\u0442\u0438\u0301\u0442).',
            source_quote: '\u041f\u0440\u0438\u044f\u0301\u0442\u043d\u043e\u0433\u043e \u0430\u043f\u043f\u0435\u0442\u0438\u0301\u0442\u0430! - bon appetit',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'Prija\u0301tnogo appeti\u0301ta!',
              example_sentence: '\u041f\u0440\u0438\u044f\u0301\u0442\u043d\u043e\u0433\u043e \u0430\u043f\u043f\u0435\u0442\u0438\u0301\u0442\u0430! \u0421\u0435\u0433\u043e\u0301\u0434\u043d\u044f \u043e\u0447\u0435\u043d\u044c \u0432\u043a\u0443\u0301\u0441\u043d\u043e \u0432\u044b\u0301\u0433\u043b\u044f\u0434\u0438\u0442.',
              example_translation: 'Bon appetit! Today it looks very delicious.',
              register: 'formal',
              target_language: 'ru',
              proficiency_level: 'A1',
              word_type: 'expression',
              image_recommended: true,
              image_search_query: 'russian dinner table with food spread',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Expressions produce ONE card (not bidirectional). Front has fc-target with stress marks + fc-reading with transliteration.',
    },
    {
      name: 'unsuitable_abstract',
      input:
        'The Russian concept of \u0434\u0443\u0448\u0430\u0301 (dusha\u0301, soul) represents a deep philosophical notion central to Russian literature and self-understanding. Understanding \u0434\u0443\u0448\u0430\u0301 requires immersion in Dostoevsky, Tolstoy, and the Russian spiritual tradition.',
      output: {
        cards: [],
        unsuitable_content: [
          {
            content:
              'The Russian concept of \u0434\u0443\u0448\u0430\u0301 (dusha\u0301, soul) represents a deep philosophical notion...',
            reason: 'too_abstract',
            explanation:
              'The concept of \u0434\u0443\u0448\u0430\u0301 as a philosophical/cultural principle cannot be reduced to atomic flashcard facts.',
          },
        ],
      },
      explanation:
        'Abstract philosophical content is filtered, not converted to poor-quality cards.',
    },
    {
      name: 'insufficient_detail',
      input: '\u0431\u043e\u043b\u044c\u0448\u043e\u0301\u0439 (bol\u02b9sho\u0301j) - big',
      output: {
        cards: [],
        unsuitable_content: [
          {
            content: '\u0431\u043e\u043b\u044c\u0448\u043e\u0301\u0439 (bol\u02b9sho\u0301j) - big',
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
        '\u0438\u0434\u0442\u0438\u0301 / \u0445\u043e\u0434\u0438\u0301\u0442\u044c - to go (on foot):\n1. \u0438\u0434\u0442\u0438\u0301 (idti\u0301) - unidirectional (going in one direction)\n   Example: \u042f \u0438\u0434\u0443\u0301 \u0432 \u0448\u043a\u043e\u0301\u043b\u0443. (I am going to school.)\n2. \u0445\u043e\u0434\u0438\u0301\u0442\u044c (khodi\u0301t\u02b9) - multidirectional (habitual/repeated)\n   Example: \u042f \u0445\u043e\u0436\u0443\u0301 \u0432 \u0448\u043a\u043e\u0301\u043b\u0443 \u043a\u0430\u0301\u0436\u0434\u044b\u0439 \u0434\u0435\u043d\u044c. (I go to school every day.)\nRegister: Neutral, CEFR A2',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-word"><span class="fc-target">\u0438\u0434\u0442\u0438\u0301</span></div><div class="fc-reading">idti\u0301 \u2014 to go (unidirectional)</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to go (on foot, one direction, right now)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">\u042f \u0438\u0434\u0443\u0301 \u0432 \u0448\u043a\u043e\u0301\u043b\u0443.</span><span class="fc-en">I am going to school.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Unidirectional verb of motion. Multidirectional pair: \u0445\u043e\u0434\u0438\u0301\u0442\u044c \u2014 see separate card.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a2</span><span class="fc-tag">pos::verb</span><span class="fc-tag">aspect::imperfective</span></div></div>',
            card_type: 'basic',
            tags: ['cefr::a2', 'pos::verb', 'aspect::imperfective', 'direction::recognition'],
            notes: 'Unidirectional verb of motion. Multidirectional pair: \u0445\u043e\u0434\u0438\u0301\u0442\u044c \u2014 see separate card.',
            source_quote: '\u0438\u0434\u0442\u0438\u0301 (idti\u0301) - unidirectional (going in one direction)',
            confidence_scores: { atomicity: 1.0, self_contained: 0.95 },
            lang_metadata: {
              reading: 'idti\u0301',
              example_sentence: '\u042f \u0438\u0434\u0443\u0301 \u0432 \u0448\u043a\u043e\u0301\u043b\u0443.',
              example_translation: 'I am going to school.',
              register: 'neutral',
              target_language: 'ru',
              proficiency_level: 'A2',
              aspect: 'imperfective',
              aspect_pair: '\u0445\u043e\u0434\u0438\u0301\u0442\u044c',
              word_type: 'vocab',
              image_recommended: true,
              image_search_query: 'person walking toward school building',
            },
          },
          {
            front:
              '<div class="fc-front"><div class="fc-word">to go (on foot, one direction, right now)</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><span class="fc-target">\u0438\u0434\u0442\u0438\u0301</span> (idti\u0301)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">\u042f \u0438\u0434\u0443\u0301 \u0432 \u0448\u043a\u043e\u0301\u043b\u0443.</span><span class="fc-en">I am going to school.</span></div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a2</span><span class="fc-tag">pos::verb</span><span class="fc-tag">aspect::imperfective</span></div></div>',
            card_type: 'basic',
            tags: ['cefr::a2', 'pos::verb', 'aspect::imperfective', 'direction::production'],
            notes: 'Unidirectional verb of motion. Multidirectional pair: \u0445\u043e\u0434\u0438\u0301\u0442\u044c \u2014 see separate card.',
            source_quote: '\u0438\u0434\u0442\u0438\u0301 (idti\u0301) - unidirectional (going in one direction)',
            confidence_scores: { atomicity: 1.0, self_contained: 0.95 },
            lang_metadata: {
              reading: 'idti\u0301',
              example_sentence: '\u042f \u0438\u0434\u0443\u0301 \u0432 \u0448\u043a\u043e\u0301\u043b\u0443.',
              example_translation: 'I am going to school.',
              register: 'neutral',
              target_language: 'ru',
              proficiency_level: 'A2',
              aspect: 'imperfective',
              aspect_pair: '\u0445\u043e\u0434\u0438\u0301\u0442\u044c',
              word_type: 'vocab',
              image_recommended: true,
              image_search_query: 'person walking toward school building',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Motion verb pair: unidirectional/multidirectional get separate bidirectional card pairs. Shows only the unidirectional pair for brevity. Both cards share image_search_query.',
    },
  ],

  contentDetector: (content: string) => detectCyrillic(content),
};
