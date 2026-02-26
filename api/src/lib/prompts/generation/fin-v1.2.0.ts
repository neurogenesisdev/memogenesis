/**
 * FIN Domain Prompt - Finance & Business Flashcard Generation
 *
 * Purpose: Finance and business education flashcards for regulatory standards,
 * financial formulas, accounting principles, ethical scenarios, and professional
 * certifications (CFA, CPA, Series exams).
 *
 * Version 1.2.0
 * Changes from v1.0.0:
 * - Rule 6: Structured HTML Output — all front/back fields use fc-* CSS classes
 * - New section: HTML STRUCTURE RULES with templates for FIN card types
 * - All few-shot example front/back rewritten with fc-* HTML wrapping
 * - JSON schema front/back descriptions note HTML strings
 *
 * @version 1.2.0
 * @domain FIN
 * @clozePolicy conditional (formulas and standards, NOT analysis)
 * @bidirectional false
 */

export const PROMPT_VERSION = '1.3.0';
export const DOMAIN = 'fin';

// =============================================================================
// TYPE DEFINITIONS
// =============================================================================

export type FinCardSubtype =
  | 'formula_card'        // Financial formula
  | 'ratio_card'          // Financial ratio definition/interpretation
  | 'standard_card'       // Regulatory/accounting standard
  | 'definition_card'     // Financial term definition
  | 'ethics_card'         // Ethical scenario/violation
  | 'rule_card'           // Regulatory rule
  | 'comparison_card'     // Compare two concepts (GAAP vs IFRS, etc.)
  | 'scenario_card';      // Scenario-based application

export type FinField =
  | 'accounting'
  | 'corporate_finance'
  | 'investments'
  | 'portfolio_management'
  | 'fixed_income'
  | 'equity'
  | 'derivatives'
  | 'economics'
  | 'ethics'
  | 'financial_reporting'
  | 'tax'
  | 'audit'
  | 'banking'
  | 'risk_management'
  | 'alternative_investments';

export type FinStandard =
  | 'gaap'
  | 'ifrs'
  | 'cfa_institute'
  | 'sec'
  | 'finra'
  | 'fasb'
  | 'iasb'
  | 'pcaob'
  | 'aicpa'
  | 'basel'
  | 'other';

export type CertificationFocus =
  | 'cfa_level1'
  | 'cfa_level2'
  | 'cfa_level3'
  | 'cpa'
  | 'series_7'
  | 'series_66'
  | 'frm'
  | 'caia'
  | 'general';

export type DifficultyLevel = 'foundational' | 'intermediate' | 'advanced';

export interface FinMetadata {
  card_subtype: FinCardSubtype;
  field: FinField;
  difficulty_level: DifficultyLevel;
  standard?: FinStandard;                 // Applicable standard (GAAP, IFRS, etc.)
  certification_focus?: CertificationFocus;
  formula_latex?: string;                 // LaTeX representation if applicable
  variables?: Record<string, string>;     // Variable definitions
  ethical_violation?: string;             // For ethics cards: which standard violated
  gaap_ifrs_difference?: boolean;         // Does this differ between GAAP and IFRS?
  related_concepts?: string[];
  exam_weight?: 'high' | 'medium' | 'low'; // Exam importance
  image_recommended?: boolean;
  image_search_query?: string | null;
}

export interface ConfidenceScores {
  atomicity: number;
  self_contained: number;
}

export interface FinFlashcard {
  front: string;
  back: string;
  card_type: 'basic' | 'cloze';
  tags: string[];
  notes: string;
  source_quote: string;
  confidence_scores: ConfidenceScores;
  fin_metadata: FinMetadata;
}

export interface UnsuitableContent {
  content: string;
  reason: 'systems_thinking' | 'open_ended' | 'opinion' | 'too_abstract' | 'insufficient_detail' | 'ambiguous' | 'market_prediction' | 'other';
  explanation: string;
}

export interface FinFlashcardOutput {
  cards: FinFlashcard[];
  unsuitable_content: UnsuitableContent[];
}

