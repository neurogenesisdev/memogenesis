/**
 * STEM-M Statistics Sub-Hook
 *
 * Statistics-specific rules for flashcard generation within the STEM-M domain.
 * Provides hypothesis test card structure, distribution parameter cards, p-value
 * interpretation cards, test type routing, and statistical LaTeX notation.
 *
 * Used as a sub-hook to STEM_M_DOMAIN_HOOK — the parent retains all general
 * mathematics rules (LaTeX formatting, variable definitions, domain restrictions, etc.).
 *
 * @version 2.0.0
 * @domain stem-m
 * @hookKey statistics
 */

import type { DomainHook, FewShotExample } from '../types';

// ---------------------------------------------------------------------------
// Few-shot examples (declared before hook to avoid TDZ)
// ---------------------------------------------------------------------------

const STATISTICS_FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    name: 'two_sample_t_test',
    input: `A two-sample t-test compares the means of two independent groups. The test statistic is t = (x̄₁ - x̄₂) / √(s₁²/n₁ + s₂²/n₂). The null hypothesis is H₀: μ₁ = μ₂. The alternative hypothesis is H₁: μ₁ ≠ μ₂ (two-tailed). Reject H₀ if |t| > t_critical at significance level α.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What is the test statistic for a two-sample t-test?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">\\( t = \\frac{\\bar{x}_1 - \\bar{x}_2}{\\sqrt{\\frac{s_1^2}{n_1} + \\frac{s_2^2}{n_2}}} \\)</div></div><div class="fc-section fc-formula"><div class="fc-heading">Hypotheses</div><div class="fc-content">\\( H_0: \\mu_1 = \\mu_2 \\)<br>\\( H_1: \\mu_1 \\neq \\mu_2 \\) (two-tailed)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Reject \\( H_0 \\) if \\( |t| > t_{\\text{critical}} \\) at significance level \\( \\alpha \\). Compares means of two independent groups.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::statistics</span><span class="fc-tag">topic::hypothesis-testing</span><span class="fc-tag">type::formula</span></div></div>',
          card_type: 'basic',
          tags: ['field::statistics', 'topic::hypothesis-testing', 'type::formula'],
          notes: 'Reject H₀ if |t| > t_critical at significance level α. Compares means of two independent groups.',
          source_quote: 'The test statistic is t = (x̄₁ - x̄₂) / √(s₁²/n₁ + s₂²/n₂).',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_m_metadata: {
            card_subtype: 'hypothesis_test_card',
            field: 'statistics',
            difficulty_level: 'undergraduate',
            formula_latex: 't = \\frac{\\bar{x}_1 - \\bar{x}_2}{\\sqrt{\\frac{s_1^2}{n_1} + \\frac{s_2^2}{n_2}}}',
            variables: {
              'x̄₁, x̄₂': 'sample means',
              's₁², s₂²': 'sample variances',
              'n₁, n₂': 'sample sizes',
            },
            test_type: 't',
            significance_level: 'α',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'Hypothesis test → hypothesis_test_card with H₀/H₁ pairs in fc-formula section and decision rule in notes. Populates test_type and significance_level metadata. LaTeX formatting for all mathematical expressions.',
  },
  {
    name: 'normal_distribution',
    input: `The normal distribution (Gaussian distribution) is a continuous probability distribution defined by two parameters: the mean (μ) and standard deviation (σ). The probability density function is f(x) = (1/(σ√(2π))) × e^(-(x-μ)²/(2σ²)). About 68% of values fall within 1σ of the mean, 95% within 2σ, and 99.7% within 3σ (empirical rule).`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What are the parameters and PDF of the normal distribution?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Parameters: mean \\( \\mu \\) and standard deviation \\( \\sigma \\)</div></div><div class="fc-section fc-formula"><div class="fc-heading">PDF</div><div class="fc-content">$$ f(x) = \\frac{1}{\\sigma\\sqrt{2\\pi}} e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}} $$</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Empirical rule: 68% within 1σ, 95% within 2σ, 99.7% within 3σ.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::statistics</span><span class="fc-tag">topic::distributions</span><span class="fc-tag">type::formula</span></div></div>',
          card_type: 'basic',
          tags: ['field::statistics', 'topic::distributions', 'type::formula'],
          notes: 'Empirical rule: 68% within 1σ, 95% within 2σ, 99.7% within 3σ.',
          source_quote: 'The normal distribution (Gaussian distribution) is a continuous probability distribution defined by two parameters: the mean (μ) and standard deviation (σ).',
          confidence_scores: { atomicity: 0.9, self_contained: 1.0 },
          stem_m_metadata: {
            card_subtype: 'distribution_card',
            field: 'statistics',
            difficulty_level: 'undergraduate',
            formula_latex: 'f(x) = \\frac{1}{\\sigma\\sqrt{2\\pi}} e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}',
            variables: { μ: 'mean', σ: 'standard deviation' },
            distribution: 'Normal (Gaussian)',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'Distribution card → distribution_card with parameters + PDF in fc-formula. Populates distribution metadata. Includes the empirical rule in notes for study context.',
  },
  {
    name: 'p_value_interpretation',
    input: `The p-value is the probability of observing a test statistic at least as extreme as the one computed, assuming the null hypothesis is true. A small p-value (typically ≤ 0.05) indicates strong evidence against the null hypothesis, so you reject H₀. A large p-value (> 0.05) indicates weak evidence, so you fail to reject H₀. The p-value is NOT the probability that H₀ is true.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What does a p-value represent, and what is a common misinterpretation?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The probability of observing a test statistic at least as extreme as computed, assuming \\( H_0 \\) is true</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">p ≤ 0.05 → reject \\( H_0 \\) (strong evidence against). p > 0.05 → fail to reject \\( H_0 \\).<br><strong>Common mistake:</strong> p-value is NOT the probability that \\( H_0 \\) is true.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::statistics</span><span class="fc-tag">topic::hypothesis-testing</span><span class="fc-tag">type::definition</span></div></div>',
          card_type: 'basic',
          tags: ['field::statistics', 'topic::hypothesis-testing', 'type::definition'],
          notes: 'p ≤ 0.05 → reject H₀. p > 0.05 → fail to reject H₀. Common mistake: p-value is NOT P(H₀ is true).',
          source_quote: 'The p-value is the probability of observing a test statistic at least as extreme as the one computed, assuming the null hypothesis is true.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_m_metadata: {
            card_subtype: 'p_value_card',
            field: 'statistics',
            difficulty_level: 'undergraduate',
            significance_level: '0.05',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'P-value concept → p_value_card with definition and common misinterpretation. Basic Q&A (conceptual understanding, not formula). Populates significance_level metadata.',
  },
];

