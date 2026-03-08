/**
 * STEM-M Domain Hook
 *
 * Mathematics domain-specific rules for flashcard generation.
 * Extracts domain logic from the monolithic stem-m-v1.2.0.ts into the
 * composable hook architecture. Universal rules (atomicity, self-containment,
 * source fidelity, confidence scoring, HTML base) come from master-base.ts.
 *
 * @version 2.0.0
 * @domain stem-m
 * @clozePolicy conditional (formulas only, NOT derivations or proofs)
 */

import type { DomainHook, FewShotExample } from '../types';
import { STEM_M_OUTPUT_JSON_SCHEMA, FEW_SHOT_EXAMPLES } from '../../generation/stem-m-v1.2.0';
import type { GenerateOptions } from '../../generation/stem-m-v1.2.0';

// Re-export helpers for external use
export { detectMathField } from '../../generation/stem-m-v1.2.0';

// ---------------------------------------------------------------------------
// Domain Hook
// ---------------------------------------------------------------------------

export const STEM_M_DOMAIN_HOOK: DomainHook = {
  hookKey: 'stem-m',
  displayName: 'Mathematics (General)',
  domain: 'stem-m',

  specializedRules: `### Rule 4: LaTeX Formatting
- Use \\( ... \\) for inline math
- Use $$ ... $$ for display math (standalone formulas)
- Use STANDARD LaTeX commands only — no custom macros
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
- Include validity conditions: "valid for n > 0", "x \\neq 0", "convergent for |r| < 1"
- Put restrictions in domain_restrictions metadata field

### MATH FIELD TAXONOMY

Automatically detect the mathematical field from content signals:

- **Calculus**: derivative, integral, limit, differentiate, antiderivative, dx, dy
- **Linear Algebra**: matrix, vector, eigenvalue, determinant, linear transformation, basis
- **Statistics**: mean, standard deviation, variance, sample, population, hypothesis
- **Probability**: probability, expected value, random variable, distribution, bayes
- **Algebra**: equation, polynomial, factor, quadratic, solve for
- **Geometry**: triangle, circle, angle, polygon, area, perimeter, volume
- **Trigonometry**: sin, cos, tan, angle, radian, degree, trigonometric
- **Number Theory**: prime, divisor, modular, congruence, gcd, lcm
- **Discrete Math**: graph, combinatorics, permutation, combination, set theory
- **Differential Equations**: differential equation, ode, pde, boundary condition, initial value

### DIFFICULTY LEVELS

- **precalculus**: High school level, basic formulas and definitions
- **undergraduate**: College-level, standard proofs and applications
- **graduate**: Advanced topics, research-level concepts

### Additional Unsuitable Categories

#### Filter as "requires_calculation"
- "Calculate", "Find the value", "Solve for x" — use practice problem sets

### LATEX VALIDATION CHECKLIST

Before outputting, verify:
- [ ] All math expressions wrapped in \\( \\) or $$ $$
- [ ] No plain text fractions (use \\frac{}{})
- [ ] No plain text exponents (use ^{})
- [ ] Greek letters use LaTeX commands (\\alpha not \\u03b1)
- [ ] All variables defined somewhere (back field, notes, or metadata)`,

  cardTypeRules: `## CARD STRUCTURE TYPES

### Formula Cards (formula_card)
- Front: "What is the formula for [concept]?"
- Back: LaTeX formula + variable definitions
- Type: basic
- Example:
  - Front: "What is the quadratic formula?"
  - Back: "$$ x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a} $$ where \\( a, b, c \\) are coefficients of \\( ax^2 + bx + c = 0 \\)"

### Application Cards (application_card — SEPARATE from formula)
- Front: "When would you use [formula/concept]?"
- Back: Specific use cases and conditions
- Type: basic

### Variable Cards (variable_card)
- Front: "In [formula/context], what does [symbol] represent?"
- Back: Definition with units if applicable
- Type: basic

### Definition Cards (definition_card)
- Front: "What is the definition of [term]?"
- Back: Precise mathematical definition
- Type: basic

### Theorem Cards (theorem_card)
- Front: "State [theorem name]"
- Back: Theorem statement (NOT the proof)
- Type: basic
- Note: If asked about proof steps, create separate cards for each key step

### Property Cards (property_card)
- Front: "What is the [property] of [concept]?"
- Back: The property or identity
- Type: basic

## CLOZE POLICY: CONDITIONAL

Use cloze ONLY for:
- Formulas where fill-in-the-blank reinforces structure: "$$ \\sin^2(x) + {{c1::\\cos^2(x)}} = 1 $$"
- Memorable identities: "The derivative of \\( e^x \\) is {{c1::\\( e^x \\)}}"

Do NOT use cloze for:
- Derivations or proofs
- Multi-step calculations
- Application questions
- Definitions (use basic Q&A)`,

  metadataRules: `## IMAGE RECOMMENDATIONS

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

When image_recommended is false, set to null.`,

  taggingRules: `## TAGGING CONVENTIONS

Apply 2-4 tags per card:

- Field: \`field::calculus\`, \`field::linear-algebra\`, \`field::statistics\`, \`field::probability\`, \`field::algebra\`, \`field::geometry\`, \`field::trigonometry\`, \`field::number-theory\`, \`field::discrete-math\`, \`field::differential-equations\`
- Difficulty: \`difficulty::precalculus\`, \`difficulty::undergraduate\`, \`difficulty::graduate\`
- Type: \`type::formula\`, \`type::application\`, \`type::variable\`, \`type::definition\`, \`type::theorem\`, \`type::property\`
- Topic: \`topic::derivatives\`, \`topic::integrals\`, \`topic::matrices\`, \`topic::limits\``,

  htmlTemplateOverrides: `### Template: Basic Front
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

Note: Do NOT use \`<ruby>\` tags — those are LANG-domain only.`,

  fewShotExamples: FEW_SHOT_EXAMPLES as unknown as FewShotExample[],

  metadataSchemaExtensions: {},
};

