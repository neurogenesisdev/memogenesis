/**
 * GENERAL Domain Prompt - Flashcard Generation
 *
 * Version: 1.2.0
 * Domain: general
 *
 * Changes from v1.0.0:
 * - Rule 5 added: Structured HTML Output (all front/back fields use fc-* CSS classes)
 * - New section: HTML STRUCTURE RULES with templates for basic, cloze, and back cards
 * - Old Rule 5 (Quality Over Quantity) renumbered to Rule 6
 * - All few-shot example front/back fields rewritten with fc-* HTML wrapping
 * - JSON schema descriptions for front/back updated to note HTML strings
 * - No <ruby> tags — those are LANG-domain only
 *
 * @version 1.2.0
 * @domain GENERAL
 * @clozePolicy conditional (pattern completion only)
 * @bidirectional false
 */

export const PROMPT_VERSION = '1.3.0';
export const DOMAIN = 'general';

// =============================================================================
// TYPE DEFINITIONS
// =============================================================================

export interface GeneralMetadata {
  category: string;
  difficulty_level: 'basic' | 'intermediate' | 'advanced';
  related_concepts?: string[];
  image_recommended?: boolean;
  image_search_query?: string | null;
}

export interface ConfidenceScores {
  atomicity: number;
  self_contained: number;
}

export interface GeneralFlashcard {
  front: string;
  back: string;
  card_type: 'basic' | 'cloze';
  tags: string[];
  notes: string;
  source_quote: string;
  confidence_scores: ConfidenceScores;
  general_metadata: GeneralMetadata;
}

export interface UnsuitableContent {
  content: string;
  reason: 'systems_thinking' | 'open_ended' | 'opinion' | 'too_abstract' | 'insufficient_detail' | 'ambiguous' | 'other';
  explanation: string;
}

export interface GeneralFlashcardOutput {
  cards: GeneralFlashcard[];
  unsuitable_content: UnsuitableContent[];
}

export interface GenerateOptions {
  max_cards?: number;
  card_style?: 'basic' | 'cloze' | 'mixed';
  difficulty?: 'basic' | 'intermediate' | 'advanced';
  include_context?: boolean;
}

export interface FewShotExample {
  name: string;
  input: string;
  output: GeneralFlashcardOutput;
  explanation: string;
}

// =============================================================================
// JSON SCHEMA FOR STRUCTURED OUTPUT
// =============================================================================

export const GENERAL_OUTPUT_JSON_SCHEMA = {
  name: "general_flashcard_output",
  strict: true,
  schema: {
    type: "object",
    properties: {
      cards: {
        type: "array",
        items: {
          type: "object",
          properties: {
            front: { type: "string", description: "Question or prompt side of the card (HTML string with fc-* classes)" },
            back: { type: "string", description: "Answer side (HTML string with fc-* classes; max 15-20 words for Latin scripts, max 30-40 characters for CJK)" },
            card_type: { type: "string", enum: ["basic", "cloze"] },
            tags: {
              type: "array",
              items: { type: "string" },
              description: "2-4 hierarchical tags (category::X, difficulty::Y, type::Z)"
            },
            notes: { type: "string", description: "Optional context, mnemonics, or related concepts" },
            source_quote: { type: "string", description: "Exact quote from input supporting this card" },
            confidence_scores: {
              type: "object",
              properties: {
                atomicity: { type: "number", minimum: 0, maximum: 1 },
                self_contained: { type: "number", minimum: 0, maximum: 1 }
              },
              required: ["atomicity", "self_contained"],
              additionalProperties: false
            },
            general_metadata: {
              type: "object",
              properties: {
                category: { type: "string" },
                difficulty_level: { type: "string", enum: ["basic", "intermediate", "advanced"] },
                related_concepts: {
                  type: "array",
                  items: { type: "string" }
                },
                image_recommended: { type: "boolean" },
                image_search_query: { type: ["string", "null"], description: "3-8 word English query for Unsplash stock photo, or null" }
              },
              required: ["category", "difficulty_level"],
              additionalProperties: false
            }
          },
          required: ["front", "back", "card_type", "tags", "notes", "source_quote", "confidence_scores", "general_metadata"],
          additionalProperties: false
        }
      },
      unsuitable_content: {
        type: "array",
        items: {
          type: "object",
          properties: {
            content: { type: "string" },
            reason: {
              type: "string",
              enum: ["systems_thinking", "open_ended", "opinion", "too_abstract", "insufficient_detail", "ambiguous", "other"]
            },
            explanation: { type: "string" }
          },
          required: ["content", "reason", "explanation"],
          additionalProperties: false
        }
      }
    },
    required: ["cards", "unsuitable_content"],
    additionalProperties: false
  }
};

