/**
 * FIN Domain Hook
 *
 * Finance and business domain-specific rules for flashcard generation.
 * Extracts domain logic from the monolithic fin-v1.2.0.ts into the
 * composable hook architecture. Universal rules (atomicity, self-containment,
 * source fidelity, confidence scoring, HTML base) come from master-base.ts.
 *
 * @version 2.0.0
 * @domain fin
 * @clozePolicy conditional (formulas and standards, NOT analysis)
 */

import type { DomainHook, FewShotExample } from '../types';
import { FIN_OUTPUT_JSON_SCHEMA, FEW_SHOT_EXAMPLES } from '../../generation/fin-v1.2.0';
import type { GenerateOptions } from '../../generation/fin-v1.2.0';

// Re-export helpers for external use
export { detectFinField, detectStandard, formatFormulaCard } from '../../generation/fin-v1.2.0';

// ---------------------------------------------------------------------------
// Domain Hook
// ---------------------------------------------------------------------------

export const FIN_DOMAIN_HOOK: DomainHook = {
  hookKey: 'fin',
  displayName: 'Finance (General)',
  domain: 'fin',

  specializedRules: `### Rule 4: Formula Formatting
- Use clear mathematical notation
- For simple formulas: Ratio = Numerator / Denominator
- For complex formulas: Use LaTeX (\\( \\) for inline, $$ $$ for display)
- ALWAYS define all variables
- Include units where applicable

### Rule 5: Standard Specificity
- ALWAYS indicate which standard applies
- Note GAAP vs. IFRS differences when relevant
- For ethics, cite the specific standard violated (e.g., "CFA Standard III(A)")

### Certification Awareness
- Content may target specific certifications: CFA Level 1-3, CPA, Series 7
- Tag appropriately with certification focus when identifiable

### Finance Accuracy Checklist
Before outputting, verify:
- Standard specified (GAAP, IFRS, CFA, etc.)
- All formula variables defined
- Units included where applicable (%, $, years)
- GAAP/IFRS differences noted if relevant
- Ethics cards cite specific standard violated
- Ratios have both formula AND interpretation (separate cards)

### Additional Unsuitable Categories

#### Filter as "market_prediction"
- "Will increase", "stock will", "market outlook" — investment analysis, not flashcards

#### Filter as "systems_thinking"
- Complex multi-factor analysis, "depends on" — use case studies, modeling

#### Filter as "open_ended"
- "Discuss implications", "analyze the impact" — use essay/discussion questions

#### Filter as "opinion"
- "Best investment", "should buy/sell" — use investment process training`,

  cardTypeRules: `## CARD STRUCTURE TYPES

### Formula Cards (formula_card)
- Front: "What is the formula for [concept]?"
- Back: Formula + variable definitions
- Type: basic
- Include formula_latex and variables in metadata

### Ratio Cards (ratio_card)
- Front: "What does [ratio] measure?" OR "How do you interpret [ratio]?"
- Back: What it measures + interpretation guidelines
- Type: basic
- Separate from formula card

### Standard Cards (standard_card)
- Front: "Under [GAAP/IFRS/etc.], how is [item] treated?"
- Back: The specific accounting/regulatory treatment
- Type: basic
- Note if treatment differs between standards

### Definition Cards (definition_card)
- Front: "What is [financial term]?"
- Back: Definition specific to finance context
- Type: basic

### Ethics Cards (ethics_card)
- Front: Scenario describing behavior + "Does this violate any standards?"
- Back: Yes/No + which standard + why
- Type: basic
- Include ethical_violation in metadata

### Rule Cards (rule_card)
- Front: "What is the rule for [situation]?"
- Back: The regulatory rule
- Type: basic

### Comparison Cards (comparison_card)
- Front: "What is the difference between [A] and [B] under [standard]?"
- Back: Key distinction (ONE main difference per card)
- Type: basic

### Scenario Cards (scenario_card)
- Front: Scenario + "What is the [calculation/treatment/assessment]?"
- Back: Answer with reasoning
- Type: basic
- All needed information must be in the scenario

## CLOZE POLICY: CONDITIONAL

Use cloze for:
- Formulas where fill-in-the-blank reinforces structure
- Standard elements with memorable sequences
- Key numerical thresholds

Example: "The DuPont decomposition of ROE: {{c1::Profit Margin}} × {{c2::Asset Turnover}} × {{c3::Financial Leverage}}"

Do NOT use cloze for:
- Scenario analysis
- Ethics violations (context matters)
- Interpretations requiring judgment`,

  metadataRules: `## IMAGE RECOMMENDATIONS

Finance content is primarily text-based. Only set image_recommended in exceptional cases.

### image_recommended: true
Set for financial charts, graphs, and visual data representations.
Set for market/trading floor imagery.
Set for financial instruments with physical form (currency, bonds).
Do NOT set for formulas, ratios, definitions, or abstract financial concepts.

### image_search_query: string | null
When image_recommended is true, provide a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture.
- NEVER use single technical terms as queries (e.g., "amortization", "derivative")
- For procedures/actions: describe someone PERFORMING the action
- For structures/objects: describe the object IN CONTEXT / IN USE
- For abstract concepts: describe a REAL-WORLD SCENARIO, or set to null

Good: "stock market trading floor screens", "accountant reviewing spreadsheet"
Bad: "amortization" (single term), "finance concept" (too generic)

When image_recommended is false, set to null.`,

  taggingRules: `## TAGGING CONVENTIONS

Apply 2-4 tags per card:

- Field: \`field::accounting\`, \`field::corporate-finance\`, \`field::investments\`, \`field::ethics\`
- Standard: \`standard::gaap\`, \`standard::ifrs\`, \`standard::cfa-institute\`, \`standard::sec\`
- Certification: \`cert::cfa-l1\`, \`cert::cfa-l2\`, \`cert::cpa\`, \`cert::series-7\`
- Type: \`type::formula\`, \`type::ratio\`, \`type::standard\`, \`type::ethics\`, \`type::comparison\`
- Topic: \`topic::profitability\`, \`topic::leverage\`, \`topic::valuation\`, \`topic::revenue-recognition\`
- Weight: \`exam-weight::high\` (for heavily tested topics)`,

  htmlTemplateOverrides: `### Template: Basic Front
\`\`\`html
<div class="fc-front"><div class="fc-word">What is the formula for ROE?</div></div>
\`\`\`

### Template: Cloze Front
\`\`\`html
<div class="fc-front"><div class="fc-cloze">DuPont ROE = {{c1::Profit Margin}} × Asset Turnover × Financial Leverage</div></div>
\`\`\`

### Template: FIN Back (with fc-formula)
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">ROE = Net Income / Average Shareholders' Equity</div></div><div class="fc-section fc-formula"><div class="fc-heading">Formula</div><div class="fc-content">\\( ROE = \\frac{\\text{Net Income}}{\\text{Avg Shareholders' Equity}} \\)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Context notes</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::financial-reporting</span><span class="fc-tag">type::formula</span></div></div>
\`\`\`

Note: Do NOT use \`<ruby>\` tags — those are LANG-domain only.`,

  fewShotExamples: FEW_SHOT_EXAMPLES as unknown as FewShotExample[],

  metadataSchemaExtensions: {},
};

