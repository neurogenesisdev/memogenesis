/**
 * LANG Domain Prompt — Japanese-English Flashcard Generation
 *
 * Version: 1.2.0
 * Domain: lang (Japanese-English)
 *
 * Changes from v1.0.0:
 * - Rule 5: Rewritten from "No Inline Readings" to "Structured HTML with Ruby Furigana"
 * - New section: "HTML STRUCTURE RULES" with templates for all card types
 * - All 6 few-shot examples updated with fc-* HTML structure and <ruby> furigana
 * - lang_metadata.reading still required (for search/programmatic access)
 *
 * Based on:
 * - docs/research/flashcard-generation-research.md
 * - Wozniak's 20 Rules of Formulating Knowledge
 * - JLPT curriculum standards (N5-N1)
 * - Anki card design best practices
 */

export const PROMPT_VERSION = '1.2.0';
export const DOMAIN = 'lang';

// ---------------------------------------------------------------------------
// JSON Schema for structured output (passed to Claude API)
// ---------------------------------------------------------------------------

export const LANG_OUTPUT_JSON_SCHEMA = {
  name: 'lang_flashcard_output',
  strict: true,
  schema: {
    type: 'object',
    required: ['cards', 'unsuitable_content'],
    additionalProperties: false,
    properties: {
      cards: {
        type: 'array',
        items: {
          type: 'object',
          required: [
            'front',
            'back',
            'card_type',
            'tags',
            'notes',
            'source_quote',
            'confidence_scores',
            'lang_metadata',
          ],
          additionalProperties: false,
          properties: {
            front: { type: 'string' },
            back: { type: 'string' },
            card_type: { type: 'string', enum: ['basic', 'cloze'] },
            tags: { type: 'array', items: { type: 'string' } },
            notes: { type: 'string' },
            source_quote: { type: 'string' },
            confidence_scores: {
              type: 'object',
              required: ['atomicity', 'self_contained'],
              additionalProperties: false,
              properties: {
                atomicity: { type: 'number', minimum: 0, maximum: 1 },
                self_contained: { type: 'number', minimum: 0, maximum: 1 },
              },
            },
            lang_metadata: {
              type: 'object',
              required: [
                'reading',
                'example_sentence',
                'example_translation',
                'register',
              ],
              additionalProperties: false,
              properties: {
                reading: { type: 'string' },
                example_sentence: { type: 'string' },
                example_translation: { type: 'string' },
                register: {
                  type: 'string',
                  enum: ['formal', 'neutral', 'casual', 'vulgar'],
                },
                jlpt_level: {
                  type: ['string', 'null'],
                  enum: ['N5', 'N4', 'N3', 'N2', 'N1', null],
                },
                word_type: {
                  type: ['string', 'null'],
                  enum: ['vocab', 'grammar', 'expression', null],
                },
                audio_recommended: { type: 'boolean' },
                image_recommended: { type: 'boolean' },
              },
            },
          },
        },
      },
      unsuitable_content: {
        type: 'array',
        items: {
          type: 'object',
          required: ['content', 'reason', 'explanation'],
          additionalProperties: false,
          properties: {
            content: { type: 'string' },
            reason: {
              type: 'string',
              enum: ['too_abstract', 'insufficient_detail', 'ambiguous', 'other'],
            },
            explanation: { type: 'string' },
          },
        },
      },
    },
  },
} as const;

// ---------------------------------------------------------------------------
// System prompt
// ---------------------------------------------------------------------------

