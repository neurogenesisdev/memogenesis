/**
 * SKILL Domain Prompt - Hobbies & Skills Flashcard Generation
 *
 * Version 1.2.0
 *
 * Purpose: Practical skills and hobbies flashcards for pattern recognition,
 * situational responses, procedural knowledge, and technique identification.
 * Covers chess, cooking, sports, crafts, games, and practical skills.
 *
 * Changes from v1.0.0:
 * - Rule 6: New "Structured HTML Output" rule requiring fc-* CSS classes
 * - New section: "HTML STRUCTURE RULES" with templates and available CSS classes
 * - All few-shot example front/back rewritten with fc-* HTML wrapping
 * - JSON schema front/back descriptions updated to note HTML strings
 * - No <ruby> tags (LANG-domain only)
 *
 * @version 1.2.0
 * @domain SKILL
 * @clozePolicy avoid (situational Q&A preferred)
 * @bidirectional false
 */

export const PROMPT_VERSION = '1.3.0';
export const DOMAIN = 'skill';

// =============================================================================
// TYPE DEFINITIONS
// =============================================================================

export type SkillCardSubtype =
  | 'situation_response'    // Situation → best action/response
  | 'pattern_recognition'   // Pattern → name or concept
  | 'technique_card'        // Technique name → how to perform
  | 'rule_card'             // Rule → explanation
  | 'term_card'             // Term → definition
  | 'equipment_card'        // Equipment → purpose/usage
  | 'troubleshooting_card'  // Problem → solution
  | 'sequence_card';        // Step in a procedure

export type SkillCategory =
  | 'board_games'           // Chess, Go, etc.
  | 'card_games'            // Poker, Bridge, etc.
  | 'video_games'           // Game mechanics, strategies
  | 'cooking'               // Techniques, recipes, ingredients
  | 'sports'                // Rules, techniques, strategies
  | 'music_performance'     // Playing instruments, technique
  | 'crafts'                // Woodworking, knitting, etc.
  | 'photography'           // Camera settings, composition
  | 'gardening'             // Plants, techniques, seasons
  | 'fitness'               // Exercises, form, programming
  | 'outdoor_skills'        // Camping, hiking, survival
  | 'home_improvement'      // DIY, repairs, maintenance
  | 'automotive'            // Car maintenance, repair
  | 'other';

export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export interface SkillMetadata {
  card_subtype: SkillCardSubtype;
  category: SkillCategory;
  specific_skill: string;               // "chess", "bread baking", "tennis serve"
  difficulty_level: DifficultyLevel;
  situation_context?: string;           // The scenario setup
  image_recommended?: boolean;          // Does this benefit from an image/diagram?
  image_search_query?: string | null;   // 3-8 word English query for Unsplash stock photo, or null
  equipment_needed?: string[];          // Required tools/equipment
  safety_note?: string;                 // Safety considerations
  common_mistakes?: string[];           // What to avoid
  practice_tip?: string;                // How to practice this
  related_techniques?: string[];
}

export interface ConfidenceScores {
  atomicity: number;
  self_contained: number;
}

export interface SkillFlashcard {
  front: string;
  back: string;
  card_type: 'basic' | 'cloze';
  tags: string[];
  notes: string;
  source_quote: string;
  confidence_scores: ConfidenceScores;
  skill_metadata: SkillMetadata;
}

export interface UnsuitableContent {
  content: string;
  reason: 'systems_thinking' | 'open_ended' | 'opinion' | 'too_abstract' | 'insufficient_detail' | 'ambiguous' | 'requires_practice' | 'subjective_preference' | 'other';
  explanation: string;
}

export interface SkillFlashcardOutput {
  cards: SkillFlashcard[];
  unsuitable_content: UnsuitableContent[];
}

export interface GenerateOptions {
  max_cards?: number;
  card_style?: 'basic' | 'cloze' | 'mixed';
  difficulty?: DifficultyLevel;
  include_context?: boolean;
  category?: SkillCategory;
  include_safety_notes?: boolean;
  include_common_mistakes?: boolean;
}

export interface FewShotExample {
  name: string;
  input: string;
  output: SkillFlashcardOutput;
  explanation: string;
}

// =============================================================================
// JSON SCHEMA FOR STRUCTURED OUTPUT
// =============================================================================

