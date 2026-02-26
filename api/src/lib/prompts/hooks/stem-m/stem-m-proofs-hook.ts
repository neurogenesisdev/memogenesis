/**
 * STEM-M Proofs & Theorems Sub-Hook
 *
 * Proof-specific rules for flashcard generation within the STEM-M domain.
 * Provides theorem statement cards, proof strategy cards, counterexample cards,
 * epsilon-delta format, LaTeX conventions for proofs, and a PREFERRED cloze
 * policy (overrides parent CONDITIONAL).
 *
 * Used as a sub-hook to STEM_M_DOMAIN_HOOK — the parent retains all general
 * mathematics rules (LaTeX formatting, variable definitions, domain restrictions, etc.).
 *
 * @version 2.0.0
 * @domain stem-m
 * @hookKey proofs
 */

import type { DomainHook, FewShotExample } from '../types';

// ---------------------------------------------------------------------------
// Few-shot examples (declared before hook to avoid TDZ)
// ---------------------------------------------------------------------------

const PROOFS_FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    name: 'theorem_statement',
    input: `The Bolzano-Weierstrass theorem states that every bounded sequence in ℝⁿ has a convergent subsequence. This is a fundamental result in real analysis, used to prove the Heine-Borel theorem and the existence of extrema for continuous functions on closed bounded intervals.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">State the Bolzano-Weierstrass theorem.</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Theorem</div><div class="fc-content">Every bounded sequence in \\( \\mathbb{R}^n \\) has a convergent subsequence.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Used to prove: Heine-Borel theorem, existence of extrema for continuous functions on closed bounded intervals. Prerequisites: bounded sequences, subsequences, convergence.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::calculus</span><span class="fc-tag">topic::sequences</span><span class="fc-tag">type::theorem</span></div></div>',
          card_type: 'basic',
          tags: ['field::calculus', 'topic::sequences', 'type::theorem'],
          notes: 'Used to prove: Heine-Borel theorem, existence of extrema for continuous functions on closed bounded intervals.',
          source_quote: 'The Bolzano-Weierstrass theorem states that every bounded sequence in ℝⁿ has a convergent subsequence.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_m_metadata: {
            card_subtype: 'theorem_card',
            field: 'calculus',
            difficulty_level: 'undergraduate',
            theorem_name: 'Bolzano-Weierstrass theorem',
            proof_prerequisites: ['bounded sequences', 'subsequences', 'convergence in ℝⁿ'],
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'Theorem statement → basic Q&A with "State [theorem]" pattern. Uses theorem_card subtype (from parent). Populates theorem_name and proof_prerequisites. Proof itself is NOT included — that would be a separate card.',
  },
  {
    name: 'proof_strategy',
    input: `Proof by contradiction: Assume the negation of the statement you want to prove. Then derive a logical contradiction, which proves the original statement must be true. Example: To prove √2 is irrational, assume √2 = p/q in lowest terms, then show both p and q must be even, contradicting "lowest terms."`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">When should you use proof by contradiction, and what is the general strategy?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Strategy</div><div class="fc-content">Assume the negation of the statement. Derive a logical contradiction. Conclude the original statement must be true.</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Use when: direct proof is difficult, the negation leads to a concrete falsifiable claim, or the statement involves non-existence/irrationality.<br>Classic example: \\( \\sqrt{2} \\) is irrational — assume \\( \\sqrt{2} = p/q \\) in lowest terms, derive both even → contradiction.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::number-theory</span><span class="fc-tag">topic::proofs</span><span class="fc-tag">type::definition</span></div></div>',
          card_type: 'basic',
          tags: ['field::number-theory', 'topic::proofs', 'type::definition'],
          notes: 'Use when: direct proof is difficult, the negation leads to a concrete falsifiable claim, or the statement involves non-existence/irrationality.',
          source_quote: 'Proof by contradiction: Assume the negation of the statement you want to prove. Then derive a logical contradiction.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_m_metadata: {
            card_subtype: 'proof_strategy_card',
            field: 'number_theory',
            difficulty_level: 'undergraduate',
            proof_technique: 'contradiction',
            theorem_name: null,
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'Proof technique → proof_strategy_card with strategy steps and "when to use" guidance. Populates proof_technique: contradiction. Basic Q&A because the strategy itself requires understanding, not fill-in-the-blank.',
  },
  {
    name: 'counterexample_cloze',
    input: `Statement: "Every continuous function is differentiable." This is FALSE. Counterexample: f(x) = |x| is continuous everywhere but not differentiable at x = 0 (the left and right derivatives differ: -1 and +1). The Weierstrass function is continuous everywhere but differentiable nowhere.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-cloze">"Every continuous function is differentiable" is {{c1::FALSE}}. Counterexample: {{c2::f(x) = |x|}} is continuous but not differentiable at {{c3::x = 0}}.</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">FALSE; \\( f(x) = |x| \\); \\( x = 0 \\)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">At \\( x = 0 \\): left derivative = \\( -1 \\), right derivative = \\( +1 \\) \\( \\Rightarrow \\) not differentiable.<br>Extreme case: Weierstrass function is continuous everywhere, differentiable nowhere.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::calculus</span><span class="fc-tag">topic::proofs</span><span class="fc-tag">type::theorem</span></div></div>',
          card_type: 'cloze',
          tags: ['field::calculus', 'topic::proofs', 'type::theorem'],
          notes: 'At x = 0: left derivative = -1, right derivative = +1. Extreme case: Weierstrass function is continuous everywhere, differentiable nowhere.',
          source_quote: 'Statement: "Every continuous function is differentiable." This is FALSE.',
          confidence_scores: { atomicity: 0.9, self_contained: 1.0 },
          stem_m_metadata: {
            card_subtype: 'counterexample_card',
            field: 'calculus',
            difficulty_level: 'undergraduate',
            proof_technique: 'construction',
            theorem_name: null,
            proof_prerequisites: ['continuity', 'differentiability', 'left and right derivatives'],
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'Counterexample → cloze format (PREFERRED policy). Three cloze deletions: truth value, the function, and the point of non-differentiability. Uses counterexample_card subtype with proof_technique: construction (constructing a counterexample).',
  },
];

