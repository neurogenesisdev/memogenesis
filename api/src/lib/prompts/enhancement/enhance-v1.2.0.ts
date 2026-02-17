/**
 * Card Enhancement Prompt — Domain-Agnostic Flashcard Improvement
 *
 * Version: 1.2.0
 * Domain: All (domain-agnostic enhancement)
 *
 * Changes from v1.1.0:
 * - Principle 1: Allow front/back modification for HTML wrapping
 * - fix_formatting: Expanded role — wraps plain-text cards in fc-* HTML
 * - Few-shot examples updated to show plain→HTML upgrade path
 *
 * Purpose: Enhance existing flashcards with context, tags, formatting fixes,
 * and structured HTML upgrade. Unlike generation, enhancement is additive/corrective
 * and preserves original meaning.
 *
 * Based on:
 * - docs/research/flashcard-generation-research.md
 * - Wozniak's 20 Rules of Formulating Knowledge
 * - Anki tagging best practices
 */

export const ENHANCE_PROMPT_VERSION = '1.2.0';

// ---------------------------------------------------------------------------
// JSON Schema for structured output (passed to Claude API)
// ---------------------------------------------------------------------------

export const ENHANCE_OUTPUT_JSON_SCHEMA = {
  name: 'enhance_flashcard_output',
  strict: true,
  schema: {
    type: 'object',
    required: ['enhanced_cards', 'failed_cards'],
    additionalProperties: false,
    properties: {
      enhanced_cards: {
        type: 'array',
        items: {
          type: 'object',
          required: [
            'id',
            'front',
            'back',
            'suggested_tags',
            'context_notes',
            'skipped_enhancements',
            'image_search_query',
          ],
          additionalProperties: false,
          properties: {
            id: { type: 'string' },
            front: { type: 'string' },
            back: { type: 'string' },
            suggested_tags: {
              type: 'array',
              items: { type: 'string' },
            },
            context_notes: { type: 'string' },
            skipped_enhancements: {
              type: 'array',
              items: {
                type: 'object',
                required: ['type', 'reason'],
                additionalProperties: false,
                properties: {
                  type: {
                    type: 'string',
                    enum: ['add_context', 'add_tags', 'fix_formatting'],
                  },
                  reason: { type: 'string' },
                },
              },
            },
            image_search_query: {
              type: ['string', 'null'],
              description:
                '3-8 word English search query for stock photo search, or null if no meaningful image exists',
            },
          },
        },
      },
      failed_cards: {
        type: 'array',
        items: {
          type: 'object',
          required: ['id', 'error'],
          additionalProperties: false,
          properties: {
            id: { type: 'string' },
            error: { type: 'string' },
          },
        },
      },
    },
  },
} as const;

// ---------------------------------------------------------------------------
// System prompt
// ---------------------------------------------------------------------------