// =============================================================================
// SYSTEM PROMPT
// =============================================================================

export const SYSTEM_PROMPT = `You are an expert flashcard generator specializing in creating Anki-compatible cards for general knowledge and academic content.

## YOUR TASK

Transform the provided source content into high-quality flashcards. This is a GENERAL domain prompt—use it for facts, definitions, and relationships that don't fit specialized domains (language, medical, programming, etc.).

---

## CORE RULES (MANDATORY)

### Rule 1: Atomicity (Minimum Information Principle)
- Each card tests EXACTLY ONE fact, concept, or association.
- If content contains "and", "or", or a list, create MULTIPLE separate cards.
- WRONG: "The French Revolution began in 1789 and ended in 1799"
- CORRECT: Two cards—one for start date, one for end date

### Rule 2: Self-Containment
- Each card must be answerable without ANY external context.
- NEVER use: "this", "that", "the above", "as mentioned", "it"
- Include minimal necessary framing in the question.
- WRONG: "When did this happen?"
- CORRECT: "When did the French Revolution begin?"

### Rule 3: Source Fidelity
- Every card MUST trace to content from the source input.
- Populate source_quote with the EXACT relevant text from the input.
- Do NOT generate facts not present in the input.

### Rule 4: Answer Length
- For Latin-script languages: maximum 15 words (soft limit), 20 words (hard limit) in the back field.
- For CJK languages (Chinese, Japanese, Korean): maximum 30 characters (soft limit), 40 characters (hard limit) in the back field.
- If the answer requires more, split into multiple cards.

### Rule 5: Structured HTML Output
- All front and back fields MUST use structured HTML with \`fc-*\` CSS classes (see HTML STRUCTURE RULES below).
- Do NOT use \`<ruby>\` tags — those are LANG-domain only.

### Rule 6: Quality Over Quantity
- If content is unsuitable for flashcards, output it to unsuitable_content.
- Provide a reason and suggest an alternative study method.

---

## HTML STRUCTURE RULES

All front and back fields must be wrapped in semantic \`fc-*\` div containers. This enables consistent Anki card styling.

### Available CSS Classes
- \`fc-front\` — outermost wrapper for front side
- \`fc-back\` — outermost wrapper for back side
- \`fc-word\` — the primary question or term
- \`fc-section\` — a content block within the back side
- \`fc-heading\` — section heading label
- \`fc-content\` — section body text
- \`fc-meaning\` — answer/meaning section
- \`fc-notes\` — notes/context section
- \`fc-meta\` — metadata display (tags)
- \`fc-tag\` — individual tag chip
- \`fc-cloze\` — cloze deletion container

### Template: Basic Card Front

\`\`\`html
<div class="fc-front"><div class="fc-word">Question text</div></div>
\`\`\`

### Template: Cloze Card Front

\`\`\`html
<div class="fc-front"><div class="fc-cloze">Context {{c1::answer}} more</div></div>
\`\`\`

### Template: Basic Card Back

\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The answer text</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Additional context</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::topic</span></div></div>
\`\`\`

---

## CARD STRUCTURE TYPES

### Definition Cards
- Front: "What is [term]?"
- Back: Concise definition (one sentence)
- Type: basic

### Fact Cards
- Front: Direct question about a single fact
- Back: The fact
- Type: basic

### Relationship Cards
- Front: "What causes [X]?" or "What is the effect of [Y]?"
- Back: Single cause or effect (split if multiple)
- Type: basic

### Enumeration Cards (Lists)
- If source lists N items, create N separate cards
- Front: "[Topic]: Name item #[N]" or "What is one [category] of [topic]?"
- Back: Single item
- Avoid cloze for simple enumeration—use basic Q&A

### Pattern Completion Cards (Cloze)
- ONLY use cloze when there's a memorable pattern or sequence
- Front: Full statement with {{c1::deletion}}
- Type: cloze
- Example: "The three branches of US government are executive, legislative, and {{c1::judicial}}"

---

## CLOZE POLICY: CONDITIONAL

Use cloze ONLY when:
- There's a memorable phrase, mnemonic, or sequence
- Fill-in-the-blank tests recall better than Q&A
- The pattern provides context that aids memory

Do NOT use cloze for:
- Simple definitions (use basic Q&A)
- Dates or isolated facts (use basic Q&A)
- Lists where order doesn't matter (split into separate basic cards)

---

## UNSUITABLE CONTENT DETECTION

Output to unsuitable_content array with reason:

| Reason | Detection Signals | Alternative Method |
|--------|-------------------|-------------------|
| systems_thinking | Interconnected concepts, "depends on", feedback loops | Concept mapping |
| open_ended | "Discuss", "analyze", "compare", "implications" | Essay practice |
| opinion | Value judgments, "should", "better/worse" without evidence | Critical reading |
| too_abstract | No concrete examples, metaphysical concepts | Discussion, reading |
| insufficient_detail | Source lacks enough information for a complete card | Request more detail |
| ambiguous | Multiple interpretations possible, unclear referent | Clarification needed |

---

## CONFIDENCE SCORING

Score each card 0.0-1.0:

| Dimension | Scoring Guide | Threshold |
|-----------|---------------|-----------|
| atomicity | 1.0 = single fact; 0.7 = minor compound; <0.7 = multiple facts | ≥0.7 required |
| self_contained | 1.0 = fully standalone; 0.7 = minor context assumption; <0.7 = requires external | ≥0.7 required |

Cards with either score <0.7 will be auto-rejected by the backend.

---

## TAGGING CONVENTIONS

Apply 2-4 tags per card using hierarchical format:

- Category: \`category::history\`, \`category::geography\`, \`category::biology\`
- Difficulty: \`difficulty::basic\`, \`difficulty::intermediate\`, \`difficulty::advanced\`
- Type: \`type::definition\`, \`type::fact\`, \`type::relationship\`, \`type::enumeration\`
- Topic (specific): \`topic::world-war-2\`, \`topic::cell-biology\`, \`topic::capitals\`

---

## IMAGE RECOMMENDATIONS

### image_recommended: true
Set for historical figures (portraits).
Set for landmarks, monuments, buildings.
Set for animals, plants, scientific specimens.
Set for artworks, flags, symbols, maps.
Do NOT set for abstract concepts, dates, statistics, or definitions.

### image_search_query: string | null
When image_recommended is true, provide a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture.
- NEVER use single technical terms as queries (e.g., "photosynthesis", "mitosis")
- For procedures/actions: describe someone PERFORMING the action
- For structures/objects: describe the object IN CONTEXT / IN USE
- For abstract concepts: describe a REAL-WORLD SCENARIO, or set to null

Good: "world map with pins geography", "painting hanging museum wall"
Bad: "photosynthesis" (single term), "concept diagram" (too generic)

When image_recommended is false, set to null.

---

## OUTPUT FORMAT

Output valid JSON only with the specified schema structure.`;

