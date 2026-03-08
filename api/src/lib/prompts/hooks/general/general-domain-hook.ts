/**
 * GENERAL Domain Hook
 *
 * General knowledge domain-specific rules for flashcard generation.
 * Extracts domain logic from the monolithic general-v1.2.0.ts into the
 * composable hook architecture. Universal rules (atomicity, self-containment,
 * source fidelity, confidence scoring, HTML base) come from master-base.ts.
 *
 * @version 2.0.0
 * @domain general
 * @clozePolicy conditional (pattern completion only)
 */

import type { DomainHook, FewShotExample } from '../types';
import { GENERAL_OUTPUT_JSON_SCHEMA } from '../../generation/general-v1.2.0';
import type { GenerateOptions } from '../../generation/general-v1.2.0';

// ---------------------------------------------------------------------------
// Domain Hook
// ---------------------------------------------------------------------------

export const GENERAL_DOMAIN_HOOK: DomainHook = {
  hookKey: 'general',
  displayName: 'General Knowledge',
  domain: 'general',

  specializedRules: `### Rule 4: Answer Length
- For Latin-script languages: maximum 15 words (soft limit), 20 words (hard limit) in the back field.
- For CJK languages (Chinese, Japanese, Korean): maximum 30 characters (soft limit), 40 characters (hard limit) in the back field.
- If the answer requires more, split into multiple cards.

### Rule 6: Quality Over Quantity
- If content is unsuitable for flashcards, output it to unsuitable_content.
- Provide a reason and suggest an alternative study method.

### Additional Unsuitable Categories

#### Filter as "systems_thinking"
- Interconnected concepts, "depends on", feedback loops — suggest concept mapping

#### Filter as "open_ended"
- "Discuss", "analyze", "compare", "implications" — suggest essay practice

#### Filter as "opinion"
- Value judgments, "should", "better/worse" without evidence — suggest critical reading`,

  cardTypeRules: `## CARD STRUCTURE TYPES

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

## CLOZE POLICY: CONDITIONAL

Use cloze ONLY when:
- There's a memorable phrase, mnemonic, or sequence
- Fill-in-the-blank tests recall better than Q&A
- The pattern provides context that aids memory

Do NOT use cloze for:
- Simple definitions (use basic Q&A)
- Dates or isolated facts (use basic Q&A)
- Lists where order doesn't matter (split into separate basic cards)`,

  metadataRules: `## IMAGE RECOMMENDATIONS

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

When image_recommended is false, set to null.`,

  taggingRules: `## TAGGING CONVENTIONS

Apply 2-4 tags per card using hierarchical format:

- Category: \`category::history\`, \`category::geography\`, \`category::biology\`
- Difficulty: \`difficulty::basic\`, \`difficulty::intermediate\`, \`difficulty::advanced\`
- Type: \`type::definition\`, \`type::fact\`, \`type::relationship\`, \`type::enumeration\`
- Topic (specific): \`topic::world-war-2\`, \`topic::cell-biology\`, \`topic::capitals\``,

  htmlTemplateOverrides: `### Template: Basic Card Front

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

Note: Do NOT use \`<ruby>\` tags — those are LANG-domain only.`,

  fewShotExamples: [
    {
      name: 'simple_definition',
      input: 'Photosynthesis is the process by which plants convert sunlight, water, and carbon dioxide into glucose and oxygen.',
      output: {
        cards: [
          {
            front: '<div class="fc-front"><div class="fc-word">What is photosynthesis?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The process by which plants convert sunlight, water, and carbon dioxide into glucose and oxygen</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Key equation: 6CO\u2082 + 6H\u2082O + light \u2192 C\u2086H\u2081\u2082O\u2086 + 6O\u2082</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::biology</span><span class="fc-tag">type::definition</span></div></div>',
            card_type: 'basic',
            tags: ['category::biology', 'difficulty::basic', 'type::definition', 'topic::photosynthesis'],
            notes: 'Key equation: 6CO\u2082 + 6H\u2082O + light \u2192 C\u2086H\u2081\u2082O\u2086 + 6O\u2082',
            source_quote: 'Photosynthesis is the process by which plants convert sunlight, water, and carbon dioxide into glucose and oxygen.',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            general_metadata: {
              category: 'biology',
              difficulty_level: 'basic',
              image_recommended: true,
              image_search_query: 'green plant leaf sunlight photosynthesis',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation: 'Single definition \u2192 single basic card. Front uses fc-front > fc-word. Back uses fc-back with fc-section blocks for answer, notes, and meta tags. image_recommended set because photosynthesis diagrams aid understanding.',
    },
    {
      name: 'list_splitting',
      input: 'The three primary colors are red, blue, and yellow. They cannot be created by mixing other colors.',
      output: {
        cards: [
          {
            front: '<div class="fc-front"><div class="fc-word">What are the three primary colors?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Red, blue, and yellow</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Primary colors cannot be created by mixing other colors</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::art</span><span class="fc-tag">type::enumeration</span></div></div>',
            card_type: 'basic',
            tags: ['category::art', 'difficulty::basic', 'type::enumeration', 'topic::color-theory'],
            notes: 'Primary colors cannot be created by mixing other colors',
            source_quote: 'The three primary colors are red, blue, and yellow.',
            confidence_scores: { atomicity: 0.85, self_contained: 1.0 },
            general_metadata: {
              category: 'art',
              difficulty_level: 'basic',
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">Why are red, blue, and yellow called \'primary\' colors?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">They cannot be created by mixing other colors</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::art</span><span class="fc-tag">type::fact</span></div></div>',
            card_type: 'basic',
            tags: ['category::art', 'difficulty::basic', 'type::fact', 'topic::color-theory'],
            notes: '',
            source_quote: 'They cannot be created by mixing other colors.',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            general_metadata: {
              category: 'art',
              difficulty_level: 'basic',
              related_concepts: ['secondary colors', 'color mixing'],
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation: 'Two facts in source \u2192 two cards. Both use fc-front > fc-word for the question. Back sides use fc-section blocks. The second card omits the fc-notes section because notes is empty. If the list were longer (5+ items), we\'d split into individual cards.',
    },
    {
      name: 'cloze_pattern',
      input: 'The order of operations in mathematics is Parentheses, Exponents, Multiplication, Division, Addition, Subtraction\u2014often remembered as PEMDAS.',
      output: {
        cards: [
          {
            front: '<div class="fc-front"><div class="fc-word">The order of operations in mathematics is often remembered by what mnemonic?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">PEMDAS (Parentheses, Exponents, Multiplication, Division, Addition, Subtraction)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Some regions use BODMAS (Brackets, Orders, Division, Multiplication, Addition, Subtraction)</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::math</span><span class="fc-tag">type::fact</span></div></div>',
            card_type: 'basic',
            tags: ['category::math', 'difficulty::basic', 'type::fact', 'topic::order-of-operations'],
            notes: 'Some regions use BODMAS (Brackets, Orders, Division, Multiplication, Addition, Subtraction)',
            source_quote: 'often remembered as PEMDAS',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            general_metadata: {
              category: 'math',
              difficulty_level: 'basic',
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-cloze">PEMDAS: Parentheses, Exponents, Multiplication, Division, Addition, {{c1::Subtraction}}</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Subtraction</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Cloze used because the sequence is a memorable pattern where order matters</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::math</span><span class="fc-tag">type::enumeration</span></div></div>',
            card_type: 'cloze',
            tags: ['category::math', 'difficulty::basic', 'type::enumeration', 'topic::order-of-operations'],
            notes: 'Cloze used because the sequence is a memorable pattern where order matters',
            source_quote: 'Parentheses, Exponents, Multiplication, Division, Addition, Subtraction',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            general_metadata: {
              category: 'math',
              difficulty_level: 'basic',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation: 'Cloze is appropriate here because PEMDAS is a memorable sequence where order matters. The basic card uses fc-front > fc-word. The cloze card uses fc-front > fc-cloze with {{c1::}} syntax. Both backs use fc-section blocks.',
    },
    {
      name: 'unsuitable_systems_thinking',
      input: 'The fall of the Roman Empire was caused by a complex interplay of factors including economic troubles, military overspending, political corruption, the rise of Christianity, and barbarian invasions. Historians debate which factors were most significant, and many argue that these causes reinforced each other in feedback loops.',
      output: {
        cards: [],
        unsuitable_content: [
          {
            content: 'The fall of the Roman Empire was caused by a complex interplay of factors including economic troubles, military overspending, political corruption, the rise of Christianity, and barbarian invasions. Historians debate which factors were most significant, and many argue that these causes reinforced each other in feedback loops.',
            reason: 'systems_thinking',
            explanation: 'This content describes interconnected causes with feedback loops and scholarly debate. It\'s unsuitable for atomic flashcards because understanding requires grasping the relationships between factors, not memorizing isolated facts. Better approach: Create a concept map showing how factors influenced each other, or read a narrative history to understand the system holistically.',
          },
        ],
      },
      explanation: 'Systems thinking content is explicitly filtered. The source itself signals this with \'complex interplay\', \'reinforced each other\', and \'historians debate\'. We suggest concept mapping instead of forcing bad flashcards.',
    },
  ] as FewShotExample[],

  metadataSchemaExtensions: {},
};

// ---------------------------------------------------------------------------
// Output schema builder
// ---------------------------------------------------------------------------

/**
 * Build the JSON Schema for GENERAL output, suitable for embedding in the
 * assembled prompt via buildMasterPrompt().
 *
 * Returns the inner `schema` from GENERAL_OUTPUT_JSON_SCHEMA (strips the
 * `name`/`strict` wrapper that buildMasterPrompt doesn't need).
 */
export function buildGeneralOutputSchema(): Record<string, unknown> {
  return GENERAL_OUTPUT_JSON_SCHEMA.schema as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// User message builder
// ---------------------------------------------------------------------------

/**
 * Build the user message for GENERAL generation.
 */
export function buildGeneralUserMessage(content: string, options: GenerateOptions = {}, languageInstruction?: string, directiveOptions?: { isDirective?: boolean }): string {
  const maxCards = options.max_cards ?? 'no limit';
  const cardStyle = options.card_style ?? 'basic';
  const difficulty = options.difficulty ?? 'intermediate';
  const includeContext = options.include_context ?? true;
  const isDirective = directiveOptions?.isDirective ?? false;

  return `Generate flashcards ${isDirective ? 'based on the following general knowledge directive' : 'from the following general knowledge content'}.

Configuration:
- Maximum cards: ${maxCards}
- Card style preference: ${cardStyle}
- Target difficulty: ${difficulty}
- Include context notes: ${includeContext}
${languageInstruction ? `\n${languageInstruction}\n` : ''}
${isDirective ? 'Directive' : 'Source content'}:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.`;
}
