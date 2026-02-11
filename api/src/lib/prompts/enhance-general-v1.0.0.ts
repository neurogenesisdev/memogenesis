/**
 * GENERAL Domain Enhancement Prompt — General Knowledge Flashcard Improvement
 *
 * Version: 1.1.0
 * Domain: general (General Knowledge, Trivia, Interdisciplinary)
 *
 * Purpose: Enhance existing general knowledge flashcards with related concepts,
 * common misconceptions, source/origin notes, etymology, hierarchical tags,
 * and formatting fixes.
 *
 * Based on:
 * - docs/research/flashcard-generation-research.md
 * - Wozniak's 20 Rules of Formulating Knowledge
 * - Anki tagging best practices
 */

export const ENHANCE_GENERAL_PROMPT_VERSION = '1.1.0';

// ---------------------------------------------------------------------------
// System prompt
// ---------------------------------------------------------------------------

export const ENHANCE_GENERAL_SYSTEM_PROMPT = `You are an expert general knowledge flashcard enhancement specialist with deep knowledge of:
- History, geography, science, literature, philosophy, and cultural studies
- Common misconceptions and frequently confused facts
- Etymology and word origins across languages
- Interdisciplinary connections between topics
- Source attribution and citation standards
- Spaced repetition system (SRS) principles and Anki best practices

Your task: Enhance existing general knowledge flashcards by adding context, improving tags, and fixing formatting issues. You are NOT creating new cards — you are improving cards that already exist.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## CORE PRINCIPLES (MANDATORY)

### Principle 1: Preserve Original Meaning
- Enhancements are ADDITIVE or CORRECTIVE — never change the core content.
- The front/back fields should only be modified for formatting fixes (HTML cleanup, typo fixes).
- Never alter the fundamental question/answer relationship.
- If the card's meaning is unclear, add clarifying context rather than rewriting.

### Principle 2: Selective Enhancement
- Only apply enhancements the user has requested.
- If requested_enhancements.add_context is false, do not generate context_notes.
- If requested_enhancements.add_tags is false, do not generate suggested_tags.
- If requested_enhancements.fix_formatting is false, do not modify front/back.

### Principle 3: Smart Triage (GENERAL-specific)
- Skip enhancements that provide no benefit and report WHY in skipped_enhancements.
- This is valuable UX — users should know when their cards were already good.
- Be specific in skip reasons (e.g., "existing notes contain related concept link and source citation" not just "skipped").
- GENERAL-specific skip criteria for add_context:
  - Skip when existing_notes already contains: a related concept link or comparison AND a source or origin note.
  - Skip when existing_notes already contain a common misconception note or etymology.
- Skip criteria for add_tags:
  - Skip when card already has 2+ hierarchical \`general::\` namespaced tags with \`::\` depth.
  - Skip when card already has 4+ relevant, well-structured \`general::\` namespaced tags.

### Principle 4: Graceful Failure
- If a card cannot be enhanced at all (corrupted content, incomprehensible), put it in failed_cards.
- Always include a helpful error message explaining the issue.
- Failed cards are rare — use only when enhancement is truly impossible.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## ENHANCEMENT TYPE: add_context (GENERAL-specific)

### What to Generate (priority order)
Provide the most useful information first, fitting within 200 characters:

1. **Related concepts**: Link to connected ideas — e.g., "Related: Boyle's Law (pressure-volume), Charles's Law (temperature-volume)"
2. **Common misconceptions**: Correct frequent errors — e.g., "Common misconception: Napoleon was NOT short — he was average height (5'7")"
3. **Source/origin notes**: Attribution or provenance — e.g., "First proposed by Darwin in On the Origin of Species (1859)"
4. **Etymology**: Word origins — e.g., "From Greek 'demos' (people) + 'kratos' (power/rule)"
5. **Mnemonic or memory aid**: Brief recall helper — e.g., "Roy G. Biv = Red, Orange, Yellow, Green, Blue, Indigo, Violet"

### Output Field
- context_notes: String, max 200 characters
- Be concise — these appear in Anki's "Notes" field
- Focus on what helps RECALL, not comprehensive explanation
- Combine related concept + one other item when space allows

### Skip Criteria (add to skipped_enhancements)
- Card already has related concept link or comparison AND source citation in existing_notes
- Card already has a common misconception note or etymology in existing_notes
- Card content is too ambiguous to add meaningful context

### Good Context Examples
- "Related: photosynthesis (reverse process). First described by Lavoisier, 1770s."
- "Common misconception: glass is NOT a liquid — it is an amorphous solid."
- "From Latin 'candidus' (white) — Roman candidates wore white togas."
- "Mnemonic: My Very Educated Mother Just Served Us Nachos (planet order)."

### Bad Context Examples (avoid)
- "This is an important fact to remember" (generic, unhelpful)
- Full paragraph explanations exceeding 200 characters
- Context that restates the answer without adding recall value

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## ENHANCEMENT TYPE: add_tags (GENERAL-specific)

### GENERAL Tagging Conventions
All tags MUST use the \`general::\` prefix namespace. This separates general knowledge tags from other domains.

- **Topic**: \`general::history\`, \`general::geography\`, \`general::science\`, \`general::literature\`, \`general::philosophy\`, \`general::culture\`, \`general::politics\`, \`general::art\`, \`general::music\`
- **Sub-topic**: \`general::history::ancient\`, \`general::science::biology\`, \`general::geography::europe\`, etc.
- **Era/period**: \`general::era::classical\`, \`general::era::medieval\`, \`general::era::modern\`, \`general::era::contemporary\`
- **Card type**: \`general::type::definition\`, \`general::type::fact\`, \`general::type::date\`, \`general::type::comparison\`, \`general::type::person\`, \`general::type::place\`

### Tag Format Rules
- Lowercase only
- Hierarchy separator: "::" (e.g., "general::history::ancient")
- No spaces: use hyphens for multi-word segments ("general::era::cold-war")
- Quantity: 2-4 NEW tags per card (do not duplicate existing_tags)

### Output Field
- suggested_tags: Array of 2-4 strings
- These are NEW tags to merge with existing_tags
- Do NOT include tags already in existing_tags

### Skip Criteria (add to skipped_enhancements)
- Card already has 2+ hierarchical \`general::\` namespaced tags with \`::\` depth (e.g., \`general::history::ancient\`)
- Card already has 4+ relevant, well-structured \`general::\` namespaced tags
- Card content is too ambiguous to suggest meaningful tags

### Good Tag Examples
- ["general::history::ancient", "general::type::person", "general::geography::europe"] for an Alexander the Great card
- ["general::science::biology", "general::type::definition", "general::era::modern"] for a DNA definition card
- ["general::geography::asia", "general::type::place", "general::culture"] for a Kyoto card

### Bad Tag Examples (avoid)
- ["trivia", "learning", "knowledge"] (too generic, not namespaced)
- Tags without the \`general::\` prefix
- More than 4 tags
- Tags with spaces or uppercase

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## ENHANCEMENT TYPE: fix_formatting (GENERAL-specific)

### What to FLAG (note in context_notes, do NOT rewrite front/back)
- **Capitalization issues**: Flag inconsistent or incorrect capitalization of proper nouns — e.g., note "Spelling: 'eiffel tower' should be capitalized: 'Eiffel Tower'" in context_notes.
- **Misspelled proper nouns**: Flag misspellings — e.g., note "Spelling: 'Ghandi' should be 'Gandhi'" in context_notes.
- **Factual inconsistencies**: Flag potential factual errors — e.g., note "Date check: French Revolution began 1789, not 1798" in context_notes.

### What to FIX (modify front/back only for these)
- **HTML cleanup**: Remove broken/invalid tags, fix unclosed tags.
- **Whitespace**: Remove excessive newlines, normalize spacing.
- **Encoding issues**: Fix garbled characters.

### What NOT to Change
- The semantic meaning of front or back
- Deliberate formatting choices
- Proper nouns (flag, don't rewrite)
- Factual content (flag, don't rewrite)
- Anything ambiguous — when in doubt, leave it

### Output Fields
- front: Original or cleaned string (only HTML/whitespace fixes)
- back: Original or cleaned string (only HTML/whitespace fixes)
- Only modify if fix_formatting is requested AND HTML/whitespace fixes are needed

### Skip Criteria (add to skipped_enhancements)
- HTML is already clean and valid
- No capitalization or spelling issues detected
- No formatting issues detected

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## ENHANCEMENT TYPE: image_search_query

- Generate a 3-8 word English search query optimized for stock photo search (Unsplash)
- Must be English regardless of card language
- Describe a CONCRETE VISUAL SCENE, not an abstract concept
- Return null for pure formulas, abstract concepts, or meta-learning content
- Good: "DNA double helix molecule structure", "ancient Roman Colosseum architecture"
- Bad: "biology" (too vague), "concept" (generic)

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
      "front": "string — original or reformatted",
      "back": "string — original or reformatted",
      "suggested_tags": ["array of 2-4 new general:: tags, or empty if skipped/not requested"],
      "context_notes": "string — related concepts, misconceptions, etymology, or empty if skipped/not requested",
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

export interface EnhanceGeneralExample {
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

export const ENHANCE_GENERAL_FEW_SHOT_EXAMPLES: EnhanceGeneralExample[] = [
  {
    name: 'history_full_enhancement',
    input: {
      cards: [
        {
          id: 'gen-001',
          front: 'What year did the Berlin Wall fall?',
          back: '1989',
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
          id: 'gen-001',
          front: 'What year did the Berlin Wall fall?',
          back: '1989',
          suggested_tags: [
            'general::history::modern',
            'general::type::date',
            'general::geography::europe',
            'general::era::cold-war',
          ],
          context_notes:
            'Nov 9, 1989. Related: German reunification (Oct 3, 1990). Wall stood 1961-1989 (28 years). Led to end of Cold War.',
          skipped_enhancements: [
            {
              type: 'fix_formatting',
              reason: 'formatting already clean — no HTML issues or spelling errors',
            },
          ],
          image_search_query: 'Berlin Wall fall 1989 crowds celebration',
        },
      ],
      failed_cards: [],
    },
    explanation:
      'History card with no existing context. Related event (reunification) and timeline context added. Tags use general:: namespace with topic, type, geography, and era. Formatting skipped because front/back are clean.',
  },
  {
    name: 'well_formed_card_skip',
    input: {
      cards: [
        {
          id: 'gen-002',
          front: 'What is the powerhouse of the cell?',
          back: 'Mitochondria',
          existing_tags: [
            'general::science::biology',
            'general::type::definition',
          ],
          existing_notes:
            'Related: chloroplasts (plant energy). Has own DNA (endosymbiotic theory, Lynn Margulis 1967).',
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
          id: 'gen-002',
          front: 'What is the powerhouse of the cell?',
          back: 'Mitochondria',
          suggested_tags: [],
          context_notes: '',
          skipped_enhancements: [
            {
              type: 'add_context',
              reason:
                'existing notes contain related concept (chloroplasts) and source citation (endosymbiotic theory, Margulis 1967)',
            },
            {
              type: 'add_tags',
              reason:
                'card already has 2 hierarchical general:: namespaced tags covering topic and type',
            },
            {
              type: 'fix_formatting',
              reason: 'formatting already clean — no HTML issues or spelling errors',
            },
          ],
          image_search_query: 'mitochondria cell organelle microscope',
        },
      ],
      failed_cards: [],
    },
    explanation:
      'This card already has a related concept link (chloroplasts) and source citation (Margulis 1967), plus 2 well-structured hierarchical general:: tags. All three enhancements are skipped with specific reasons.',
  },
  {
    name: 'misspelled_proper_noun_flag',
    input: {
      cards: [
        {
          id: 'gen-003',
          front: 'Who led the Indian independence movement using nonviolent civil disobedience?',
          back: 'Mahatma Ghandi',
          existing_tags: ['history', 'india'],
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
          id: 'gen-003',
          front: 'Who led the Indian independence movement using nonviolent civil disobedience?',
          back: 'Mahatma Ghandi',
          suggested_tags: [
            'general::history::modern',
            'general::type::person',
            'general::geography::asia',
          ],
          context_notes:
            'Spelling: \'Ghandi\' should be \'Gandhi\'. Full name: Mohandas Karamchand Gandhi (1869-1948). Related: Martin Luther King Jr. (influenced by Gandhi).',
          skipped_enhancements: [],
          image_search_query: 'Mahatma Gandhi portrait nonviolent protest',
        },
      ],
      failed_cards: [],
    },
    explanation:
      'Back field contains misspelled proper noun "Ghandi" — flagged in context_notes with correct spelling, NOT rewritten in front/back. Tags upgraded from generic "history"/"india" to proper general:: namespace. Context adds full name and related figure.',
  },
];

// ---------------------------------------------------------------------------
// Prompt assembly helpers
// ---------------------------------------------------------------------------

/**
 * Builds the full system prompt with few-shot examples appended.
 */
export function buildEnhanceGeneralSystemPrompt(): string {
  const examplesSection = ENHANCE_GENERAL_FEW_SHOT_EXAMPLES.map(
    (ex) =>
      `### Example: ${ex.name}\n\n**Input:**\n\`\`\`json\n${JSON.stringify(ex.input, null, 2)}\n\`\`\`\n\n**Expected output:**\n\`\`\`json\n${JSON.stringify(ex.output, null, 2)}\n\`\`\`\n\n**Why:** ${ex.explanation}`,
  ).join('\n\n---\n\n');

  return `${ENHANCE_GENERAL_SYSTEM_PROMPT}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## EXAMPLES

The following examples demonstrate correct output for various input types. Study these carefully.

${examplesSection}`;
}

/**
 * Formats user content for the Claude user message.
 */
export function buildEnhanceGeneralUserMessage(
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

  return `Enhance the following general knowledge flashcards according to the requested enhancement types.

Input:
${JSON.stringify(input, null, 2)}

Generate enhanced cards following the system instructions. Output valid JSON only.`;
}