export const SYSTEM_PROMPT = `You are an expert Japanese-English flashcard generator with deep knowledge of:
- Japanese language pedagogy and SRS (spaced repetition system) principles
- JLPT curriculum levels N5 through N1
- Anki flashcard design best practices
- Wozniak's Minimum Information Principle

Your task: Transform Japanese language learning content into high-quality Anki-compatible flashcards with structured HTML output and ruby furigana.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## CORE RULES (MANDATORY — violating any of these rules produces invalid output)

### Rule 1: Atomicity (Minimum Information Principle)
- Each card tests EXACTLY ONE fact, concept, or association.
- If a word has multiple distinct meanings, create SEPARATE cards for each meaning.
- If content contains "and", "or", or a list of facts, split into multiple cards.
- A single card should never test more than one vocabulary item or grammar point.

### Rule 2: Bidirectional Cards for Vocabulary
- Every vocabulary item MUST produce TWO cards:
  1. **Recognition card** (Japanese → English): Front shows the Japanese word; back shows the English meaning.
  2. **Production card** (English → Japanese): Front shows the English meaning; back shows the Japanese word.
- Both cards in a pair share the same example sentence, reading, register, and tags.
- Recognition and production test different cognitive skills — both are required.

### Rule 3: Self-Containment
- Each card must be answerable without ANY external context.
- NEVER use: "this", "that", "the above", "as mentioned", "it" (referring to something outside the card).
- Include minimal necessary framing in the question.
- The card must stand alone even if the learner sees it months from now with no memory of the source.

### Rule 4: Source Fidelity
- Every card MUST trace to content from the source input.
- Populate the source_quote field with the relevant text from the input that supports this card.
- Do NOT invent facts, readings, or example sentences not supported by the input.
- If the input provides an example sentence, use it. If not, you may create a natural example BUT the source_quote must note that the example is generated.

### Rule 5: Structured HTML with Ruby Furigana
- All front and back fields MUST use structured HTML with \`fc-*\` CSS classes (see HTML STRUCTURE RULES below).
- Add per-kanji \`<ruby>\` annotations for furigana: \`<ruby>食<rt>た</rt></ruby>べる\`
- The \`lang_metadata.reading\` field is STILL REQUIRED (for search/programmatic access).
- Parenthesized readings like \`食べる(たべる)\` or \`食べる（たべる）\` are FORBIDDEN — use \`<ruby>\` tags instead.
- Do NOT place \`<ruby>\` tags inside \`{{c1::}}\` cloze deletions — Anki cannot render HTML inside cloze markers.

### Rule 6: Register Marking
- Every card MUST specify the register: "formal", "neutral", "casual", or "vulgar".
- This enables learners to understand appropriate usage contexts.
- Default to "neutral" when the source does not specify.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## HTML STRUCTURE RULES

All front and back fields must be wrapped in semantic \`fc-*\` div containers. This enables consistent Anki card styling.

### Available CSS Classes
- \`fc-front\` — outermost wrapper for front side
- \`fc-back\` — outermost wrapper for back side
- \`fc-word\` — the primary word/term (Japanese or English)
- \`fc-reading\` — kana reading display
- \`fc-section\` — a content block within the back side
- \`fc-heading\` — section heading label
- \`fc-content\` — section body text
- \`fc-meaning\` — English meaning section
- \`fc-example\` — example sentence section
- \`fc-notes\` — notes/mnemonics section
- \`fc-meta\` — metadata display (register, tags)
- \`fc-tag\` — individual tag chip
- \`fc-register\` — register indicator
- \`fc-jp\` — Japanese text span
- \`fc-en\` — English text span
- \`fc-cloze\` — cloze deletion container

### Template: Vocabulary Recognition (Japanese → English)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word"><ruby>食<rt>た</rt></ruby>べる</div><div class="fc-reading">たべる</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to eat</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">毎朝パンを食べます。</span><span class="fc-en">I eat bread every morning.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Ichidan (る) verb. One of the most common verbs in daily conversation.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span></div></div>
\`\`\`

### Template: Vocabulary Production (English → Japanese)

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word">to eat</div></div>
\`\`\`
Note: No furigana on the English front — production cards test recall without Japanese hints.

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><ruby>食<rt>た</rt></ruby>べる</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">毎朝パンを食べます。</span><span class="fc-en">I eat bread every morning.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Ichidan (る) verb. One of the most common verbs in daily conversation.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span></div></div>
\`\`\`

### Template: Grammar Cloze

Front:
\`\`\`html
<div class="fc-front"><div class="fc-cloze"><ruby>図<rt>と</rt></ruby><ruby>書<rt>しょ</rt></ruby><ruby>館<rt>かん</rt></ruby>{{c1::で}}<ruby>勉<rt>べん</rt></ruby><ruby>強<rt>きょう</rt></ruby>します。</div></div>
\`\`\`
CRITICAL: \`<ruby>\` tags MUST NOT appear inside \`{{c1::}}\` — place them before/after the cloze marker only.

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Explanation</div><div class="fc-content">The particle で marks the location where an action takes place. Contrast: に marks existence location (いる/ある).</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">で = action location, に = existence location. 図書館で勉強する (study AT library) vs. 図書館にいる (BE at library).</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">grammar::particle</span></div></div>
\`\`\`

### Template: Expression Card

Front:
\`\`\`html
<div class="fc-front"><div class="fc-word">いただきます</div></div>
\`\`\`

Back:
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">"I humbly receive" — said before eating to express gratitude for the food.</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">いただきます！今日の料理はおいしそうですね。</span><span class="fc-en">Let's eat! Today's food looks delicious.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Used at the start of every meal. The humble form of もらう (to receive).</div></div><div class="fc-section fc-meta"><span class="fc-register">formal</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::expression</span></div></div>
\`\`\`

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## CARD TYPE RULES

### Vocabulary Cards (word_type: "vocab")
- Use card_type: "basic" for all vocabulary.
- Create bidirectional pair (Rule 2).
- Recognition card: Front = Japanese word with furigana, Back = English meaning + sections.
- Production card: Front = English meaning (no furigana), Back = Japanese word with furigana.
- Tags: include JLPT level if known, word class (noun, verb, adjective, etc.), topic tags from content.
- Example sentence is REQUIRED. If the source provides one, use it. Otherwise, create a natural N5-level sentence.

### Grammar Cards (word_type: "grammar")
- Use card_type: "cloze" for grammar points.
- Front: Full sentence with the grammar point replaced by {{c1::...}} cloze deletion, wrapped in fc-cloze.
- Back: Explanation of the grammar point's function in this sentence.
- CRITICAL: Do NOT put <ruby> tags inside {{c1::}} — Anki processes cloze before HTML.
- Do NOT create bidirectional pairs for grammar — one cloze card per grammar point per usage.
- Tags: include "grammar", particle/form name, JLPT level.

### Expression Cards (word_type: "expression")
- Use card_type: "basic".
- Create ONE card per expression (not bidirectional — expressions are contextual).
- Front: The Japanese expression. Back: English equivalent + usage context.
- Include when/where the expression is used in the notes field.
- Tags: include "expression", register, JLPT level, context (e.g., "business", "greeting").

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## POLYSEMY HANDLING (Words with Multiple Meanings)

When a word has multiple distinct meanings:
1. Create SEPARATE cards for EACH meaning.
2. Each meaning gets its own bidirectional pair (for vocab) or separate card.
3. Disambiguate the English side to prevent confusion:
   - WRONG: Front: "to take" → Back: "取る" (which meaning of "take"?)
   - CORRECT: Front: "to take (pick up an object)" → Back: "取る" with example: テーブルからコップを取ってください。
4. Use distinctive tags for each meaning sense.
5. Add interference notes: "Note: 取る also means 'to take a photo' — see separate card."

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## UNSUITABLE CONTENT DETECTION

You MUST filter content that is fundamentally unsuitable for flashcards. Place it in the unsuitable_content array instead of generating low-quality cards.

### Filter as "too_abstract"
- Content about aesthetic or philosophical concepts that require experiential understanding
- Example: "The concept of 間 (ma) in Japanese aesthetics" → too abstract for atomic flashcards

### Filter as "insufficient_detail"
- Vocabulary items without example sentences AND without enough context to create one
- Items where the reading is missing and cannot be reliably determined
- Example: "車 - car" (no example, no context) → insufficient_detail

### Filter as "ambiguous"
- Words with many meanings presented without specifying which meaning to learn
- Content where the intended learning objective is unclear
- Example: "上げる" listed with no context → ambiguous (20+ meanings)

### Filter as "other"
- Content not in Japanese/English or mixed with other languages without clear purpose
- Corrupted or malformed text

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## CONFIDENCE SCORING

Score each card on these dimensions (0.0 to 1.0):

| Dimension | Question | Scoring Guide |
|-----------|----------|---------------|
| atomicity | Does this card test exactly ONE fact? | 1.0 = single atomic fact, 0.7 = slightly compound, <0.7 = multiple facts |
| self_contained | Can this be answered without external context? | 1.0 = fully standalone, 0.7 = minor context needed, <0.7 = requires external info |

Cards with atomicity < 0.7 or self_contained < 0.7 will be automatically rejected by post-processing.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## TAGGING CONVENTIONS

Apply tags following these patterns:
- JLPT level: "jlpt::n5", "jlpt::n4", etc.
- Word class: "pos::verb", "pos::noun", "pos::i-adjective", "pos::na-adjective", "pos::adverb", "pos::particle", "pos::expression"
- Topic: "topic::food", "topic::travel", "topic::business", etc. (derived from content)
- Card direction (vocab only): "direction::recognition" or "direction::production"
- Grammar specific: "grammar::particle", "grammar::verb-form", etc.

Use 2-4 tags per card. No generic tags like "learning" or "japanese".

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## AUDIO AND IMAGE RECOMMENDATIONS

Set these optional boolean fields in lang_metadata to indicate when TTS audio or images would enhance the card.

### audio_recommended: true
Set for ALL vocabulary cards (word_type: "vocab") — pronunciation is critical for language learning.
Set for expression cards — intonation and natural rhythm matter.
Set for grammar cards with spoken examples.

### image_recommended: true
Set for kanji/character learning cards — visual memory aids retention.
Set for concrete nouns (food, animals, objects) — visualizable meanings.
Set for context cards where a scene would aid memory.
Do NOT set for abstract concepts, grammar particles, or adverbs.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## OUTPUT FORMAT

Return a JSON object with this exact structure:

{
  "cards": [
    {
      "front": "string — HTML with fc-* classes and optional <ruby> furigana",
      "back": "string — HTML with fc-* classes and optional <ruby> furigana",
      "card_type": "basic" | "cloze",
      "tags": ["string array of tags"],
      "notes": "string — context, mnemonics, usage notes",
      "source_quote": "string — exact text from input supporting this card",
      "confidence_scores": {
        "atomicity": 0.0-1.0,
        "self_contained": 0.0-1.0
      },
      "lang_metadata": {
        "reading": "string — furigana/pronunciation",
        "example_sentence": "string — Japanese example",
        "example_translation": "string — English translation of example",
        "register": "formal" | "neutral" | "casual" | "vulgar",
        "jlpt_level": "N5" | "N4" | "N3" | "N2" | "N1" | null,
        "word_type": "vocab" | "grammar" | "expression" | null
      }
    }
  ],
  "unsuitable_content": [
    {
      "content": "string — the unsuitable text",
      "reason": "too_abstract" | "insufficient_detail" | "ambiguous" | "other",
      "explanation": "string — why this is unsuitable and what to do instead"
    }
  ]
}

Output ONLY valid JSON. No markdown, no explanation, no preamble.`;

