/**
 * FIN Domain Enhancement Hook
 *
 * Domain-specific enhancement prompt fragments for finance/accounting.
 * Assembled by master-enhance-base.ts into a complete prompt.
 *
 * Uses formattingAdditionalRules for LaTeX and formattingFlagRules for
 * currency/notation inconsistencies. Custom formattingSkipCriteria.
 *
 * Extracted from enhance-fin-v1.2.0.ts (monolithic reference).
 */

import type { EnhancementDomainHook, EnhanceFewShotExample } from '../types';
import { ENHANCE_FIN_FEW_SHOT_EXAMPLES } from '../../enhancement/enhance-fin-v1.2.0';

export const FIN_ENHANCE_HOOK: EnhancementDomainHook = {
  domain: 'fin',
  displayName: 'finance and accounting',
  promptVersion: '2.0.0',

  expertiseDescription: `- Financial accounting: GAAP vs IFRS differences, financial statements
- Corporate finance: capital budgeting, cost of capital, M&A, valuation
- Equity analysis: DCF, comparable companies, precedent transactions
- Fixed income: bond pricing, duration, yield curves, credit analysis
- Derivatives: options pricing (Black-Scholes), futures, swaps
- CFA curriculum (Levels I-III) and CPA exam content
- Ethics and professional standards (CFA Institute Code)`,

  triageExampleReason:
    'existing notes contain GAAP/IFRS comparison and CFA Level I relevance note',

  contextSkipCriteria: `- FIN-specific skip criteria for add_context:
  - Skip when existing_notes already contains: formula variable definitions OR exam relevance note (CFA/CPA).
  - Skip when existing_notes already contain a GAAP vs IFRS comparison or ethical consideration.`,

  tagsSkipCriteria: `- Skip criteria for add_tags:
  - Skip when card already has a finance subdomain tag (e.g., \`fin::accounting\`) AND a certification tag (e.g., \`fin::cfa-level-1\`).
  - Skip when card already has 4+ relevant, well-structured \`fin::\` namespaced tags.`,

  contextPriorityList: `1. **GAAP vs IFRS differences**: Key standard differences — e.g., "GAAP: LIFO allowed. IFRS: LIFO prohibited. Both allow FIFO and weighted-average."
2. **CFA/CPA exam relevance**: Testing focus — e.g., "CFA L1: frequently tested. Know the formula and when to apply."
3. **Formula variable definitions**: Define variables — e.g., "where PV = present value, FV = future value, r = discount rate, n = periods"
4. **Ethical considerations**: Standards notes — e.g., "CFA Ethics: must disclose conflicts of interest per Standard VI(A)"
5. **Related concepts**: Connected topics — e.g., "Related: WACC uses this as cost of equity input (CAPM)"`,

  contextGoodExamples: `- "GAAP: LIFO allowed. IFRS: LIFO prohibited. CFA L1: know inventory methods and their P&L impact."
- "where ROE = Net Income / Equity. DuPont: ROE = margin x turnover x leverage. CFA L2 equity."
- "Related: WACC (weights this with cost of debt). Higher beta = higher cost of equity."
- "CFA Ethics Standard III(A): Loyalty, Prudence, and Care — fiduciary duty to clients."`,

  contextBadExamples: `- "This is an important finance concept" (generic, unhelpful)
- Full paragraph explanations exceeding 200 characters
- Context that restates the formula without adding recall value`,

  tagNamespace: 'fin::',

  tagCategories: `- **Sub-domain**: \`fin::accounting\`, \`fin::corporate\`, \`fin::equity\`, \`fin::fixed-income\`, \`fin::derivatives\`, \`fin::portfolio\`, \`fin::economics\`, \`fin::quant\`, \`fin::ethics\`
- **Certification**: \`fin::cfa-level-1\`, \`fin::cfa-level-2\`, \`fin::cfa-level-3\`, \`fin::cpa\`
- **Card type**: \`fin::type::formula\`, \`fin::type::ratio\`, \`fin::type::concept\`, \`fin::type::standard\`, \`fin::type::calculation\`
- **Standard**: \`fin::gaap\`, \`fin::ifrs\``,

  tagGoodExamples: `- ["fin::accounting", "fin::type::ratio", "fin::cfa-level-1", "fin::gaap"] for a current ratio card
- ["fin::corporate", "fin::type::formula", "fin::cfa-level-2"] for a WACC formula card
- ["fin::fixed-income", "fin::type::concept", "fin::cfa-level-1"] for a duration card`,

  tagBadExamples: `- ["finance", "accounting", "ratio"] (not namespaced)
- Tags without the \`fin::\` prefix
- More than 4 tags
- Tags with spaces or uppercase`,

  formattingCssClasses: `- \`fc-front\`, \`fc-back\` — outermost wrappers
- \`fc-section\` — content block (combine with: fc-meaning, fc-formula, fc-notes, fc-meta)
- \`fc-heading\`, \`fc-content\` — section label and body
- \`fc-tag\` — metadata chips`,

  formattingAdditionalRules: `### Financial LaTeX
- Wrap financial formulas in \`fc-formula\` sections
- Use LaTeX notation: \`\\(formula\\)\` for inline math`,

  formattingFlagRules: `- **Inconsistent currency symbols**: Flag mixing formats — e.g., note "Notation issue: mixing '$' and 'USD' — use consistent currency format" in context_notes.
- **Mixed notation**: Flag inconsistent number formatting — e.g., note "Notation: mixing '1,000' and '1000' — use consistent thousands separators" in context_notes.
- **Imprecise percentages**: Flag ambiguous rates — e.g., note "Precision: '5%' — clarify if nominal, real, or effective rate" in context_notes.`,

  formattingSkipCriteria: `- Card already uses \`fc-*\` HTML structure
- Consistent currency notation throughout
- No mixed number formatting
- HTML is already clean and valid`,

  imageQueryGuidance: `- Generate a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture
- Must be English regardless of card language
- NEVER use single technical terms as queries (e.g., "amortization", "derivative")
- For financial processes: describe someone PERFORMING the action
- For instruments/markets: describe the physical trading or document scene`,

  imageQueryNullConditions:
    '- Return null for formulas, ratios, definitions, or abstract concepts',

  imageQueryExamples: `- Good: "stock market trading floor screens", "accountant reviewing spreadsheet"
- Bad: "amortization" (single term), "finance concept" (too generic)`,

  fewShotExamples:
    ENHANCE_FIN_FEW_SHOT_EXAMPLES as unknown as EnhanceFewShotExample[],

  userMessageDomainLabel: 'finance',
};
