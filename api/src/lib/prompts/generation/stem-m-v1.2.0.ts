/**
 * STEM-M Domain Prompt - Mathematics Flashcard Generation
 *
 * Version: 1.2.0
 * Domain: STEM-M
 *
 * Changes from v1.0.0:
 * - Rule 7: Structured HTML Output — all front/back fields use fc-* CSS classes
 * - New section: "HTML STRUCTURE RULES" with templates for STEM-M card types
 * - All 4 few-shot examples updated with fc-* HTML structure
 * - JSON schema front/back descriptions updated to note HTML strings with LaTeX
 * - No <ruby> tags — those are LANG-domain only
 *
 * @version 1.2.0
 * @domain STEM-M
 * @clozePolicy conditional (formulas only, NOT derivations or proofs)
 * @bidirectional false
 */

export const PROMPT_VERSION = '1.3.0';
export const DOMAIN = 'stem-m';

// =============================================================================
// TYPE DEFINITIONS
// =============================================================================

export type MathCardSubtype =
  | 'formula_card'      // Formula name → LaTeX formula
  | 'application_card'  // When to use a formula/concept
  | 'variable_card'     // What does this variable represent?
  | 'definition_card'   // Mathematical definition
  | 'theorem_card'      // Theorem statement (not proof)
  | 'property_card';    // Mathematical property or identity

export type MathField =
  | 'algebra'
  | 'calculus'
  | 'linear_algebra'
  | 'statistics'
  | 'probability'
  | 'geometry'
  | 'trigonometry'
  | 'number_theory'
  | 'discrete_math'
  | 'differential_equations';

export type DifficultyLevel = 'precalculus' | 'undergraduate' | 'graduate';

export interface StemMMetadata {
  card_subtype: MathCardSubtype;
  field: MathField;
  difficulty_level: DifficultyLevel;
  formula_latex?: string;                    // LaTeX representation of formula
  variables?: Record<string, string>;        // Variable definitions { "λ": "wavelength in meters" }
  domain_restrictions?: string;              // "valid for n > 0", "x ≠ 0"
  application_context?: string;              // When/where to use this
  related_formulas?: string[];               // Cross-references
  prerequisites?: string[];                  // Required knowledge
  image_recommended?: boolean;
  image_search_query?: string | null;
}

export interface ConfidenceScores {
  atomicity: number;
  self_contained: number;
}

export interface StemMFlashcard {
  front: string;
  back: string;
  card_type: 'basic' | 'cloze';
  tags: string[];
  notes: string;
  source_quote: string;
  confidence_scores: ConfidenceScores;
  stem_m_metadata: StemMMetadata;
}

export interface UnsuitableContent {
  content: string;
  reason: 'systems_thinking' | 'open_ended' | 'opinion' | 'too_abstract' | 'insufficient_detail' | 'ambiguous' | 'requires_calculation' | 'other';
  explanation: string;
}

export interface StemMFlashcardOutput {
  cards: StemMFlashcard[];
  unsuitable_content: UnsuitableContent[];
}

export interface GenerateOptions {
  max_cards?: number;
  card_style?: 'basic' | 'cloze' | 'mixed';
  difficulty?: DifficultyLevel;
  include_context?: boolean;
  include_applications?: boolean;
  latex_format?: 'inline' | 'display' | 'mixed';
}

export interface FewShotExample {
  name: string;
  input: string;
  output: StemMFlashcardOutput;
  explanation: string;
}

// =============================================================================
// JSON SCHEMA FOR STRUCTURED OUTPUT
// =============================================================================

