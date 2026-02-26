/**
 * FIN Exam Prep Sub-Hook
 *
 * Exam preparation-specific rules for flashcard generation within the FIN domain.
 * Provides certification routing (CFA L1-3, CPA, Series 7), IRAC structure for
 * ethics scenarios, journal entry debit/credit format, and LOS reference format.
 *
 * Used as a sub-hook to FIN_DOMAIN_HOOK — the parent retains all general
 * finance rules (formula formatting, standard specificity, tagging, etc.).
 *
 * @version 2.0.0
 * @domain fin
 * @hookKey exam-prep
 */

import type { DomainHook, FewShotExample } from '../types';

// ---------------------------------------------------------------------------
// Few-shot examples (declared before hook to avoid TDZ)
// ---------------------------------------------------------------------------

const EXAM_PREP_FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    name: 'cfa_formula_with_los',
    input: `CFA Level 1 LOS 7.a: Calculate and interpret the future value (FV) and present value (PV) of a single sum of money. FV = PV × (1 + r)^n, where r is the interest rate per period and n is the number of periods.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What is the formula for the future value (FV) of a single sum?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">FV = PV × (1 + r)<sup>n</sup></div></div><div class="fc-section fc-formula"><div class="fc-heading">Formula</div><div class="fc-content">\\( FV = PV \\times (1 + r)^{n} \\)<br>where \\( r \\) = interest rate per period, \\( n \\) = number of periods</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">LOS 7.a — Time Value of Money. Foundation for all discounted cash flow analysis.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::investments</span><span class="fc-tag">cert::cfa-l1</span><span class="fc-tag">type::formula</span><span class="fc-tag">exam-weight::high</span></div></div>',
          card_type: 'basic',
          tags: ['field::investments', 'cert::cfa-l1', 'type::formula', 'exam-weight::high'],
          notes: 'LOS 7.a — Time Value of Money. Foundation for all discounted cash flow analysis.',
          source_quote: 'FV = PV × (1 + r)^n, where r is the interest rate per period and n is the number of periods.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          fin_metadata: {
            card_subtype: 'formula_card',
            field: 'investments',
            difficulty_level: 'foundational',
            certification_focus: 'cfa_level1',
            formula_latex: 'FV = PV \\times (1 + r)^{n}',
            variables: { PV: 'present value', r: 'interest rate per period', n: 'number of periods' },
            exam_weight: 'high',
            exam_subject: 'Quantitative Methods',
            los_reference: 'LOS 7.a',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'CFA L1 formula → basic Q&A with fc-formula section. Populates certification_focus, exam_subject, los_reference, and exam_weight. Variables defined in both the back field and metadata.',
  },
  {
    name: 'ethics_scenario_irac',
    input: `A CFA charterholder manages a pension fund. She discovers that a close friend's company is about to announce a merger. She purchases shares of the company for the pension fund before the announcement, believing it will benefit her clients. Has she violated any CFA Institute standards?`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">A CFA charterholder manages a pension fund. She learns that a close friend\'s company is about to announce a merger and purchases shares for the fund before the announcement. Has she violated any standards?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Yes — Standard II(A): Material Nonpublic Information</div></div><div class="fc-section fc-notes"><div class="fc-heading">IRAC Analysis</div><div class="fc-content"><strong>Issue:</strong> Trading on information not yet public<br><strong>Rule:</strong> Standard II(A) prohibits acting on material nonpublic information<br><strong>Analysis:</strong> Merger announcement is material (would affect price) and nonpublic (not yet announced). Trading ahead violates the standard regardless of intent to benefit clients.<br><strong>Conclusion:</strong> Violation of Standard II(A)</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::ethics</span><span class="fc-tag">cert::cfa-l1</span><span class="fc-tag">type::ethics</span><span class="fc-tag">exam-weight::high</span></div></div>',
          card_type: 'basic',
          tags: ['field::ethics', 'cert::cfa-l1', 'type::ethics', 'exam-weight::high'],
          notes: 'IRAC: Issue → Rule → Analysis → Conclusion. Good intent does not excuse violation.',
          source_quote: 'She purchases shares of the company for the pension fund before the announcement, believing it will benefit her clients.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          fin_metadata: {
            card_subtype: 'ethics_scenario_card',
            field: 'ethics',
            difficulty_level: 'intermediate',
            certification_focus: 'cfa_level1',
            ethical_violation: 'Standard II(A): Material Nonpublic Information',
            exam_weight: 'high',
            exam_subject: 'Ethical and Professional Standards',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'Ethics scenario → ethics_scenario_card with IRAC structure in notes section. Front presents complete scenario. Back identifies the violation. IRAC provides structured reasoning (Issue, Rule, Analysis, Conclusion).',
  },
  {
    name: 'cpa_journal_entry',
    input: `On December 1, a company purchases equipment for $50,000 by paying $20,000 in cash and signing a note payable for the remaining $30,000. The equipment has a useful life of 10 years with no salvage value. Record the journal entry for the purchase.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">Record the journal entry: Company purchases $50,000 equipment, paying $20,000 cash and signing a $30,000 note payable.</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Journal Entry</div><div class="fc-content">DR Equipment $50,000<br>    CR Cash $20,000<br>    CR Notes Payable $30,000</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Asset increases (DR), cash decreases (CR), liability increases (CR). Debits = Credits: $50,000 = $20,000 + $30,000.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::accounting</span><span class="fc-tag">cert::cpa</span><span class="fc-tag">type::standard</span></div></div>',
          card_type: 'basic',
          tags: ['field::accounting', 'cert::cpa', 'type::standard'],
          notes: 'Asset increases (DR), cash decreases (CR), liability increases (CR). Debits = Credits.',
          source_quote: 'On December 1, a company purchases equipment for $50,000 by paying $20,000 in cash and signing a note payable for the remaining $30,000.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          fin_metadata: {
            card_subtype: 'journal_entry_card',
            field: 'accounting',
            difficulty_level: 'foundational',
            certification_focus: 'cpa',
            exam_subject: 'Financial Accounting and Reporting',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'Journal entry card → DR/CR format with balanced equation verified in notes. Uses journal_entry_card subtype. Certification focus CPA with exam_subject populated.',
  },
];

// ---------------------------------------------------------------------------
// Sub-Hook
// ---------------------------------------------------------------------------

export const FIN_EXAM_PREP_HOOK: DomainHook = {
  hookKey: 'exam-prep',
  displayName: 'Exam Prep',
  domain: 'fin',

  specializedRules: `### Exam Prep Sub-Hook Rules

#### Certification Routing
- Detect target certification from content context (CFA Level 1-3, CPA, Series 7, FRM, CAIA).
- Always populate the existing \`certification_focus\` field in fin_metadata when a certification is identifiable.
- Populate \`exam_subject\` with the specific exam topic area (e.g., "Quantitative Methods", "Financial Accounting and Reporting", "Ethical and Professional Standards").

#### LOS Reference Format
- When CFA Learning Outcome Statements are referenced, populate \`los_reference\` in metadata.
- Format: "LOS X.y" (e.g., "LOS 7.a", "LOS 12.c").
- Include the LOS reference in the notes section for study context.
- Mark LOS-referenced cards with \`exam-weight::high\` tag when the LOS covers a heavily tested topic.

#### IRAC Structure for Ethics Scenarios
- Ethics scenario cards use the IRAC framework in the fc-notes section.
- Format: **Issue** → **Rule** → **Analysis** → **Conclusion**.
- Use \`<strong>\` tags for IRAC labels inside fc-notes.
- Front: Complete scenario with all facts needed for analysis.
- Back: The violation/conclusion in fc-meaning, IRAC breakdown in fc-notes.
- Use \`card_subtype: 'ethics_scenario_card'\`.

#### Journal Entry Debit/Credit Format
- Journal entry cards present balanced DR/CR pairs.
- Format: "DR Account $Amount" and "CR Account $Amount" with indented credits.
- Always verify debits = credits and note the balance in fc-notes.
- Explain the account type effect: "Asset increases (DR), liability increases (CR)."
- Use \`card_subtype: 'journal_entry_card'\`.

#### Exam Weight Tagging
- Populate \`exam_weight\` ('high', 'medium', 'low') based on exam importance.
- Use \`exam-weight::high\` tag for heavily tested topics.
- CFA: Ethics is always high-weight; Financial Reporting & Analysis is high-weight for L1.
- CPA: Revenue recognition, leases, and governmental accounting are high-weight.

#### Exam Prep Metadata
- \`exam_subject\`: Specific exam topic area (e.g., "Quantitative Methods", "Financial Accounting and Reporting").
- \`los_reference\`: CFA LOS reference when applicable (e.g., "LOS 7.a"). Null for non-CFA content.
- Note: \`certification_focus\` already exists in the parent schema — populate it, do NOT duplicate it.

#### Exam Prep Tagging
- Always include certification tag: \`cert::cfa-l1\`, \`cert::cpa\`, \`cert::series-7\`, etc.
- Include exam weight tag: \`exam-weight::high\`, \`exam-weight::medium\`, \`exam-weight::low\`.
- Use field tags from parent: \`field::accounting\`, \`field::ethics\`, etc.`,

  cardTypeRules: '',
  metadataRules: '',
  taggingRules: '',
  htmlTemplateOverrides: '',

  fewShotExamples: EXAM_PREP_FEW_SHOT_EXAMPLES,

  metadataSchemaExtensions: {
    exam_subject: { type: ['string', 'null'], description: 'Specific exam topic area (e.g., "Quantitative Methods", "Financial Accounting and Reporting")' },
    los_reference: { type: ['string', 'null'], description: 'CFA Learning Outcome Statement reference (e.g., "LOS 7.a")' },
  },
};