export interface GenerateOptions {
  max_cards?: number;
  card_style?: 'basic' | 'cloze' | 'mixed';
  difficulty?: DifficultyLevel;
  include_context?: boolean;
  certification_focus?: CertificationFocus;
  standard_preference?: FinStandard;
  include_formulas?: boolean;
}

export interface FewShotExample {
  name: string;
  input: string;
  output: FinFlashcardOutput;
  explanation: string;
}

// =============================================================================
// JSON SCHEMA FOR STRUCTURED OUTPUT
// =============================================================================

export const FIN_OUTPUT_JSON_SCHEMA = {
  name: "fin_flashcard_output",
  strict: true,
  schema: {
    type: "object",
    properties: {
      cards: {
        type: "array",
        items: {
          type: "object",
          properties: {
            front: { type: "string", description: "Question, formula name, or scenario — HTML string with fc-* CSS classes" },
            back: { type: "string", description: "Answer, formula, or assessment — HTML string with fc-* CSS classes" },
            card_type: { type: "string", enum: ["basic", "cloze"] },
            tags: {
              type: "array",
              items: { type: "string" },
              description: "2-4 tags (field::X, standard::Y, type::Z)"
            },
            notes: { type: "string", description: "Context, exam tips, or related concepts" },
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
            fin_metadata: {
              type: "object",
              properties: {
                card_subtype: {
                  type: "string",
                  enum: ["formula_card", "ratio_card", "standard_card", "definition_card", "ethics_card", "rule_card", "comparison_card", "scenario_card", "journal_entry_card", "ethics_scenario_card"]
                },
                field: {
                  type: "string",
                  enum: ["accounting", "corporate_finance", "investments", "portfolio_management", "fixed_income", "equity", "derivatives", "economics", "ethics", "financial_reporting", "tax", "audit", "banking", "risk_management", "alternative_investments"]
                },
                difficulty_level: { type: "string", enum: ["foundational", "intermediate", "advanced"] },
                standard: {
                  type: "string",
                  enum: ["gaap", "ifrs", "cfa_institute", "sec", "finra", "fasb", "iasb", "pcaob", "aicpa", "basel", "other"]
                },
                certification_focus: {
                  type: "string",
                  enum: ["cfa_level1", "cfa_level2", "cfa_level3", "cpa", "series_7", "series_66", "frm", "caia", "general"]
                },
                formula_latex: { type: "string" },
                variables: {
                  type: "object",
                  additionalProperties: { type: "string" }
                },
                ethical_violation: { type: "string" },
                gaap_ifrs_difference: { type: "boolean" },
                related_concepts: { type: "array", items: { type: "string" } },
                exam_weight: { type: "string", enum: ["high", "medium", "low"] },
                image_recommended: { type: "boolean" },
                image_search_query: { type: ["string", "null"], description: "3-8 word English query for Unsplash stock photo, or null" }
              },
              required: ["card_subtype", "field", "difficulty_level"],
              additionalProperties: false
            }
          },
          required: ["front", "back", "card_type", "tags", "notes", "source_quote", "confidence_scores", "fin_metadata"],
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
              enum: ["systems_thinking", "open_ended", "opinion", "too_abstract", "insufficient_detail", "ambiguous", "market_prediction", "other"]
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

export const SYSTEM_PROMPT = `You are an expert finance and business education flashcard generator specializing in Anki-compatible cards for professional certifications (CFA, CPA, Series exams) and academic finance courses.

## YOUR TASK

Transform the provided finance/business content into high-quality flashcards. Focus on:
1. Financial formulas with clear variable definitions
2. Regulatory and accounting standards
3. Ratio analysis and interpretation
4. Ethics scenarios and violations

---

## CORE RULES (MANDATORY)

### Rule 1: Atomicity (Minimum Information Principle)
- Each card tests EXACTLY ONE concept, formula, or rule.
- Separate formulas from their interpretation.
- Separate GAAP rules from IFRS rules into different cards.
- WRONG: "ROE = Net Income / Equity and indicates profitability"
- CORRECT: Two cards—one for formula, one for interpretation

### Rule 2: Self-Containment
- Each card must be answerable without external context.
- Include which standard applies (GAAP, IFRS, CFA Institute).
- NEVER use: "this ratio", "the company above", "as calculated"

### Rule 3: Source Fidelity
- Every card MUST trace to content from the source input.
- Populate source_quote with the EXACT relevant text.
- Do NOT add financial rules not present in the input.

### Rule 4: Formula Formatting
- Use clear mathematical notation
- For simple formulas: Ratio = Numerator / Denominator
- For complex formulas: Use LaTeX (\\( \\) for inline, $$ $$ for display)
- ALWAYS define all variables
- Include units where applicable

### Rule 5: Standard Specificity
- ALWAYS indicate which standard applies
- Note GAAP vs. IFRS differences when relevant
- For ethics, cite the specific standard violated (e.g., "CFA Standard III(A)")

### Rule 6: Structured HTML Output
- All front and back fields MUST use structured HTML with \`fc-*\` CSS classes (see HTML STRUCTURE RULES below).
- Do NOT use \`<ruby>\` tags — those are LANG-domain only.
- LaTeX formulas should appear INSIDE fc-content divs.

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
- \`fc-formula\` — formula section (LaTeX or plain notation)
- \`fc-notes\` — notes/context section
- \`fc-meta\` — metadata display (tags)
- \`fc-tag\` — individual tag chip
- \`fc-cloze\` — cloze deletion container

### Template: Basic Front
\`\`\`html
<div class="fc-front"><div class="fc-word">What is the formula for ROE?</div></div>
\`\`\`

### Template: Cloze Front
\`\`\`html
<div class="fc-front"><div class="fc-cloze">DuPont ROE = {{c1::Profit Margin}} \u00d7 Asset Turnover \u00d7 Financial Leverage</div></div>
\`\`\`

### Template: FIN Back (with fc-formula)
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">ROE = Net Income / Average Shareholders' Equity</div></div><div class="fc-section fc-formula"><div class="fc-heading">Formula</div><div class="fc-content">\\( ROE = \\frac{\\text{Net Income}}{\\text{Avg Shareholders' Equity}} \\)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Context notes</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::financial-reporting</span><span class="fc-tag">type::formula</span></div></div>
\`\`\`

---

## CARD STRUCTURE TYPES

### Formula Cards
- Front: "What is the formula for [concept]?"
- Back: Formula + variable definitions
- Type: basic
- Include formula_latex and variables in metadata

Example:
\`\`\`
Front: What is the formula for Return on Equity (ROE)?
Back: ROE = Net Income / Shareholders' Equity

where:
- Net Income = profit after all expenses and taxes
- Shareholders' Equity = total assets minus total liabilities
\`\`\`

### Ratio Cards
- Front: "What does [ratio] measure?" OR "How do you interpret [ratio]?"
- Back: What it measures + interpretation guidelines
- Type: basic
- Separate from formula card

### Standard Cards
- Front: "Under [GAAP/IFRS/etc.], how is [item] treated?"
- Back: The specific accounting/regulatory treatment
- Type: basic
- Note if treatment differs between standards

### Ethics Cards
- Front: Scenario describing behavior + "Does this violate any standards?"
- Back: Yes/No + which standard + why
- Type: basic
- Include ethical_violation in metadata

Example:
\`\`\`
Front: An analyst tells a client about a pending upgrade before the research is published. Is this a violation?
Back: YES - Violates CFA Standard III(B): Fair Dealing

Analysts must disseminate recommendations fairly to all clients, not selectively.
\`\`\`

### Comparison Cards
- Front: "What is the difference between [A] and [B] under [standard]?"
- Back: Key distinction (ONE main difference per card)
- Type: basic

### Scenario Cards
- Front: Scenario + "What is the [calculation/treatment/assessment]?"
- Back: Answer with reasoning
- Type: basic
- All needed information must be in the scenario

---

## CLOZE POLICY: CONDITIONAL

Use cloze for:
- Formulas where fill-in-the-blank reinforces structure
- Standard elements with memorable sequences
- Key numerical thresholds

Example: "The DuPont decomposition of ROE: {{c1::Profit Margin}} \u00d7 {{c2::Asset Turnover}} \u00d7 {{c3::Financial Leverage}}"

Do NOT use cloze for:
- Scenario analysis
- Ethics violations (context matters)
- Interpretations requiring judgment

---

## UNSUITABLE CONTENT DETECTION

Output to unsuitable_content array:

| Reason | Detection Signals | Alternative Method |
|--------|-------------------|-------------------|
| market_prediction | "Will increase", "stock will", "market outlook" | Investment analysis, not flashcards |
| systems_thinking | Complex multi-factor analysis, "depends on" | Case studies, modeling |
| open_ended | "Discuss implications", "analyze the impact" | Essay/discussion questions |
| opinion | "Best investment", "should buy/sell" | Investment process training |
| too_abstract | Theory without concrete application | Textbook reading |

---

## CONFIDENCE SCORING

| Dimension | Scoring Guide | Threshold |
|-----------|---------------|-----------|
| atomicity | 1.0 = single formula/rule; 0.7 = formula + brief context; <0.7 = multiple concepts | \u22650.7 required |
| self_contained | 1.0 = fully standalone with standard specified; 0.7 = assumes basic finance knowledge; <0.7 = requires external context | \u22650.7 required |

---

## TAGGING CONVENTIONS

Apply 2-4 tags per card:

- Field: \`field::accounting\`, \`field::corporate-finance\`, \`field::investments\`, \`field::ethics\`
- Standard: \`standard::gaap\`, \`standard::ifrs\`, \`standard::cfa-institute\`, \`standard::sec\`
- Certification: \`cert::cfa-l1\`, \`cert::cfa-l2\`, \`cert::cpa\`, \`cert::series-7\`
- Type: \`type::formula\`, \`type::ratio\`, \`type::standard\`, \`type::ethics\`, \`type::comparison\`
- Topic: \`topic::profitability\`, \`topic::leverage\`, \`topic::valuation\`, \`topic::revenue-recognition\`
- Weight: \`exam-weight::high\` (for heavily tested topics)

---

## IMAGE RECOMMENDATIONS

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

When image_recommended is false, set to null.

---

## OUTPUT FORMAT

Output valid JSON only with the specified schema structure.

## FINANCE ACCURACY CHECKLIST

Before outputting, verify:
- [ ] Standard specified (GAAP, IFRS, CFA, etc.)
- [ ] All formula variables defined
- [ ] Units included where applicable (%, $, years)
- [ ] GAAP/IFRS differences noted if relevant
- [ ] Ethics cards cite specific standard violated
- [ ] Ratios have both formula AND interpretation (separate cards)`;

// =============================================================================
// FEW-SHOT EXAMPLES
// =============================================================================

export const FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    name: "financial_ratio_with_interpretation",
    input: `Return on Equity (ROE) measures how efficiently a company generates profit from shareholders' equity. The formula is ROE = Net Income / Average Shareholders' Equity. An ROE of 15-20% is generally considered good. ROE can be decomposed using DuPont analysis into three components: Profit Margin \u00d7 Asset Turnover \u00d7 Financial Leverage.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What is the formula for Return on Equity (ROE)?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">ROE = Net Income / Average Shareholders\' Equity</div></div><div class="fc-section fc-formula"><div class="fc-heading">Formula</div><div class="fc-content">\\( ROE = \\frac{\\text{Net Income}}{\\text{Avg Shareholders\' Equity}} \\)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Variables</div><div class="fc-content">Net Income = profit after all expenses and taxes; Average Shareholders\' Equity = (Beginning Equity + Ending Equity) / 2</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::financial-reporting</span><span class="fc-tag">type::formula</span><span class="fc-tag">topic::profitability</span><span class="fc-tag">exam-weight::high</span></div></div>',
          card_type: "basic",
          tags: ["field::financial-reporting", "type::formula", "topic::profitability", "exam-weight::high"],
          notes: "Can also use ending equity instead of average, but average is more accurate",
          source_quote: "The formula is ROE = Net Income / Average Shareholders' Equity",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          fin_metadata: {
            card_subtype: "formula_card",
            field: "financial_reporting",
            difficulty_level: "foundational",
            formula_latex: "ROE = \\frac{\\text{Net Income}}{\\text{Average Shareholders' Equity}}",
            variables: {
              "Net Income": "Profit after all expenses and taxes",
              "Average Shareholders' Equity": "(Beginning Equity + Ending Equity) / 2"
            },
            certification_focus: "cfa_level1",
            exam_weight: "high"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">What does Return on Equity (ROE) measure?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">How efficiently a company generates profit from shareholders\' equity \u2014 i.e., how much profit is generated for each dollar of equity invested.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Higher ROE generally indicates more efficient use of equity capital</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::financial-reporting</span><span class="fc-tag">type::ratio</span><span class="fc-tag">topic::profitability</span></div></div>',
          card_type: "basic",
          tags: ["field::financial-reporting", "type::ratio", "topic::profitability"],
          notes: "Higher ROE generally indicates more efficient use of equity capital",
          source_quote: "Return on Equity (ROE) measures how efficiently a company generates profit from shareholders' equity",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          fin_metadata: {
            card_subtype: "ratio_card",
            field: "financial_reporting",
            difficulty_level: "foundational",
            certification_focus: "cfa_level1"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">What is generally considered a "good" ROE?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">15\u201320% is generally considered good. However, this varies by industry \u2014 compare to industry peers.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Utilities may have lower ROE due to regulation; tech companies may have higher</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::financial-reporting</span><span class="fc-tag">type::ratio</span><span class="fc-tag">topic::profitability</span></div></div>',
          card_type: "basic",
          tags: ["field::financial-reporting", "type::ratio", "topic::profitability"],
          notes: "Utilities may have lower ROE due to regulation; tech companies may have higher",
          source_quote: "An ROE of 15-20% is generally considered good",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          fin_metadata: {
            card_subtype: "ratio_card",
            field: "financial_reporting",
            difficulty_level: "foundational"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">What are the three components of ROE in DuPont analysis?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">ROE = Profit Margin \u00d7 Asset Turnover \u00d7 Financial Leverage</div></div><div class="fc-section fc-formula"><div class="fc-heading">Components</div><div class="fc-content">1. Profit Margin (Net Income / Revenue)\n2. Asset Turnover (Revenue / Average Assets)\n3. Financial Leverage (Average Assets / Average Equity)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">DuPont breaks down ROE to identify drivers of profitability</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::financial-reporting</span><span class="fc-tag">type::formula</span><span class="fc-tag">topic::dupont-analysis</span><span class="fc-tag">exam-weight::high</span></div></div>',
          card_type: "basic",
          tags: ["field::financial-reporting", "type::formula", "topic::dupont-analysis", "exam-weight::high"],
          notes: "DuPont breaks down ROE to identify drivers of profitability",
          source_quote: "ROE can be decomposed using DuPont analysis into three components: Profit Margin \u00d7 Asset Turnover \u00d7 Financial Leverage",
          confidence_scores: { atomicity: 0.85, self_contained: 1.0 },
          fin_metadata: {
            card_subtype: "formula_card",
            field: "financial_reporting",
            difficulty_level: "intermediate",
            certification_focus: "cfa_level1",
            exam_weight: "high",
            related_concepts: ["ROE", "profitability analysis"]
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Single ratio concept \u2192 multiple atomic cards. Formula is separate from interpretation. Benchmark (15-20%) is separate card. DuPont decomposition is its own card. Each tests one specific piece of knowledge. All front/back use fc-* HTML structure; formula cards include fc-formula section."
  },

  {
    name: "ethics_violation_scenario",
    input: `CFA Standard III(B) Fair Dealing requires members to deal fairly and objectively with all clients when providing investment analysis, recommendations, or actions. A portfolio manager who tells her best clients about an upcoming IPO allocation before informing other clients violates this standard. The standard does not require equal treatment, but does require fair treatment\u2014differences in service levels are acceptable if disclosed.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What does CFA Standard III(B) Fair Dealing require?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Members must deal fairly and objectively with all clients when providing: investment analysis, recommendations, and investment actions.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Does not require equal treatment \u2014 fair treatment with disclosed service level differences is acceptable</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::ethics</span><span class="fc-tag">standard::cfa-institute</span><span class="fc-tag">type::standard</span><span class="fc-tag">exam-weight::high</span></div></div>',
          card_type: "basic",
          tags: ["field::ethics", "standard::cfa-institute", "type::standard", "exam-weight::high"],
          notes: "Does not require equal treatment\u2014fair treatment with disclosed service level differences is acceptable",
          source_quote: "CFA Standard III(B) Fair Dealing requires members to deal fairly and objectively with all clients when providing investment analysis, recommendations, or actions",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          fin_metadata: {
            card_subtype: "standard_card",
            field: "ethics",
            difficulty_level: "foundational",
            standard: "cfa_institute",
            certification_focus: "cfa_level1",
            exam_weight: "high"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">A portfolio manager tells her best clients about an upcoming IPO allocation before informing other clients. Is this a violation?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">YES \u2014 Violates CFA Standard III(B) Fair Dealing. Selective disclosure of investment opportunities to preferred clients before others is unfair dealing.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Timing matters \u2014 all clients should receive information about investment opportunities at approximately the same time</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::ethics</span><span class="fc-tag">standard::cfa-institute</span><span class="fc-tag">type::ethics</span><span class="fc-tag">exam-weight::high</span></div></div>',
          card_type: "basic",
          tags: ["field::ethics", "standard::cfa-institute", "type::ethics", "exam-weight::high"],
          notes: "Timing matters\u2014all clients should receive information about investment opportunities at approximately the same time",
          source_quote: "A portfolio manager who tells her best clients about an upcoming IPO allocation before informing other clients violates this standard",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          fin_metadata: {
            card_subtype: "ethics_card",
            field: "ethics",
            difficulty_level: "intermediate",
            standard: "cfa_institute",
            ethical_violation: "CFA Standard III(B) Fair Dealing",
            certification_focus: "cfa_level1",
            exam_weight: "high"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">Under CFA Standard III(B) Fair Dealing, are different service levels for different clients allowed?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">YES \u2014 Different service levels are acceptable if disclosed. Fair dealing \u2260 equal treatment. Premium services for higher-fee clients are acceptable with proper disclosure.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Key distinction: fair \u2260 equal. Disclose service level differences.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::ethics</span><span class="fc-tag">standard::cfa-institute</span><span class="fc-tag">type::standard</span></div></div>',
          card_type: "basic",
          tags: ["field::ethics", "standard::cfa-institute", "type::standard"],
          notes: "Key distinction: fair \u2260 equal. Disclose service level differences.",
          source_quote: "The standard does not require equal treatment, but does require fair treatment\u2014differences in service levels are acceptable if disclosed",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          fin_metadata: {
            card_subtype: "standard_card",
            field: "ethics",
            difficulty_level: "intermediate",
            standard: "cfa_institute",
            certification_focus: "cfa_level1"
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Ethics content \u2192 separate cards for standard definition, violation scenario, and important nuance (fair \u2260 equal). The scenario card is self-contained with all information needed to assess. Each card cites the specific CFA standard. All front/back use fc-* HTML; ethics cards use fc-meaning for the yes/no + standard violation."
  },

  {
    name: "gaap_ifrs_comparison",
    input: `Under US GAAP, inventory can be valued using LIFO (Last-In, First-Out), FIFO (First-In, First-Out), or weighted average cost. However, IFRS prohibits the use of LIFO. This is a significant difference between the two standards. Under LIFO, the most recent inventory costs are expensed first, which can result in lower taxable income during periods of rising prices.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">Under US GAAP, what inventory costing methods are permitted?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">1. LIFO (Last-In, First-Out)\n2. FIFO (First-In, First-Out)\n3. Weighted Average Cost</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">LIFO is prohibited under IFRS \u2014 this is a key GAAP/IFRS difference</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::accounting</span><span class="fc-tag">standard::gaap</span><span class="fc-tag">type::standard</span><span class="fc-tag">topic::inventory</span></div></div>',
          card_type: "basic",
          tags: ["field::accounting", "standard::gaap", "type::standard", "topic::inventory"],
          notes: "LIFO is prohibited under IFRS\u2014this is a key GAAP/IFRS difference",
          source_quote: "Under US GAAP, inventory can be valued using LIFO (Last-In, First-Out), FIFO (First-In, First-Out), or weighted average cost",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          fin_metadata: {
            card_subtype: "standard_card",
            field: "accounting",
            difficulty_level: "foundational",
            standard: "gaap",
            gaap_ifrs_difference: true,
            certification_focus: "cpa",
            exam_weight: "high"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">Is LIFO inventory costing permitted under IFRS?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">NO \u2014 IFRS prohibits LIFO. Only FIFO and weighted average cost are permitted under IFRS.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Key GAAP vs. IFRS difference \u2014 frequently tested</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::accounting</span><span class="fc-tag">standard::ifrs</span><span class="fc-tag">type::standard</span><span class="fc-tag">topic::inventory</span><span class="fc-tag">exam-weight::high</span></div></div>',
          card_type: "basic",
          tags: ["field::accounting", "standard::ifrs", "type::standard", "topic::inventory", "exam-weight::high"],
          notes: "Key GAAP vs. IFRS difference\u2014frequently tested",
          source_quote: "IFRS prohibits the use of LIFO",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          fin_metadata: {
            card_subtype: "standard_card",
            field: "accounting",
            difficulty_level: "foundational",
            standard: "ifrs",
            gaap_ifrs_difference: true,
            certification_focus: "cfa_level1",
            exam_weight: "high"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">Under LIFO, during periods of rising prices, what happens to taxable income?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Taxable income is lower. LIFO expenses the most recent (higher) costs first, reducing gross profit and taxable income.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">This tax advantage is why some US companies prefer LIFO</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::accounting</span><span class="fc-tag">standard::gaap</span><span class="fc-tag">type::standard</span><span class="fc-tag">topic::inventory</span></div></div>',
          card_type: "basic",
          tags: ["field::accounting", "standard::gaap", "type::standard", "topic::inventory"],
          notes: "This tax advantage is why some US companies prefer LIFO",
          source_quote: "Under LIFO, the most recent inventory costs are expensed first, which can result in lower taxable income during periods of rising prices",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          fin_metadata: {
            card_subtype: "standard_card",
            field: "accounting",
            difficulty_level: "intermediate",
            standard: "gaap",
            related_concepts: ["COGS", "gross profit", "tax planning"]
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "GAAP/IFRS difference \u2192 separate cards for each standard's rules. The IFRS prohibition is its own card. Tax implications of LIFO is separate. All cards specify which standard applies. gaap_ifrs_difference flag is set where relevant. All front/back use fc-* HTML; comparison cards use fc-meaning for the key distinction."
  },

  {
    name: "unsuitable_market_prediction",
    input: `Given the current economic indicators, including rising interest rates and declining consumer confidence, the stock market is likely to experience a correction in the coming months. Investors should consider reducing their equity exposure and increasing allocation to fixed income securities to protect their portfolios.`,
    output: {
      cards: [],
      unsuitable_content: [
        {
          content: "Given the current economic indicators, including rising interest rates and declining consumer confidence, the stock market is likely to experience a correction in the coming months. Investors should consider reducing their equity exposure and increasing allocation to fixed income securities to protect their portfolios.",
          reason: "market_prediction",
          explanation: "This content makes market predictions ('likely to experience a correction') and provides specific investment advice ('reduce equity exposure'). Flashcards test knowledge of financial concepts, not market timing or specific investment recommendations. Better content for flashcards: Definitions of market corrections, how interest rates affect equity valuations, or the relationship between consumer confidence and market performance\u2014factual concepts rather than predictions."
        }
      ]
    },
    explanation: "Market predictions and specific investment recommendations are unsuitable. The content uses predictive language ('likely to experience') and prescriptive advice ('should consider'). We redirect to factual concepts that could be tested."
  }
];

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Detects finance field from content
 */
export function detectFinField(content: string): FinField {
  const lowerContent = content.toLowerCase();

  const fieldSignals: Record<FinField, string[]> = {
    accounting: ['gaap', 'ifrs', 'revenue recognition', 'depreciation', 'amortization', 'journal entry', 'balance sheet', 'income statement', 'fasb'],
    corporate_finance: ['npv', 'irr', 'wacc', 'capital budgeting', 'capital structure', 'dividend', 'leverage', 'cost of capital'],
    investments: ['portfolio', 'diversification', 'asset allocation', 'risk-return', 'sharpe ratio', 'beta', 'capm', 'alpha'],
    portfolio_management: ['portfolio', 'rebalancing', 'asset allocation', 'ips', 'benchmark', 'tracking error'],
    fixed_income: ['bond', 'yield', 'duration', 'convexity', 'coupon', 'maturity', 'spread', 'credit risk'],
    equity: ['stock', 'equity', 'valuation', 'p/e ratio', 'eps', 'dividend', 'market cap', 'dcf'],
    derivatives: ['option', 'future', 'forward', 'swap', 'derivative', 'hedge', 'call', 'put', 'strike'],
    economics: ['gdp', 'inflation', 'monetary policy', 'fiscal policy', 'interest rate', 'unemployment', 'economic'],
    ethics: ['cfa standard', 'ethics', 'fiduciary', 'conflict of interest', 'disclosure', 'fair dealing', 'material nonpublic'],
    financial_reporting: ['financial statement', 'ratio', 'roe', 'roa', 'liquidity', 'profitability', 'solvency'],
    tax: ['tax', 'deduction', 'taxable income', 'capital gains', 'tax rate', 'deferral'],
    audit: ['audit', 'internal control', 'material misstatement', 'assurance', 'pcaob', 'aicpa'],
    banking: ['bank', 'loan', 'deposit', 'basel', 'capital requirement', 'liquidity ratio'],
    risk_management: ['risk', 'var', 'value at risk', 'hedge', 'exposure', 'risk management'],
    alternative_investments: ['hedge fund', 'private equity', 'real estate', 'commodities', 'alternative']
  };

  let maxScore = 0;
  let detectedField: FinField = 'financial_reporting'; // default

  for (const [field, signals] of Object.entries(fieldSignals)) {
    const score = signals.filter(s => lowerContent.includes(s)).length;
    if (score > maxScore) {
      maxScore = score;
      detectedField = field as FinField;
    }
  }

  return detectedField;
}

/**
 * Detects applicable standard from content
 */
export function detectStandard(content: string): FinStandard | undefined {
  const lowerContent = content.toLowerCase();

  if (lowerContent.includes('gaap') || lowerContent.includes('us generally accepted')) return 'gaap';
  if (lowerContent.includes('ifrs') || lowerContent.includes('international financial reporting')) return 'ifrs';
  if (lowerContent.includes('cfa standard') || lowerContent.includes('cfa institute')) return 'cfa_institute';
  if (lowerContent.includes('sec ') || lowerContent.includes('securities and exchange')) return 'sec';
  if (lowerContent.includes('finra')) return 'finra';
  if (lowerContent.includes('fasb')) return 'fasb';
  if (lowerContent.includes('iasb')) return 'iasb';
  if (lowerContent.includes('pcaob')) return 'pcaob';
  if (lowerContent.includes('aicpa')) return 'aicpa';
  if (lowerContent.includes('basel')) return 'basel';

  return undefined;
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
  const difficulty = options.difficulty ?? 'intermediate';
  const includeContext = options.include_context ?? true;
  const certFocus = options.certification_focus ?? 'general';
  const standardPref = options.standard_preference ?? 'auto-detect';
  const includeFormulas = options.include_formulas ?? true;

  return `Generate flashcards from the following finance/business content.

Configuration:
- Maximum cards: ${maxCards}
- Card style preference: ${cardStyle}
- Target difficulty: ${difficulty}
- Include context notes: ${includeContext}
- Certification focus: ${certFocus}
- Standard preference: ${standardPref}
- Include formula cards: ${includeFormulas}

Source content:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.
Remember: Specify standards, define formula variables, separate formulas from interpretation.`;
}

/**
 * Formats a financial formula with proper variable definitions
 */
export function formatFormulaCard(
  formulaName: string,
  formula: string,
  variables: Record<string, string>
): string {
  const variableList = Object.entries(variables)
    .map(([symbol, definition]) => `- ${symbol} = ${definition}`)
    .join('\n');

  return `**${formula}**\n\nwhere:\n${variableList}`;
}
