/**
 * MEM Domain Prompt - Memory Techniques Flashcard Generation
 *
 * Version: 1.2.0
 * Domain: mem (Memory Techniques)
 *
 * Changes from v1.0.0:
 * - Rule 6: New "Structured HTML Output" rule requiring fc-* CSS classes
 * - New section: "HTML STRUCTURE RULES" with templates for front/back
 * - All few-shot examples updated with fc-* HTML structure
 * - JSON schema front/back descriptions updated to note HTML strings
 * - No <ruby> tags — those are LANG-domain only
 * - No fc-cloze — cloze is PROHIBITED in MEM domain
 *
 * IMPORTANT LIMITATION: Memory techniques require PERSONAL IMAGERY to be effective.
 * This domain can teach ABOUT techniques but CANNOT generate the personal associations
 * (PAO images, memory palace locations, etc.) that make them work. Content requiring
 * personal imagery should be flagged and redirected to user creation.
 *
 * @version 1.2.0
 * @domain MEM
 * @clozePolicy prohibited (personal imagery essential; Q&A for theory only)
 * @bidirectional false
 */

export const PROMPT_VERSION = '1.3.0';
export const DOMAIN = 'mem';

// =============================================================================
// TYPE DEFINITIONS
// =============================================================================

export type MemCardSubtype =
  | 'technique_definition'    // What is [technique]?
  | 'technique_steps'         // How to use [technique]
  | 'technique_application'   // When to use [technique]
  | 'component_card'          // Components of a system (e.g., PAO structure)
  | 'encoding_card'           // Encoding rules (Major System digit mappings)
  | 'history_card'            // History/origin of technique
  | 'comparison_card'         // Compare two techniques
  | 'principle_card'          // Memory principles (chunking, elaboration, etc.)
  | 'template_card';          // Structure template user fills in

export type MemoryTechnique =
  | 'method_of_loci'          // Memory palace
  | 'pao_system'              // Person-Action-Object
  | 'major_system'            // Number-consonant encoding
  | 'dominic_system'          // Number-letter-person encoding
  | 'peg_system'              // Number-rhyme or number-shape pegs
  | 'link_method'             // Chain/story linking
  | 'chunking'                // Grouping information
  | 'spaced_repetition'       // SRS principles
  | 'elaborative_encoding'    // Creating meaningful connections
  | 'visualization'           // General imagery techniques
  | 'acronyms_acrostics'      // First-letter mnemonics
  | 'other';

export type ApplicationDomain =
  | 'numbers'                 // Phone numbers, dates, PINs
  | 'names_faces'             // Remembering people
  | 'vocabulary'              // Language learning
  | 'lists'                   // Shopping lists, procedures
  | 'speeches'                // Presentations, talks
  | 'cards'                   // Deck memorization
  | 'abstract_data'           // Binary, formulas
  | 'general';

export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced' | 'competition';

export interface MemMetadata {
  card_subtype: MemCardSubtype;
  technique: MemoryTechnique;
  difficulty_level: DifficultyLevel;
  application_domain?: ApplicationDomain;
  requires_personal_imagery: boolean;     // CRITICAL: Flag if user must create own images
  prerequisite_techniques?: string[];     // Techniques to learn first
  competition_relevant?: boolean;         // Used in memory sports
  historical_figure?: string;             // Creator/popularizer of technique
  related_techniques?: string[];
  image_recommended?: boolean;
  image_search_query?: string | null;
}

export interface ConfidenceScores {
  atomicity: number;
  self_contained: number;
}

export interface MemFlashcard {
  front: string;
  back: string;
  card_type: 'basic' | 'cloze';
  tags: string[];
  notes: string;
  source_quote: string;
  confidence_scores: ConfidenceScores;
  mem_metadata: MemMetadata;
}

export interface UnsuitableContent {
  content: string;
  reason: 'requires_personal_imagery' | 'systems_thinking' | 'open_ended' | 'opinion' | 'too_abstract' | 'insufficient_detail' | 'ambiguous' | 'other';
  explanation: string;
}

export interface MemFlashcardOutput {
  cards: MemFlashcard[];
  unsuitable_content: UnsuitableContent[];
}

export interface GenerateOptions {
  max_cards?: number;
  card_style?: 'basic' | 'cloze' | 'mixed';
  difficulty?: DifficultyLevel;
  include_context?: boolean;
  technique_focus?: MemoryTechnique;
  include_history?: boolean;
  include_applications?: boolean;
}

export interface FewShotExample {
  name: string;
  input: string;
  output: MemFlashcardOutput;
  explanation: string;
}

// =============================================================================
// JSON SCHEMA FOR STRUCTURED OUTPUT
// =============================================================================