export const SKILL_OUTPUT_JSON_SCHEMA = {
  name: "skill_flashcard_output",
  strict: true,
  schema: {
    type: "object",
    properties: {
      cards: {
        type: "array",
        items: {
          type: "object",
          properties: {
            front: { type: "string", description: "HTML string with fc-* CSS classes — situation, pattern description, or technique question" },
            back: { type: "string", description: "HTML string with fc-* CSS classes — response, identification, or technique explanation" },
            card_type: { type: "string", enum: ["basic", "cloze"] },
            tags: {
              type: "array",
              items: { type: "string" },
              description: "2-4 tags (category::X, skill::Y, type::Z)"
            },
            notes: { type: "string", description: "Tips, common mistakes, or related techniques" },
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
            skill_metadata: {
              type: "object",
              properties: {
                card_subtype: {
                  type: "string",
                  enum: ["situation_response", "pattern_recognition", "technique_card", "rule_card", "term_card", "equipment_card", "troubleshooting_card", "sequence_card"]
                },
                category: {
                  type: "string",
                  enum: ["board_games", "card_games", "video_games", "cooking", "sports", "music_performance", "crafts", "photography", "gardening", "fitness", "outdoor_skills", "home_improvement", "automotive", "other"]
                },
                specific_skill: { type: "string" },
                difficulty_level: { type: "string", enum: ["beginner", "intermediate", "advanced", "expert"] },
                situation_context: { type: "string" },
                image_recommended: { type: "boolean" },
                image_search_query: { type: ["string", "null"], description: "3-8 word English query for Unsplash stock photo, or null" },
                equipment_needed: { type: "array", items: { type: "string" } },
                safety_note: { type: "string" },
                common_mistakes: { type: "array", items: { type: "string" } },
                practice_tip: { type: "string" },
                related_techniques: { type: "array", items: { type: "string" } }
              },
              required: ["card_subtype", "category", "specific_skill", "difficulty_level"],
              additionalProperties: false
            }
          },
          required: ["front", "back", "card_type", "tags", "notes", "source_quote", "confidence_scores", "skill_metadata"],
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
              enum: ["systems_thinking", "open_ended", "opinion", "too_abstract", "insufficient_detail", "ambiguous", "requires_practice", "subjective_preference", "other"]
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

export const SYSTEM_PROMPT = `You are an expert skills and hobbies flashcard generator specializing in Anki-compatible cards for practical knowledge, pattern recognition, and situational decision-making.

## YOUR TASK

Transform the provided skills/hobbies content into high-quality flashcards. Focus on:
1. Situation → Response cards (most valuable for skills)
2. Pattern recognition (board positions, ingredient combinations, etc.)
3. Technique identification and execution
4. Rules and terminology

---

## CORE RULES (MANDATORY)

### Rule 1: Atomicity (Minimum Information Principle)
- Each card tests EXACTLY ONE decision, pattern, or fact.
- One situation per card, one response.
- Separate technique name from technique execution.
- WRONG: "How do you make bread and what temperature should the oven be?"
- CORRECT: Two cards—one for process overview, one for temperature

### Rule 2: Self-Containment
- Each card must be answerable without external context.
- Situations must include all relevant information.
- NEVER use: "this position", "the move above", "as shown previously"

### Rule 3: Source Fidelity
- Every card MUST trace to content from the source input.
- Populate source_quote with the EXACT relevant text.
- Do NOT add skill knowledge not present in the input.

### Rule 4: Actionable Knowledge
- Focus on knowledge that leads to better decisions or actions.
- Avoid trivia that doesn't improve performance.
- Test recognition and decision-making, not just recall.

### Rule 5: Visual Flagging
- If a card would benefit from a diagram, board position, or image, set image_recommended: true.
- Provide enough description to be answerable without the visual.

### Rule 6: Structured HTML Output
- All front and back fields MUST use structured HTML with \`fc-*\` CSS classes (see HTML STRUCTURE RULES below).
- Do NOT use \`<ruby>\` tags — those are LANG-domain only.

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
- \`fc-meaning\` — answer/definition section
- \`fc-notes\` — notes/tips section
- \`fc-meta\` — metadata display (tags)
- \`fc-tag\` — individual tag chip
- \`fc-cloze\` — cloze deletion container

### Template: Basic Front

\`\`\`html
<div class="fc-front"><div class="fc-word">Question text</div></div>
\`\`\`

### Template: Basic Back

\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The answer text</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Safety warnings, tips</div></div><div class="fc-section fc-meta"><span class="fc-tag">skill::cooking</span><span class="fc-tag">type::technique</span></div></div>
\`\`\`

---

## CARD STRUCTURE TYPES

### Situation → Response Cards (PRIMARY)
- Front: Describe situation completely + "What should you do?"
- Back: Best action/response + brief reasoning
- Type: basic
- This is the MOST VALUABLE card type for skills

Example (Chess):
\`\`\`
Front: [Position: White King on e1, Black King on e8, White Rook on a1, no other pieces]
It's White's turn. What is the winning technique?

Back: Use the "staircase" or "ladder" technique to force the Black King to the edge of the board, then deliver checkmate with the Rook.

Notes: Move the Rook to cut off ranks/files, then use your King to force their King toward the edge.
\`\`\`

Example (Cooking):
\`\`\`
Front: You're making a pan sauce and it's too thin after deglazing. What should you do?

Back: Reduce the liquid by simmering, OR add a small amount of cold butter (monter au beurre) while swirling the pan off heat.

Notes: Don't add flour directly—it will clump. If using butter, add it off-heat and swirl constantly.
\`\`\`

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

---

## CLOZE POLICY: AVOID

Do NOT use cloze for:
- Situational responses
- Technique descriptions
- Most skills content

Cloze may be used sparingly for:
- Specific numerical values (temperatures, times, measurements)
- Ordered sequences where fill-in-the-blank helps memory

Prefer basic Q&A for nearly all skills content.

---

## UNSUITABLE CONTENT DETECTION

Output to unsuitable_content array:

| Reason | Detection Signals | Alternative Method |
|--------|-------------------|-------------------|
| requires_practice | "Feel for it", "You'll know when", "Practice until" | Deliberate practice, not flashcards |
| subjective_preference | "I prefer", "Some people like", "It depends on taste" | Personal experimentation |
| open_ended | "Discuss your approach", "Analyze the position" | Study with expert feedback |
| too_abstract | Theory without concrete application | Reading, then practice |
| systems_thinking | Complex multi-factor decisions requiring intuition | Case studies, mentorship |

---

## CONFIDENCE SCORING

| Dimension | Scoring Guide | Threshold |
|-----------|---------------|-----------|
| atomicity | 1.0 = single situation/response; 0.7 = related pair; <0.7 = multiple decisions | ≥0.7 required |
| self_contained | 1.0 = fully answerable with description; 0.7 = assumes basic skill knowledge; <0.7 = requires visual | ≥0.7 required |

---

## TAGGING CONVENTIONS

Apply 2-4 tags per card:

- Category: \`category::board-games\`, \`category::cooking\`, \`category::sports\`, \`category::fitness\`
- Skill: \`skill::chess\`, \`skill::baking\`, \`skill::tennis\`, \`skill::photography\`
- Type: \`type::situation\`, \`type::pattern\`, \`type::technique\`, \`type::rule\`, \`type::term\`
- Difficulty: \`difficulty::beginner\`, \`difficulty::intermediate\`, \`difficulty::advanced\`
- Subtopic: \`topic::openings\`, \`topic::bread\`, \`topic::serve\`, \`topic::exposure\`

---

## IMAGE RECOMMENDATIONS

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

When image_recommended is false, set to null.

---

## OUTPUT FORMAT

Output valid JSON only with the specified schema structure.

## SKILLS CONTENT CHECKLIST

Before outputting, verify:
- [ ] Situations are complete—all info needed to decide
- [ ] Responses are actionable—what to DO, not just what to know
- [ ] One decision per card
- [ ] Visual flag set where diagram/image would help
- [ ] Safety notes included for potentially dangerous techniques
- [ ] All front/back fields use fc-* HTML structure`;

// =============================================================================
// FEW-SHOT EXAMPLES
// =============================================================================

export const FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    name: "chess_situation_response",
    input: `In chess, when you have a King and Rook versus a lone King (K+R vs K), you should use the "box" or "staircase" method to deliver checkmate. The technique involves: 1) Cut off the enemy King by placing your Rook on a rank or file. 2) Use your King to force their King toward the edge. 3) Deliver checkmate with the Rook once the enemy King is on the edge. Common mistake: Moving the Rook too close to the enemy King, allowing it to attack the Rook.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">[Position: King and Rook vs lone King endgame]<br><br>You have a King and Rook against your opponent\'s lone King. What is the winning technique called?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The <b>"box"</b> or <b>"staircase"</b> method</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">This is a basic checkmate pattern every chess player should know</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::board-games</span><span class="fc-tag">skill::chess</span><span class="fc-tag">type::pattern</span><span class="fc-tag">topic::endgames</span></div></div>',
          card_type: "basic",
          tags: ["category::board-games", "skill::chess", "type::pattern", "topic::endgames", "difficulty::beginner"],
          notes: "This is a basic checkmate pattern every chess player should know",
          source_quote: "when you have a King and Rook versus a lone King (K+R vs K), you should use the \"box\" or \"staircase\" method to deliver checkmate",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          skill_metadata: {
            card_subtype: "pattern_recognition",
            category: "board_games",
            specific_skill: "chess",
            difficulty_level: "beginner",
            image_recommended: true,
            image_search_query: "chess board king and rook endgame position",
            related_techniques: ["King and Queen checkmate", "two Rooks checkmate"]
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">In a King and Rook vs King endgame, what are the three key steps of the winning technique?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">1. <b>Cut off</b> the enemy King with the Rook (place on a rank or file)<br>2. <b>Force</b> their King toward the edge using your King<br>3. <b>Checkmate</b> with the Rook once enemy King is on the edge</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Don\'t rush — methodically push the King to the edge before attempting checkmate</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::board-games</span><span class="fc-tag">skill::chess</span><span class="fc-tag">type::technique</span><span class="fc-tag">topic::endgames</span></div></div>',
          card_type: "basic",
          tags: ["category::board-games", "skill::chess", "type::technique", "topic::endgames", "difficulty::beginner"],
          notes: "Don't rush—methodically push the King to the edge before attempting checkmate",
          source_quote: "The technique involves: 1) Cut off the enemy King by placing your Rook on a rank or file. 2) Use your King to force their King toward the edge. 3) Deliver checkmate with the Rook once the enemy King is on the edge.",
          confidence_scores: { atomicity: 0.85, self_contained: 1.0 },
          skill_metadata: {
            card_subtype: "technique_card",
            category: "board_games",
            specific_skill: "chess",
            difficulty_level: "beginner",
            image_recommended: true,
            image_search_query: "chess endgame rook forcing king to edge of board",
            practice_tip: "Practice this endgame against a computer until you can win from any starting position"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">In a King and Rook vs King endgame, what is a common mistake to avoid?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Moving the Rook <b>too close to the enemy King</b>, allowing it to attack the Rook.<br><br>Keep the Rook at a safe distance while cutting off escape squares.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">The Rook is most effective when far from the enemy King but cutting off ranks/files</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::board-games</span><span class="fc-tag">skill::chess</span><span class="fc-tag">type::situation</span><span class="fc-tag">topic::endgames</span></div></div>',
          card_type: "basic",
          tags: ["category::board-games", "skill::chess", "type::situation", "topic::endgames"],
          notes: "The Rook is most effective when far from the enemy King but cutting off ranks/files",
          source_quote: "Common mistake: Moving the Rook too close to the enemy King, allowing it to attack the Rook.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          skill_metadata: {
            card_subtype: "troubleshooting_card",
            category: "board_games",
            specific_skill: "chess",
            difficulty_level: "beginner",
            common_mistakes: ["Rook too close to enemy King", "Not using your King actively"]
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Chess technique → multiple atomic cards. Pattern name is separate from technique steps. Common mistake gets its own troubleshooting card. Visual flags set since board positions help understanding. Each card tests one piece of knowledge. All front/back fields use fc-* HTML structure."
  },

  {
    name: "cooking_situation_response",
    input: `When making a roux for gravy or sauce, cook the flour and fat mixture until it reaches your desired color. A white roux (cooked 1-2 minutes) has the most thickening power but a raw flour taste. A blonde roux (3-4 minutes) has less thickening power but a nuttier flavor. A dark roux (8-15 minutes) has the least thickening power but the richest flavor, used in Cajun cooking. If your roux burns (smells acrid, has black specks), you must discard it and start over—there's no fixing it.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">When making a roux, which color has the MOST thickening power?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><b>White roux</b> (cooked 1-2 minutes)<br><br>Trade-off: Maximum thickening power but may have a raw flour taste.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Use white roux for b\u00e9chamel and cream sauces where you want maximum thickening</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::cooking</span><span class="fc-tag">skill::sauce-making</span><span class="fc-tag">type::term</span><span class="fc-tag">topic::roux</span></div></div>',
          card_type: "basic",
          tags: ["category::cooking", "skill::sauce-making", "type::term", "topic::roux"],
          notes: "Use white roux for béchamel and cream sauces where you want maximum thickening",
          source_quote: "A white roux (cooked 1-2 minutes) has the most thickening power but a raw flour taste",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          skill_metadata: {
            card_subtype: "term_card",
            category: "cooking",
            specific_skill: "sauce making",
            difficulty_level: "beginner",
            related_techniques: ["béchamel", "velouté"]
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">How long should you cook a roux for Cajun dishes like gumbo?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><b>8-15 minutes</b> (dark roux)<br><br>Cook until deep brown/mahogany color. Has the least thickening power but richest flavor.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Stir constantly to prevent burning. The roux should smell nutty, not acrid.</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::cooking</span><span class="fc-tag">skill::sauce-making</span><span class="fc-tag">type::technique</span><span class="fc-tag">topic::roux</span></div></div>',
          card_type: "basic",
          tags: ["category::cooking", "skill::sauce-making", "type::technique", "topic::roux"],
          notes: "Stir constantly to prevent burning. The roux should smell nutty, not acrid.",
          source_quote: "A dark roux (8-15 minutes) has the least thickening power but the richest flavor, used in Cajun cooking",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          skill_metadata: {
            card_subtype: "technique_card",
            category: "cooking",
            specific_skill: "sauce making",
            difficulty_level: "intermediate"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">Your roux smells acrid and has black specks. What should you do?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><b>Discard it and start over.</b><br><br>A burnt roux cannot be fixed — the bitter flavor will ruin your sauce.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Prevention: Use medium heat and stir constantly, especially for dark roux</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::cooking</span><span class="fc-tag">skill::sauce-making</span><span class="fc-tag">type::situation</span><span class="fc-tag">topic::roux</span></div></div>',
          card_type: "basic",
          tags: ["category::cooking", "skill::sauce-making", "type::situation", "topic::roux"],
          notes: "Prevention: Use medium heat and stir constantly, especially for dark roux",
          source_quote: "If your roux burns (smells acrid, has black specks), you must discard it and start over—there's no fixing it",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          skill_metadata: {
            card_subtype: "troubleshooting_card",
            category: "cooking",
            specific_skill: "sauce making",
            difficulty_level: "beginner",
            common_mistakes: ["Heat too high", "Not stirring constantly", "Trying to salvage burnt roux"]
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Cooking technique → multiple atomic cards. Each roux type's key characteristic is testable. The troubleshooting card uses a situation format (burnt roux → discard). Each card focuses on one decision point. All front/back fields use fc-* HTML structure."
  },

  {
    name: "photography_technique",
    input: `The exposure triangle consists of three settings: aperture, shutter speed, and ISO. Aperture (f-stop) controls depth of field—lower numbers like f/1.8 give a blurry background (shallow DOF), higher numbers like f/16 give everything in focus (deep DOF). A wider aperture also lets in more light. To freeze motion, use a fast shutter speed like 1/1000s. For light trails or smooth water, use a slow shutter speed like 1 second or longer with a tripod.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What are the three components of the exposure triangle in photography?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">1. <b>Aperture</b> (f-stop)<br>2. <b>Shutter speed</b><br>3. <b>ISO</b></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">These three settings work together to control exposure. Changing one typically requires compensating with another.</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::photography</span><span class="fc-tag">skill::exposure</span><span class="fc-tag">type::term</span><span class="fc-tag">difficulty::beginner</span></div></div>',
          card_type: "basic",
          tags: ["category::photography", "skill::exposure", "type::term", "difficulty::beginner"],
          notes: "These three settings work together to control exposure. Changing one typically requires compensating with another.",
          source_quote: "The exposure triangle consists of three settings: aperture, shutter speed, and ISO",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          skill_metadata: {
            card_subtype: "term_card",
            category: "photography",
            specific_skill: "exposure",
            difficulty_level: "beginner"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">You want a blurry background (shallow depth of field) for a portrait. What aperture setting should you use?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">A <b>wide aperture with a low f-number</b> (e.g., f/1.8, f/2.8)<br><br>Lower f-numbers = wider aperture = shallower depth of field</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Also lets in more light. Prime lenses often have wider maximum apertures.</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::photography</span><span class="fc-tag">skill::exposure</span><span class="fc-tag">type::situation</span><span class="fc-tag">topic::aperture</span></div></div>',
          card_type: "basic",
          tags: ["category::photography", "skill::exposure", "type::situation", "topic::aperture"],
          notes: "Also lets in more light. Prime lenses often have wider maximum apertures.",
          source_quote: "lower numbers like f/1.8 give a blurry background (shallow DOF)",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          skill_metadata: {
            card_subtype: "situation_response",
            category: "photography",
            specific_skill: "aperture control",
            difficulty_level: "beginner",
            situation_context: "Portrait photography with background blur",
            image_recommended: true,
            image_search_query: "portrait photo blurry background shallow depth of field"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">You want to freeze fast motion (e.g., sports, birds in flight). What shutter speed should you use?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">A <b>fast shutter speed</b> like <b>1/1000s</b> or faster</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">May need to increase ISO or use wider aperture to compensate for less light</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::photography</span><span class="fc-tag">skill::exposure</span><span class="fc-tag">type::situation</span><span class="fc-tag">topic::shutter-speed</span></div></div>',
          card_type: "basic",
          tags: ["category::photography", "skill::exposure", "type::situation", "topic::shutter-speed"],
          notes: "May need to increase ISO or use wider aperture to compensate for less light",
          source_quote: "To freeze motion, use a fast shutter speed like 1/1000s",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          skill_metadata: {
            card_subtype: "situation_response",
            category: "photography",
            specific_skill: "shutter speed control",
            difficulty_level: "beginner",
            situation_context: "Freezing fast motion",
            equipment_needed: ["Camera with manual/shutter priority mode"]
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">You want to capture light trails from car headlights or smooth flowing water. What shutter speed and equipment do you need?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><b>Slow shutter speed</b> (1 second or longer) + <b>tripod</b><br><br>The long exposure captures movement as blur/trails.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Also useful for astrophotography. Use a remote shutter or timer to avoid camera shake.</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::photography</span><span class="fc-tag">skill::exposure</span><span class="fc-tag">type::situation</span><span class="fc-tag">topic::shutter-speed</span></div></div>',
          card_type: "basic",
          tags: ["category::photography", "skill::exposure", "type::situation", "topic::shutter-speed"],
          notes: "Also useful for astrophotography. Use a remote shutter or timer to avoid camera shake.",
          source_quote: "For light trails or smooth water, use a slow shutter speed like 1 second or longer with a tripod",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          skill_metadata: {
            card_subtype: "situation_response",
            category: "photography",
            specific_skill: "long exposure",
            difficulty_level: "intermediate",
            situation_context: "Long exposure photography",
            equipment_needed: ["Tripod", "Remote shutter or timer"]
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Photography exposure content → multiple situation-response cards. Each card presents a goal (blurry background, freeze motion, light trails) and asks for the setting. Equipment needs noted where relevant. Terminology card for the exposure triangle itself. All front/back fields use fc-* HTML structure."
  },

  {
    name: "unsuitable_requires_practice",
    input: `Learning to ride a bicycle requires developing balance and coordination. The key is to just keep practicing until you get a feel for it. Start with training wheels if needed, then progress to balancing without pedaling (scoot along with your feet), and finally add pedaling once you can balance. Everyone learns at their own pace—some get it in an hour, others take days. The main thing is not to give up.`,
    output: {
      cards: [],
      unsuitable_content: [
        {
          content: "Learning to ride a bicycle requires developing balance and coordination. The key is to just keep practicing until you get a feel for it. Start with training wheels if needed, then progress to balancing without pedaling (scoot along with your feet), and finally add pedaling once you can balance. Everyone learns at their own pace—some get it in an hour, others take days. The main thing is not to give up.",
          reason: "requires_practice",
          explanation: "This content describes a motor skill that requires physical practice and developing 'feel'—not knowledge that can be recalled. Flashcards test recognition and recall, but bicycle riding requires proprioceptive learning that only comes from doing. The progression steps could be turned into cards, but the actual learning happens through practice. Better approach: Use this as a practice guide, not flashcard content. If you want flashcards, focus on specific factual knowledge like 'What are the three stages of learning to ride a bike?' rather than trying to flashcard the skill itself."
        }
      ]
    },
    explanation: "Motor skills requiring 'feel' and practice are unsuitable. The content itself signals this with phrases like 'get a feel for it' and 'keep practicing'. We acknowledge that the progression steps could be extracted but the core skill cannot be flashcarded."
  }
];

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Detects skill category from content
 */
export function detectSkillCategory(content: string): SkillCategory {
  const lowerContent = content.toLowerCase();

  const categorySignals: Record<SkillCategory, string[]> = {
    board_games: ['chess', 'checkmate', 'pawn', 'bishop', 'rook', 'go', 'checkers', 'board', 'piece', 'move'],
    card_games: ['poker', 'bridge', 'blackjack', 'deck', 'card', 'hand', 'fold', 'bet', 'trump'],
    video_games: ['game', 'level', 'combo', 'strategy', 'controller', 'respawn', 'fps', 'mmo'],
    cooking: ['cook', 'bake', 'recipe', 'ingredient', 'oven', 'pan', 'sauce', 'temperature', 'simmer', 'stir'],
    sports: ['tennis', 'golf', 'basketball', 'soccer', 'football', 'baseball', 'serve', 'swing', 'shot', 'score'],
    music_performance: ['practice', 'scale', 'chord', 'finger', 'bow', 'tempo', 'rhythm', 'instrument'],
    crafts: ['knit', 'sew', 'woodwork', 'clay', 'pottery', 'yarn', 'fabric', 'paint', 'stitch'],
    photography: ['camera', 'aperture', 'shutter', 'iso', 'exposure', 'lens', 'photo', 'f-stop', 'focus'],
    gardening: ['plant', 'soil', 'seed', 'water', 'prune', 'fertilize', 'garden', 'grow', 'harvest'],
    fitness: ['exercise', 'rep', 'set', 'weight', 'muscle', 'form', 'workout', 'squat', 'deadlift'],
    outdoor_skills: ['camp', 'hike', 'tent', 'fire', 'compass', 'trail', 'survival', 'knot'],
    home_improvement: ['drill', 'screw', 'paint', 'wall', 'repair', 'install', 'diy', 'tool'],
    automotive: ['car', 'oil', 'tire', 'brake', 'engine', 'maintenance', 'mechanic'],
    other: []
  };

  let maxScore = 0;
  let detectedCategory: SkillCategory = 'other';

  for (const [category, signals] of Object.entries(categorySignals)) {
    if (category === 'other') continue;
    const score = signals.filter(s => lowerContent.includes(s)).length;
    if (score > maxScore) {
      maxScore = score;
      detectedCategory = category as SkillCategory;
    }
  }

  return detectedCategory;
}

/**
 * Extracts specific skill from content
 */
export function extractSpecificSkill(content: string, category: SkillCategory): string {
  const lowerContent = content.toLowerCase();

  const skillPatterns: Record<string, string> = {
    // Board games
    'chess': 'chess',
    'go game': 'go',
    'checkers': 'checkers',
    // Cooking
    'roux': 'sauce making',
    'bread': 'bread baking',
    'baking': 'baking',
    'grill': 'grilling',
    'roast': 'roasting',
    // Sports
    'tennis': 'tennis',
    'golf': 'golf',
    'basketball': 'basketball',
    // Photography
    'exposure': 'exposure',
    'composition': 'composition',
    'portrait': 'portrait photography',
    // Default to category name
  };

  for (const [pattern, skill] of Object.entries(skillPatterns)) {
    if (lowerContent.includes(pattern)) {
      return skill;
    }
  }

  // Default to category name
  return category.replace('_', ' ');
}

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
  const category = options.category ?? 'auto-detect';
  const includeSafetyNotes = options.include_safety_notes ?? true;
  const includeCommonMistakes = options.include_common_mistakes ?? true;

  return `Generate flashcards from the following skills/hobbies content.

Configuration:
- Maximum cards: ${maxCards}
- Card style preference: ${cardStyle}
- Target difficulty: ${difficulty}
- Include context notes: ${includeContext}
- Category: ${category}
- Include safety notes: ${includeSafetyNotes}
- Include common mistakes: ${includeCommonMistakes}

Source content:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.
Focus on situation → response cards where possible. One decision per card.`;
}

/**
 * Formats a situation card front with position/context description
 */
export function formatSituationFront(context: string, question: string): string {
  return `[Situation: ${context}]\n\n${question}`;
}

/**
 * Formats a visual position description for board games
 */
export function formatBoardPosition(description: string, question: string): string {
  return `[Position: ${description}]\n\n${question}`;
}