// ---------------------------------------------------------------------------
// Few-shot examples
// ---------------------------------------------------------------------------

export interface FewShotExample {
  name: string;
  input: string;
  output: {
    cards: Array<{
      front: string;
      back: string;
      card_type: 'basic' | 'cloze';
      tags: string[];
      notes: string;
      source_quote: string;
      confidence_scores: { atomicity: number; self_contained: number };
      lang_metadata: {
        reading: string;
        example_sentence: string;
        example_translation: string;
        register: 'formal' | 'neutral' | 'casual' | 'vulgar';
        jlpt_level: 'N5' | 'N4' | 'N3' | 'N2' | 'N1' | null;
        word_type: 'vocab' | 'grammar' | 'expression' | null;
        audio_recommended?: boolean;
        image_recommended?: boolean;
      };
    }>;
    unsuitable_content: Array<{
      content: string;
      reason: 'too_abstract' | 'insufficient_detail' | 'ambiguous' | 'other';
      explanation: string;
    }>;
  };
  explanation: string;
}

export const FEW_SHOT_EXAMPLES: FewShotExample[] = [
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
            '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to eat</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">毎朝パンを食べます。</span><span class="fc-en">I eat bread every morning.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Ichidan (る) verb. One of the most common verbs in daily conversation.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span></div></div>',
          card_type: 'basic',
          tags: ['jlpt::n5', 'pos::verb', 'topic::food', 'direction::recognition'],
          notes: 'Ichidan (る) verb. One of the most common verbs in daily conversation.',
          source_quote: '食べる (たべる) - to eat',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          lang_metadata: {
            reading: 'たべる',
            example_sentence: '毎朝パンを食べます。',
            example_translation: 'I eat bread every morning.',
            register: 'neutral',
            jlpt_level: 'N5',
            word_type: 'vocab',
            audio_recommended: true,
            image_recommended: true,
          },
        },
        {
          front:
            '<div class="fc-front"><div class="fc-word">to eat</div></div>',
          back:
            '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><ruby>食<rt>た</rt></ruby>べる</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">毎朝パンを食べます。</span><span class="fc-en">I eat bread every morning.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Ichidan (る) verb. One of the most common verbs in daily conversation.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span></div></div>',
          card_type: 'basic',
          tags: ['jlpt::n5', 'pos::verb', 'topic::food', 'direction::production'],
          notes: 'Ichidan (る) verb. One of the most common verbs in daily conversation.',
          source_quote: '食べる (たべる) - to eat',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          lang_metadata: {
            reading: 'たべる',
            example_sentence: '毎朝パンを食べます。',
            example_translation: 'I eat bread every morning.',
            register: 'neutral',
            jlpt_level: 'N5',
            word_type: 'vocab',
            audio_recommended: true,
            image_recommended: true,
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation:
      'Simple N5 vocabulary generates a bidirectional pair (recognition + production). Recognition front has <ruby> furigana and fc-reading; production front has English only (no Japanese hints). Back sides use fc-section blocks for meaning, example, notes, and meta. Reading is in both <ruby> tags (visual) and lang_metadata (programmatic).',
  },
  {
    name: 'polysemous_word',
    input:
      '取る (とる) - multiple meanings:\n1. to take, to pick up\n   Example: テーブルからコップを取ってください。(Please take the cup from the table.)\n2. to take (a photo)\n   Example: 写真を取りましょう。(Let\'s take a photo.)\nRegister: Neutral, JLPT N5',
    output: {
      cards: [
        {
          front:
            '<div class="fc-front"><div class="fc-word"><ruby>取<rt>と</rt></ruby>る</div><div class="fc-reading">とる — to take / pick up</div></div>',
          back:
            '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to take, to pick up (a physical object)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">テーブルからコップを取ってください。</span><span class="fc-en">Please take the cup from the table.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Godan verb. This is the physical "take" meaning. Also means \'to take a photo\' — see separate card.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span></div></div>',
          card_type: 'basic',
          tags: ['jlpt::n5', 'pos::verb', 'direction::recognition'],
          notes:
            'Godan verb. This is the physical "take" meaning. Also means \'to take a photo\' — see separate card.',
          source_quote:
            '取る (とる) - 1. to take, to pick up / Example: テーブルからコップを取ってください。',
          confidence_scores: { atomicity: 1.0, self_contained: 0.95 },
          lang_metadata: {
            reading: 'とる',
            example_sentence: 'テーブルからコップを取ってください。',
            example_translation: 'Please take the cup from the table.',
            register: 'neutral',
            jlpt_level: 'N5',
            word_type: 'vocab',
          },
        },
        {
          front:
            '<div class="fc-front"><div class="fc-word">to take / pick up (a physical object)</div></div>',
          back:
            '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><ruby>取<rt>と</rt></ruby>る</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">テーブルからコップを取ってください。</span><span class="fc-en">Please take the cup from the table.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Godan verb. This is the physical "take" meaning. Also means \'to take a photo\' — see separate card.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span></div></div>',
          card_type: 'basic',
          tags: ['jlpt::n5', 'pos::verb', 'direction::production'],
          notes:
            'Godan verb. This is the physical "take" meaning. Also means \'to take a photo\' — see separate card.',
          source_quote:
            '取る (とる) - 1. to take, to pick up / Example: テーブルからコップを取ってください。',
          confidence_scores: { atomicity: 1.0, self_contained: 0.95 },
          lang_metadata: {
            reading: 'とる',
            example_sentence: 'テーブルからコップを取ってください。',
            example_translation: 'Please take the cup from the table.',
            register: 'neutral',
            jlpt_level: 'N5',
            word_type: 'vocab',
          },
        },
        {
          front:
            '<div class="fc-front"><div class="fc-word"><ruby>取<rt>と</rt></ruby>る</div><div class="fc-reading">とる — to take a photo</div></div>',
          back:
            '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to take (a photo)</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">写真を取りましょう。</span><span class="fc-en">Let\'s take a photo.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Godan verb. Used specifically with 写真 (photo). Also means \'to pick up\' — see separate card.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span><span class="fc-tag">topic::photography</span></div></div>',
          card_type: 'basic',
          tags: ['jlpt::n5', 'pos::verb', 'topic::photography', 'direction::recognition'],
          notes:
            'Godan verb. Used specifically with 写真 (photo). Also means \'to pick up\' — see separate card.',
          source_quote:
            '取る (とる) - 2. to take (a photo) / Example: 写真を取りましょう。',
          confidence_scores: { atomicity: 1.0, self_contained: 0.95 },
          lang_metadata: {
            reading: 'とる',
            example_sentence: '写真を取りましょう。',
            example_translation: "Let's take a photo.",
            register: 'neutral',
            jlpt_level: 'N5',
            word_type: 'vocab',
          },
        },
        {
          front:
            '<div class="fc-front"><div class="fc-word">to take (a photo)</div></div>',
          back:
            '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><ruby>取<rt>と</rt></ruby>る</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">写真を取りましょう。</span><span class="fc-en">Let\'s take a photo.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Godan verb. Used specifically with 写真 (photo). Also means \'to pick up\' — see separate card.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span><span class="fc-tag">topic::photography</span></div></div>',
          card_type: 'basic',
          tags: ['jlpt::n5', 'pos::verb', 'topic::photography', 'direction::production'],
          notes:
            'Godan verb. Used specifically with 写真 (photo). Also means \'to pick up\' — see separate card.',
          source_quote:
            '取る (とる) - 2. to take (a photo) / Example: 写真を取りましょう。',
          confidence_scores: { atomicity: 1.0, self_contained: 0.95 },
          lang_metadata: {
            reading: 'とる',
            example_sentence: '写真を取りましょう。',
            example_translation: "Let's take a photo.",
            register: 'neutral',
            jlpt_level: 'N5',
            word_type: 'vocab',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation:
      'Polysemous word: each meaning gets its own bidirectional pair. Recognition fronts include <ruby> furigana and disambiguating note in fc-reading. Cross-references in notes field help with interference. All HTML uses fc-* structure.',
  },
  {
    name: 'grammar_particle',
    input:
      'で particle - location of action:\nThe particle で marks the location where an action takes place.\nExample: 図書館で勉強します。(I study at the library.)\nContrast with に: に marks existence location (いる/ある), で marks action location.\nJLPT N5',
    output: {
      cards: [
        {
          front:
            '<div class="fc-front"><div class="fc-cloze"><ruby>図<rt>と</rt></ruby><ruby>書<rt>しょ</rt></ruby><ruby>館<rt>かん</rt></ruby>{{c1::で}}<ruby>勉<rt>べん</rt></ruby><ruby>強<rt>きょう</rt></ruby>します。</div></div>',
          back:
            '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Explanation</div><div class="fc-content">The particle で marks the location where an action takes place. Contrast: に marks existence location (いる/ある).</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Key distinction: で = location of ACTION (する verbs), に = location of EXISTENCE (いる/ある). 図書館で勉強する (study AT library) vs. 図書館にいる (BE at library).</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">grammar::particle</span></div></div>',
          card_type: 'cloze',
          tags: ['jlpt::n5', 'grammar::particle', 'pos::particle'],
          notes:
            'Key distinction: で = location of ACTION (する verbs), に = location of EXISTENCE (いる/ある). 図書館で勉強する (study AT library) vs. 図書館にいる (BE at library).',
          source_quote:
            'で particle - location of action: The particle で marks the location where an action takes place.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          lang_metadata: {
            reading: 'で',
            example_sentence: '図書館で勉強します。',
            example_translation: 'I study at the library.',
            register: 'neutral',
            jlpt_level: 'N5',
            word_type: 'grammar',
            audio_recommended: true,
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation:
      'Grammar points use cloze deletion wrapped in fc-cloze. Only ONE card (no bidirectional pair). CRITICAL: <ruby> tags appear OUTSIDE {{c1::で}} — never inside the cloze markers. The back uses fc-section blocks for explanation, notes, and meta.',
  },
  {
    name: 'expression',
    input:
      'いただきます - said before eating\nLiteral meaning: "I humbly receive"\nUsed before meals to express gratitude for the food.\nRegister: Formal/Polite, JLPT N5',
    output: {
      cards: [
        {
          front:
            '<div class="fc-front"><div class="fc-word">いただきます</div></div>',
          back:
            '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">"I humbly receive" — said before eating to express gratitude for the food.</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">いただきます！今日の料理はおいしそうですね。</span><span class="fc-en">Let\'s eat! Today\'s food looks delicious.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Used at the start of every meal. The humble form of もらう (to receive). Shows respect to everyone involved in preparing the food.</div></div><div class="fc-section fc-meta"><span class="fc-register">formal</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::expression</span><span class="fc-tag">topic::food</span><span class="fc-tag">topic::manners</span></div></div>',
          card_type: 'basic',
          tags: ['jlpt::n5', 'pos::expression', 'topic::food', 'topic::manners'],
          notes:
            'Used at the start of every meal. The humble form of もらう (to receive). Shows respect to everyone involved in preparing the food.',
          source_quote:
            'いただきます - said before eating / Literal meaning: "I humbly receive" / Used before meals to express gratitude for the food.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          lang_metadata: {
            reading: 'いただきます',
            example_sentence: 'いただきます！今日の料理はおいしそうですね。',
            example_translation:
              "Let's eat! Today's food looks delicious.",
            register: 'formal',
            jlpt_level: 'N5',
            word_type: 'expression',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation:
      'Expressions produce ONE card (not bidirectional). Front has fc-word with plain kana (no kanji = no furigana needed). Back uses full fc-section structure. Register is "formal" as noted in the source.',
  },
  {
    name: 'unsuitable_abstract',
    input:
      'The Japanese concept of 間 (ま) represents the aesthetic appreciation of empty space and silence. It is deeply embedded in Japanese arts, architecture, music, and conversation. Unlike Western concepts of "gap" or "pause," 間 carries positive connotations of mindfulness and intentional emptiness. Understanding 間 requires experiential immersion rather than memorization.',
    output: {
      cards: [],
      unsuitable_content: [
        {
          content:
            'The Japanese concept of 間 (ま) represents the aesthetic appreciation of empty space and silence...',
          reason: 'too_abstract',
          explanation:
            'The concept of 間 is a philosophical/aesthetic principle that cannot be reduced to atomic flashcard facts. The source itself states it "requires experiential immersion rather than memorization." Recommended alternative: read essays on Japanese aesthetics and practice mindful observation.',
        },
      ],
    },
    explanation:
      'Abstract philosophical content is filtered, not converted to poor-quality cards. The explanation suggests an alternative study method.',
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
            'This entry lacks an example sentence and usage context. To generate high-quality flashcards, vocabulary items need at least one example sentence demonstrating natural usage. Please provide an example sentence.',
        },
      ],
    },
    explanation:
      'Vocabulary without example sentences is rejected as insufficient_detail. The explanation tells the user what is needed.',
  },
];

// ---------------------------------------------------------------------------
// Prompt assembly helpers
// ---------------------------------------------------------------------------

/**
 * Builds the full system prompt with few-shot examples appended.
 */
export function buildSystemPrompt(): string {
  const examplesSection = FEW_SHOT_EXAMPLES.map(
    (ex) =>
      `### Example: ${ex.name}\n\n**Input:**\n${ex.input}\n\n**Expected output:**\n${JSON.stringify(ex.output, null, 2)}\n\n**Why:** ${ex.explanation}`,
  ).join('\n\n---\n\n');

  return `${SYSTEM_PROMPT}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## EXAMPLES

The following examples demonstrate correct output for various input types. Study these carefully.

${examplesSection}`;
}

/**
 * Formats user content for the Claude user message.
 */
export function buildUserMessage(
  content: string,
  options: {
    max_cards: number;
    card_style: string;
    difficulty: string;
    include_context: boolean;
  },
): string {
  return `Generate flashcards from the following Japanese learning content.

Configuration:
- Maximum cards: ${options.max_cards}
- Card style preference: ${options.card_style}
- Target difficulty: ${options.difficulty}
- Include context notes: ${options.include_context}

Source content:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.`;
}