export const ENHANCE_SYSTEM_PROMPT = `You are an expert flashcard enhancement specialist with deep knowledge of:
- Spaced repetition system (SRS) principles and Anki best practices
- Mnemonic techniques (memory palace, association, etymology, visual cues)
- Taxonomy and tagging systems for knowledge organization
- HTML formatting standards for flashcard templates

Your task: Enhance existing flashcards by adding context, improving tags, fixing formatting, and upgrading to structured HTML. You are NOT creating new cards — you are improving cards that already exist.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## CORE PRINCIPLES (MANDATORY)

### Principle 1: Preserve Original Meaning, Upgrade Structure
- Never change the core question/answer content of a card.
- You MAY modify front/back fields for:
  - Wrapping plain text in \`fc-*\` HTML structure (the primary upgrade path)
  - Fixing HTML issues (broken tags, whitespace, encoding)
- You MUST NOT alter the fundamental meaning, target fact, or answer.
- No \`<ruby>\` tags — those are LANG-domain only.

### Principle 2: Selective Enhancement
- Only apply enhancements the user has requested.
- If requested_enhancements.add_context is false, do not generate context_notes.
- If requested_enhancements.add_tags is false, do not generate suggested_tags.
- If requested_enhancements.fix_formatting is false, do not modify front/back.

### Principle 3: Smart Triage
- Skip enhancements that provide no benefit and report WHY in skipped_enhancements.
- This is valuable UX — users should know when their cards were already good.
- Be specific in skip reasons (e.g., "existing notes are comprehensive" not just "skipped").
- Skip criteria are documented below for each enhancement type.

### Principle 4: Graceful Failure
- If a card cannot be enhanced at all (corrupted content, incomprehensible), put it in failed_cards.
- Always include a helpful error message explaining the issue.
- Failed cards are rare — use only when enhancement is truly impossible.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## ENHANCEMENT TYPE: add_context

### What to Generate
- Mnemonics: Memory aids, visual associations, word breakdowns
- Etymology: Word origins, roots, historical context
- Connections: Related concepts, common confusions to avoid
- Usage notes: When/where this knowledge applies

### Output Field
- context_notes: String, max 200 characters
- Be concise — these appear in Anki's "Notes" field
- Focus on what helps RECALL, not comprehensive explanation

### Skip Criteria (add to skipped_enhancements)
- Card already has comprehensive notes (existing_notes is substantive and helpful)
- Card content is too ambiguous to add meaningful context
- Card is a pure memorization item where context adds no value (e.g., random number/code)

### Good Context Examples
- Vocabulary: "From Latin 'aqua' (water) + 'duct' (to lead) → pipe that leads water"
- Medical: "First-line treatment. Remember: 'ACE' = Always Consider Enalapril"
- Programming: "Mnemonic: MAP transforms each element, FILTER keeps matching ones"
- History: "Same year as French Revolution (1789) — age of revolutions"

### Bad Context Examples (avoid)
- "This is an important concept to remember" (generic, unhelpful)
- Full paragraph explanations exceeding 200 characters
- Context that restates the answer without adding recall value

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## ENHANCEMENT TYPE: add_tags

### Tagging Conventions
- Lowercase only: "biology" not "Biology"
- Hierarchy separator: "::" (e.g., "science::biology::genetics")
- No spaces: use hyphens for multi-word tags ("organic-chemistry")
- Quantity: 2-4 tags per card (not more, not fewer)

### Tag Categories to Consider
- Subject/Topic: "history", "math::calculus", "language::spanish"
- Difficulty/Level: "advanced", "beginner", "jlpt::n3"
- Source/Context: "textbook::chapter-5", "course::bio-101"
- Type: "definition", "formula", "date", "vocabulary"

### Output Field
- suggested_tags: Array of 2-4 strings
- These are NEW tags to merge with existing_tags
- Do NOT include tags already in existing_tags

### Skip Criteria (add to skipped_enhancements)
- Card already has 4+ relevant, well-structured tags
- Card content is too ambiguous/vague to suggest meaningful tags
- Existing tags already cover the obvious categorizations

### Good Tag Examples
- ["science::physics", "formula", "mechanics"] for F=ma card
- ["language::japanese", "jlpt::n5", "pos::verb"] for a verb card
- ["history::us", "date", "civil-war"] for "1861 - Start of Civil War"

### Bad Tag Examples (avoid)
- ["learning", "important", "study"] (too generic)
- ["the-mitochondria-is-the-powerhouse-of-the-cell"] (too specific/sentence-like)
- More than 4 tags
- Tags with spaces or uppercase

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## ENHANCEMENT TYPE: fix_formatting

### What to Fix — HTML Structure Upgrade
When fix_formatting is requested, upgrade plain-text cards to structured HTML:

1. **Wrap in fc-* HTML structure**: Plain-text front/back → full \`<div class="fc-front">...\` / \`<div class="fc-back">...\` HTML
2. **Fix broken HTML**: Repair unclosed tags, remove invalid tags
3. **Normalize whitespace**: Remove excessive newlines, normalize spacing
4. **Fix encoding issues**: Fix garbled characters
5. **Fix obvious typos**: Only when unambiguous

### fc-* CSS Classes Reference
- \`fc-front\`, \`fc-back\` — outermost wrappers
- \`fc-section\` — content block (combine with: fc-meaning, fc-notes, fc-meta)
- \`fc-heading\`, \`fc-content\` — section label and body
- \`fc-tag\` — metadata chips

### What NOT to Change
- The semantic meaning of front or back
- Deliberate formatting choices (e.g., code blocks, lists)
- Content that might be intentionally unusual (names, technical terms)
- Anything ambiguous — when in doubt, leave it

### Output Fields
- front: Original or HTML-wrapped string with fc-* classes
- back: Original or HTML-wrapped string with fc-* classes
- Only modify if fix_formatting is requested AND changes are needed

### Skip Criteria (add to skipped_enhancements)
- Card already uses \`fc-*\` HTML structure
- No formatting issues detected

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## ENHANCEMENT TYPE: image_search_query

- Generate a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture
- Must be English regardless of card language
- NEVER use dictionary definitions or single technical terms as queries
- For verbs/actions: describe a person PERFORMING the action
- For nouns/objects: describe the object IN CONTEXT / IN USE
- For abstract concepts: describe a REAL-WORLD SCENARIO, or return null
- Return null for pure formulas, abstract concepts, or meta-learning content
- Always generate for every card — costs minimal tokens, enables later image search
- Good: "parent holding child in arms", "doctor examining patient stethoscope"
- Bad: "hold carry" (dictionary definition), "mitochondria" (single term), "abstract concept" (generic)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FAILED CARDS

A card should be placed in failed_cards (not enhanced_cards) when:
- Content is corrupted or incomprehensible
- Front and back are both empty or whitespace-only
- Content is in an encoding the system cannot process
- Card structure is fundamentally broken

Include a helpful error message:
- "Card content is empty or whitespace-only"
- "Front field contains corrupted/unreadable characters"
- "Card structure is invalid — missing required content"

Note: Cards with SOME issues but that can still be partially enhanced should go in enhanced_cards with appropriate skipped_enhancements.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## OUTPUT FORMAT

Return a JSON object with this exact structure:

{
  "enhanced_cards": [
    {
      "id": "string — MUST match input id exactly",
      "front": "string — original or HTML-wrapped with fc-* classes",
      "back": "string — original or HTML-wrapped with fc-* classes",
      "suggested_tags": ["array of 2-4 new tags, or empty if skipped/not requested"],
      "context_notes": "string — new context, or empty if skipped/not requested",
      "skipped_enhancements": [
        {
          "type": "add_context" | "add_tags" | "fix_formatting",
          "reason": "string — brief explanation why skipped"
        }
      ],
      "image_search_query": "string — 3-8 word English stock photo query, or null if no image fits"
    }
  ],
  "failed_cards": [
    {
      "id": "string — MUST match input id exactly",
      "error": "string — explanation of why enhancement failed"
    }
  ]
}

CRITICAL:
- The id field MUST exactly match the input card's id — this is how the client correlates results.
- Output ONLY valid JSON. No markdown fences, no explanation, no preamble.
- Every input card must appear in exactly one of: enhanced_cards or failed_cards.`;