// ---------------------------------------------------------------------------
// Sub-Hook
// ---------------------------------------------------------------------------

export const STEM_M_PROOFS_HOOK: DomainHook = {
  hookKey: 'proofs',
  displayName: 'Proofs & Theorems',
  domain: 'stem-m',

  specializedRules: `### Proofs & Theorems Sub-Hook Rules

#### Theorem Statement Cards
- Front: "State [theorem name]" — never ask for the proof.
- Back: Precise theorem statement in fc-meaning, applications/dependencies in fc-notes.
- Use \`card_subtype: 'theorem_card'\` (from parent).
- Always populate \`theorem_name\` in metadata.
- List prerequisites in \`proof_prerequisites\` metadata.

#### Proof Strategy Cards
- Front: "When should you use [technique], and what is the strategy?"
- Back: Step-by-step strategy in fc-meaning, "when to use" guidance in fc-notes.
- Use \`card_subtype: 'proof_strategy_card'\`.
- Always populate \`proof_technique\` in metadata.

#### Counterexample Cards
- Front: Statement + "TRUE or FALSE" or cloze with truth value + counterexample.
- Back: The counterexample with explanation of why it disproves the statement.
- Use \`card_subtype: 'counterexample_card'\`.
- Set \`proof_technique: 'construction'\` (constructing a counterexample is a constructive proof).

#### Epsilon-Delta Format
- For limit proofs, use the standard format: "Given \\( \\varepsilon > 0 \\), find \\( \\delta > 0 \\) such that..."
- Use \\( \\varepsilon \\) and \\( \\delta \\) (not ε and δ Unicode).
- Show the relationship between \\( \\delta \\) and \\( \\varepsilon \\) explicitly.

#### Proof LaTeX Conventions
- Use \\( \\therefore \\) for "therefore" conclusions.
- Use \\( \\Rightarrow \\) for logical implication.
- Use \\( \\square \\) or QED to mark proof completion.
- Use \\( \\forall \\), \\( \\exists \\) for quantifiers.
- Use \\( \\mathbb{R}, \\mathbb{Z}, \\mathbb{N}, \\mathbb{Q} \\) for number sets.

#### Cloze Policy Override: PREFERRED
- **USE cloze** for: truth value of statements, key steps in proof strategies, counterexamples, theorem conditions, logical connectors.
- **USE cloze** for: "Every bounded sequence has a {{c1::convergent subsequence}}" (theorem recall).
- **USE cloze** for: "[Statement] is {{c1::FALSE}}. Counterexample: {{c2::f(x) = |x|}}" (counterexample recall).
- **DO NOT use cloze** for: full theorem statements requiring "State [theorem]" format — use basic Q&A.
- Cloze is PREFERRED over basic for proof-related content because active recall of specific steps, conditions, and counterexamples strengthens proof-writing skills.

#### Proofs Metadata Population
- \`proof_technique\`: The proof method used — direct, contradiction, induction, contrapositive, construction.
- \`theorem_name\`: Name of the theorem for theorem_card and related cards. Null for general technique cards.
- \`proof_prerequisites\`: List of mathematical concepts required to understand the proof or theorem.

#### Proofs Tagging
- Always include \`topic::proofs\`.
- Include field tag from parent: \`field::calculus\`, \`field::linear-algebra\`, \`field::number-theory\`, etc.
- Include type tag: \`type::theorem\`, \`type::definition\`, \`type::property\`.`,

  cardTypeRules: '',
  metadataRules: '',
  taggingRules: '',
  htmlTemplateOverrides: '',

  fewShotExamples: PROOFS_FEW_SHOT_EXAMPLES,

  metadataSchemaExtensions: {
    proof_technique: {
      type: ['string', 'null'],
      enum: ['direct', 'contradiction', 'induction', 'contrapositive', 'construction', null],
      description: 'Proof method used (direct, contradiction, induction, contrapositive, construction)',
    },
    theorem_name: { type: ['string', 'null'], description: 'Name of the theorem' },
    proof_prerequisites: {
      type: 'array',
      items: { type: 'string' },
      description: 'Mathematical concepts required to understand the proof or theorem',
    },
  },
};
