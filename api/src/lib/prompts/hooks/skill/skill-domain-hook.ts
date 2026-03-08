/**
 * SKILL Domain Hook
 *
 * Practical skills and hobbies domain-specific rules for flashcard generation.
 * Extracts domain logic from the monolithic skill-v1.2.0.ts into the
 * composable hook architecture. Universal rules (atomicity, self-containment,
 * source fidelity, confidence scoring, HTML base) come from master-base.ts.
 *
 * @version 2.0.0
 * @domain skill
 * @clozePolicy avoid (situational Q&A preferred)
 */

import type { DomainHook, FewShotExample } from '../types';
import { SKILL_OUTPUT_JSON_SCHEMA } from '../../generation/skill-v1.2.0';
import type { GenerateOptions } from '../../generation/skill-v1.2.0';

// Re-export helpers for external use
export { detectSkillCategory, extractSpecificSkill, formatSituationFront, formatBoardPosition } from '../../generation/skill-v1.2.0';

// ---------------------------------------------------------------------------
// Domain Hook
// ---------------------------------------------------------------------------

export const SKILL_DOMAIN_HOOK: DomainHook = {
  hookKey: 'skill',
  displayName: 'Practical Skills',
  domain: 'skill',

  specializedRules: `### Rule 4: Actionable Knowledge
- Focus on knowledge that leads to better decisions or actions.
- Avoid trivia that doesn't improve performance.
- Test recognition and decision-making, not just recall.

### Rule 5: Visual Flagging
- If a card would benefit from a diagram, board position, or image, set image_recommended: true.
- Provide enough description to be answerable without the visual.

### Rule 6: Safety First
- Include safety_note in metadata for techniques that could cause injury.
- Always include relevant warnings about dangerous techniques.

### Additional Unsuitable Categories

#### Filter as "requires_practice"
- "Feel for it", "You'll know when", "Practice until" — Deliberate practice, not flashcards

#### Filter as "subjective_preference"
- "I prefer", "Some people like", "It depends on taste" — Personal experimentation`,

  cardTypeRules: `## CARD STRUCTURE TYPES

### Situation -> Response Cards (PRIMARY)
- Front: Describe situation completely + "What should you do?"
- Back: Best action/response + brief reasoning
- Type: basic
- This is the MOST VALUABLE card type for skills

### Pattern Recognition Cards
- Front: Description of pattern + "What is this called?" OR "What does this indicate?"
- Back: Pattern name or meaning
- Type: basic
- Flag image_recommended if image would help

### Technique Cards
- Front: "How do you perform [technique]?"
- Back: Key steps (3-5 max) or principle
- Type: basic
- Separate "what is it" from "how to do it"

### Rule Cards
- Front: "What is the rule for [situation]?"
- Back: The rule
- Type: basic
- One rule per card

### Term Cards
- Front: "What is [term] in [skill context]?"
- Back: Definition specific to this skill
- Type: basic

### Equipment Cards
- Front: "What is [equipment] used for in [skill]?"
- Back: Purpose and usage
- Type: basic

### Troubleshooting Cards
- Front: "Problem: [describe issue]. What's likely wrong?"
- Back: Probable cause + solution
- Type: basic

### Sequence Cards
- Front: "What is the next step after [step] in [procedure]?"
- Back: Next step + brief reasoning
- Type: basic

## CLOZE POLICY: AVOID

Do NOT use cloze for:
- Situational responses
- Technique descriptions
- Most skills content

Cloze may be used sparingly for:
- Specific numerical values (temperatures, times, measurements)
- Ordered sequences where fill-in-the-blank helps memory

Prefer basic Q&A for nearly all skills content.`,

  metadataRules: `## IMAGE RECOMMENDATIONS

Set the optional image_recommended field in skill_metadata when a card would benefit from visual media.

### image_recommended: true
Set for physical positions, stances, or body form (sports, yoga, martial arts).
Set for equipment identification or setup.
Set for board positions (chess, Go).
Set for cooking techniques or plating.
Do NOT set for rules, strategies, or abstract concepts.

### image_search_query: string | null
When image_recommended is true, provide a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture.
- NEVER use single technical terms as queries (e.g., "castling", "mise en place")
- For procedures/actions: describe someone PERFORMING the action
- For structures/objects: describe the object IN CONTEXT / IN USE
- For abstract concepts: describe a REAL-WORLD SCENARIO, or set to null

Good: "chef cutting vegetables kitchen", "chess player studying board"
Bad: "castling" (single term), "cooking technique" (too generic)

When image_recommended is false, set to null.`,

  taggingRules: `## TAGGING CONVENTIONS

Apply 2-4 tags per card:

- Category: \`category::board-games\`, \`category::cooking\`, \`category::sports\`, \`category::fitness\`
- Skill: \`skill::chess\`, \`skill::baking\`, \`skill::tennis\`, \`skill::photography\`
- Type: \`type::situation\`, \`type::pattern\`, \`type::technique\`, \`type::rule\`, \`type::term\`
- Difficulty: \`difficulty::beginner\`, \`difficulty::intermediate\`, \`difficulty::advanced\`
- Subtopic: \`topic::openings\`, \`topic::bread\`, \`topic::serve\`, \`topic::exposure\``,

  htmlTemplateOverrides: `### Template: Basic Front

\`\`\`html
<div class="fc-front"><div class="fc-word">Question text</div></div>
\`\`\`

### Template: Situation Front

\`\`\`html
<div class="fc-front"><div class="fc-word">[Situation: context description]<br><br>What should you do?</div></div>
\`\`\`

### Template: Basic Back

\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The answer text</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Safety warnings, tips</div></div><div class="fc-section fc-meta"><span class="fc-tag">skill::cooking</span><span class="fc-tag">type::technique</span></div></div>
\`\`\`

Note: Do NOT use \`<ruby>\` tags — those are LANG-domain only.`,

  fewShotExamples: [
    {
      name: 'chess_situation_response',
      input: `In chess, when you have a King and Rook versus a lone King (K+R vs K), you should use the "box" or "staircase" method to deliver checkmate. The technique involves: 1) Cut off the enemy King by placing your Rook on a rank or file. 2) Use your King to force their King toward the edge. 3) Deliver checkmate with the Rook once the enemy King is on the edge. Common mistake: Moving the Rook too close to the enemy King, allowing it to attack the Rook.`,
      output: {
        cards: [
          {
            front: '<div class="fc-front"><div class="fc-word">[Position: King and Rook vs lone King endgame]<br><br>You have a King and Rook against your opponent\'s lone King. What is the winning technique called?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The <b>"box"</b> or <b>"staircase"</b> method</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">This is a basic checkmate pattern every chess player should know</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::board-games</span><span class="fc-tag">skill::chess</span><span class="fc-tag">type::pattern</span><span class="fc-tag">topic::endgames</span></div></div>',
            card_type: 'basic',
            tags: ['category::board-games', 'skill::chess', 'type::pattern', 'topic::endgames', 'difficulty::beginner'],
            notes: 'This is a basic checkmate pattern every chess player should know',
            source_quote: 'when you have a King and Rook versus a lone King (K+R vs K), you should use the "box" or "staircase" method to deliver checkmate',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            skill_metadata: {
              card_subtype: 'pattern_recognition',
              category: 'board_games',
              specific_skill: 'chess',
              difficulty_level: 'beginner',
              image_recommended: true,
              image_search_query: 'chess board king and rook endgame position',
              related_techniques: ['King and Queen checkmate', 'two Rooks checkmate'],
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">In a King and Rook vs King endgame, what is a common mistake to avoid?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Moving the Rook <b>too close to the enemy King</b>, allowing it to attack the Rook.<br><br>Keep the Rook at a safe distance while cutting off escape squares.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">The Rook is most effective when far from the enemy King but cutting off ranks/files</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::board-games</span><span class="fc-tag">skill::chess</span><span class="fc-tag">type::situation</span><span class="fc-tag">topic::endgames</span></div></div>',
            card_type: 'basic',
            tags: ['category::board-games', 'skill::chess', 'type::situation', 'topic::endgames'],
            notes: 'The Rook is most effective when far from the enemy King but cutting off ranks/files',
            source_quote: 'Common mistake: Moving the Rook too close to the enemy King, allowing it to attack the Rook.',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            skill_metadata: {
              card_subtype: 'troubleshooting_card',
              category: 'board_games',
              specific_skill: 'chess',
              difficulty_level: 'beginner',
              common_mistakes: ['Rook too close to enemy King', 'Not using your King actively'],
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation: 'Chess technique \u2192 multiple atomic cards. Pattern name is separate from technique steps. Common mistake gets its own troubleshooting card. Visual flags set since board positions help understanding. Each card tests one piece of knowledge. All front/back fields use fc-* HTML structure.',
    },
    {
      name: 'cooking_situation_response',
      input: `When making a roux for gravy or sauce, cook the flour and fat mixture until it reaches your desired color. A white roux (cooked 1-2 minutes) has the most thickening power but a raw flour taste. A blonde roux (3-4 minutes) has less thickening power but a nuttier flavor. A dark roux (8-15 minutes) has the least thickening power but the richest flavor, used in Cajun cooking. If your roux burns (smells acrid, has black specks), you must discard it and start over\u2014there's no fixing it.`,
      output: {
        cards: [
          {
            front: '<div class="fc-front"><div class="fc-word">When making a roux, which color has the MOST thickening power?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><b>White roux</b> (cooked 1-2 minutes)<br><br>Trade-off: Maximum thickening power but may have a raw flour taste.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Use white roux for b\u00e9chamel and cream sauces where you want maximum thickening</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::cooking</span><span class="fc-tag">skill::sauce-making</span><span class="fc-tag">type::term</span><span class="fc-tag">topic::roux</span></div></div>',
            card_type: 'basic',
            tags: ['category::cooking', 'skill::sauce-making', 'type::term', 'topic::roux'],
            notes: 'Use white roux for b\u00e9chamel and cream sauces where you want maximum thickening',
            source_quote: 'A white roux (cooked 1-2 minutes) has the most thickening power but a raw flour taste',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            skill_metadata: {
              card_subtype: 'term_card',
              category: 'cooking',
              specific_skill: 'sauce making',
              difficulty_level: 'beginner',
              related_techniques: ['b\u00e9chamel', 'velout\u00e9'],
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">Your roux smells acrid and has black specks. What should you do?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><b>Discard it and start over.</b><br><br>A burnt roux cannot be fixed \u2014 the bitter flavor will ruin your sauce.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Prevention: Use medium heat and stir constantly, especially for dark roux</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::cooking</span><span class="fc-tag">skill::sauce-making</span><span class="fc-tag">type::situation</span><span class="fc-tag">topic::roux</span></div></div>',
            card_type: 'basic',
            tags: ['category::cooking', 'skill::sauce-making', 'type::situation', 'topic::roux'],
            notes: 'Prevention: Use medium heat and stir constantly, especially for dark roux',
            source_quote: "If your roux burns (smells acrid, has black specks), you must discard it and start over\u2014there's no fixing it",
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            skill_metadata: {
              card_subtype: 'troubleshooting_card',
              category: 'cooking',
              specific_skill: 'sauce making',
              difficulty_level: 'beginner',
              common_mistakes: ['Heat too high', 'Not stirring constantly', 'Trying to salvage burnt roux'],
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation: 'Cooking technique \u2192 multiple atomic cards. Each roux type\'s key characteristic is testable. The troubleshooting card uses a situation format (burnt roux \u2192 discard). All front/back fields use fc-* HTML structure.',
    },
    {
      name: 'photography_technique',
      input: `The exposure triangle consists of three settings: aperture, shutter speed, and ISO. Aperture (f-stop) controls depth of field\u2014lower numbers like f/1.8 give a blurry background (shallow DOF), higher numbers like f/16 give everything in focus (deep DOF).`,
      output: {
        cards: [
          {
            front: '<div class="fc-front"><div class="fc-word">What are the three components of the exposure triangle in photography?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">1. <b>Aperture</b> (f-stop)<br>2. <b>Shutter speed</b><br>3. <b>ISO</b></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">These three settings work together to control exposure. Changing one typically requires compensating with another.</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::photography</span><span class="fc-tag">skill::exposure</span><span class="fc-tag">type::term</span><span class="fc-tag">difficulty::beginner</span></div></div>',
            card_type: 'basic',
            tags: ['category::photography', 'skill::exposure', 'type::term', 'difficulty::beginner'],
            notes: 'These three settings work together to control exposure. Changing one typically requires compensating with another.',
            source_quote: 'The exposure triangle consists of three settings: aperture, shutter speed, and ISO',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            skill_metadata: {
              card_subtype: 'term_card',
              category: 'photography',
              specific_skill: 'exposure',
              difficulty_level: 'beginner',
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">You want a blurry background (shallow depth of field) for a portrait. What aperture setting should you use?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">A <b>wide aperture with a low f-number</b> (e.g., f/1.8, f/2.8)<br><br>Lower f-numbers = wider aperture = shallower depth of field</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Also lets in more light. Prime lenses often have wider maximum apertures.</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::photography</span><span class="fc-tag">skill::exposure</span><span class="fc-tag">type::situation</span><span class="fc-tag">topic::aperture</span></div></div>',
            card_type: 'basic',
            tags: ['category::photography', 'skill::exposure', 'type::situation', 'topic::aperture'],
            notes: 'Also lets in more light. Prime lenses often have wider maximum apertures.',
            source_quote: 'lower numbers like f/1.8 give a blurry background (shallow DOF)',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            skill_metadata: {
              card_subtype: 'situation_response',
              category: 'photography',
              specific_skill: 'aperture control',
              difficulty_level: 'beginner',
              situation_context: 'Portrait photography with background blur',
              image_recommended: true,
              image_search_query: 'portrait photo blurry background shallow depth of field',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation: 'Photography exposure content \u2192 situation-response cards. Each card presents a goal and asks for the setting. Terminology card for the exposure triangle itself. All front/back fields use fc-* HTML structure.',
    },
    {
      name: 'unsuitable_requires_practice',
      input: `Learning to ride a bicycle requires developing balance and coordination. The key is to just keep practicing until you get a feel for it. Everyone learns at their own pace\u2014some get it in an hour, others take days. The main thing is not to give up.`,
      output: {
        cards: [],
        unsuitable_content: [
          {
            content: "Learning to ride a bicycle requires developing balance and coordination. The key is to just keep practicing until you get a feel for it. Everyone learns at their own pace\u2014some get it in an hour, others take days. The main thing is not to give up.",
            reason: 'requires_practice',
            explanation: "This content describes a motor skill that requires physical practice and developing 'feel'\u2014not knowledge that can be recalled. Flashcards test recognition and recall, but bicycle riding requires proprioceptive learning that only comes from doing. Better approach: Use this as a practice guide, not flashcard content.",
          },
        ],
      },
      explanation: "Motor skills requiring 'feel' and practice are unsuitable. The content signals this with 'get a feel for it' and 'keep practicing'.",
    },
  ] as FewShotExample[],

  metadataSchemaExtensions: {},
};

// ---------------------------------------------------------------------------
// Output schema builder
// ---------------------------------------------------------------------------

/**
 * Build the JSON Schema for SKILL output, suitable for embedding in the
 * assembled prompt via buildMasterPrompt().
 *
 * Returns the inner `schema` from SKILL_OUTPUT_JSON_SCHEMA (strips the
 * `name`/`strict` wrapper that buildMasterPrompt doesn't need).
 */
export function buildSkillOutputSchema(): Record<string, unknown> {
  return SKILL_OUTPUT_JSON_SCHEMA.schema as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// User message builder
// ---------------------------------------------------------------------------

/**
 * Build the user message for SKILL generation.
 */
export function buildSkillUserMessage(content: string, options: GenerateOptions = {}, languageInstruction?: string, directiveOptions?: { isDirective?: boolean }): string {
  const maxCards = options.max_cards ?? 'no limit';
  const cardStyle = options.card_style ?? 'basic';
  const difficulty = options.difficulty ?? 'intermediate';
  const includeContext = options.include_context ?? true;
  const category = options.category ?? 'auto-detect';
  const includeSafetyNotes = options.include_safety_notes ?? true;
  const includeCommonMistakes = options.include_common_mistakes ?? true;
  const isDirective = directiveOptions?.isDirective ?? false;

  return `Generate flashcards ${isDirective ? 'based on the following skills/hobbies directive' : 'from the following skills/hobbies content'}.

Configuration:
- Maximum cards: ${maxCards}
- Card style preference: ${cardStyle}
- Target difficulty: ${difficulty}
- Include context notes: ${includeContext}
- Category: ${category}
- Include safety notes: ${includeSafetyNotes}
- Include common mistakes: ${includeCommonMistakes}
${languageInstruction ? `\n${languageInstruction}\n` : ''}
${isDirective ? 'Directive' : 'Source content'}:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.
Focus on situation \u2192 response cards where possible. One decision per card.`;
}