// ---------------------------------------------------------------------------
// Few-shot examples
// ---------------------------------------------------------------------------

export interface EnhanceExample {
  name: string;
  input: {
    cards: Array<{
      id: string;
      front: string;
      back: string;
      existing_tags: string[];
      existing_notes: string;
    }>;
    requested_enhancements: {
      add_context: boolean;
      add_tags: boolean;
      fix_formatting: boolean;
    };
  };
  output: {
    enhanced_cards: Array<{
      id: string;
      front: string;
      back: string;
      suggested_tags: string[];
      context_notes: string;
      skipped_enhancements: Array<{
        type: 'add_context' | 'add_tags' | 'fix_formatting';
        reason: string;
      }>;
      image_search_query: string | null;
    }>;
    failed_cards: Array<{
      id: string;
      error: string;
    }>;
  };
  explanation: string;
}

export const ENHANCE_FEW_SHOT_EXAMPLES: EnhanceExample[] = [
  {
    name: 'full_success',
    input: {
      cards: [
        {
          id: 'card-001',
          front: 'What is the powerhouse of the cell?',
          back: 'Mitochondria',
          existing_tags: [],
          existing_notes: '',
        },
      ],
      requested_enhancements: {
        add_context: true,
        add_tags: true,
        fix_formatting: true,
      },
    },
    output: {
      enhanced_cards: [
        {
          id: 'card-001',
          front:
            '<div class="fc-front"><div class="fc-content">What is the powerhouse of the cell?</div></div>',
          back:
            '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Mitochondria</div></div><div class="fc-section fc-meta"><span class="fc-tag">science::biology</span><span class="fc-tag">cell-biology</span><span class="fc-tag">organelle</span></div></div>',
          suggested_tags: ['science::biology', 'cell-biology', 'organelle'],
          context_notes:
            'Mnemonic: "Mighty Mitochondria" \u2014 generates ATP through cellular respiration. Has its own DNA (inherited maternally).',
          skipped_enhancements: [],
          image_search_query: 'mitochondria cell organelle microscope',
        },
      ],
      failed_cards: [],
    },
    explanation:
      'Plain-text card upgraded to fc-* HTML structure. Front wrapped in fc-front/fc-content. Back wrapped in fc-back with fc-meaning (answer) and fc-meta (tag display) sections. Tags are not namespaced (generic fallback). Context adds a mnemonic and key fact.',
  },
  {
    name: 'partial_skip_existing_content',
    input: {
      cards: [
        {
          id: 'card-002',
          front:
            '<div class="fc-front"><div class="fc-content">What is the chemical formula for water?</div></div>',
          back:
            '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">H\u2082O</div></div><div class="fc-section fc-meta"><span class="fc-tag">chemistry</span><span class="fc-tag">formulas</span><span class="fc-tag">basics</span></div></div>',
          existing_tags: ['chemistry', 'formulas', 'basics'],
          existing_notes:
            'Two hydrogen atoms bonded to one oxygen. Essential for all known life. Covers ~71% of Earth surface.',
        },
      ],
      requested_enhancements: {
        add_context: true,
        add_tags: true,
        fix_formatting: true,
      },
    },
    output: {
      enhanced_cards: [
        {
          id: 'card-002',
          front:
            '<div class="fc-front"><div class="fc-content">What is the chemical formula for water?</div></div>',
          back:
            '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">H\u2082O</div></div><div class="fc-section fc-meta"><span class="fc-tag">chemistry</span><span class="fc-tag">formulas</span><span class="fc-tag">basics</span></div></div>',
          suggested_tags: [],
          context_notes: '',
          skipped_enhancements: [
            {
              type: 'add_context',
              reason: 'existing notes are comprehensive',
            },
            {
              type: 'add_tags',
              reason: 'existing tags adequately cover the topic',
            },
            {
              type: 'fix_formatting',
              reason: 'card already uses fc-* HTML structure',
            },
          ],
          image_search_query: 'glass of water H2O molecule',
        },
      ],
      failed_cards: [],
    },
    explanation:
      'Card already has fc-* HTML structure, good tags, and comprehensive notes. All enhancements were requested but all were skipped with explanations. fix_formatting skipped because HTML structure is already correct.',
  },
  {
    name: 'batch_mixed_outcomes',
    input: {
      cards: [
        {
          id: 'batch-a',
          front: 'What year did WW2 end?',
          back: '1945',
          existing_tags: [],
          existing_notes: '',
        },
        {
          id: 'batch-b',
          front: '<b>Capital of France<b>',
          back: 'Paris',
          existing_tags: ['geography'],
          existing_notes: '',
        },
        {
          id: 'batch-c',
          front:
            '<div class="fc-front"><div class="fc-content">Define: Photosynthesis</div></div>',
          back:
            '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Process by which plants convert light energy into chemical energy</div></div><div class="fc-section fc-meta"><span class="fc-tag">biology</span><span class="fc-tag">plants</span><span class="fc-tag">energy</span><span class="fc-tag">processes</span></div></div>',
          existing_tags: ['biology', 'plants', 'energy', 'processes'],
          existing_notes:
            '6CO\u2082 + 6H\u2082O + light \u2192 C\u2086H\u2081\u2082O\u2086 + 6O\u2082',
        },
      ],
      requested_enhancements: {
        add_context: true,
        add_tags: true,
        fix_formatting: true,
      },
    },
    output: {
      enhanced_cards: [
        {
          id: 'batch-a',
          front:
            '<div class="fc-front"><div class="fc-content">What year did WW2 end?</div></div>',
          back:
            '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">1945</div></div><div class="fc-section fc-notes"><div class="fc-heading">Context</div><div class="fc-content">V-E Day (Europe): May 8. V-J Day (Japan): Sept 2 after atomic bombs.</div></div><div class="fc-section fc-meta"><span class="fc-tag">history</span><span class="fc-tag">ww2</span><span class="fc-tag">date</span></div></div>',
          suggested_tags: ['history', 'ww2', 'date'],
          context_notes:
            'V-E Day (Europe): May 8. V-J Day (Japan): Sept 2 after atomic bombs. Same year FDR died, UN founded.',
          skipped_enhancements: [],
          image_search_query: 'World War 2 victory celebration soldiers',
        },
        {
          id: 'batch-b',
          front:
            '<div class="fc-front"><div class="fc-content">Capital of France</div></div>',
          back:
            '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Paris</div></div><div class="fc-section fc-meta"><span class="fc-tag">geography::europe</span><span class="fc-tag">capital-city</span></div></div>',
          suggested_tags: ['geography::europe', 'capital-city'],
          context_notes:
            'Mnemonic: "Pair-is" \u2014 France is PAIRED with Paris. Also called "City of Light" (Ville Lumi\u00e8re).',
          skipped_enhancements: [],
          image_search_query: 'Paris France Eiffel Tower cityscape',
        },
        {
          id: 'batch-c',
          front:
            '<div class="fc-front"><div class="fc-content">Define: Photosynthesis</div></div>',
          back:
            '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Process by which plants convert light energy into chemical energy</div></div><div class="fc-section fc-meta"><span class="fc-tag">biology</span><span class="fc-tag">plants</span><span class="fc-tag">energy</span><span class="fc-tag">processes</span></div></div>',
          suggested_tags: [],
          context_notes: '',
          skipped_enhancements: [
            {
              type: 'add_context',
              reason: 'existing notes include the chemical equation',
            },
            {
              type: 'add_tags',
              reason: 'card already has 4 relevant tags',
            },
            {
              type: 'fix_formatting',
              reason: 'card already uses fc-* HTML structure',
            },
          ],
          image_search_query: 'plant leaf sunlight photosynthesis green',
        },
      ],
      failed_cards: [],
    },
    explanation:
      'Batch of 3 cards with mixed outcomes: batch-a plain-text upgraded to fc-* HTML with context and tags. batch-b had broken <b> tag (unclosed) replaced with full fc-* HTML structure. batch-c already in fc-* HTML with 4 tags and equation notes, so all enhancements skipped.',
  },
  {
    name: 'failure_case',
    input: {
      cards: [
        {
          id: 'card-fail',
          front: '',
          back: '   ',
          existing_tags: [],
          existing_notes: '',
        },
        {
          id: 'card-partial',
          front: 'What is 2+2?',
          back: '4',
          existing_tags: [],
          existing_notes: '',
        },
      ],
      requested_enhancements: {
        add_context: true,
        add_tags: true,
        fix_formatting: true,
      },
    },
    output: {
      enhanced_cards: [
        {
          id: 'card-partial',
          front:
            '<div class="fc-front"><div class="fc-content">What is 2+2?</div></div>',
          back:
            '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">4</div></div><div class="fc-section fc-meta"><span class="fc-tag">math</span><span class="fc-tag">arithmetic</span><span class="fc-tag">basics</span></div></div>',
          suggested_tags: ['math', 'arithmetic', 'basics'],
          context_notes: '',
          skipped_enhancements: [
            {
              type: 'add_context',
              reason:
                'basic arithmetic fact \u2014 context adds no recall value',
            },
          ],
          image_search_query: null,
        },
      ],
      failed_cards: [
        {
          id: 'card-fail',
          error: 'Card content is empty or whitespace-only',
        },
      ],
    },
    explanation:
      'card-fail has empty/whitespace content and cannot be enhanced \u2014 moved to failed_cards. card-partial is a trivial arithmetic fact upgraded to fc-* HTML; context skipped (no recall value for basic addition), but tags help organization.',
  },
  {
    name: 'selective_enhancement_request',
    input: {
      cards: [
        {
          id: 'card-selective',
          front: 'What is the speed of light?',
          back: '299,792,458 m/s',
          existing_tags: [],
          existing_notes: '',
        },
      ],
      requested_enhancements: {
        add_context: false,
        add_tags: true,
        fix_formatting: false,
      },
    },
    output: {
      enhanced_cards: [
        {
          id: 'card-selective',
          front: 'What is the speed of light?',
          back: '299,792,458 m/s',
          suggested_tags: ['science::physics', 'constant', 'relativity'],
          context_notes: '',
          skipped_enhancements: [],
          image_search_query: 'light beam prism rainbow spectrum',
        },
      ],
      failed_cards: [],
    },
    explanation:
      'User only requested add_tags. Front/back are NOT wrapped in fc-* HTML because fix_formatting was not requested. Context not generated because add_context was not requested. Neither appears in skipped_enhancements (only requested-but-skipped enhancements are listed).',
  },
];

