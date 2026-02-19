/**
 * STEM-M Domain Enhancement Hook
 *
 * Domain-specific enhancement prompt fragments for mathematics/physics.
 * Assembled by master-enhance-base.ts into a complete prompt.
 *
 * Uses formattingAdditionalRules for LaTeX in fc-formula sections
 * and formattingFlagRules for malformed LaTeX, inconsistent notation,
 * missing variable definitions. Custom formattingSkipCriteria.
 *
 * Extracted from enhance-stem-m-v1.2.0.ts (monolithic reference).
 */

import type { EnhancementDomainHook, EnhanceFewShotExample } from '../types';
import { ENHANCE_STEM_M_FEW_SHOT_EXAMPLES } from '../../enhancement/enhance-stem-m-v1.2.0';

export const STEM_M_ENHANCE_HOOK: EnhancementDomainHook = {
  domain: 'stem-m',
  displayName: 'mathematics and physics',
  promptVersion: '2.0.0',

  expertiseDescription: `- Calculus (single/multivariable), differential equations, real analysis
- Linear algebra, abstract algebra, number theory
- Statistics, probability, stochastic processes
- Classical mechanics, electromagnetism, thermodynamics, quantum mechanics
- LaTeX notation and mathematical typesetting conventions
- Common mistakes students make with formulas and proofs`,

  triageExampleReason:
    'existing notes contain variable definitions and domain restrictions',

  contextSkipCriteria: `- STEM-M-specific skip criteria for add_context:
  - Skip when existing_notes already contains: variable definitions ("where x is...") AND domain restrictions ("valid for n > 0").
  - Skip when existing_notes already contain a related formula or common mistake note.`,

  tagsSkipCriteria: `- Skip criteria for add_tags:
  - Skip when card already has a math subdomain tag (e.g., \`stem-m::calculus\`) AND a formula/theorem tag (e.g., \`stem-m::formula\`).
  - Skip when card already has 4+ relevant, well-structured \`stem-m::\` namespaced tags.`,

  contextPriorityList: `1. **Variable definitions**: Define all variables — e.g., "where \\lambda is wavelength (m), f is frequency (Hz), c is speed of light"
2. **Domain restrictions**: State validity — e.g., "Valid for n > 0, x \\in \\mathbb{R}. Diverges at x = 0."
3. **Application context**: Real-world use — e.g., "Used in signal processing, Fourier analysis"
4. **Related formulas**: Connected results — e.g., "Related: chain rule (composition), product rule (multiplication)"
5. **Common mistakes**: Frequent errors — e.g., "Common mistake: forgetting the +C in indefinite integrals"`,

  contextGoodExamples: `- "where n! = n(n-1)...1, valid for n >= 0. Related: Stirling's approximation for large n."
- "Common mistake: \\int x^n = x^(n+1)/(n+1) fails at n=-1 (use ln|x|)."
- "where F = force (N), m = mass (kg), a = acceleration (m/s^2). Newton's 2nd law."
- "Valid for |x| < 1. Diverges at endpoints. Related: geometric series."`,

  contextBadExamples: `- "This is an important formula" (generic, unhelpful)
- Full paragraph explanations exceeding 200 characters
- Context that restates the formula without adding recall value`,

  tagNamespace: 'stem-m::',

  tagCategories: `- **Sub-domain**: \`stem-m::calculus\`, \`stem-m::algebra\`, \`stem-m::linear-algebra\`, \`stem-m::geometry\`, \`stem-m::statistics\`, \`stem-m::physics\`, \`stem-m::diff-eq\`, \`stem-m::number-theory\`
- **Theorem/result**: \`stem-m::theorem::pythagorean\`, \`stem-m::theorem::ftc\`, \`stem-m::theorem::bayes\`, etc.
- **Card type**: \`stem-m::formula\`, \`stem-m::proof\`, \`stem-m::definition\`, \`stem-m::example\`
- **Physics branch**: \`stem-m::physics::mechanics\`, \`stem-m::physics::em\`, \`stem-m::physics::thermo\`, \`stem-m::physics::quantum\``,

  tagGoodExamples: `- ["stem-m::calculus", "stem-m::formula", "stem-m::theorem::ftc"] for a fundamental theorem of calculus card
- ["stem-m::linear-algebra", "stem-m::definition"] for a matrix rank definition card
- ["stem-m::physics::mechanics", "stem-m::formula"] for F=ma card`,

  tagBadExamples: `- ["math", "formula", "calculus"] (not namespaced)
- Tags without the \`stem-m::\` prefix
- More than 4 tags
- Tags with spaces or uppercase`,

  formattingCssClasses: `- \`fc-front\`, \`fc-back\` — outermost wrappers
- \`fc-section\` — content block (combine with: fc-meaning, fc-formula, fc-notes, fc-meta)
- \`fc-heading\`, \`fc-content\` — section label and body
- \`fc-tag\` — metadata chips`,

  formattingAdditionalRules: `5. **LaTeX in HTML**: Use \`\\(...\\)\` for inline LaTeX within \`fc-formula\` sections`,

  formattingFlagRules: `- **Malformed LaTeX**: Flag broken LaTeX syntax — e.g., note "LaTeX syntax issue: unclosed \\frac in formula — should be \\frac{a}{b}" in context_notes.
- **Inconsistent notation**: Flag mixing conventions — e.g., note "Notation: mixing \\cdot and \\times for multiplication — use one consistently" in context_notes.
- **Missing variable definitions**: Flag undefined variables — e.g., note "Variable \\lambda used without definition" in context_notes.`,

  formattingSkipCriteria: `- Card already uses \`fc-*\` HTML structure with proper LaTeX notation
- No formatting issues detected`,

  imageQueryGuidance: `- Generate a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture
- Must be English regardless of card language
- NEVER use single technical terms as queries (e.g., "derivative", "integral")
- For geometric concepts: describe the shape or construction IN CONTEXT
- For applied math: describe a REAL-WORLD SCENARIO using the math`,

  imageQueryNullConditions:
    '- Return null for pure formulas, algebraic manipulations, or proofs',

  imageQueryExamples: `- Good: "geometric shapes drawn on whiteboard", "calculus graph curve on paper"
- Bad: "quadratic formula" (single term), "math concept" (too generic)`,

  fewShotExamples:
    ENHANCE_STEM_M_FEW_SHOT_EXAMPLES as unknown as EnhanceFewShotExample[],

  userMessageDomainLabel: 'math/physics',
};