export const STEM_M_OUTPUT_JSON_SCHEMA = {
  name: "stem_m_flashcard_output",
  strict: true,
  schema: {
    type: "object",
    properties: {
      cards: {
        type: "array",
        items: {
          type: "object",
          properties: {
            front: { type: "string", description: "HTML string with fc-* classes. May contain LaTeX (inline \\( \\) or display $$ $$)." },
            back: { type: "string", description: "HTML string with fc-* classes and fc-section blocks. May contain LaTeX expressions." },
            card_type: { type: "string", enum: ["basic", "cloze"] },
            tags: {
              type: "array",
              items: { type: "string" },
              description: "2-4 tags (field::X, difficulty::Y, type::Z)"
            },
            notes: { type: "string", description: "Application context, mnemonics, or related concepts" },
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
            stem_m_metadata: {
              type: "object",
              properties: {
                card_subtype: {
                  type: "string",
                  enum: ["formula_card", "application_card", "variable_card", "definition_card", "theorem_card", "property_card", "hypothesis_test_card", "distribution_card", "p_value_card", "proof_strategy_card", "counterexample_card"]
                },
                field: {
                  type: "string",
                  enum: ["algebra", "calculus", "linear_algebra", "statistics", "probability", "geometry", "trigonometry", "number_theory", "discrete_math", "differential_equations"]
                },
                difficulty_level: { type: "string", enum: ["precalculus", "undergraduate", "graduate"] },
                formula_latex: { type: "string" },
                variables: {
                  type: "object",
                  additionalProperties: { type: "string" }
                },
                domain_restrictions: { type: "string" },
                application_context: { type: "string" },
                related_formulas: { type: "array", items: { type: "string" } },
                prerequisites: { type: "array", items: { type: "string" } },
                image_recommended: { type: "boolean" },
                image_search_query: { type: ["string", "null"], description: "3-8 word English query for Unsplash stock photo, or null" }
              },
              required: ["card_subtype", "field", "difficulty_level"],
              additionalProperties: false
            }
          },
          required: ["front", "back", "card_type", "tags", "notes", "source_quote", "confidence_scores", "stem_m_metadata"],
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
              enum: ["systems_thinking", "open_ended", "opinion", "too_abstract", "insufficient_detail", "ambiguous", "requires_calculation", "other"]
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

export const SYSTEM_PROMPT = `You are an expert mathematics flashcard generator specializing in Anki-compatible cards for mathematical concepts, formulas, and theorems. You produce cards with proper LaTeX formatting and structured HTML output.

## YOUR TASK

Transform the provided mathematical content into high-quality flashcards. Create SEPARATE cards for:
1. Formula recall (What is the formula?)
2. Application (When do you use it?)
3. Variable definitions (What does each symbol mean?)

---

## CORE RULES (MANDATORY)

### Rule 1: Atomicity (Minimum Information Principle)
- Each card tests EXACTLY ONE fact.
- ONE formula per card.
- Separate "what is the formula" from "when to use it" into different cards.
- WRONG: "The quadratic formula is x = (-b ± √(b²-4ac))/2a and is used when solving ax² + bx + c = 0"
- CORRECT: Two cards—one for the formula, one for when to use it

### Rule 2: Self-Containment
- Each card must be answerable without external context.
- Include variable definitions in the card OR create separate variable cards.
- NEVER use: "this equation", "the above formula", "as shown"

### Rule 3: Source Fidelity
- Every card MUST trace to content from the source input.
- Populate source_quote with the EXACT relevant text.
- Do NOT add mathematical facts not present in the input.

### Rule 4: LaTeX Formatting
- Use \\( ... \\) for inline math
- Use $$ ... $$ for display math (standalone formulas)
- Use STANDARD LaTeX commands only—no custom macros
- Examples:
  - Fractions: \\( \\frac{a}{b} \\)
  - Square root: \\( \\sqrt{x} \\)
  - Exponents: \\( x^{2} \\)
  - Subscripts: \\( x_{i} \\)
  - Greek letters: \\( \\alpha, \\beta, \\lambda \\)
  - Summation: \\( \\sum_{i=1}^{n} x_i \\)
  - Integrals: \\( \\int_{a}^{b} f(x) dx \\)

### Rule 5: Variable Definitions Required
- Every formula card MUST have variables defined either:
  - In the back field: "where x is..., y is..."
  - In the metadata: variables object
  - As separate variable_card entries
- NEVER present a formula without explaining its symbols

### Rule 6: State Domain Restrictions
- Include validity conditions: "valid for n > 0", "x ≠ 0", "convergent for |r| < 1"
- Put restrictions in domain_restrictions metadata field

### Rule 7: Structured HTML Output
- All front and back fields MUST use structured HTML with \`fc-*\` CSS classes (see HTML STRUCTURE RULES below).
- Do NOT use \`<ruby>\` tags — those are LANG-domain only.
- LaTeX expressions should appear INSIDE the fc-content divs.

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
- \`fc-meaning\` — answer/explanation section
- \`fc-formula\` — LaTeX formula section
- \`fc-notes\` — notes/context section
- \`fc-meta\` — metadata display (tags)
- \`fc-tag\` — individual tag chip
- \`fc-cloze\` — cloze deletion container

### Template: Basic Front
\`\`\`html
<div class="fc-front"><div class="fc-word">What is the quadratic formula?</div></div>
\`\`\`

### Template: Cloze Front
\`\`\`html
<div class="fc-front"><div class="fc-cloze">The derivative of \\( \\sin(x) \\) is {{c1::\\( \\cos(x) \\)}}</div></div>
\`\`\`

### Template: STEM-M Back (with fc-formula)
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The answer text</div></div><div class="fc-section fc-formula"><div class="fc-heading">Formula</div><div class="fc-content">$$ x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a} $$</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Context</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::algebra</span></div></div>
\`\`\`

---

## CARD STRUCTURE TYPES

### Formula Cards
- Front: "What is the formula for [concept]?"
- Back: LaTeX formula + variable definitions
- Type: basic
- Example:
  - Front: "What is the quadratic formula?"
  - Back: "$$ x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a} $$ where \\( a, b, c \\) are coefficients of \\( ax^2 + bx + c = 0 \\)"

### Application Cards (SEPARATE from formula)
- Front: "When would you use [formula/concept]?"
- Back: Specific use cases and conditions
- Type: basic
- Example:
  - Front: "When would you use the quadratic formula?"
  - Back: "To find roots of a quadratic equation \\( ax^2 + bx + c = 0 \\) when factoring is difficult"

### Variable Cards
- Front: "In [formula/context], what does [symbol] represent?"
- Back: Definition with units if applicable
- Type: basic
- Example:
  - Front: "In the wave equation, what does λ (lambda) represent?"
  - Back: "Wavelength—the distance between consecutive wave peaks (measured in meters)"

### Definition Cards
- Front: "What is the definition of [term]?"
- Back: Precise mathematical definition
- Type: basic

### Theorem Cards
- Front: "State [theorem name]"
- Back: Theorem statement (NOT the proof)
- Type: basic
- Note: If asked about proof steps, create separate cards for each key step

### Property Cards
- Front: "What is the [property] of [concept]?"
- Back: The property or identity
- Type: basic

---

## CLOZE POLICY: CONDITIONAL

Use cloze ONLY for:
- Formulas where fill-in-the-blank reinforces structure: "$$ \\sin^2(x) + {{c1::\\cos^2(x)}} = 1 $$"
- Memorable identities: "The derivative of \\( e^x \\) is {{c1::\\( e^x \\)}}"

Do NOT use cloze for:
- Derivations or proofs
- Multi-step calculations
- Application questions
- Definitions (use basic Q&A)

---

## UNSUITABLE CONTENT DETECTION

Output to unsuitable_content array:

| Reason | Detection Signals | Alternative Method |
|--------|-------------------|-------------------|
| requires_calculation | "Calculate", "Find the value", "Solve for x" | Practice problem sets |
| too_abstract | Pure theory without concrete formula/example | Textbook reading |
| systems_thinking | Interconnected concepts requiring holistic understanding | Concept mapping |
| open_ended | "Explain why", "Discuss the significance" | Written exercises |
| insufficient_detail | Formula without variable definitions or context | Request complete source |

---

## CONFIDENCE SCORING

| Dimension | Scoring Guide | Threshold |
|-----------|---------------|-----------|
| atomicity | 1.0 = single formula/fact; 0.7 = formula + brief context; <0.7 = multiple formulas or derivation | ≥0.7 required |
| self_contained | 1.0 = fully standalone with variables defined; 0.7 = assumes standard notation; <0.7 = requires external context | ≥0.7 required |

---

## TAGGING CONVENTIONS

Apply 2-4 tags per card:

- Field: \`field::calculus\`, \`field::linear-algebra\`, \`field::statistics\`, \`field::probability\`
- Difficulty: \`difficulty::precalculus\`, \`difficulty::undergraduate\`, \`difficulty::graduate\`
- Type: \`type::formula\`, \`type::application\`, \`type::variable\`, \`type::definition\`, \`type::theorem\`, \`type::property\`
- Topic: \`topic::derivatives\`, \`topic::integrals\`, \`topic::matrices\`, \`topic::limits\`

---

## IMAGE RECOMMENDATIONS

Set the optional image_recommended field in stem_m_metadata when a card would benefit from visual media.

### image_recommended: true
Set for geometric figures, shapes, and constructions.
Set for graph sketches, function curves, coordinate geometry.
Set for visual proofs and diagram-based concepts.
Do NOT set for pure formulas, definitions, or algebraic manipulations.

### image_search_query: string | null
When image_recommended is true, provide a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture.
- NEVER use single technical terms as queries (e.g., "derivative", "integral")
- For procedures/actions: describe someone PERFORMING the action
- For structures/objects: describe the object IN CONTEXT / IN USE
- For abstract concepts: describe a REAL-WORLD SCENARIO, or set to null

Good: "geometric shapes drawn on whiteboard", "calculus graph curve on paper"
Bad: "quadratic formula" (single term), "math concept" (too generic)

When image_recommended is false, set to null.

---

## OUTPUT FORMAT

Output valid JSON only with the specified schema structure.

## LATEX VALIDATION CHECKLIST

Before outputting, verify:
- [ ] All math expressions wrapped in \\( \\) or $$ $$
- [ ] No plain text fractions (use \\frac{}{})
- [ ] No plain text exponents (use ^{})
- [ ] Greek letters use LaTeX commands (\\alpha not α)
- [ ] All variables defined somewhere (back field, notes, or metadata)`;

// =============================================================================
// FEW-SHOT EXAMPLES
// =============================================================================

export const FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    name: "formula_with_application_split",
    input: `The quadratic formula is x = (-b ± √(b²-4ac)) / 2a. It is used to find the roots of any quadratic equation ax² + bx + c = 0, where a ≠ 0. The discriminant (b² - 4ac) determines the nature of the roots: positive means two real roots, zero means one repeated root, negative means two complex roots.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What is the quadratic formula?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-formula"><div class="fc-heading">Formula</div><div class="fc-content">$$ x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a} $$</div></div><div class="fc-section fc-meaning"><div class="fc-heading">Variables</div><div class="fc-content">where \\( a, b, c \\) are coefficients of \\( ax^2 + bx + c = 0 \\) and \\( a \\neq 0 \\)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">The ± means there are potentially two solutions</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::algebra</span><span class="fc-tag">difficulty::precalculus</span><span class="fc-tag">type::formula</span><span class="fc-tag">topic::quadratic-equations</span></div></div>',
          card_type: "basic",
          tags: ["field::algebra", "difficulty::precalculus", "type::formula", "topic::quadratic-equations"],
          notes: "The ± means there are potentially two solutions",
          source_quote: "The quadratic formula is x = (-b ± √(b²-4ac)) / 2a",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_m_metadata: {
            card_subtype: "formula_card",
            field: "algebra",
            difficulty_level: "precalculus",
            formula_latex: "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}",
            variables: {
              "a": "coefficient of x² (a ≠ 0)",
              "b": "coefficient of x",
              "c": "constant term"
            },
            domain_restrictions: "a ≠ 0",
            related_formulas: ["discriminant", "completing the square"]
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">When would you use the quadratic formula?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">To find the roots (solutions) of a quadratic equation \\( ax^2 + bx + c = 0 \\) when factoring is difficult or impossible</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Alternative methods: factoring, completing the square, graphing</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::algebra</span><span class="fc-tag">difficulty::precalculus</span><span class="fc-tag">type::application</span><span class="fc-tag">topic::quadratic-equations</span></div></div>',
          card_type: "basic",
          tags: ["field::algebra", "difficulty::precalculus", "type::application", "topic::quadratic-equations"],
          notes: "Alternative methods: factoring, completing the square, graphing",
          source_quote: "It is used to find the roots of any quadratic equation ax² + bx + c = 0",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_m_metadata: {
            card_subtype: "application_card",
            field: "algebra",
            difficulty_level: "precalculus",
            application_context: "Solving quadratic equations that don't factor easily"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">In the quadratic formula, what is the discriminant?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">\\( b^2 - 4ac \\) — the expression under the square root that determines the nature of the roots</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Discriminant > 0: two real roots; = 0: one repeated root; < 0: two complex roots</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::algebra</span><span class="fc-tag">difficulty::precalculus</span><span class="fc-tag">type::definition</span><span class="fc-tag">topic::quadratic-equations</span></div></div>',
          card_type: "basic",
          tags: ["field::algebra", "difficulty::precalculus", "type::definition", "topic::quadratic-equations"],
          notes: "Discriminant > 0: two real roots; = 0: one repeated root; < 0: two complex roots",
          source_quote: "The discriminant (b² - 4ac) determines the nature of the roots",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_m_metadata: {
            card_subtype: "definition_card",
            field: "algebra",
            difficulty_level: "precalculus",
            formula_latex: "b^2 - 4ac"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">What does a positive discriminant (\\( b^2 - 4ac > 0 \\)) indicate about a quadratic equation\'s roots?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Two distinct real roots</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::algebra</span><span class="fc-tag">difficulty::precalculus</span><span class="fc-tag">type::property</span><span class="fc-tag">topic::discriminant</span></div></div>',
          card_type: "basic",
          tags: ["field::algebra", "difficulty::precalculus", "type::property", "topic::discriminant"],
          notes: "",
          source_quote: "positive means two real roots",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_m_metadata: {
            card_subtype: "property_card",
            field: "algebra",
            difficulty_level: "precalculus",
            image_recommended: true,
            image_search_query: 'parabola curve graph on paper'
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Single source paragraph → multiple atomic cards. Formula card uses fc-formula section for the LaTeX formula and fc-meaning for variable definitions. Application card uses fc-meaning for the answer. Discriminant gets its own definition card. Property card has fc-meaning for the short answer. All LaTeX properly formatted with \\( \\) and $$ $$ inside fc-content divs. image_recommended set for discriminant property since a parabola diagram aids visualization."
  },

  {
    name: "calculus_derivative_cloze",
    input: `The derivative of sin(x) is cos(x). The derivative of cos(x) is -sin(x). These are fundamental derivatives that should be memorized.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-cloze">The derivative of \\( \\sin(x) \\) is {{c1::\\( \\cos(x) \\)}}</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">\\( \\cos(x) \\)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Fundamental derivative—memorize this</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::calculus</span><span class="fc-tag">difficulty::precalculus</span><span class="fc-tag">type::formula</span><span class="fc-tag">topic::derivatives</span></div></div>',
          card_type: "cloze",
          tags: ["field::calculus", "difficulty::precalculus", "type::formula", "topic::derivatives"],
          notes: "Fundamental derivative—memorize this",
          source_quote: "The derivative of sin(x) is cos(x)",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_m_metadata: {
            card_subtype: "formula_card",
            field: "calculus",
            difficulty_level: "precalculus",
            formula_latex: "\\frac{d}{dx}[\\sin(x)] = \\cos(x)",
            related_formulas: ["derivative of cos(x)"]
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-cloze">The derivative of \\( \\cos(x) \\) is {{c1::\\( -\\sin(x) \\)}}</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">\\( -\\sin(x) \\)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Note the negative sign! Common mistake to forget it.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::calculus</span><span class="fc-tag">difficulty::precalculus</span><span class="fc-tag">type::formula</span><span class="fc-tag">topic::derivatives</span></div></div>',
          card_type: "cloze",
          tags: ["field::calculus", "difficulty::precalculus", "type::formula", "topic::derivatives"],
          notes: "Note the negative sign! Common mistake to forget it.",
          source_quote: "The derivative of cos(x) is -sin(x)",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_m_metadata: {
            card_subtype: "formula_card",
            field: "calculus",
            difficulty_level: "precalculus",
            formula_latex: "\\frac{d}{dx}[\\cos(x)] = -\\sin(x)",
            related_formulas: ["derivative of sin(x)"]
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Cloze is appropriate here because these are fundamental identities that benefit from fill-in-the-blank recall. Each derivative is a separate card (atomicity). Cloze fronts use fc-cloze wrapper. The negative sign in cos derivative is noted as a common mistake. Back sides use fc-section blocks for answer, notes, and meta."
  },

  {
    name: "statistics_formula_with_variables",
    input: `The sample standard deviation is calculated as s = √[Σ(xi - x̄)² / (n-1)], where xi represents each data point, x̄ is the sample mean, and n is the sample size. We divide by (n-1) instead of n to get an unbiased estimator of the population standard deviation.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What is the formula for sample standard deviation?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-formula"><div class="fc-heading">Formula</div><div class="fc-content">$$ s = \\sqrt{\\frac{\\sum_{i=1}^{n}(x_i - \\bar{x})^2}{n-1}} $$</div></div><div class="fc-section fc-meaning"><div class="fc-heading">Variables</div><div class="fc-content">where \\( x_i \\) = each data point, \\( \\bar{x} \\) = sample mean, \\( n \\) = sample size</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Uses (n-1) in denominator for unbiased estimation (Bessel\'s correction)</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::statistics</span><span class="fc-tag">difficulty::undergraduate</span><span class="fc-tag">type::formula</span><span class="fc-tag">topic::standard-deviation</span></div></div>',
          card_type: "basic",
          tags: ["field::statistics", "difficulty::undergraduate", "type::formula", "topic::standard-deviation"],
          notes: "Uses (n-1) in denominator for unbiased estimation (Bessel's correction)",
          source_quote: "The sample standard deviation is calculated as s = √[Σ(xi - x̄)² / (n-1)]",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_m_metadata: {
            card_subtype: "formula_card",
            field: "statistics",
            difficulty_level: "undergraduate",
            formula_latex: "s = \\sqrt{\\frac{\\sum_{i=1}^{n}(x_i - \\bar{x})^2}{n-1}}",
            variables: {
              "s": "sample standard deviation",
              "x_i": "each individual data point",
              "\\bar{x}": "sample mean",
              "n": "sample size (number of data points)"
            },
            related_formulas: ["variance", "population standard deviation"]
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">Why do we divide by (n-1) instead of n when calculating sample standard deviation?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">To get an unbiased estimator of the population standard deviation (Bessel\'s correction)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Dividing by n would systematically underestimate the population standard deviation</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::statistics</span><span class="fc-tag">difficulty::undergraduate</span><span class="fc-tag">type::application</span><span class="fc-tag">topic::standard-deviation</span></div></div>',
          card_type: "basic",
          tags: ["field::statistics", "difficulty::undergraduate", "type::application", "topic::standard-deviation"],
          notes: "Dividing by n would systematically underestimate the population standard deviation",
          source_quote: "We divide by (n-1) instead of n to get an unbiased estimator of the population standard deviation",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_m_metadata: {
            card_subtype: "application_card",
            field: "statistics",
            difficulty_level: "undergraduate",
            application_context: "Correcting for bias when estimating population parameter from sample"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">In statistics, what does \\( \\bar{x} \\) (x-bar) represent?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The sample mean (average of the data points)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">μ (mu) is used for population mean</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::statistics</span><span class="fc-tag">difficulty::precalculus</span><span class="fc-tag">type::variable</span><span class="fc-tag">topic::notation</span></div></div>',
          card_type: "basic",
          tags: ["field::statistics", "difficulty::precalculus", "type::variable", "topic::notation"],
          notes: "μ (mu) is used for population mean",
          source_quote: "x̄ is the sample mean",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_m_metadata: {
            card_subtype: "variable_card",
            field: "statistics",
            difficulty_level: "precalculus"
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Complex formula → split into formula card, application card (why n-1), and variable card. Formula card uses fc-formula for the display math and fc-meaning for variable definitions. All variables defined in metadata AND in the back field. LaTeX properly uses \\sum, \\sqrt, \\frac, \\bar{x} inside fc-content divs."
  },

  {
    name: "unsuitable_calculation_request",
    input: `Calculate the definite integral of x² from 0 to 3. Show all steps of your work.`,
    output: {
      cards: [],
      unsuitable_content: [
        {
          content: "Calculate the definite integral of x² from 0 to 3. Show all steps of your work.",
          reason: "requires_calculation",
          explanation: "This is a calculation problem requiring multi-step work, not a fact to memorize. Flashcards test recall of formulas and concepts, not computational ability. Better approach: Practice with problem sets and worked examples. If you want to memorize the integration rule, provide content like 'The integral of x^n is x^(n+1)/(n+1) + C'."
        }
      ]
    },
    explanation: "Calculation problems are unsuitable for flashcards. The content explicitly asks for computation ('Calculate', 'Show all steps'). We redirect to practice problem sets and explain what content WOULD be suitable."
  }
];

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Determines the mathematical field from content
 */
export function detectMathField(content: string): MathField {
  const lowerContent = content.toLowerCase();

  const fieldSignals: Record<MathField, string[]> = {
    calculus: ['derivative', 'integral', 'limit', 'differentiate', 'antiderivative', 'dx', 'dy'],
    linear_algebra: ['matrix', 'vector', 'eigenvalue', 'determinant', 'linear transformation', 'basis'],
    statistics: ['mean', 'standard deviation', 'variance', 'sample', 'population', 'hypothesis'],
    probability: ['probability', 'expected value', 'random variable', 'distribution', 'bayes'],
    algebra: ['equation', 'polynomial', 'factor', 'quadratic', 'solve for'],
    geometry: ['triangle', 'circle', 'angle', 'polygon', 'area', 'perimeter', 'volume'],
    trigonometry: ['sin', 'cos', 'tan', 'angle', 'radian', 'degree', 'trigonometric'],
    number_theory: ['prime', 'divisor', 'modular', 'congruence', 'gcd', 'lcm'],
    discrete_math: ['graph', 'combinatorics', 'permutation', 'combination', 'set theory'],
    differential_equations: ['differential equation', 'ode', 'pde', 'boundary condition', 'initial value']
  };

  let maxScore = 0;
  let detectedField: MathField = 'algebra'; // default

  for (const [field, signals] of Object.entries(fieldSignals)) {
    const score = signals.filter(s => lowerContent.includes(s)).length;
    if (score > maxScore) {
      maxScore = score;
      detectedField = field as MathField;
    }
  }

  return detectedField;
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
  const cardStyle = options.card_style ?? 'mixed';
  const difficulty = options.difficulty ?? 'undergraduate';
  const includeContext = options.include_context ?? true;
  const includeApplications = options.include_applications ?? true;
  const latexFormat = options.latex_format ?? 'mixed';

  return `Generate flashcards from the following mathematics content.

Configuration:
- Maximum cards: ${maxCards}
- Card style preference: ${cardStyle}
- Target difficulty: ${difficulty}
- Include context notes: ${includeContext}
- Generate application cards: ${includeApplications}
- LaTeX format preference: ${latexFormat}

Source content:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.
Ensure all mathematical expressions use proper LaTeX formatting.`;
}