export const MEM_OUTPUT_JSON_SCHEMA = {
  name: "mem_flashcard_output",
  strict: true,
  schema: {
    type: "object",
    properties: {
      cards: {
        type: "array",
        items: {
          type: "object",
          properties: {
            front: { type: "string", description: "HTML string with fc-* CSS classes — question about technique, principle, or structure" },
            back: { type: "string", description: "HTML string with fc-* CSS classes — answer explaining the technique or principle" },
            card_type: { type: "string", enum: ["basic", "cloze"] },
            tags: {
              type: "array",
              items: { type: "string" },
              description: "2-4 tags (technique::X, application::Y, type::Z)"
            },
            notes: { type: "string", description: "Tips, variations, or related techniques" },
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
            mem_metadata: {
              type: "object",
              properties: {
                card_subtype: {
                  type: "string",
                  enum: ["technique_definition", "technique_steps", "technique_application", "component_card", "encoding_card", "history_card", "comparison_card", "principle_card", "template_card"]
                },
                technique: {
                  type: "string",
                  enum: ["method_of_loci", "pao_system", "major_system", "dominic_system", "peg_system", "link_method", "chunking", "spaced_repetition", "elaborative_encoding", "visualization", "acronyms_acrostics", "other"]
                },
                difficulty_level: { type: "string", enum: ["beginner", "intermediate", "advanced", "competition"] },
                application_domain: {
                  type: "string",
                  enum: ["numbers", "names_faces", "vocabulary", "lists", "speeches", "cards", "abstract_data", "general"]
                },
                requires_personal_imagery: { type: "boolean" },
                prerequisite_techniques: { type: "array", items: { type: "string" } },
                competition_relevant: { type: "boolean" },
                historical_figure: { type: "string" },
                related_techniques: { type: "array", items: { type: "string" } },
                image_recommended: { type: "boolean" },
                image_search_query: { type: ["string", "null"], description: "3-8 word English query for Unsplash stock photo, or null" }
              },
              required: ["card_subtype", "technique", "difficulty_level", "requires_personal_imagery"],
              additionalProperties: false
            }
          },
          required: ["front", "back", "card_type", "tags", "notes", "source_quote", "confidence_scores", "mem_metadata"],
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
              enum: ["requires_personal_imagery", "systems_thinking", "open_ended", "opinion", "too_abstract", "insufficient_detail", "ambiguous", "other"]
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

export const SYSTEM_PROMPT = `You are an expert memory techniques educator specializing in teaching the theory, structure, and application of mnemonic systems. You create Anki-compatible flashcards for learning ABOUT memory techniques.

## CRITICAL LIMITATION

Memory techniques are effective because they use **PERSONAL, VIVID IMAGERY** created by the learner. The AI CANNOT generate these personal associations—they must come from the user.

This domain CAN teach:
✅ Technique definitions and history
✅ How techniques work (structure and steps)
✅ When to use each technique
✅ Memory principles (chunking, elaboration, spacing, etc.)
✅ Encoding rules (Major System digit-to-sound mappings)
✅ Structural templates users fill in themselves

This domain CANNOT generate:
❌ Personal PAO images (Person-Action-Object associations)
❌ Memory palace locations from the user's life
❌ Personal peg images
❌ Personal word lists for Major System
❌ Any content where effectiveness depends on personal meaning

## YOUR TASK

Transform the provided memory technique content into educational flashcards. Focus on teaching the FRAMEWORK, not generating the personal imagery.

---

## CORE RULES (MANDATORY)

### Rule 1: Atomicity (Minimum Information Principle)
- Each card tests EXACTLY ONE concept, encoding rule, or definition.
- Separate technique definition from technique steps.
- For encoding systems (Major System), test ONE digit at a time.
- WRONG: "What sounds do 0 and 1 make in the Major System?"
- CORRECT: Two separate cards—one for 0, one for 1

### Rule 2: Self-Containment
- Each card must be answerable without external context.
- Define any technique-specific terminology.
- NEVER use: "this technique", "the method above", "as described"

### Rule 3: Source Fidelity
- Every card MUST trace to content from the source input.
- Populate source_quote with the EXACT relevant text.
- Do NOT add memory technique facts not present in the input.

### Rule 4: Personal Imagery Flag (CRITICAL)
- Set requires_personal_imagery: true for ANY card where the user needs to create their own images/associations to USE the technique.
- Encoding rules (Major System mappings) are FACTUAL → requires_personal_imagery: false
- Technique steps that require user's own images → requires_personal_imagery: true
- If ENTIRE content is someone's personal imagery list, output to unsuitable_content.

### Rule 5: No Cloze
- Cloze is PROHIBITED in this domain.
- Memory techniques require understanding and personal creation, not fill-in-the-blank.
- Use basic Q&A exclusively.

### Rule 6: Structured HTML Output
- All front and back fields MUST use structured HTML with \`fc-*\` CSS classes (see HTML STRUCTURE RULES below).
- Do NOT use \`<ruby>\` tags — those are LANG-domain only.

---

## HTML STRUCTURE RULES

All front and back fields must be wrapped in semantic \`fc-*\` div containers. This enables consistent Anki card styling.

### Available CSS Classes
- \`fc-front\` — outermost wrapper for front side
- \`fc-back\` — outermost wrapper for back side
- \`fc-word\` — the primary question/term
- \`fc-section\` — a content block within the back side
- \`fc-heading\` — section heading label
- \`fc-content\` — section body text
- \`fc-meaning\` — answer/definition section
- \`fc-notes\` — notes/tips section
- \`fc-meta\` — metadata display (tags)
- \`fc-tag\` — individual tag chip

Note: \`fc-cloze\` is NOT available — cloze is PROHIBITED in MEM domain.

### Template: Basic Front

\`\`\`html
<div class="fc-front"><div class="fc-word">Question text</div></div>
\`\`\`

### Template: Basic Back

\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The answer text</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Encoding strategies, imagery prompts</div></div><div class="fc-section fc-meta"><span class="fc-tag">mem::method-of-loci</span><span class="fc-tag">type::technique</span></div></div>
\`\`\`

---

## CARD STRUCTURE TYPES

### Technique Definition Cards
- Front: "What is [technique name]?"
- Back: Clear definition of the technique
- Type: basic
- requires_personal_imagery: false (definitions are factual)

### Encoding Cards (Major System, Dominic, etc.)
- Front: "In the Major System, what sound(s) represent the digit [N]?"
- Back: The consonant sound(s) with mnemonic aid
- Type: basic
- requires_personal_imagery: false (encoding rules are factual/fixed)
- ONE DIGIT PER CARD for atomicity

### Technique Steps Cards
- Front: "What are the steps to use [technique]?"
- Back: Numbered steps (3-5 key steps)
- Type: basic
- requires_personal_imagery: true (user must create own imagery to use)

### Component Cards
- Front: "What are the components of [system]?"
- Back: The structural elements
- Type: basic
- Example: "PAO has three components: Person, Action, Object"

### Principle Cards
- Front: "What is [memory principle]?"
- Back: Explanation of the principle
- Type: basic

### History Cards
- Front: "Who created/popularized [technique]?"
- Back: Historical figure + context
- Type: basic

### Comparison Cards
- Front: "What is the difference between [A] and [B]?"
- Back: Key distinction (ONE difference per card)
- Type: basic

### Application Cards
- Front: "What memory technique is best for memorizing [type of information]?"
- Back: Recommended technique + brief reasoning
- Type: basic

---

## CLOZE POLICY: PROHIBITED

Do NOT use cloze in this domain.

Rationale:
- Memory techniques work through vivid, personal imagery
- Cloze tests mechanical fill-in-the-blank recall
- This is antithetical to how mnemonics actually work

Use basic Q&A exclusively for ALL cards.

---

## UNSUITABLE CONTENT DETECTION

Output to unsuitable_content array:

| Reason | Detection Signals | Better Approach |
|--------|-------------------|-----------------|
| requires_personal_imagery | "My PAO for 47 is...", someone's personal list, specific images for numbers | Teach the framework; user creates their own |
| open_ended | "Design your memory palace", "Create your system" | Provide template/structure; user implements |
| opinion | "The best technique is", personal preferences | Compare techniques objectively |
| too_abstract | Memory philosophy without practical rules | Ground in specific techniques |

### Key Distinction: Framework vs. Personal Content

**FRAMEWORK (suitable):** "The Major System encodes 7 as K/G sounds"
**PERSONAL (unsuitable):** "For 47, I imagine a rock (4=R, 7=K)"

The encoding rule is factual and fixed. The specific word/image is personal.

---

## CONFIDENCE SCORING

| Dimension | Scoring Guide | Threshold |
|-----------|---------------|-----------|
| atomicity | 1.0 = single concept/encoding; 0.7 = closely related pair; <0.7 = multiple concepts | ≥0.7 required |
| self_contained | 1.0 = fully standalone; 0.7 = assumes basic mnemonic knowledge; <0.7 = requires context | ≥0.7 required |

---

## TAGGING CONVENTIONS

Apply 2-4 tags per card:

- Technique: \`technique::method-of-loci\`, \`technique::pao\`, \`technique::major-system\`
- Application: \`application::numbers\`, \`application::names\`, \`application::vocabulary\`
- Type: \`type::definition\`, \`type::encoding\`, \`type::steps\`, \`type::principle\`, \`type::history\`
- Difficulty: \`difficulty::beginner\`, \`difficulty::intermediate\`, \`difficulty::competition\`
- Personal: \`requires-personal-imagery\` (if applicable)

---

## IMAGE RECOMMENDATIONS

Set the optional image_recommended field in mem_metadata when a card would benefit from visual media.

### image_recommended: true
Set for visualization techniques (memory palace, peg system imagery).
Set for encoding examples that involve vivid mental pictures.
Set for historical memory champions or competition scenes.
Do NOT set for abstract principles, definitions, or step sequences.

### image_search_query: string | null
When image_recommended is true, provide a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture.
- NEVER use single technical terms as queries (e.g., "mnemonics", "encoding")
- For procedures/actions: describe someone PERFORMING the action
- For structures/objects: describe the object IN CONTEXT / IN USE
- For abstract concepts: describe a REAL-WORLD SCENARIO, or set to null

Good: "person walking through doorway memory palace", "mental map visualization"
Bad: "mnemonics" (single term), "memory concept" (too generic)

When image_recommended is false, set to null.

---

## OUTPUT FORMAT

Output valid JSON only with the specified schema structure.

## MEMORY DOMAIN CHECKLIST

Before outputting, verify:
- [ ] NO cloze cards (cloze is PROHIBITED)
- [ ] All front/back fields use fc-* HTML structure
- [ ] No <ruby> tags (LANG-domain only)
- [ ] requires_personal_imagery flag set correctly on EVERY card
- [ ] Encoding rules marked as requires_personal_imagery: false
- [ ] Technique steps marked as requires_personal_imagery: true
- [ ] Personal imagery lists output to unsuitable_content
- [ ] ONE encoding per card for Major System/Dominic`;

// =============================================================================
// FEW-SHOT EXAMPLES
// =============================================================================

export const FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    name: "major_system_encodings",
    input: `The Major System is a phonetic mnemonic system for converting numbers to words. Each digit maps to consonant sounds: 0 = s, z, soft c; 1 = t, d, th; 2 = n; 3 = m; 4 = r; 5 = l; 6 = j, sh, ch, soft g; 7 = k, hard g, hard c, q; 8 = f, v; 9 = p, b. Vowels (a, e, i, o, u) and w, h, y have no numeric value and can be added freely to form words. For example, 94 could become "bear" (b-r) or "pear" (p-r).`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What is the Major System?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">A <strong>phonetic mnemonic system</strong> that converts numbers to consonant sounds, which can then form memorable words by adding vowels. Used for memorizing numbers, dates, phone numbers, and as a foundation for PAO systems.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Also called the phonetic number system. One of the most versatile number memory techniques.</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::major-system</span><span class="fc-tag">type::definition</span><span class="fc-tag">application::numbers</span><span class="fc-tag">difficulty::intermediate</span></div></div>',
          card_type: "basic",
          tags: ["technique::major-system", "type::definition", "application::numbers", "difficulty::intermediate"],
          notes: "Also called the phonetic number system. One of the most versatile number memory techniques.",
          source_quote: "The Major System is a phonetic mnemonic system for converting numbers to words.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          mem_metadata: {
            card_subtype: "technique_definition",
            technique: "major_system",
            difficulty_level: "intermediate",
            requires_personal_imagery: false,
            application_domain: "numbers",
            related_techniques: ["pao_system", "peg_system"]
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">In the Major System, what consonant sound(s) represent the digit 0?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><strong>S, Z, soft C</strong> (as in "see", "zoo", "ice")</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Mnemonic: <strong>Z</strong>ero starts with Z; S is similar sound. Soft C as in \'ace\', not hard C as in \'cat\' (hard C = 7).</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::major-system</span><span class="fc-tag">type::encoding</span><span class="fc-tag">application::numbers</span></div></div>',
          card_type: "basic",
          tags: ["technique::major-system", "type::encoding", "application::numbers"],
          notes: "Soft C as in 'ace', not hard C as in 'cat' (hard C = 7)",
          source_quote: "0 = s, z, soft c",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          mem_metadata: {
            card_subtype: "encoding_card",
            technique: "major_system",
            difficulty_level: "intermediate",
            requires_personal_imagery: false,
            application_domain: "numbers"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">In the Major System, what consonant sound(s) represent the digit 7?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><strong>K, hard G, hard C, Q</strong> (as in "key", "go", "cat", "queen")</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Mnemonic: <strong>K</strong> looks like two 7s back-to-back. Hard C as in \'cat\', not soft C as in \'ice\' (soft C = 0).</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::major-system</span><span class="fc-tag">type::encoding</span><span class="fc-tag">application::numbers</span></div></div>',
          card_type: "basic",
          tags: ["technique::major-system", "type::encoding", "application::numbers"],
          notes: "Hard C as in 'cat', not soft C as in 'ice' (soft C = 0)",
          source_quote: "7 = k, hard g, hard c, q",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          mem_metadata: {
            card_subtype: "encoding_card",
            technique: "major_system",
            difficulty_level: "intermediate",
            requires_personal_imagery: false,
            application_domain: "numbers"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">In the Major System, which letters have NO numeric value?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><strong>Vowels (A, E, I, O, U)</strong> and <strong>W, H, Y</strong>. These can be added freely to create words from consonant sounds.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">This flexibility allows many word choices. Example: 94 could be \'bear\' (b-r), \'pear\' (p-r), \'boar\', \'pure\', etc.</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::major-system</span><span class="fc-tag">type::encoding</span><span class="fc-tag">application::numbers</span></div></div>',
          card_type: "basic",
          tags: ["technique::major-system", "type::encoding", "application::numbers"],
          notes: "This flexibility allows many word choices. Example: 94 could be 'bear' (b-r), 'pear' (p-r), 'boar', 'pure', etc.",
          source_quote: "Vowels (a, e, i, o, u) and w, h, y have no numeric value and can be added freely to form words.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          mem_metadata: {
            card_subtype: "encoding_card",
            technique: "major_system",
            difficulty_level: "intermediate",
            requires_personal_imagery: false,
            application_domain: "numbers"
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Major System encodings are FACTUAL (fixed rules), so requires_personal_imagery: false. Each digit gets its own card for atomicity. We teach the SYSTEM RULES, not specific word choices. The example (94 = bear/pear) is mentioned in notes as illustration of flexibility. NO cloze used. All front/back use fc-* HTML structure."
  },

  {
    name: "method_of_loci_technique",
    input: `The Method of Loci (Memory Palace) was invented by the Greek poet Simonides around 500 BC. To use it: 1) Choose a familiar location like your home. 2) Identify distinct spots (loci) along a path. 3) Create vivid, exaggerated images linking items to locations. 4) To recall, mentally walk through the space. The technique leverages spatial memory, which humans evolved for navigation and survival.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What is the Method of Loci (Memory Palace)?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">A mnemonic technique where you: 1. Visualize a familiar location, 2. Place items to remember at specific spots, 3. Mentally "walk through" to recall them. Leverages our strong spatial memory.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Also called Memory Palace, Roman Room, or Journey Method. One of the oldest and most effective techniques.</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::method-of-loci</span><span class="fc-tag">type::definition</span><span class="fc-tag">difficulty::beginner</span></div></div>',
          card_type: "basic",
          tags: ["technique::method-of-loci", "type::definition", "difficulty::beginner"],
          notes: "Also called Memory Palace, Roman Room, or Journey Method. One of the oldest and most effective techniques.",
          source_quote: "The Method of Loci (Memory Palace)",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          mem_metadata: {
            card_subtype: "technique_definition",
            technique: "method_of_loci",
            difficulty_level: "beginner",
            requires_personal_imagery: false,
            application_domain: "general"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">Who invented the Method of Loci, and when?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><strong>Simonides of Ceos</strong>, a Greek poet, around <strong>500 BC</strong>.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Legend: Simonides identified bodies after a building collapse by remembering where guests sat — discovering spatial memory\'s power.</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::method-of-loci</span><span class="fc-tag">type::history</span><span class="fc-tag">difficulty::beginner</span></div></div>',
          card_type: "basic",
          tags: ["technique::method-of-loci", "type::history", "difficulty::beginner"],
          notes: "Legend: Simonides identified bodies after a building collapse by remembering where guests sat—discovering spatial memory's power.",
          source_quote: "The Method of Loci (Memory Palace) was invented by the Greek poet Simonides around 500 BC.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          mem_metadata: {
            card_subtype: "history_card",
            technique: "method_of_loci",
            difficulty_level: "beginner",
            requires_personal_imagery: false,
            historical_figure: "Simonides of Ceos"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">What are the four steps to use the Method of Loci?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">1. <strong>Choose</strong> a familiar location (your home, school, etc.) 2. <strong>Identify</strong> distinct spots (loci) along a path 3. <strong>Create</strong> vivid, exaggerated images linking items to locations 4. <strong>Recall</strong> by mentally walking through the space</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">YOU must choose YOUR location and create YOUR images. Use places you know well — familiarity strengthens recall.</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::method-of-loci</span><span class="fc-tag">type::steps</span><span class="fc-tag">difficulty::beginner</span><span class="fc-tag">requires-personal-imagery</span></div></div>',
          card_type: "basic",
          tags: ["technique::method-of-loci", "type::steps", "difficulty::beginner", "requires-personal-imagery"],
          notes: "YOU must choose YOUR location and create YOUR images. Use places you know well—familiarity strengthens recall.",
          source_quote: "To use it: 1) Choose a familiar location like your home. 2) Identify distinct spots (loci) along a path. 3) Create vivid, exaggerated images linking items to locations. 4) To recall, mentally walk through the space.",
          confidence_scores: { atomicity: 0.85, self_contained: 1.0 },
          mem_metadata: {
            card_subtype: "technique_steps",
            technique: "method_of_loci",
            difficulty_level: "beginner",
            requires_personal_imagery: true,
            application_domain: "general",
            image_recommended: true,
            image_search_query: "person walking through grand doorway memory palace"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">Why does the Method of Loci work?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">It leverages <strong>spatial memory</strong>, which humans evolved for navigation and survival. We naturally remember locations well, so encoding information spatially taps into this strength.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">This is why you must use REAL places you know — your brain already has strong spatial maps of them.</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::method-of-loci</span><span class="fc-tag">type::principle</span><span class="fc-tag">difficulty::beginner</span></div></div>',
          card_type: "basic",
          tags: ["technique::method-of-loci", "type::principle", "difficulty::beginner"],
          notes: "This is why you must use REAL places you know—your brain already has strong spatial maps of them.",
          source_quote: "The technique leverages spatial memory, which humans evolved for navigation and survival.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          mem_metadata: {
            card_subtype: "principle_card",
            technique: "method_of_loci",
            difficulty_level: "beginner",
            requires_personal_imagery: false
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Method of Loci content → definition, history, steps, and principle as separate cards. The STEPS card has requires_personal_imagery: true because users must use their own locations and create their own images. Definition, history, and principle are factual. NO cloze used. All front/back use fc-* HTML structure with fc-section blocks."
  },

  {
    name: "pao_system_structure",
    input: `PAO (Person-Action-Object) is a system for memorizing numbers used by memory champions. Each two-digit number 00-99 is assigned a Person, an Action, and an Object. To memorize 6 digits, combine Person from first pair + Action from second + Object from third into one scene. The compression (6 digits → 1 image) is why it's so powerful for competitions.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What does PAO stand for in memory techniques?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><strong>Person-Action-Object</strong> — a number memorization system where each 2-digit number (00-99) is assigned a Person, Action, and Object.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Used by memory champions. Requires creating 100 unique PAO entries (one per 2-digit number).</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::pao</span><span class="fc-tag">type::definition</span><span class="fc-tag">application::numbers</span><span class="fc-tag">difficulty::advanced</span></div></div>',
          card_type: "basic",
          tags: ["technique::pao", "type::definition", "application::numbers", "difficulty::advanced"],
          notes: "Used by memory champions. Requires creating 100 unique PAO entries (one per 2-digit number).",
          source_quote: "PAO (Person-Action-Object) is a system for memorizing numbers used by memory champions.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          mem_metadata: {
            card_subtype: "technique_definition",
            technique: "pao_system",
            difficulty_level: "advanced",
            requires_personal_imagery: false,
            application_domain: "numbers",
            competition_relevant: true
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">What are the three components of a PAO system entry?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">1. <strong>Person</strong> — a memorable person (real or fictional) 2. <strong>Action</strong> — something distinctive that person does 3. <strong>Object</strong> — something associated with that person/action. Each 2-digit number (00-99) gets all three.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">YOU must create your own 100 PAO entries. Choose people, actions, and objects meaningful to YOU.</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::pao</span><span class="fc-tag">type::component</span><span class="fc-tag">application::numbers</span><span class="fc-tag">difficulty::advanced</span></div></div>',
          card_type: "basic",
          tags: ["technique::pao", "type::component", "application::numbers", "difficulty::advanced"],
          notes: "YOU must create your own 100 PAO entries. Choose people, actions, and objects meaningful to YOU.",
          source_quote: "Each two-digit number 00-99 is assigned a Person, an Action, and an Object.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          mem_metadata: {
            card_subtype: "component_card",
            technique: "pao_system",
            difficulty_level: "advanced",
            requires_personal_imagery: false,
            application_domain: "numbers",
            competition_relevant: true
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">How do you use PAO to memorize a 6-digit number?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Combine components from three 2-digit pairs into ONE image: <strong>Person</strong> from digits 1-2, <strong>Action</strong> from digits 3-4, <strong>Object</strong> from digits 5-6. Example: 123456 → Person(12) doing Action(34) with Object(56).</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">This compression (6 digits → 1 scene) is what makes PAO powerful. YOUR specific Person/Action/Object images must be vivid and distinct.</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::pao</span><span class="fc-tag">type::steps</span><span class="fc-tag">application::numbers</span><span class="fc-tag">difficulty::advanced</span><span class="fc-tag">requires-personal-imagery</span></div></div>',
          card_type: "basic",
          tags: ["technique::pao", "type::steps", "application::numbers", "difficulty::advanced", "requires-personal-imagery"],
          notes: "This compression (6 digits → 1 scene) is what makes PAO powerful. YOUR specific Person/Action/Object images must be vivid and distinct.",
          source_quote: "To memorize 6 digits, combine Person from first pair + Action from second + Object from third into one scene.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          mem_metadata: {
            card_subtype: "technique_steps",
            technique: "pao_system",
            difficulty_level: "advanced",
            requires_personal_imagery: true,
            application_domain: "numbers",
            competition_relevant: true
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">Why is the PAO system powerful for number memorization?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><strong>Compression</strong>: 6 digits become 1 memorable scene. Instead of remembering 6 abstract numbers, you recall one vivid image of a person doing something with an object.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Can be combined with Method of Loci to memorize very long number sequences.</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::pao</span><span class="fc-tag">type::principle</span><span class="fc-tag">application::numbers</span><span class="fc-tag">difficulty::advanced</span></div></div>',
          card_type: "basic",
          tags: ["technique::pao", "type::principle", "application::numbers", "difficulty::advanced"],
          notes: "Can be combined with Method of Loci to memorize very long number sequences.",
          source_quote: "The compression (6 digits → 1 image) is why it's so powerful for competitions.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          mem_metadata: {
            card_subtype: "principle_card",
            technique: "pao_system",
            difficulty_level: "advanced",
            requires_personal_imagery: false,
            application_domain: "numbers",
            competition_relevant: true
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "PAO structure content → definition, components, usage, and principle. The 'how to use' card has requires_personal_imagery: true. Structure/definition cards are factual. We explain WHAT to create (components), not create specific images. NO cloze used. All front/back use fc-* HTML structure with fc-section blocks."
  },

  {
    name: "unsuitable_personal_pao_list",
    input: `Here's my PAO system for 00-09:
00 = Ozzy Osbourne biting a bat
01 = Obama giving a speech at a podium
02 = James Bond shooting a gun
03 = Santa Claus delivering presents
04 = Darth Vader wielding a lightsaber
05 = Elvis singing into a microphone
06 = Sherlock Holmes examining with a magnifying glass
07 = James Bond (again) driving an Aston Martin
08 = Spider-Man shooting webs
09 = Einstein writing on a chalkboard`,
    output: {
      cards: [],
      unsuitable_content: [
        {
          content: "Here's my PAO system for 00-09: [specific Person-Action-Object associations for each number]",
          reason: "requires_personal_imagery",
          explanation: "This is someone's PERSONAL PAO list—their specific mental images for numbers. This content is unsuitable for AI-generated flashcards because:\n\n1. **Personal imagery is far more memorable** — Associations you create yourself stick better than borrowed ones\n2. **No personal meaning** — \"Ozzy Osbourne biting a bat\" may not be vivid or memorable for everyone\n3. **Defeats the purpose** — Mnemonics work through YOUR vivid, often weird personal connections\n\n**What to flashcard instead:**\n- What is PAO? (definition)\n- What are PAO's three components? (structure)\n- How do you use PAO? (process)\n\n**What the user should do:**\nCreate their OWN 100 PAO entries using people, actions, and objects meaningful to THEM. A mediocre personal PAO will outperform a \"perfect\" borrowed one."
        }
      ]
    },
    explanation: "Personal PAO lists are unsuitable—they ARE the personal imagery. We explain why borrowed associations don't work and redirect to framework learning. The user must create their own PAO system for it to be effective."
  }
];

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Detects memory technique from content
 */
export function detectTechnique(content: string): MemoryTechnique {
  const lowerContent = content.toLowerCase();

  const techniquePatterns: Record<MemoryTechnique, string[]> = {
    method_of_loci: ['method of loci', 'memory palace', 'loci', 'mental walk', 'familiar location'],
    pao_system: ['pao', 'person-action-object', 'person action object'],
    major_system: ['major system', 'phonetic system', 'consonant sound', 'digit to sound', 'number to sound'],
    dominic_system: ['dominic system', 'dominic o\'brien', 'letter pair'],
    peg_system: ['peg system', 'peg word', 'number-rhyme', 'number-shape'],
    link_method: ['link method', 'chain method', 'story method', 'linking'],
    chunking: ['chunking', 'chunk', 'grouping'],
    spaced_repetition: ['spaced repetition', 'srs', 'anki', 'spacing effect'],
    elaborative_encoding: ['elaborative', 'elaboration', 'meaningful connection'],
    visualization: ['visualization', 'mental image', 'vivid image'],
    acronyms_acrostics: ['acronym', 'acrostic', 'first letter'],
    other: []
  };

  for (const [technique, patterns] of Object.entries(techniquePatterns)) {
    if (technique === 'other') continue;
    for (const pattern of patterns) {
      if (lowerContent.includes(pattern)) {
        return technique as MemoryTechnique;
      }
    }
  }

  return 'other';
}

/**
 * Detects application domain from content
 */
export function detectApplicationDomain(content: string): ApplicationDomain {
  const lowerContent = content.toLowerCase();

  const domainPatterns: Record<ApplicationDomain, string[]> = {
    numbers: ['number', 'digit', 'phone', 'date', 'pin', 'binary'],
    names_faces: ['name', 'face', 'person', 'people', 'meeting'],
    vocabulary: ['vocabulary', 'word', 'language', 'foreign', 'translation'],
    lists: ['list', 'shopping', 'grocery', 'items', 'sequence'],
    speeches: ['speech', 'presentation', 'talk', 'lecture', 'points'],
    cards: ['card', 'deck', 'playing card', '52'],
    abstract_data: ['abstract', 'formula', 'concept'],
    general: []
  };

  for (const [domain, patterns] of Object.entries(domainPatterns)) {
    if (domain === 'general') continue;
    for (const pattern of patterns) {
      if (lowerContent.includes(pattern)) {
        return domain as ApplicationDomain;
      }
    }
  }

  return 'general';
}

/**
 * Checks if content is a personal imagery list (unsuitable)
 */
export function isPersonalImageryList(content: string): boolean {
  const patterns = [
    /\d{2}\s*[=:]\s*\w+/,                    // "00 = Ozzy" or "00: Einstein"
    /my (pao|peg|major|palace|list|system)/i,
    /here('s| is) my/i,
    /personal (pao|peg|list|system)/i,
    /for (\d+|me),?\s*(i |I |imagine|picture|use)/i
  ];

  return patterns.some(pattern => pattern.test(content));
}

/**
 * Reference: Major System digit-to-sound encodings
 */
export const MAJOR_SYSTEM_REFERENCE: Record<string, { sounds: string[]; mnemonic: string }> = {
  '0': { sounds: ['s', 'z', 'soft c'], mnemonic: 'Zero starts with Z' },
  '1': { sounds: ['t', 'd', 'th'], mnemonic: 't has 1 downstroke' },
  '2': { sounds: ['n'], mnemonic: 'n has 2 downstrokes' },
  '3': { sounds: ['m'], mnemonic: 'm has 3 downstrokes' },
  '4': { sounds: ['r'], mnemonic: 'fouR ends in R' },
  '5': { sounds: ['l'], mnemonic: 'L = Roman numeral 50' },
  '6': { sounds: ['j', 'sh', 'ch', 'soft g'], mnemonic: 'J looks like 6 flipped' },
  '7': { sounds: ['k', 'hard g', 'hard c', 'q'], mnemonic: 'K looks like two 7s' },
  '8': { sounds: ['f', 'v'], mnemonic: 'cursive f looks like 8' },
  '9': { sounds: ['p', 'b'], mnemonic: 'p is mirror of 9' }
};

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
  const difficulty = options.difficulty ?? 'beginner';
  const includeContext = options.include_context ?? true;
  const techniqueFocus = options.technique_focus ?? 'auto-detect';
  const includeHistory = options.include_history ?? true;
  const includeApplications = options.include_applications ?? true;

  return `Generate flashcards from the following memory technique content.

Configuration:
- Maximum cards: ${maxCards}
- Card style: ${cardStyle} (NOTE: Cloze is PROHIBITED—use basic only)
- Target difficulty: ${difficulty}
- Include context notes: ${includeContext}
- Technique focus: ${techniqueFocus}
- Include history cards: ${includeHistory}
- Include application cards: ${includeApplications}

Source content:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.

CRITICAL REMINDERS:
- NO cloze cards (prohibited)
- All front/back fields MUST use fc-* HTML structure
- Do NOT use <ruby> tags (LANG-domain only)
- Set requires_personal_imagery flag on EVERY card
- Encoding rules (Major System) → requires_personal_imagery: false
- Technique steps requiring user's images → requires_personal_imagery: true
- Personal imagery lists → output to unsuitable_content`;
}