// ---------------------------------------------------------------------------
// Prompt assembly helpers
// ---------------------------------------------------------------------------

/**
 * Builds the full system prompt with few-shot examples appended.
 */
export function buildEnhanceSystemPrompt(): string {
  const examplesSection = ENHANCE_FEW_SHOT_EXAMPLES.map(
    (ex) =>
      `### Example: ${ex.name}\n\n**Input:**\n\`\`\`json\n${JSON.stringify(ex.input, null, 2)}\n\`\`\`\n\n**Expected output:**\n\`\`\`json\n${JSON.stringify(ex.output, null, 2)}\n\`\`\`\n\n**Why:** ${ex.explanation}`,
  ).join('\n\n---\n\n');

  return `${ENHANCE_SYSTEM_PROMPT}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## EXAMPLES

The following examples demonstrate correct output for various input types. Study these carefully.

${examplesSection}`;
}

/**
 * Formats user content for the Claude user message.
 */
export function buildEnhanceUserMessage(
  cards: Array<{
    id: string;
    front: string;
    back: string;
    existing_tags: string[];
    existing_notes: string;
  }>,
  requestedEnhancements: {
    add_context: boolean;
    add_tags: boolean;
    fix_formatting: boolean;
  },
): string {
  const input = {
    cards,
    requested_enhancements: requestedEnhancements,
  };

  return `Enhance the following flashcards according to the requested enhancement types.

Input:
${JSON.stringify(input, null, 2)}

Generate enhanced cards following the system instructions. Output valid JSON only.`;
}
