/**
 * Arabic Language Sub-Hook
 *
 * Arabic script (abjad): no annotation system needed (phonemic script).
 * CEFR proficiency levels (A1-C2), DIN 31635 romanization in fc-reading,
 * triliteral root morphology, tashkeel (diacritics) policy, dialect labeling,
 * RTL rendering via dir="rtl" lang="ar" on fc-target spans.
 */

import type { LangHook } from '../types';
import { detectArabicScript } from '../detection';

export const AR_HOOK: LangHook = {
  hookKey: 'ar',
  displayName: 'Arabic-English',
  domain: 'lang',
  langCode: 'ar',
  targetScript: 'Arabic',
  proficiencyLevels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  isPhoneticScript: true,
  annotationSystem: null,
  annotationHtmlMethod: null,
  annotationPattern: undefined,

  specializedRules: `### Rule: RTL Rendering
- ALL Arabic text spans MUST include \`dir="rtl" lang="ar"\` attributes.
- Use \`<span class="fc-target" dir="rtl" lang="ar">\` for every Arabic text span.
- This applies to fc-target in front cards, back cards, and example sentences.
- English text does NOT get dir/lang attributes.

### Rule: DIN 31635 Romanization
- Always use DIN 31635 academic transliteration in the \`fc-reading\` div and \`lang_metadata.reading\` field.
- Key mappings: ع \u2192 \u02bf, غ \u2192 \u0121, ق \u2192 q, ث \u2192 \u1e6f, ذ \u2192 \u1e0f, ص \u2192 \u1e63, ض \u2192 \u1e0d, ط \u2192 \u1e6d, ظ \u2192 \u1e93, ح \u2192 \u1e25, خ \u2192 \u1e2b, ش \u2192 \u0161.
- Long vowels: \u0101 (\u0627), \u012b (\u064a), \u016b (\u0648).
- Do NOT use informal romanization (e.g., 3 for \u0639, 7 for \u062d).

### Rule: Diacritics (Tashkeel) Policy
- For A1\u2013B1 cards: include full short vowel marks (fat\u1e25a, \u1e0damma, kasra, sukun, shadda) on Arabic text.
- For B2+ cards: omit short vowels to match native Arabic text conventions.
- Always include shadda (\u0651) regardless of level when it is phonemically significant.
- The tashkeel policy applies to \`fc-target\` spans, example sentences, and cloze content.

### Rule: Triliteral Root Morphology
- Arabic words derive from consonantal roots (usually 3 letters, sometimes 4).
- Always include the root in \`lang_metadata.root\` when identifiable (e.g., \u0643-\u062a-\u0628 for \u0643\u0650\u062a\u064e\u0627\u0628).
- For derived forms, explain the derivation pattern in the notes section.
- Example: \u0645\u064e\u0643\u0652\u062a\u064e\u0628 (maktab, office/desk) from root \u0643-\u062a-\u0628 (k-t-b, writing) \u2014 maf\u02bfal pattern (place of action).

### Rule: Dialect Labeling
- Always set \`lang_metadata.dialect\` to one of: \`'msa'\`, \`'egyptian'\`, \`'levantine'\`, \`'gulf'\`, \`'moroccan'\`.
- Default to \`'msa'\` (Modern Standard Arabic) unless the source content is explicitly dialectal.
- When dialect-specific vocabulary appears, note the MSA equivalent in the notes section.

### Rule: Grammatical Case (I\u02bfr\u0101b)
- Arabic has three grammatical cases: nominative (marf\u016b\u02bf), accusative (man\u1e63\u016bb), genitive (ma\u01e7r\u016br).
- For grammar cards involving case usage, identify the case and explain the governing factor.
- For construct state (i\u1e0d\u0101fa), note that the second noun is always genitive.

### Rule: Gender and Number Agreement
- Arabic has masculine/feminine gender and singular/dual/plural number.
- Include gender in notes for noun cards: (\u0645.) masculine, (\u0645\u0624.) feminine.
- For verb cards, note the conjugation pattern (past/present) relevant to the example.

### Rule: Hamza Seating
- Hamza (\u0621) changes its seat (\u0623, \u0625, \u0624, \u0626) based on surrounding vowels.
- When hamza seating is pedagogically relevant (e.g., verb conjugation, word derivation), explain the rule briefly in notes.`,

  cardTypeRules: '',

  metadataRules: '',

  taggingRules: '',

  htmlTemplateOverrides: `### Additional CSS Classes (Arabic)
- \`fc-target\` \u2014 Arabic text span (MUST include \`dir="rtl" lang="ar"\`)
- \`fc-reading\` \u2014 DIN 31635 transliteration display
- \`fc-register\` \u2014 register indicator

### Template: Vocabulary Recognition (Arabic \u2192 English)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word"><span class="fc-target" dir="rtl" lang="ar">\u0643\u0650\u062a\u064e\u0627\u0628</span></div><div class="fc-reading">kit\u0101b</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">book</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target" dir="rtl" lang="ar">\u0642\u064e\u0631\u064e\u0623\u0652\u062a\u064f \u0643\u0650\u062a\u064e\u0627\u0628\u064b\u0627 \u0645\u064f\u0645\u0652\u062a\u0650\u0639\u064b\u0627.</span><span class="fc-en">I read an interesting book.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Root: \u0643-\u062a-\u0628 (k-t-b, writing). Plural: \u0643\u064f\u062a\u064f\u0628 (kutub). (\u0645.) masculine.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::noun</span></div></div>
\`\`\`

### Template: Vocabulary Production (English \u2192 Arabic)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word">book</div></div>
\`\`\`
Note: No Arabic text on the English front \u2014 production cards test recall without Arabic hints.

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><span class="fc-target" dir="rtl" lang="ar">\u0643\u0650\u062a\u064e\u0627\u0628</span> (kit\u0101b)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target" dir="rtl" lang="ar">\u0642\u064e\u0631\u064e\u0623\u0652\u062a\u064f \u0643\u0650\u062a\u064e\u0627\u0628\u064b\u0627 \u0645\u064f\u0645\u0652\u062a\u0650\u0639\u064b\u0627.</span><span class="fc-en">I read an interesting book.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Root: \u0643-\u062a-\u0628 (k-t-b, writing). Plural: \u0643\u064f\u062a\u064f\u0628 (kutub). (\u0645.) masculine.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::noun</span></div></div>
\`\`\`

### Template: Grammar Cloze (Idafa Construct)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-cloze"><span class="fc-target" dir="rtl" lang="ar">\u0628\u064e\u0627\u0628\u064f {{c1::\u0627\u0644\u0652\u0628\u064e\u064a\u0652\u062a\u0650}}</span></div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Explanation</div><div class="fc-content">In the idafa (construct state), the second noun is always in the genitive case (majr\u016br). \u0627\u0644\u0628\u064e\u064a\u0652\u062a (al-bayt, the house) \u2192 \u0627\u0644\u0628\u064e\u064a\u0652\u062a\u0650 (al-bayti, genitive).</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">\u0628\u064e\u0627\u0628\u064f \u0627\u0644\u0628\u064e\u064a\u0652\u062a\u0650 = "the door of the house." The first noun (\u0628\u064e\u0627\u0628) loses its tanwin and the definite article.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a2</span><span class="fc-tag">grammar::idafa</span></div></div>
\`\`\`

### Template: Expression Card

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word"><span class="fc-target" dir="rtl" lang="ar">\u0625\u0650\u0646\u0652 \u0634\u064e\u0627\u0621\u064e \u0627\u0644\u0644\u0651\u064e\u0647</span></div><div class="fc-reading">in \u0161\u0101\u02bea ll\u0101h</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">"God willing" \u2014 used when speaking about future plans or hopes.</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target" dir="rtl" lang="ar">\u0633\u064e\u0623\u064f\u0633\u064e\u0627\u0641\u0650\u0631\u064f \u063a\u064e\u062f\u064b\u0627\u060c \u0625\u0650\u0646\u0652 \u0634\u064e\u0627\u0621\u064e \u0627\u0644\u0644\u0651\u064e\u0647.</span><span class="fc-en">I will travel tomorrow, God willing.</span></div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::expression</span></div></div>
\`\`\``,

  metadataSchemaExtensions: {
    root: {
      type: ['string', 'null'],
    },
    dialect: {
      type: ['string', 'null'],
      enum: ['msa', 'egyptian', 'levantine', 'gulf', 'moroccan', null],
    },
    verbal_noun: {
      type: ['string', 'null'],
    },
    derived_forms: {
      type: ['string', 'null'],
    },
  },

  fewShotExamples: [
    {
      name: 'simple_vocabulary',
      input:
        '\u0643\u0650\u062a\u064e\u0627\u0628 (kit\u0101b) - book\nExample: \u0642\u064e\u0631\u064e\u0623\u0652\u062a\u064f \u0643\u0650\u062a\u064e\u0627\u0628\u064b\u0627 \u0645\u064f\u0645\u0652\u062a\u0650\u0639\u064b\u0627. (I read an interesting book.)\nRoot: \u0643-\u062a-\u0628\nRegister: Neutral, CEFR A1',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-word"><span class="fc-target" dir="rtl" lang="ar">\u0643\u0650\u062a\u064e\u0627\u0628</span></div><div class="fc-reading">kit\u0101b</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">book</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target" dir="rtl" lang="ar">\u0642\u064e\u0631\u064e\u0623\u0652\u062a\u064f \u0643\u0650\u062a\u064e\u0627\u0628\u064b\u0627 \u0645\u064f\u0645\u0652\u062a\u0650\u0639\u064b\u0627.</span><span class="fc-en">I read an interesting book.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Root: \u0643-\u062a-\u0628 (k-t-b, writing). Plural: \u0643\u064f\u062a\u064f\u0628 (kutub). (\u0645.) masculine.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::noun</span></div></div>',
            card_type: 'basic',
            tags: ['cefr::a1', 'pos::noun', 'topic::education', 'direction::recognition'],
            notes: 'Root: \u0643-\u062a-\u0628 (k-t-b, writing). Plural: \u0643\u064f\u062a\u064f\u0628 (kutub). (\u0645.) masculine.',
            source_quote: '\u0643\u0650\u062a\u064e\u0627\u0628 (kit\u0101b) - book',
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
              audio_recommended: true,
              image_recommended: true,
              image_search_query: 'person reading open book at desk',
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">book</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><span class="fc-target" dir="rtl" lang="ar">\u0643\u0650\u062a\u064e\u0627\u0628</span> (kit\u0101b)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target" dir="rtl" lang="ar">\u0642\u064e\u0631\u064e\u0623\u0652\u062a\u064f \u0643\u0650\u062a\u064e\u0627\u0628\u064b\u0627 \u0645\u064f\u0645\u0652\u062a\u0650\u0639\u064b\u0627.</span><span class="fc-en">I read an interesting book.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Root: \u0643-\u062a-\u0628 (k-t-b, writing). Plural: \u0643\u064f\u062a\u064f\u0628 (kutub). (\u0645.) masculine.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::noun</span></div></div>',
            card_type: 'basic',
            tags: ['cefr::a1', 'pos::noun', 'topic::education', 'direction::production'],
            notes: 'Root: \u0643-\u062a-\u0628 (k-t-b, writing). Plural: \u0643\u064f\u062a\u064f\u0628 (kutub). (\u0645.) masculine.',
            source_quote: '\u0643\u0650\u062a\u064e\u0627\u0628 (kit\u0101b) - book',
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
              audio_recommended: true,
              image_recommended: true,
              image_search_query: 'person reading open book at desk',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Simple A1 vocabulary generates a bidirectional pair (recognition + production). Recognition front has fc-target with dir="rtl" lang="ar" + fc-reading with DIN 31635 transliteration. Production front has English only. Root and dialect tracked in metadata. Both cards share image_search_query. Tashkeel included because A1 level.',
    },
    {
      name: 'grammar_idafa',
      input:
        'Idafa (construct state):\nThe second noun in an idafa is always genitive (majr\u016br).\n\u0628\u064e\u0627\u0628 (door) + \u0627\u0644\u0628\u064e\u064a\u0652\u062a (the house) \u2192 \u0628\u064e\u0627\u0628\u064f \u0627\u0644\u0628\u064e\u064a\u0652\u062a\u0650 (the door of the house)\nExample: \u0628\u064e\u0627\u0628\u064f \u0627\u0644\u0628\u064e\u064a\u0652\u062a\u0650 \u0643\u064e\u0628\u0650\u064a\u0631\u064c. (The door of the house is big.)\nCEFR A2',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-cloze"><span class="fc-target" dir="rtl" lang="ar">\u0628\u064e\u0627\u0628\u064f {{c1::\u0627\u0644\u0628\u064e\u064a\u0652\u062a\u0650}}</span></div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Explanation</div><div class="fc-content">In the idafa (construct state), the second noun is always in the genitive case (majr\u016br). \u0627\u0644\u0628\u064e\u064a\u0652\u062a (al-bayt, the house) \u2192 \u0627\u0644\u0628\u064e\u064a\u0652\u062a\u0650 (al-bayti, genitive).</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">\u0628\u064e\u0627\u0628\u064f \u0627\u0644\u0628\u064e\u064a\u0652\u062a\u0650 = "the door of the house." The first noun (\u0628\u064e\u0627\u0628) loses its tanwin and the definite article.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a2</span><span class="fc-tag">grammar::idafa</span></div></div>',
            card_type: 'cloze',
            tags: ['cefr::a2', 'grammar::idafa'],
            notes: '\u0628\u064e\u0627\u0628\u064f \u0627\u0644\u0628\u064e\u064a\u0652\u062a\u0650 = "the door of the house." The first noun loses its tanwin and the definite article.',
            source_quote: 'Idafa (construct state)',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'b\u0101bu l-bayti',
              example_sentence: '\u0628\u064e\u0627\u0628\u064f \u0627\u0644\u0628\u064e\u064a\u0652\u062a\u0650 \u0643\u064e\u0628\u0650\u064a\u0631\u064c.',
              example_translation: 'The door of the house is big.',
              register: 'neutral',
              target_language: 'ar',
              proficiency_level: 'A2',
              dialect: 'msa',
              word_type: 'grammar',
              audio_recommended: true,
              image_search_query: null,
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Grammar cloze for idafa construct. ONE card only (no bidirectional). RTL dir attribute on fc-target inside cloze. image_search_query is null for abstract grammar.',
    },
    {
      name: 'expression',
      input:
        '\u0625\u0650\u0646\u0652 \u0634\u064e\u0627\u0621\u064e \u0627\u0644\u0644\u0651\u064e\u0647 (in \u0161\u0101\u02bea ll\u0101h) - God willing\nUsed when speaking about future plans or intentions.\nRegister: Neutral, CEFR A1',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-word"><span class="fc-target" dir="rtl" lang="ar">\u0625\u0650\u0646\u0652 \u0634\u064e\u0627\u0621\u064e \u0627\u0644\u0644\u0651\u064e\u0647</span></div><div class="fc-reading">in \u0161\u0101\u02bea ll\u0101h</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">"God willing" \u2014 used when speaking about future plans or hopes.</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target" dir="rtl" lang="ar">\u0633\u064e\u0623\u064f\u0633\u064e\u0627\u0641\u0650\u0631\u064f \u063a\u064e\u062f\u064b\u0627\u060c \u0625\u0650\u0646\u0652 \u0634\u064e\u0627\u0621\u064e \u0627\u0644\u0644\u0651\u064e\u0647.</span><span class="fc-en">I will travel tomorrow, God willing.</span></div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::expression</span></div></div>',
            card_type: 'basic',
            tags: ['cefr::a1', 'pos::expression', 'topic::daily_life'],
            notes: 'One of the most common Arabic expressions. Used across all dialects and registers.',
            source_quote: '\u0625\u0650\u0646\u0652 \u0634\u064e\u0627\u0621\u064e \u0627\u0644\u0644\u0651\u064e\u0647 - God willing',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'in \u0161\u0101\u02bea ll\u0101h',
              example_sentence: '\u0633\u064e\u0623\u064f\u0633\u064e\u0627\u0641\u0650\u0631\u064f \u063a\u064e\u062f\u064b\u0627\u060c \u0625\u0650\u0646\u0652 \u0634\u064e\u0627\u0621\u064e \u0627\u0644\u0644\u0651\u064e\u0647.',
              example_translation: 'I will travel tomorrow, God willing.',
              register: 'neutral',
              target_language: 'ar',
              proficiency_level: 'A1',
              dialect: 'msa',
              word_type: 'expression',
              image_recommended: true,
              image_search_query: 'person looking forward at airport departure board',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Expressions produce ONE card (not bidirectional). Front has fc-target with dir="rtl" lang="ar" + fc-reading with DIN 31635 transliteration.',
    },
    {
      name: 'unsuitable_abstract',
      input:
        'The Arabic concept of \u0645\u064f\u0631\u064f\u0648\u0621\u064e\u0629 (mur\u016b\u02bea, chivalry/manliness) encompasses a complex set of tribal and Islamic virtues that evolved over centuries. Understanding \u0645\u0631\u0648\u0621\u0629 requires deep familiarity with pre-Islamic poetry and prophetic traditions.',
      output: {
        cards: [],
        unsuitable_content: [
          {
            content:
              'The Arabic concept of \u0645\u064f\u0631\u064f\u0648\u0621\u064e\u0629 (mur\u016b\u02bea, chivalry/manliness) encompasses a complex set of tribal and Islamic virtues...',
            reason: 'too_abstract',
            explanation:
              'The concept of \u0645\u0631\u0648\u0621\u0629 as a cultural/ethical principle cannot be reduced to atomic flashcard facts.',
          },
        ],
      },
      explanation:
        'Abstract cultural content is filtered, not converted to poor-quality cards.',
    },
    {
      name: 'insufficient_detail',
      input: '\u0643\u064e\u0628\u0650\u064a\u0631 (kab\u012br) - big',
      output: {
        cards: [],
        unsuitable_content: [
          {
            content: '\u0643\u064e\u0628\u0650\u064a\u0631 (kab\u012br) - big',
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
        '\u0639\u064e\u064a\u0652\u0646 (\u02bfayn) - multiple meanings:\n1. eye (body part)\n   Example: \u0639\u064e\u064a\u0652\u0646\u064f\u0647\u064e\u0627 \u062c\u064e\u0645\u0650\u064a\u0644\u064e\u0629\u064c. (Her eye is beautiful.)\n2. spring (water source)\n   Example: \u0634\u064e\u0631\u0650\u0628\u0652\u0646\u064e\u0627 \u0645\u0650\u0646\u064e \u0627\u0644\u0652\u0639\u064e\u064a\u0652\u0646\u0650. (We drank from the spring.)\nRoot: \u0639-\u064a-\u0646\nRegister: Neutral, CEFR A2',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-word"><span class="fc-target" dir="rtl" lang="ar">\u0639\u064e\u064a\u0652\u0646</span></div><div class="fc-reading">\u02bfayn \u2014 eye</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">eye (body part)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target" dir="rtl" lang="ar">\u0639\u064e\u064a\u0652\u0646\u064f\u0647\u064e\u0627 \u062c\u064e\u0645\u0650\u064a\u0644\u064e\u0629\u064c.</span><span class="fc-en">Her eye is beautiful.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Root: \u0639-\u064a-\u0646 (\u02bfa-y-n). Polysemous: also means \u201cspring\u201d (water) \u2014 see separate card. Plural: \u0639\u064f\u064a\u064f\u0648\u0646 (\u02bfuy\u016bn). (\u0645\u0624.) feminine.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a2</span><span class="fc-tag">pos::noun</span></div></div>',
            card_type: 'basic',
            tags: ['cefr::a2', 'pos::noun', 'topic::body', 'direction::recognition'],
            notes: 'Root: \u0639-\u064a-\u0646 (\u02bfa-y-n). Polysemous: also means "spring" (water) \u2014 see separate card.',
            source_quote: '\u0639\u064e\u064a\u0652\u0646 (\u02bfayn) - 1. eye (body part)',
            confidence_scores: { atomicity: 1.0, self_contained: 0.95 },
            lang_metadata: {
              reading: '\u02bfayn',
              example_sentence: '\u0639\u064e\u064a\u0652\u0646\u064f\u0647\u064e\u0627 \u062c\u064e\u0645\u0650\u064a\u0644\u064e\u0629\u064c.',
              example_translation: 'Her eye is beautiful.',
              register: 'neutral',
              target_language: 'ar',
              proficiency_level: 'A2',
              root: '\u0639-\u064a-\u0646',
              dialect: 'msa',
              word_type: 'vocab',
              image_recommended: true,
              image_search_query: 'close up of human eye',
            },
          },
          {
            front:
              '<div class="fc-front"><div class="fc-word">eye (body part)</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><span class="fc-target" dir="rtl" lang="ar">\u0639\u064e\u064a\u0652\u0646</span> (\u02bfayn)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target" dir="rtl" lang="ar">\u0639\u064e\u064a\u0652\u0646\u064f\u0647\u064e\u0627 \u062c\u064e\u0645\u0650\u064a\u0644\u064e\u0629\u064c.</span><span class="fc-en">Her eye is beautiful.</span></div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a2</span><span class="fc-tag">pos::noun</span></div></div>',
            card_type: 'basic',
            tags: ['cefr::a2', 'pos::noun', 'topic::body', 'direction::production'],
            notes: 'Root: \u0639-\u064a-\u0646 (\u02bfa-y-n). Polysemous: also means "spring" (water) \u2014 see separate card.',
            source_quote: '\u0639\u064e\u064a\u0652\u0646 (\u02bfayn) - 1. eye (body part)',
            confidence_scores: { atomicity: 1.0, self_contained: 0.95 },
            lang_metadata: {
              reading: '\u02bfayn',
              example_sentence: '\u0639\u064e\u064a\u0652\u0646\u064f\u0647\u064e\u0627 \u062c\u064e\u0645\u0650\u064a\u0644\u064e\u0629\u064c.',
              example_translation: 'Her eye is beautiful.',
              register: 'neutral',
              target_language: 'ar',
              proficiency_level: 'A2',
              root: '\u0639-\u064a-\u0646',
              dialect: 'msa',
              word_type: 'vocab',
              image_recommended: true,
              image_search_query: 'close up of human eye',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Polysemous word: each meaning gets its own bidirectional pair. Shows only the first meaning pair (eye) for brevity. Both cards share image_search_query.',
    },
  ],

  contentDetector: (content: string) => detectArabicScript(content),
};