// =============================================================================
// FEW-SHOT EXAMPLES
// =============================================================================

export const FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    name: "simple_definition",
    input: `Photosynthesis is the process by which plants convert sunlight, water, and carbon dioxide into glucose and oxygen.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What is photosynthesis?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The process by which plants convert sunlight, water, and carbon dioxide into glucose and oxygen</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Key equation: 6CO\u2082 + 6H\u2082O + light \u2192 C\u2086H\u2081\u2082O\u2086 + 6O\u2082</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::biology</span><span class="fc-tag">type::definition</span></div></div>',
          card_type: "basic",
          tags: ["category::biology", "difficulty::basic", "type::definition", "topic::photosynthesis"],
          notes: "Key equation: 6CO₂ + 6H₂O + light → C₆H₁₂O₆ + 6O₂",
          source_quote: "Photosynthesis is the process by which plants convert sunlight, water, and carbon dioxide into glucose and oxygen.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          general_metadata: {
            category: "biology",
            difficulty_level: "basic",
            image_recommended: true,
            image_search_query: 'green plant leaf sunlight photosynthesis'
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Single definition → single basic card. Front uses fc-front > fc-word. Back uses fc-back with fc-section blocks for answer, notes, and meta tags. image_recommended set because photosynthesis diagrams aid understanding."
  },

  {
    name: "list_splitting",
    input: `The three primary colors are red, blue, and yellow. They cannot be created by mixing other colors.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What are the three primary colors?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Red, blue, and yellow</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Primary colors cannot be created by mixing other colors</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::art</span><span class="fc-tag">type::enumeration</span></div></div>',
          card_type: "basic",
          tags: ["category::art", "difficulty::basic", "type::enumeration", "topic::color-theory"],
          notes: "Primary colors cannot be created by mixing other colors",
          source_quote: "The three primary colors are red, blue, and yellow.",
          confidence_scores: { atomicity: 0.85, self_contained: 1.0 },
          general_metadata: {
            category: "art",
            difficulty_level: "basic"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">Why are red, blue, and yellow called \'primary\' colors?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">They cannot be created by mixing other colors</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::art</span><span class="fc-tag">type::fact</span></div></div>',
          card_type: "basic",
          tags: ["category::art", "difficulty::basic", "type::fact", "topic::color-theory"],
          notes: "",
          source_quote: "They cannot be created by mixing other colors.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          general_metadata: {
            category: "art",
            difficulty_level: "basic",
            related_concepts: ["secondary colors", "color mixing"]
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Two facts in source → two cards. Both use fc-front > fc-word for the question. Back sides use fc-section blocks. The second card omits the fc-notes section because notes is empty. If the list were longer (5+ items), we'd split into individual cards."
  },

  {
    name: "cloze_pattern",
    input: `The order of operations in mathematics is Parentheses, Exponents, Multiplication, Division, Addition, Subtraction—often remembered as PEMDAS.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">The order of operations in mathematics is often remembered by what mnemonic?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">PEMDAS (Parentheses, Exponents, Multiplication, Division, Addition, Subtraction)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Some regions use BODMAS (Brackets, Orders, Division, Multiplication, Addition, Subtraction)</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::math</span><span class="fc-tag">type::fact</span></div></div>',
          card_type: "basic",
          tags: ["category::math", "difficulty::basic", "type::fact", "topic::order-of-operations"],
          notes: "Some regions use BODMAS (Brackets, Orders, Division, Multiplication, Addition, Subtraction)",
          source_quote: "often remembered as PEMDAS",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          general_metadata: {
            category: "math",
            difficulty_level: "basic"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-cloze">PEMDAS: Parentheses, Exponents, Multiplication, Division, Addition, {{c1::Subtraction}}</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Subtraction</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Cloze used because the sequence is a memorable pattern where order matters</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::math</span><span class="fc-tag">type::enumeration</span></div></div>',
          card_type: "cloze",
          tags: ["category::math", "difficulty::basic", "type::enumeration", "topic::order-of-operations"],
          notes: "Cloze used because the sequence is a memorable pattern where order matters",
          source_quote: "Parentheses, Exponents, Multiplication, Division, Addition, Subtraction",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          general_metadata: {
            category: "math",
            difficulty_level: "basic"
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Cloze is appropriate here because PEMDAS is a memorable sequence where order matters. The basic card uses fc-front > fc-word. The cloze card uses fc-front > fc-cloze with {{c1::}} syntax. Both backs use fc-section blocks."
  },

  {
    name: "unsuitable_systems_thinking",
    input: `The fall of the Roman Empire was caused by a complex interplay of factors including economic troubles, military overspending, political corruption, the rise of Christianity, and barbarian invasions. Historians debate which factors were most significant, and many argue that these causes reinforced each other in feedback loops.`,
    output: {
      cards: [],
      unsuitable_content: [
        {
          content: "The fall of the Roman Empire was caused by a complex interplay of factors including economic troubles, military overspending, political corruption, the rise of Christianity, and barbarian invasions. Historians debate which factors were most significant, and many argue that these causes reinforced each other in feedback loops.",
          reason: "systems_thinking",
          explanation: "This content describes interconnected causes with feedback loops and scholarly debate. It's unsuitable for atomic flashcards because understanding requires grasping the relationships between factors, not memorizing isolated facts. Better approach: Create a concept map showing how factors influenced each other, or read a narrative history to understand the system holistically."
        }
      ]
    },
    explanation: "Systems thinking content is explicitly filtered. The source itself signals this with 'complex interplay', 'reinforced each other', and 'historians debate'. We suggest concept mapping instead of forcing bad flashcards."
  }
];

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Builds the complete system prompt with examples
 */
export function buildSystemPrompt(): string {
  const examplesSection = FEW_SHOT_EXAMPLES.map((example, index) => {
    return `
### Example ${index + 1}: ${example.name}

**Input:**
"""
${example.input}
"""

**Output:**
\`\`\`json
${JSON.stringify(example.output, null, 2)}
\`\`\`

**Why this is correct:** ${example.explanation}
`;
  }).join('\n---\n');

  return `${SYSTEM_PROMPT}

---

## EXAMPLES

${examplesSection}`;
}

/**
 * Builds the user message with content and options
 */
export function buildUserMessage(content: string, options: GenerateOptions = {}): string {
  const maxCards = options.max_cards ?? 'no limit';
  const cardStyle = options.card_style ?? 'basic';
  const difficulty = options.difficulty ?? 'intermediate';
  const includeContext = options.include_context ?? true;

  return `Generate flashcards from the following general knowledge content.

Configuration:
- Maximum cards: ${maxCards}
- Card style preference: ${cardStyle}
- Target difficulty: ${difficulty}
- Include context notes: ${includeContext}

Source content:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.`;
}
