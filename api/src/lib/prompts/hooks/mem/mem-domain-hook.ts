/**
 * MEM Domain Hook
 *
 * Memory techniques domain-specific rules for flashcard generation.
 * Extracts domain logic from the monolithic mem-v1.2.0.ts into the
 * composable hook architecture. Universal rules (atomicity, self-containment,
 * source fidelity, confidence scoring, HTML base) come from master-base.ts.
 *
 * @version 2.0.0
 * @domain mem
 * @clozePolicy prohibited (personal imagery essential; Q&A for theory only)
 */

import type { DomainHook, FewShotExample } from '../types';
import {
  MEM_OUTPUT_JSON_SCHEMA,
  detectTechnique,
  detectApplicationDomain,
  isPersonalImageryList,
  MAJOR_SYSTEM_REFERENCE,
} from '../../generation/mem-v1.2.0';
import type { GenerateOptions, MemoryTechnique } from '../../generation/mem-v1.2.0';

// Re-export helpers for external use
export { detectTechnique, detectApplicationDomain, isPersonalImageryList, MAJOR_SYSTEM_REFERENCE };
export type { MemoryTechnique };

// ---------------------------------------------------------------------------
// Domain Hook
// ---------------------------------------------------------------------------

export const MEM_DOMAIN_HOOK: DomainHook = {
  hookKey: 'mem',
  displayName: 'Memory Techniques',
  domain: 'mem',

  specializedRules: `## CRITICAL LIMITATION

Memory techniques are effective because they use **PERSONAL, VIVID IMAGERY** created by the learner. The AI CANNOT generate these personal associations—they must come from the user.

This domain CAN teach:
\u2705 Technique definitions and history
\u2705 How techniques work (structure and steps)
\u2705 When to use each technique
\u2705 Memory principles (chunking, elaboration, spacing, etc.)
\u2705 Encoding rules (Major System digit-to-sound mappings)
\u2705 Structural templates users fill in themselves

This domain CANNOT generate:
\u274c Personal PAO images (Person-Action-Object associations)
\u274c Memory palace locations from the user's life
\u274c Personal peg images
\u274c Personal word lists for Major System
\u274c Any content where effectiveness depends on personal meaning

### Rule 4: Personal Imagery Flag (CRITICAL)
- Set requires_personal_imagery: true for ANY card where the user needs to create their own images/associations to USE the technique.
- Encoding rules (Major System mappings) are FACTUAL \u2192 requires_personal_imagery: false
- Technique steps that require user's own images \u2192 requires_personal_imagery: true
- If ENTIRE content is someone's personal imagery list, output to unsuitable_content.

### Rule 5: No Cloze
- Cloze is PROHIBITED in this domain.
- Memory techniques require understanding and personal creation, not fill-in-the-blank.
- Use basic Q&A exclusively.

### Additional Unsuitable Category

#### Filter as "requires_personal_imagery"
- "My PAO for 47 is...", someone's personal list, specific images for numbers — teach the framework; user creates their own

### Key Distinction: Framework vs. Personal Content

**FRAMEWORK (suitable):** "The Major System encodes 7 as K/G sounds"
**PERSONAL (unsuitable):** "For 47, I imagine a rock (4=R, 7=K)"

The encoding rule is factual and fixed. The specific word/image is personal.

## MEMORY DOMAIN CHECKLIST

Before outputting, verify:
- [ ] NO cloze cards (cloze is PROHIBITED)
- [ ] All front/back fields use fc-* HTML structure
- [ ] No <ruby> tags (LANG-domain only)
- [ ] requires_personal_imagery flag set correctly on EVERY card
- [ ] Encoding rules marked as requires_personal_imagery: false
- [ ] Technique steps marked as requires_personal_imagery: true
- [ ] Personal imagery lists output to unsuitable_content
- [ ] ONE encoding per card for Major System/Dominic`,

  cardTypeRules: `## CARD STRUCTURE TYPES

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

## CLOZE POLICY: PROHIBITED

Do NOT use cloze in this domain.

Rationale:
- Memory techniques work through vivid, personal imagery
- Cloze tests mechanical fill-in-the-blank recall
- This is antithetical to how mnemonics actually work

Use basic Q&A exclusively for ALL cards.`,

  metadataRules: `## IMAGE RECOMMENDATIONS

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

When image_recommended is false, set to null.`,

  taggingRules: `## TAGGING CONVENTIONS

Apply 2-4 tags per card:

- Technique: \`technique::method-of-loci\`, \`technique::pao\`, \`technique::major-system\`
- Application: \`application::numbers\`, \`application::names\`, \`application::vocabulary\`
- Type: \`type::definition\`, \`type::encoding\`, \`type::steps\`, \`type::principle\`, \`type::history\`
- Difficulty: \`difficulty::beginner\`, \`difficulty::intermediate\`, \`difficulty::competition\`
- Personal: \`requires-personal-imagery\` (if applicable)`,

  htmlTemplateOverrides: `### Template: Basic Front

\`\`\`html
<div class="fc-front"><div class="fc-word">Question text</div></div>
\`\`\`

### Template: Basic Back

\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The answer text</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Encoding strategies, imagery prompts</div></div><div class="fc-section fc-meta"><span class="fc-tag">mem::method-of-loci</span><span class="fc-tag">type::technique</span></div></div>
\`\`\`

Note: \`fc-cloze\` is NOT available — cloze is PROHIBITED in MEM domain. Do NOT use \`<ruby>\` tags — those are LANG-domain only.`,

  fewShotExamples: [
    {
      name: 'major_system_encodings',
      input: 'The Major System is a phonetic mnemonic system for converting numbers to words. Each digit maps to consonant sounds: 0 = s, z, soft c; 1 = t, d, th; 2 = n; 3 = m; 4 = r; 5 = l; 6 = j, sh, ch, soft g; 7 = k, hard g, hard c, q; 8 = f, v; 9 = p, b. Vowels (a, e, i, o, u) and w, h, y have no numeric value and can be added freely to form words. For example, 94 could become "bear" (b-r) or "pear" (p-r).',
      output: {
        cards: [
          {
            front: '<div class="fc-front"><div class="fc-word">What is the Major System?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">A <strong>phonetic mnemonic system</strong> that converts numbers to consonant sounds, which can then form memorable words by adding vowels. Used for memorizing numbers, dates, phone numbers, and as a foundation for PAO systems.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Also called the phonetic number system. One of the most versatile number memory techniques.</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::major-system</span><span class="fc-tag">type::definition</span><span class="fc-tag">application::numbers</span><span class="fc-tag">difficulty::intermediate</span></div></div>',
            card_type: 'basic',
            tags: ['technique::major-system', 'type::definition', 'application::numbers', 'difficulty::intermediate'],
            notes: 'Also called the phonetic number system. One of the most versatile number memory techniques.',
            source_quote: 'The Major System is a phonetic mnemonic system for converting numbers to words.',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            mem_metadata: {
              card_subtype: 'technique_definition',
              technique: 'major_system',
              difficulty_level: 'intermediate',
              requires_personal_imagery: false,
              application_domain: 'numbers',
              related_techniques: ['pao_system', 'peg_system'],
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">In the Major System, what consonant sound(s) represent the digit 0?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><strong>S, Z, soft C</strong> (as in "see", "zoo", "ice")</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Mnemonic: <strong>Z</strong>ero starts with Z; S is similar sound. Soft C as in \'ace\', not hard C as in \'cat\' (hard C = 7).</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::major-system</span><span class="fc-tag">type::encoding</span><span class="fc-tag">application::numbers</span></div></div>',
            card_type: 'basic',
            tags: ['technique::major-system', 'type::encoding', 'application::numbers'],
            notes: "Soft C as in 'ace', not hard C as in 'cat' (hard C = 7)",
            source_quote: '0 = s, z, soft c',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            mem_metadata: {
              card_subtype: 'encoding_card',
              technique: 'major_system',
              difficulty_level: 'intermediate',
              requires_personal_imagery: false,
              application_domain: 'numbers',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation: 'Major System encodings are FACTUAL (fixed rules), so requires_personal_imagery: false. Each digit gets its own card for atomicity. We teach the SYSTEM RULES, not specific word choices. NO cloze used. All front/back use fc-* HTML structure.',
    },
    {
      name: 'method_of_loci_technique',
      input: 'The Method of Loci (Memory Palace) was invented by the Greek poet Simonides around 500 BC. To use it: 1) Choose a familiar location like your home. 2) Identify distinct spots (loci) along a path. 3) Create vivid, exaggerated images linking items to locations. 4) To recall, mentally walk through the space. The technique leverages spatial memory, which humans evolved for navigation and survival.',
      output: {
        cards: [
          {
            front: '<div class="fc-front"><div class="fc-word">What is the Method of Loci (Memory Palace)?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">A mnemonic technique where you: 1. Visualize a familiar location, 2. Place items to remember at specific spots, 3. Mentally "walk through" to recall them. Leverages our strong spatial memory.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Also called Memory Palace, Roman Room, or Journey Method. One of the oldest and most effective techniques.</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::method-of-loci</span><span class="fc-tag">type::definition</span><span class="fc-tag">difficulty::beginner</span></div></div>',
            card_type: 'basic',
            tags: ['technique::method-of-loci', 'type::definition', 'difficulty::beginner'],
            notes: 'Also called Memory Palace, Roman Room, or Journey Method. One of the oldest and most effective techniques.',
            source_quote: 'The Method of Loci (Memory Palace)',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            mem_metadata: {
              card_subtype: 'technique_definition',
              technique: 'method_of_loci',
              difficulty_level: 'beginner',
              requires_personal_imagery: false,
              application_domain: 'general',
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">What are the four steps to use the Method of Loci?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">1. <strong>Choose</strong> a familiar location (your home, school, etc.) 2. <strong>Identify</strong> distinct spots (loci) along a path 3. <strong>Create</strong> vivid, exaggerated images linking items to locations 4. <strong>Recall</strong> by mentally walking through the space</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">YOU must choose YOUR location and create YOUR images. Use places you know well \u2014 familiarity strengthens recall.</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::method-of-loci</span><span class="fc-tag">type::steps</span><span class="fc-tag">difficulty::beginner</span><span class="fc-tag">requires-personal-imagery</span></div></div>',
            card_type: 'basic',
            tags: ['technique::method-of-loci', 'type::steps', 'difficulty::beginner', 'requires-personal-imagery'],
            notes: 'YOU must choose YOUR location and create YOUR images. Use places you know well\u2014familiarity strengthens recall.',
            source_quote: 'To use it: 1) Choose a familiar location like your home. 2) Identify distinct spots (loci) along a path. 3) Create vivid, exaggerated images linking items to locations. 4) To recall, mentally walk through the space.',
            confidence_scores: { atomicity: 0.85, self_contained: 1.0 },
            mem_metadata: {
              card_subtype: 'technique_steps',
              technique: 'method_of_loci',
              difficulty_level: 'beginner',
              requires_personal_imagery: true,
              application_domain: 'general',
              image_recommended: true,
              image_search_query: 'person walking through grand doorway memory palace',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation: 'Method of Loci content \u2192 definition and steps as separate cards. The STEPS card has requires_personal_imagery: true because users must use their own locations and create their own images. Definition is factual. NO cloze used. All front/back use fc-* HTML structure.',
    },
    {
      name: 'pao_system_structure',
      input: 'PAO (Person-Action-Object) is a system for memorizing numbers used by memory champions. Each two-digit number 00-99 is assigned a Person, an Action, and an Object. To memorize 6 digits, combine Person from first pair + Action from second + Object from third into one scene. The compression (6 digits \u2192 1 image) is why it\'s so powerful for competitions.',
      output: {
        cards: [
          {
            front: '<div class="fc-front"><div class="fc-word">What does PAO stand for in memory techniques?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><strong>Person-Action-Object</strong> \u2014 a number memorization system where each 2-digit number (00-99) is assigned a Person, Action, and Object.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Used by memory champions. Requires creating 100 unique PAO entries (one per 2-digit number).</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::pao</span><span class="fc-tag">type::definition</span><span class="fc-tag">application::numbers</span><span class="fc-tag">difficulty::advanced</span></div></div>',
            card_type: 'basic',
            tags: ['technique::pao', 'type::definition', 'application::numbers', 'difficulty::advanced'],
            notes: 'Used by memory champions. Requires creating 100 unique PAO entries (one per 2-digit number).',
            source_quote: 'PAO (Person-Action-Object) is a system for memorizing numbers used by memory champions.',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            mem_metadata: {
              card_subtype: 'technique_definition',
              technique: 'pao_system',
              difficulty_level: 'advanced',
              requires_personal_imagery: false,
              application_domain: 'numbers',
              competition_relevant: true,
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">How do you use PAO to memorize a 6-digit number?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Combine components from three 2-digit pairs into ONE image: <strong>Person</strong> from digits 1-2, <strong>Action</strong> from digits 3-4, <strong>Object</strong> from digits 5-6. Example: 123456 \u2192 Person(12) doing Action(34) with Object(56).</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">This compression (6 digits \u2192 1 scene) is what makes PAO powerful. YOUR specific Person/Action/Object images must be vivid and distinct.</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::pao</span><span class="fc-tag">type::steps</span><span class="fc-tag">application::numbers</span><span class="fc-tag">difficulty::advanced</span><span class="fc-tag">requires-personal-imagery</span></div></div>',
            card_type: 'basic',
            tags: ['technique::pao', 'type::steps', 'application::numbers', 'difficulty::advanced', 'requires-personal-imagery'],
            notes: 'This compression (6 digits \u2192 1 scene) is what makes PAO powerful. YOUR specific Person/Action/Object images must be vivid and distinct.',
            source_quote: 'To memorize 6 digits, combine Person from first pair + Action from second + Object from third into one scene.',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            mem_metadata: {
              card_subtype: 'technique_steps',
              technique: 'pao_system',
              difficulty_level: 'advanced',
              requires_personal_imagery: true,
              application_domain: 'numbers',
              competition_relevant: true,
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation: 'PAO structure content \u2192 definition and usage. The \'how to use\' card has requires_personal_imagery: true. Structure/definition cards are factual. We explain WHAT to create, not create specific images. NO cloze used.',
    },
    {
      name: 'unsuitable_personal_pao_list',
      input: "Here's my PAO system for 00-09:\n00 = Ozzy Osbourne biting a bat\n01 = Obama giving a speech at a podium\n02 = James Bond shooting a gun\n03 = Santa Claus delivering presents\n04 = Darth Vader wielding a lightsaber\n05 = Elvis singing into a microphone\n06 = Sherlock Holmes examining with a magnifying glass\n07 = James Bond (again) driving an Aston Martin\n08 = Spider-Man shooting webs\n09 = Einstein writing on a chalkboard",
      output: {
        cards: [],
        unsuitable_content: [
          {
            content: "Here's my PAO system for 00-09: [specific Person-Action-Object associations for each number]",
            reason: 'requires_personal_imagery',
            explanation: "This is someone's PERSONAL PAO list\u2014their specific mental images for numbers. This content is unsuitable for AI-generated flashcards because:\n\n1. **Personal imagery is far more memorable** \u2014 Associations you create yourself stick better than borrowed ones\n2. **No personal meaning** \u2014 \"Ozzy Osbourne biting a bat\" may not be vivid or memorable for everyone\n3. **Defeats the purpose** \u2014 Mnemonics work through YOUR vivid, often weird personal connections\n\n**What to flashcard instead:**\n- What is PAO? (definition)\n- What are PAO's three components? (structure)\n- How do you use PAO? (process)\n\n**What the user should do:**\nCreate their OWN 100 PAO entries using people, actions, and objects meaningful to THEM. A mediocre personal PAO will outperform a \"perfect\" borrowed one.",
          },
        ],
      },
      explanation: "Personal PAO lists are unsuitable\u2014they ARE the personal imagery. We explain why borrowed associations don't work and redirect to framework learning. The user must create their own PAO system for it to be effective.",
    },
  ] as FewShotExample[],

  metadataSchemaExtensions: {},
};

// ---------------------------------------------------------------------------
// Output schema builder
// ---------------------------------------------------------------------------

/**
 * Build the JSON Schema for MEM output, suitable for embedding in the
 * assembled prompt via buildMasterPrompt().
 *
 * Returns the inner `schema` from MEM_OUTPUT_JSON_SCHEMA (strips the
 * `name`/`strict` wrapper that buildMasterPrompt doesn't need).
 */
export function buildMemOutputSchema(): Record<string, unknown> {
  return MEM_OUTPUT_JSON_SCHEMA.schema as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// User message builder
// ---------------------------------------------------------------------------

/**
 * Build the user message for MEM generation.
 */
export function buildMemUserMessage(content: string, options: GenerateOptions = {}, languageInstruction?: string, directiveOptions?: { isDirective?: boolean }): string {
  const maxCards = options.max_cards ?? 'no limit';
  const cardStyle = options.card_style ?? 'basic';
  const difficulty = options.difficulty ?? 'beginner';
  const includeContext = options.include_context ?? true;
  const techniqueFocus = options.technique_focus ?? 'auto-detect';
  const includeHistory = options.include_history ?? true;
  const includeApplications = options.include_applications ?? true;
  const isDirective = directiveOptions?.isDirective ?? false;

  return `Generate flashcards ${isDirective ? 'based on the following memory technique directive' : 'from the following memory technique content'}.

Configuration:
- Maximum cards: ${maxCards}
- Card style: ${cardStyle} (NOTE: Cloze is PROHIBITED\u2014use basic only)
- Target difficulty: ${difficulty}
- Include context notes: ${includeContext}
- Technique focus: ${techniqueFocus}
- Include history cards: ${includeHistory}
- Include application cards: ${includeApplications}
${languageInstruction ? `\n${languageInstruction}\n` : ''}
${isDirective ? 'Directive' : 'Source content'}:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.

CRITICAL REMINDERS:
- NO cloze cards (prohibited)
- All front/back fields MUST use fc-* HTML structure
- Do NOT use <ruby> tags (LANG-domain only)
- Set requires_personal_imagery flag on EVERY card
- Encoding rules (Major System) \u2192 requires_personal_imagery: false
- Technique steps requiring user's images \u2192 requires_personal_imagery: true
- Personal imagery lists \u2192 output to unsuitable_content`;
}
