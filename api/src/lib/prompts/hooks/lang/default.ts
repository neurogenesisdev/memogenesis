/**
 * Default Language Sub-Hook (CEFR)
 *
 * Generic language sub-hook using CEFR proficiency levels (A1-C2).
 * Used for any language that doesn't have a dedicated sub-hook.
 * Handles romanization for non-Latin scripts, grammatical gender, IPA.
 */

import type { LangHook } from '../types';

export const DEFAULT_LANG_HOOK: LangHook = {
  hookKey: 'default',
  displayName: 'Language (Generic CEFR)',
  domain: 'lang',
  langCode: 'other',
  targetScript: 'varies',
  proficiencyLevels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  isPhoneticScript: false,
  annotationSystem: null,
  annotationHtmlMethod: null,
  // No annotation pattern — no inline reading detection for generic languages
  annotationPattern: undefined,

  specializedRules: `### Rule: Romanization and Pronunciation
- For non-Latin scripts, include a romanization in the reading field.
- Use the standard romanization system for the target language (e.g., Pinyin for Chinese, Revised Romanization for Korean, ISO 15919 for Hindi).
- Include IPA transcription in notes when pronunciation is non-obvious.
- For languages with grammatical gender, include the article with the noun (e.g., "der Tisch" for German, "la mesa" for Spanish).

### Rule: Script Display
- Use \`fc-target\` class for target language text (instead of script-specific classes like fc-jp).
- Do NOT use \`<ruby>\` tags — those are for Japanese furigana only.
- For non-Latin scripts, display the native script prominently and romanization in the reading section.`,

  cardTypeRules: '',

  metadataRules: '',

  taggingRules: '',

  htmlTemplateOverrides: `### Additional CSS Classes (Generic Language)
- \`fc-target\` — target language text span
- \`fc-reading\` — romanization / pronunciation display

### Template: Vocabulary Recognition (Target → Source)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word"><span class="fc-target">target word</span></div><div class="fc-reading">romanization</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">English meaning</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">Example sentence.</span><span class="fc-en">Translation.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Usage notes, IPA if useful.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::noun</span></div></div>
\`\`\`

### Template: Vocabulary Production (Source → Target)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word">English meaning</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><span class="fc-target">target word</span></div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">Example sentence.</span><span class="fc-en">Translation.</span></div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::noun</span></div></div>
\`\`\``,

  metadataSchemaExtensions: {},

  fewShotExamples: [
    {
      name: 'hindi_vocabulary',
      input:
        'नमस्ते (namaste) - hello/greetings\nExample: नमस्ते, आप कैसे हैं? (Hello, how are you?)\nRegister: Formal, CEFR A1',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-word"><span class="fc-target">नमस्ते</span></div><div class="fc-reading">namaste</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">hello, greetings</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">नमस्ते, आप कैसे हैं?</span><span class="fc-en">Hello, how are you?</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Universal greeting used at any time of day. Literally means "I bow to you."</div></div><div class="fc-section fc-meta"><span class="fc-register">formal</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::expression</span><span class="fc-tag">topic::greetings</span></div></div>',
            card_type: 'basic',
            tags: ['cefr::a1', 'pos::expression', 'topic::greetings', 'direction::recognition'],
            notes: 'Universal greeting used at any time of day. Literally means "I bow to you."',
            source_quote: 'नमस्ते (namaste) - hello/greetings',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'namaste',
              example_sentence: 'नमस्ते, आप कैसे हैं?',
              example_translation: 'Hello, how are you?',
              register: 'formal',
              target_language: 'hi',
              proficiency_level: 'A1',
              word_type: 'vocab',
              audio_recommended: true,
              image_search_query: 'two people greeting with folded hands',
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">hello, greetings</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><span class="fc-target">नमस्ते</span></div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">नमस्ते, आप कैसे हैं?</span><span class="fc-en">Hello, how are you?</span></div></div><div class="fc-section fc-meta"><span class="fc-register">formal</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::expression</span></div></div>',
            card_type: 'basic',
            tags: ['cefr::a1', 'pos::expression', 'topic::greetings', 'direction::production'],
            notes: 'Universal greeting used at any time of day.',
            source_quote: 'नमस्ते (namaste) - hello/greetings',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'namaste',
              example_sentence: 'नमस्ते, आप कैसे हैं?',
              example_translation: 'Hello, how are you?',
              register: 'formal',
              target_language: 'hi',
              proficiency_level: 'A1',
              word_type: 'vocab',
              audio_recommended: true,
              image_search_query: 'two people greeting with folded hands',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Hindi vocabulary uses Devanagari script with romanization in fc-reading. fc-target class used instead of fc-jp. CEFR proficiency level instead of JLPT. No <ruby> tags. image_search_query describes a concrete greeting scene.',
    },
    {
      name: 'german_vocabulary',
      input:
        'der Tisch - the table\nExample: Der Tisch ist groß. (The table is big.)\nRegister: Neutral, CEFR A1',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-word"><span class="fc-target">der Tisch</span></div><div class="fc-reading">/tɪʃ/</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">the table</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">Der Tisch ist groß.</span><span class="fc-en">The table is big.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Masculine noun (der). Plural: die Tische.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::noun</span><span class="fc-tag">gender::masculine</span></div></div>',
            card_type: 'basic',
            tags: ['cefr::a1', 'pos::noun', 'gender::masculine', 'direction::recognition'],
            notes: 'Masculine noun (der). Plural: die Tische.',
            source_quote: 'der Tisch - the table',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: '/tɪʃ/',
              example_sentence: 'Der Tisch ist groß.',
              example_translation: 'The table is big.',
              register: 'neutral',
              target_language: 'de',
              proficiency_level: 'A1',
              word_type: 'vocab',
              image_recommended: true,
              image_search_query: 'wooden dining table in kitchen',
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">the table</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><span class="fc-target">der Tisch</span></div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">Der Tisch ist groß.</span><span class="fc-en">The table is big.</span></div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a1</span><span class="fc-tag">pos::noun</span><span class="fc-tag">gender::masculine</span></div></div>',
            card_type: 'basic',
            tags: ['cefr::a1', 'pos::noun', 'gender::masculine', 'direction::production'],
            notes: 'Masculine noun (der). Plural: die Tische.',
            source_quote: 'der Tisch - the table',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: '/tɪʃ/',
              example_sentence: 'Der Tisch ist groß.',
              example_translation: 'The table is big.',
              register: 'neutral',
              target_language: 'de',
              proficiency_level: 'A1',
              word_type: 'vocab',
              image_recommended: true,
              image_search_query: 'wooden dining table in kitchen',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'German vocabulary includes article (der) for grammatical gender. IPA in reading field. gender::masculine tag. No ruby tags — Latin script needs no annotations. Both cards share image_search_query for concrete noun.',
    },
    {
      name: 'spanish_grammar_cloze',
      input:
        'ser vs estar - "to be" (permanent vs temporary)\nSer: for identity, origin, characteristics. Estar: for location, condition, emotion.\nExample: Yo {{soy}} de México. (I am from Mexico.) — ser for origin\nCEFR A2',
      output: {
        cards: [
          {
            front:
              '<div class="fc-front"><div class="fc-cloze">Yo {{c1::soy}} de México.</div></div>',
            back:
              '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Explanation</div><div class="fc-content">Use "ser" (soy) for origin/nationality. "Ser" expresses permanent characteristics.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">ser = identity, origin, characteristics. estar = location, condition, emotion.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">cefr::a2</span><span class="fc-tag">grammar::verb-form</span></div></div>',
            card_type: 'cloze',
            tags: ['cefr::a2', 'grammar::verb-form', 'pos::verb'],
            notes: 'ser = identity, origin, characteristics. estar = location, condition, emotion.',
            source_quote: 'ser vs estar - "to be" (permanent vs temporary)',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            lang_metadata: {
              reading: 'soy',
              example_sentence: 'Yo soy de México.',
              example_translation: 'I am from Mexico.',
              register: 'neutral',
              target_language: 'es',
              proficiency_level: 'A2',
              word_type: 'grammar',
              audio_recommended: true,
              image_search_query: null,
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation:
        'Spanish grammar cloze. One card (not bidirectional). fc-cloze wrapper. CEFR level A2. image_search_query is null for grammar.',
    },
  ],

  contentDetector: () => 0.1, // Never overrides specific detectors
};