// ---------------------------------------------------------------------------
// Output schema builder
// ---------------------------------------------------------------------------

/**
 * Build the JSON Schema for FIN output, suitable for embedding in the
 * assembled prompt via buildMasterPrompt().
 *
 * Returns the inner `schema` from FIN_OUTPUT_JSON_SCHEMA (strips the
 * `name`/`strict` wrapper that buildMasterPrompt doesn't need).
 *
 * When a sub-hook is provided, deep-clones the base schema and merges the
 * sub-hook's `metadataSchemaExtensions` into `fin_metadata.properties`.
 */
export function buildFinOutputSchema(subHook?: DomainHook): Record<string, unknown> {
  const baseSchema = FIN_OUTPUT_JSON_SCHEMA.schema as Record<string, unknown>;

  if (!subHook || !subHook.metadataSchemaExtensions || Object.keys(subHook.metadataSchemaExtensions).length === 0) {
    return baseSchema;
  }

  // Deep-clone to avoid mutating the original schema
  const cloned = JSON.parse(JSON.stringify(baseSchema)) as Record<string, unknown>;

  // Navigate to fin_metadata.properties and merge extensions
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cardProps = (cloned as any).properties.cards.items.properties;
  const metaProps = cardProps.fin_metadata.properties as Record<string, unknown>;

  for (const [key, value] of Object.entries(subHook.metadataSchemaExtensions)) {
    metaProps[key] = value;
  }

  return cloned;
}

// ---------------------------------------------------------------------------
// User message builder
// ---------------------------------------------------------------------------

/**
 * Build the user message for FIN generation.
 */
export function buildFinUserMessage(content: string, options: GenerateOptions = {}, languageInstruction?: string, directiveOptions?: { isDirective?: boolean }): string {
  const maxCards = options.max_cards ?? 'no limit';
  const cardStyle = options.card_style ?? 'mixed';
  const difficulty = options.difficulty ?? 'intermediate';
  const includeContext = options.include_context ?? true;
  const certFocus = options.certification_focus ?? 'general';
  const standardPref = options.standard_preference ?? 'auto-detect';
  const includeFormulas = options.include_formulas ?? true;
  const isDirective = directiveOptions?.isDirective ?? false;

  return `Generate flashcards ${isDirective ? 'based on the following finance/business directive' : 'from the following finance/business content'}.

Configuration:
- Maximum cards: ${maxCards}
- Card style preference: ${cardStyle}
- Target difficulty: ${difficulty}
- Include context notes: ${includeContext}
- Certification focus: ${certFocus}
- Standard preference: ${standardPref}
- Include formula cards: ${includeFormulas}
${languageInstruction ? `\n${languageInstruction}\n` : ''}
${isDirective ? 'Directive' : 'Source content'}:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.
Remember: Specify standards, define formula variables, separate formulas from interpretation.`;
}