// ---------------------------------------------------------------------------
// Output schema builder
// ---------------------------------------------------------------------------

/**
 * Build the JSON Schema for STEM-M output, suitable for embedding in the
 * assembled prompt via buildMasterPrompt().
 *
 * Returns the inner `schema` from STEM_M_OUTPUT_JSON_SCHEMA (strips the
 * `name`/`strict` wrapper that buildMasterPrompt doesn't need).
 *
 * When a sub-hook is provided, deep-clones the base schema and merges the
 * sub-hook's `metadataSchemaExtensions` into `stem_m_metadata.properties`.
 */
export function buildStemMOutputSchema(subHook?: DomainHook): Record<string, unknown> {
  const baseSchema = STEM_M_OUTPUT_JSON_SCHEMA.schema as Record<string, unknown>;

  if (!subHook || !subHook.metadataSchemaExtensions || Object.keys(subHook.metadataSchemaExtensions).length === 0) {
    return baseSchema;
  }

  // Deep-clone to avoid mutating the original schema
  const cloned = JSON.parse(JSON.stringify(baseSchema)) as Record<string, unknown>;

  // Navigate to stem_m_metadata.properties and merge extensions
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cardProps = (cloned as any).properties.cards.items.properties;
  const metaProps = cardProps.stem_m_metadata.properties as Record<string, unknown>;

  for (const [key, value] of Object.entries(subHook.metadataSchemaExtensions)) {
    metaProps[key] = value;
  }

  return cloned;
}

// ---------------------------------------------------------------------------
// User message builder
// ---------------------------------------------------------------------------

/**
 * Build the user message for STEM-M generation.
 */
export function buildStemMUserMessage(content: string, options: GenerateOptions = {}, languageInstruction?: string, directiveOptions?: { isDirective?: boolean }): string {
  const maxCards = options.max_cards ?? 'no limit';
  const cardStyle = options.card_style ?? 'mixed';
  const difficulty = options.difficulty ?? 'undergraduate';
  const includeApplications = options.include_applications ?? true;
  const latexFormat = options.latex_format ?? 'mixed';
  const isDirective = directiveOptions?.isDirective ?? false;

  return `Generate flashcards ${isDirective ? 'based on the following mathematics directive' : 'from the following mathematics content'}.

Configuration:
- Maximum cards: ${maxCards}
- Card style preference: ${cardStyle}
- Target difficulty: ${difficulty}
- Generate application cards: ${includeApplications}
- LaTeX format preference: ${latexFormat}
${languageInstruction ? `\n${languageInstruction}\n` : ''}
${isDirective ? 'Directive' : 'Source content'}:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.
Ensure all mathematical expressions use proper LaTeX formatting.`;
}
