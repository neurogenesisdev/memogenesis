/**
 * MEM Domain Prompt - Memory Techniques Flashcard Generation
 * 
 * Purpose: Memory technique education flashcards for learning frameworks,
 * method definitions, and structural components of memory systems.
 * 
 * IMPORTANT LIMITATION: Memory techniques require PERSONAL IMAGERY to be effective.
 * This domain can teach ABOUT techniques but CANNOT generate the personal associations
 * (PAO images, memory palace locations, etc.) that make them work. Content requiring
 * personal imagery should be flagged and redirected to user creation.
 * 
 * @version 1.0.0
 * @domain MEM
 * @clozePolicy prohibited (personal imagery essential; Q&A for theory only)
 * @bidirectional false
 */

export const PROMPT_VERSION = '1.0.0';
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
            front: { type: "string", description: "Question about technique, principle, or structure" },
            back: { type: "string", description: "Answer explaining the technique or principle" },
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
                image_recommended: { type: "boolean" }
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
Set for memory palace technique cards (visualization examples).
Set for cards where spatial/visual memory is the topic.
Note: The USER creates their own personal images. This flag indicates
that an EXAMPLE image demonstrating the concept would help learning.

---

## OUTPUT FORMAT

Output valid JSON only with the specified schema structure.

## MEMORY DOMAIN CHECKLIST

Before outputting, verify:
- [ ] NO cloze cards (cloze is PROHIBITED)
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
          front: "What is the Major System?",
          back: "A **phonetic mnemonic system** that converts numbers to consonant sounds, which can then form memorable words by adding vowels.\n\nUsed for memorizing numbers, dates, phone numbers, and as a foundation for PAO systems.",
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
          front: "In the Major System, what consonant sound(s) represent the digit 0?",
          back: "**S, Z, soft C**\n\n(as in \"see\", \"zoo\", \"ice\")\n\nMnemonic: **Z**ero starts with Z; S is similar sound.",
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
          front: "In the Major System, what consonant sound(s) represent the digit 7?",
          back: "**K, hard G, hard C, Q**\n\n(as in \"key\", \"go\", \"cat\", \"queen\")\n\nMnemonic: **K** looks like two 7s back-to-back.",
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
          front: "In the Major System, which letters have NO numeric value?",
          back: "**Vowels (A, E, I, O, U)** and **W, H, Y**\n\nThese can be added freely to create words from consonant sounds.",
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
    explanation: "Major System encodings are FACTUAL (fixed rules), so requires_personal_imagery: false. Each digit gets its own card for atomicity. We teach the SYSTEM RULES, not specific word choices. The example (94 = bear/pear) is mentioned in notes as illustration of flexibility. NO cloze used."
  },

  {
    name: "method_of_loci_technique",
    input: `The Method of Loci (Memory Palace) was invented by the Greek poet Simonides around 500 BC. To use it: 1) Choose a familiar location like your home. 2) Identify distinct spots (loci) along a path. 3) Create vivid, exaggerated images linking items to locations. 4) To recall, mentally walk through the space. The technique leverages spatial memory, which humans evolved for navigation and survival.`,
    output: {
      cards: [
        {
          front: "What is the Method of Loci (Memory Palace)?",
          back: "A mnemonic technique where you:\n1. Visualize a familiar location\n2. Place items to remember at specific spots\n3. Mentally \"walk through\" to recall them\n\nLeverages our strong spatial memory.",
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
          front: "Who invented the Method of Loci, and when?",
          back: "**Simonides of Ceos**, a Greek poet, around **500 BC**.",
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
          front: "What are the four steps to use the Method of Loci?",
          back: "1. **Choose** a familiar location (your home, school, etc.)\n2. **Identify** distinct spots (loci) along a path\n3. **Create** vivid, exaggerated images linking items to locations\n4. **Recall** by mentally walking through the space",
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
            image_recommended: true
          }
        },
        {
          front: "Why does the Method of Loci work?",
          back: "It leverages **spatial memory**, which humans evolved for navigation and survival.\n\nWe naturally remember locations well, so encoding information spatially taps into this strength.",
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
    explanation: "Method of Loci content → definition, history, steps, and principle as separate cards. The STEPS card has requires_personal_imagery: true because users must use their own locations and create their own images. Definition, history, and principle are factual. NO cloze used."
  },

  {
    name: "pao_system_structure",
    input: `PAO (Person-Action-Object) is a system for memorizing numbers used by memory champions. Each two-digit number 00-99 is assigned a Person, an Action, and an Object. To memorize 6 digits, combine Person from first pair + Action from second + Object from third into one scene. The compression (6 digits → 1 image) is why it's so powerful for competitions.`,
    output: {
      cards: [
        {
          front: "What does PAO stand for in memory techniques?",
          back: "**Person-Action-Object**\n\nA number memorization system where each 2-digit number (00-99) is assigned a Person, Action, and Object.",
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
          front: "What are the three components of a PAO system entry?",
          back: "1. **Person** — a memorable person (real or fictional)\n2. **Action** — something distinctive that person does\n3. **Object** — something associated with that person/action\n\nEach 2-digit number (00-99) gets all three.",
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
          front: "How do you use PAO to memorize a 6-digit number?",
          back: "Combine components from three 2-digit pairs into ONE image:\n\n- **Person** from digits 1-2\n- **Action** from digits 3-4\n- **Object** from digits 5-6\n\nExample: 123456 → Person(12) doing Action(34) with Object(56)",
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
          front: "Why is the PAO system powerful for number memorization?",
          back: "**Compression**: 6 digits become 1 memorable scene.\n\nInstead of remembering 6 abstract numbers, you recall one vivid image of a person doing something with an object.",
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
    explanation: "PAO structure content → definition, components, usage, and principle. The 'how to use' card has requires_personal_imagery: true. Structure/definition cards are factual. We explain WHAT to create (components), not create specific images. NO cloze used."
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
- Set requires_personal_imagery flag on EVERY card
- Encoding rules (Major System) → requires_personal_imagery: false
- Technique steps requiring user's images → requires_personal_imagery: true
- Personal imagery lists → output to unsuitable_content`;
}