// ---------------------------------------------------------------------------
// Sub-Hook
// ---------------------------------------------------------------------------

export const STEM_M_STATISTICS_HOOK: DomainHook = {
  hookKey: 'statistics',
  displayName: 'Statistics',
  domain: 'stem-m',

  specializedRules: `### Statistics Sub-Hook Rules

#### Hypothesis Test Card Structure
- Front: Question about the test statistic, decision rule, or test selection.
- Back: Test statistic formula in fc-meaning, H₀/H₁ pair in fc-formula section, decision rule in fc-notes.
- Always state both null and alternative hypotheses explicitly.
- Specify one-tailed vs two-tailed.
- Use \`card_subtype: 'hypothesis_test_card'\`.

#### Distribution Parameter Cards
- Front: "What are the parameters and PDF/PMF of [distribution]?"
- Back: Parameters + formula in fc-formula section, use case in notes.
- Always include the distribution name, its support (range of valid values), and key properties (mean, variance).
- Use \`card_subtype: 'distribution_card'\`.

#### P-Value Interpretation Cards
- Front: Question about p-value meaning, interpretation, or common mistakes.
- Back: Precise statistical definition — emphasize what the p-value IS and IS NOT.
- Always include the common misinterpretation: "p-value ≠ P(H₀ is true)."
- Use \`card_subtype: 'p_value_card'\`.

#### Test Type Routing
- Populate \`test_type\` metadata based on the statistical test:
  - \`z\`: z-test (known population σ, large n)
  - \`t\`: t-test (unknown σ, small n, comparing means)
  - \`chi2\`: chi-squared test (goodness of fit, independence)
  - \`f\`: F-test (comparing variances, regression ANOVA)
  - \`anova\`: ANOVA (comparing 3+ group means)

#### Statistical LaTeX Notation
- Use standard notation: \\( \\bar{x} \\) for sample mean, \\( \\hat{p} \\) for sample proportion.
- Greek letters for parameters: \\( \\mu \\) (population mean), \\( \\sigma \\) (population SD), \\( \\alpha \\) (significance level).
- Roman letters for statistics: \\( \\bar{x} \\) (sample mean), \\( s \\) (sample SD), \\( p \\) (p-value).
- Subscripts for groups: \\( \\bar{x}_1, \\bar{x}_2 \\) for two-sample tests.

#### Statistics Metadata Population
- \`test_type\`: Statistical test type (z, t, chi2, f, anova). Null for non-test cards.
- \`distribution\`: Distribution name for distribution_card (e.g., "Normal (Gaussian)", "Binomial", "Poisson"). Null for non-distribution cards.
- \`significance_level\`: Common α level or the one specified in content (e.g., "0.05", "0.01"). Null if not applicable.

#### Statistics Tagging
- Always include \`field::statistics\`.
- Include topic tag: \`topic::hypothesis-testing\`, \`topic::distributions\`, \`topic::regression\`, \`topic::confidence-intervals\`, \`topic::descriptive-stats\`.
- Include type tag from parent: \`type::formula\`, \`type::definition\`, \`type::application\`.

#### Cloze Policy for Statistics
- **USE cloze** for: test statistic formulas, decision rule thresholds, distribution parameters.
- **DO NOT use cloze** for: interpretation questions, conceptual definitions, test selection reasoning.
- Example cloze: "For a two-tailed z-test, reject H₀ if |z| > {{c1::z_{α/2}}}"
- Example basic: "What does a p-value represent?" → definition`,

  cardTypeRules: '',
  metadataRules: '',
  taggingRules: '',
  htmlTemplateOverrides: '',

  fewShotExamples: STATISTICS_FEW_SHOT_EXAMPLES,

  metadataSchemaExtensions: {
    test_type: {
      type: ['string', 'null'],
      enum: ['z', 't', 'chi2', 'f', 'anova', null],
      description: 'Statistical test type',
    },
    distribution: { type: ['string', 'null'], description: 'Distribution name (e.g., "Normal (Gaussian)", "Binomial")' },
    significance_level: { type: ['string', 'null'], description: 'Significance level (e.g., "0.05", "0.01")' },
  },
};
