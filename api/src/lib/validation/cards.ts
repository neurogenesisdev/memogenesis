import { z } from 'zod';

// ---------------------------------------------------------------------------
// Domain taxonomy
// ---------------------------------------------------------------------------

/**
 * Supported card generation domains.
 */
export const CardDomainSchema = z.enum([
  'lang', // Japanese-English
  'general', // General knowledge, academic facts, definitions
  'med', // Medical education (pharmacology, pathology, anatomy)
  'stem-m', // Mathematics (formulas, theorems, proofs)
  'stem-cs', // Computer Science / Programming
  'fin', // Finance & Business (CFA, CPA, accounting, investments)
  'law', // Legal education (bar exam, case law, statutes)
]);

export type CardDomain = z.infer<typeof CardDomainSchema>;

// ---------------------------------------------------------------------------
// Shared enums
// ---------------------------------------------------------------------------

export const CardStyleSchema = z.enum(['basic', 'cloze', 'mixed']);
export const DifficultySchema = z.enum(['beginner', 'intermediate', 'advanced']);
export const ContentTypeSchema = z.enum(['text', 'url', 'pdf']);
export const ProductSourceSchema = z.enum([
  'anki_addon',
  'browser_extension',
  'android_app',
  'api',
]);
export const CardTypeSchema = z.enum(['basic', 'cloze']);

// ---------------------------------------------------------------------------
// Request schemas
// ---------------------------------------------------------------------------

/**
 * Generation options for /cards/generate request.
 */
export const GenerateOptionsSchema = z
  .object({
    max_cards: z.number().int().min(1).max(50).default(10),
    card_style: CardStyleSchema.default('mixed'),
    difficulty: DifficultySchema.default('intermediate'),
    include_context: z.boolean().default(false),
  })
  .strict();

export type GenerateOptions = z.infer<typeof GenerateOptionsSchema>;

/**
 * POST /cards/generate request body.
 */
export const GenerateRequestSchema = z
  .object({
    content: z.string().min(1, 'Content is required').max(102400, 'Content exceeds 100KB limit'),
    content_type: ContentTypeSchema,
    domain: CardDomainSchema,
    product_source: ProductSourceSchema,
    options: GenerateOptionsSchema.default({}),
  })
  .strict();

export type GenerateRequest = z.infer<typeof GenerateRequestSchema>;

// ---------------------------------------------------------------------------
// LANG domain output schemas (Claude response parsing)
// ---------------------------------------------------------------------------

/**
 * Self-evaluation confidence scores emitted by Claude per card.
 * atomicity and self_contained are trusted; factual is NOT trusted.
 */
export const ConfidenceScoresSchema = z.object({
  atomicity: z.number().min(0).max(1),
  self_contained: z.number().min(0).max(1),
});

export type ConfidenceScores = z.infer<typeof ConfidenceScoresSchema>;

/**
 * LANG-specific metadata for Japanese-English cards.
 */
export const LANGMetadataSchema = z.object({
  reading: z.string(), // furigana / pronunciation
  example_sentence: z.string(),
  example_translation: z.string(),
  register: z.enum(['formal', 'neutral', 'casual', 'vulgar']),
  jlpt_level: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).optional(),
  word_type: z.enum(['vocab', 'grammar', 'expression']).optional(),
});

export type LANGMetadata = z.infer<typeof LANGMetadataSchema>;

/**
 * A single LANG flashcard produced by Claude.
 */
export const LANGCardSchema = z.object({
  front: z.string().min(1),
  back: z.string().min(1),
  card_type: CardTypeSchema,
  tags: z.array(z.string()),
  notes: z.string(),
  source_quote: z.string(),
  confidence_scores: ConfidenceScoresSchema,
  lang_metadata: LANGMetadataSchema,
});

export type LANGCard = z.infer<typeof LANGCardSchema>;

/**
 * Content that Claude determined is unsuitable for flashcards.
 */
export const UnsuitableContentSchema = z.object({
  content: z.string(),
  reason: z.enum(['too_abstract', 'insufficient_detail', 'ambiguous', 'other']),
  explanation: z.string(),
});

export type UnsuitableContent = z.infer<typeof UnsuitableContentSchema>;

/**
 * Full Claude output for LANG card generation.
 * This is the shape Claude returns (parsed from JSON).
 */
export const LANGGenerateOutputSchema = z.object({
  cards: z.array(LANGCardSchema),
  unsuitable_content: z.array(UnsuitableContentSchema).default([]),
});

export type LANGGenerateOutput = z.infer<typeof LANGGenerateOutputSchema>;

// ---------------------------------------------------------------------------
// GENERAL domain output schemas (Claude response parsing)
// ---------------------------------------------------------------------------

/**
 * GENERAL-specific metadata for general knowledge cards.
 */
export const GeneralMetadataSchema = z.object({
  category: z.string(),
  difficulty_level: z.enum(['basic', 'intermediate', 'advanced']),
  related_concepts: z.array(z.string()).optional(),
});

export type GeneralMetadata = z.infer<typeof GeneralMetadataSchema>;

/**
 * A single GENERAL flashcard produced by Claude.
 */
export const GeneralCardSchema = z.object({
  front: z.string().min(1),
  back: z.string().min(1),
  card_type: CardTypeSchema,
  tags: z.array(z.string()),
  notes: z.string(),
  source_quote: z.string(),
  confidence_scores: ConfidenceScoresSchema,
  general_metadata: GeneralMetadataSchema,
});

export type GeneralCard = z.infer<typeof GeneralCardSchema>;

/**
 * Unsuitable content for GENERAL domain (extended reasons).
 */
export const GeneralUnsuitableContentSchema = z.object({
  content: z.string(),
  reason: z.enum([
    'systems_thinking',
    'open_ended',
    'opinion',
    'too_abstract',
    'insufficient_detail',
    'ambiguous',
    'other',
  ]),
  explanation: z.string(),
});

export type GeneralUnsuitableContent = z.infer<typeof GeneralUnsuitableContentSchema>;

/**
 * Full Claude output for GENERAL card generation.
 */
export const GeneralGenerateOutputSchema = z.object({
  cards: z.array(GeneralCardSchema),
  unsuitable_content: z.array(GeneralUnsuitableContentSchema).default([]),
});

export type GeneralGenerateOutput = z.infer<typeof GeneralGenerateOutputSchema>;

// ---------------------------------------------------------------------------
// MED domain output schemas (Claude response parsing)
// ---------------------------------------------------------------------------

/**
 * MED sub-domains for routing medical content.
 */
export const MedSubDomainSchema = z.enum(['anatomy', 'pathology', 'pharmacology']);
export type MedSubDomain = z.infer<typeof MedSubDomainSchema>;

/**
 * MED card subtypes for categorization.
 */
export const MedCardSubtypeSchema = z.enum([
  'drug_card',
  'mechanism_card',
  'vignette_card',
  'finding_card',
  'structure_card',
  'clinical_pearl',
]);
export type MedCardSubtype = z.infer<typeof MedCardSubtypeSchema>;

/**
 * MED-specific metadata for medical flashcards.
 */
export const MedMetadataSchema = z.object({
  sub_domain: MedSubDomainSchema,
  card_subtype: MedCardSubtypeSchema,
  source_citation: z.string().optional(),
  clinical_pearl: z.string().optional(),
  red_flag: z.string().optional(),
  drug_class: z.string().optional(),
  distinguishing_features: z.string().optional(),
});

export type MedMetadata = z.infer<typeof MedMetadataSchema>;

/**
 * A single MED flashcard produced by Claude.
 */
export const MedCardSchema = z.object({
  front: z.string().min(1),
  back: z.string().min(1),
  card_type: CardTypeSchema,
  tags: z.array(z.string()),
  notes: z.string(),
  source_quote: z.string(),
  confidence_scores: ConfidenceScoresSchema,
  med_metadata: MedMetadataSchema,
});

export type MedCard = z.infer<typeof MedCardSchema>;

/**
 * Unsuitable content for MED domain (same as GENERAL).
 */
export const MedUnsuitableContentSchema = z.object({
  content: z.string(),
  reason: z.enum([
    'systems_thinking',
    'open_ended',
    'opinion',
    'too_abstract',
    'insufficient_detail',
    'ambiguous',
    'other',
  ]),
  explanation: z.string(),
});

export type MedUnsuitableContent = z.infer<typeof MedUnsuitableContentSchema>;

/**
 * Full Claude output for MED card generation.
 */
export const MedGenerateOutputSchema = z.object({
  cards: z.array(MedCardSchema),
  unsuitable_content: z.array(MedUnsuitableContentSchema).default([]),
});

export type MedGenerateOutput = z.infer<typeof MedGenerateOutputSchema>;

// ---------------------------------------------------------------------------
// STEM-M domain output schemas (Claude response parsing)
// ---------------------------------------------------------------------------

/**
 * STEM-M card subtypes for mathematics.
 */
export const StemMCardSubtypeSchema = z.enum([
  'formula_card',
  'application_card',
  'variable_card',
  'definition_card',
  'theorem_card',
  'property_card',
]);
export type StemMCardSubtype = z.infer<typeof StemMCardSubtypeSchema>;

/**
 * STEM-M mathematical fields.
 */
export const MathFieldSchema = z.enum([
  'algebra',
  'calculus',
  'linear_algebra',
  'statistics',
  'probability',
  'geometry',
  'trigonometry',
  'number_theory',
  'discrete_math',
  'differential_equations',
]);
export type MathField = z.infer<typeof MathFieldSchema>;

/**
 * STEM-M difficulty levels.
 */
export const StemMDifficultySchema = z.enum(['precalculus', 'undergraduate', 'graduate']);
export type StemMDifficulty = z.infer<typeof StemMDifficultySchema>;

/**
 * STEM-M metadata for mathematics flashcards.
 */
export const StemMMetadataSchema = z.object({
  card_subtype: StemMCardSubtypeSchema,
  field: MathFieldSchema,
  difficulty_level: StemMDifficultySchema,
  formula_latex: z.string().optional(),
  variables: z.record(z.string()).optional(),
  domain_restrictions: z.string().optional(),
  application_context: z.string().optional(),
  related_formulas: z.array(z.string()).optional(),
  prerequisites: z.array(z.string()).optional(),
});

export type StemMMetadata = z.infer<typeof StemMMetadataSchema>;

/**
 * A single STEM-M flashcard produced by Claude.
 */
export const StemMCardSchema = z.object({
  front: z.string().min(1),
  back: z.string().min(1),
  card_type: CardTypeSchema,
  tags: z.array(z.string()),
  notes: z.string(),
  source_quote: z.string(),
  confidence_scores: ConfidenceScoresSchema,
  stem_m_metadata: StemMMetadataSchema,
});

export type StemMCard = z.infer<typeof StemMCardSchema>;

/**
 * Unsuitable content for STEM-M domain.
 */
export const StemMUnsuitableContentSchema = z.object({
  content: z.string(),
  reason: z.enum([
    'systems_thinking',
    'open_ended',
    'opinion',
    'too_abstract',
    'insufficient_detail',
    'ambiguous',
    'requires_calculation',
    'other',
  ]),
  explanation: z.string(),
});

export type StemMUnsuitableContent = z.infer<typeof StemMUnsuitableContentSchema>;

/**
 * Full Claude output for STEM-M card generation.
 */
export const StemMGenerateOutputSchema = z.object({
  cards: z.array(StemMCardSchema),
  unsuitable_content: z.array(StemMUnsuitableContentSchema).default([]),
});

export type StemMGenerateOutput = z.infer<typeof StemMGenerateOutputSchema>;

// ---------------------------------------------------------------------------
// STEM-CS domain output schemas (Claude response parsing)
// ---------------------------------------------------------------------------

/**
 * STEM-CS card subtypes for programming/CS.
 */
export const StemCSCardSubtypeSchema = z.enum([
  'output_prediction',
  'syntax_recall',
  'gotcha_card',
  'concept_card',
  'complexity_card',
  'comparison_card',
]);
export type StemCSCardSubtype = z.infer<typeof StemCSCardSubtypeSchema>;

/**
 * Programming languages.
 */
export const ProgrammingLanguageSchema = z.enum([
  'python',
  'javascript',
  'typescript',
  'java',
  'c',
  'cpp',
  'csharp',
  'go',
  'rust',
  'ruby',
  'php',
  'swift',
  'kotlin',
  'sql',
  'bash',
  'html',
  'css',
  'other',
]);
export type ProgrammingLanguage = z.infer<typeof ProgrammingLanguageSchema>;

/**
 * CS fields.
 */
export const CSFieldSchema = z.enum([
  'programming',
  'algorithms',
  'data_structures',
  'databases',
  'networking',
  'operating_systems',
  'web_development',
  'systems_design',
  'security',
]);
export type CSField = z.infer<typeof CSFieldSchema>;

/**
 * STEM-CS difficulty levels.
 */
export const StemCSDifficultySchema = z.enum(['beginner', 'intermediate', 'advanced']);
export type StemCSDifficulty = z.infer<typeof StemCSDifficultySchema>;

/**
 * STEM-CS metadata for programming/CS flashcards.
 */
export const StemCSMetadataSchema = z.object({
  card_subtype: StemCSCardSubtypeSchema,
  field: CSFieldSchema,
  language: ProgrammingLanguageSchema.optional(),
  language_version: z.string().optional(),
  difficulty_level: StemCSDifficultySchema,
  runnable: z.boolean(),
  expected_output: z.string().optional(),
  common_mistake: z.string().optional(),
  time_complexity: z.string().optional(),
  space_complexity: z.string().optional(),
  related_concepts: z.array(z.string()).optional(),
});

export type StemCSMetadata = z.infer<typeof StemCSMetadataSchema>;

/**
 * A single STEM-CS flashcard produced by Claude.
 */
export const StemCSCardSchema = z.object({
  front: z.string().min(1),
  back: z.string().min(1),
  card_type: CardTypeSchema,
  tags: z.array(z.string()),
  notes: z.string(),
  source_quote: z.string(),
  confidence_scores: ConfidenceScoresSchema,
  stem_cs_metadata: StemCSMetadataSchema,
});

export type StemCSCard = z.infer<typeof StemCSCardSchema>;

/**
 * Unsuitable content for STEM-CS domain.
 */
export const StemCSUnsuitableContentSchema = z.object({
  content: z.string(),
  reason: z.enum([
    'systems_thinking',
    'open_ended',
    'opinion',
    'too_abstract',
    'insufficient_detail',
    'ambiguous',
    'ide_answerable',
    'too_long',
    'other',
  ]),
  explanation: z.string(),
});

export type StemCSUnsuitableContent = z.infer<typeof StemCSUnsuitableContentSchema>;

/**
 * Full Claude output for STEM-CS card generation.
 */
export const StemCSGenerateOutputSchema = z.object({
  cards: z.array(StemCSCardSchema),
  unsuitable_content: z.array(StemCSUnsuitableContentSchema).default([]),
});

export type StemCSGenerateOutput = z.infer<typeof StemCSGenerateOutputSchema>;

// ---------------------------------------------------------------------------
// FIN domain output schemas (Claude response parsing)
// ---------------------------------------------------------------------------

/**
 * FIN card subtypes for finance/business.
 */
export const FinCardSubtypeSchema = z.enum([
  'formula_card',
  'ratio_card',
  'standard_card',
  'definition_card',
  'ethics_card',
  'rule_card',
  'comparison_card',
  'scenario_card',
]);
export type FinCardSubtype = z.infer<typeof FinCardSubtypeSchema>;

/**
 * Finance fields.
 */
export const FinFieldSchema = z.enum([
  'accounting',
  'corporate_finance',
  'investments',
  'portfolio_management',
  'fixed_income',
  'equity',
  'derivatives',
  'economics',
  'ethics',
  'financial_reporting',
  'tax',
  'audit',
  'banking',
  'risk_management',
  'alternative_investments',
]);
export type FinField = z.infer<typeof FinFieldSchema>;

/**
 * Finance standards.
 */
export const FinStandardSchema = z.enum([
  'gaap',
  'ifrs',
  'cfa_institute',
  'sec',
  'finra',
  'fasb',
  'iasb',
  'pcaob',
  'aicpa',
  'basel',
  'other',
]);
export type FinStandard = z.infer<typeof FinStandardSchema>;

/**
 * Certification focus.
 */
export const CertificationFocusSchema = z.enum([
  'cfa_level1',
  'cfa_level2',
  'cfa_level3',
  'cpa',
  'series_7',
  'series_66',
  'frm',
  'caia',
  'general',
]);
export type CertificationFocus = z.infer<typeof CertificationFocusSchema>;

/**
 * FIN difficulty levels.
 */
export const FinDifficultySchema = z.enum(['foundational', 'intermediate', 'advanced']);
export type FinDifficulty = z.infer<typeof FinDifficultySchema>;

/**
 * FIN-specific metadata for finance flashcards.
 */
export const FinMetadataSchema = z.object({
  card_subtype: FinCardSubtypeSchema,
  field: FinFieldSchema,
  difficulty_level: FinDifficultySchema,
  standard: FinStandardSchema.optional(),
  certification_focus: CertificationFocusSchema.optional(),
  formula_latex: z.string().optional(),
  variables: z.record(z.string()).optional(),
  ethical_violation: z.string().optional(),
  gaap_ifrs_difference: z.boolean().optional(),
  related_concepts: z.array(z.string()).optional(),
  exam_weight: z.enum(['high', 'medium', 'low']).optional(),
});

export type FinMetadata = z.infer<typeof FinMetadataSchema>;

/**
 * A single FIN flashcard produced by Claude.
 */
export const FinCardSchema = z.object({
  front: z.string().min(1),
  back: z.string().min(1),
  card_type: CardTypeSchema,
  tags: z.array(z.string()),
  notes: z.string(),
  source_quote: z.string(),
  confidence_scores: ConfidenceScoresSchema,
  fin_metadata: FinMetadataSchema,
});

export type FinCard = z.infer<typeof FinCardSchema>;

/**
 * Unsuitable content for FIN domain.
 */
export const FinUnsuitableContentSchema = z.object({
  content: z.string(),
  reason: z.enum([
    'systems_thinking',
    'open_ended',
    'opinion',
    'too_abstract',
    'insufficient_detail',
    'ambiguous',
    'market_prediction',
    'other',
  ]),
  explanation: z.string(),
});

export type FinUnsuitableContent = z.infer<typeof FinUnsuitableContentSchema>;

/**
 * Full Claude output for FIN card generation.
 */
export const FinGenerateOutputSchema = z.object({
  cards: z.array(FinCardSchema),
  unsuitable_content: z.array(FinUnsuitableContentSchema).default([]),
});

export type FinGenerateOutput = z.infer<typeof FinGenerateOutputSchema>;

// ---------------------------------------------------------------------------
// LAW domain output schemas (Claude response parsing)
// ---------------------------------------------------------------------------

/**
 * LAW card subtypes for legal education.
 */
export const LawCardSubtypeSchema = z.enum([
  'rule_elements',
  'case_holding',
  'statute_card',
  'definition_card',
  'test_card',
  'distinction_card',
  'jurisdiction_card',
]);
export type LawCardSubtype = z.infer<typeof LawCardSubtypeSchema>;

/**
 * Legal fields.
 */
export const LawFieldSchema = z.enum([
  'constitutional',
  'criminal',
  'civil_procedure',
  'contracts',
  'torts',
  'property',
  'evidence',
  'criminal_procedure',
  'administrative',
  'corporate',
  'tax',
  'family',
  'trusts_estates',
  'professional_responsibility',
  'international',
]);
export type LawField = z.infer<typeof LawFieldSchema>;

/**
 * Rule types.
 */
export const RuleTypeSchema = z.enum([
  'statute',
  'case_law',
  'regulation',
  'common_law',
  'constitutional',
]);
export type RuleType = z.infer<typeof RuleTypeSchema>;

/**
 * LAW difficulty levels.
 */
export const LawDifficultySchema = z.enum(['1L', '2L_3L', 'bar_prep', 'practice']);
export type LawDifficulty = z.infer<typeof LawDifficultySchema>;

/**
 * LAW-specific metadata for legal flashcards.
 */
export const LawMetadataSchema = z.object({
  card_subtype: LawCardSubtypeSchema,
  field: LawFieldSchema,
  difficulty_level: LawDifficultySchema,
  rule_type: RuleTypeSchema.optional(),
  jurisdiction: z.string(), // federal, state, majority, minority, mbe, specific state, etc.
  citation: z.string().optional(),
  elements: z.array(z.string()).optional(),
  majority_rule: z.boolean().optional(),
  minority_rule: z.string().optional(),
  related_rules: z.array(z.string()).optional(),
  bar_tested: z.boolean().optional(),
  mnemonic: z.string().optional(),
});

export type LawMetadata = z.infer<typeof LawMetadataSchema>;

/**
 * A single LAW flashcard produced by Claude.
 */
export const LawCardSchema = z.object({
  front: z.string().min(1),
  back: z.string().min(1),
  card_type: CardTypeSchema,
  tags: z.array(z.string()),
  notes: z.string(),
  source_quote: z.string(),
  confidence_scores: ConfidenceScoresSchema,
  law_metadata: LawMetadataSchema,
});

export type LawCard = z.infer<typeof LawCardSchema>;

/**
 * Unsuitable content for LAW domain.
 */
export const LawUnsuitableContentSchema = z.object({
  content: z.string(),
  reason: z.enum([
    'systems_thinking',
    'open_ended',
    'opinion',
    'too_abstract',
    'insufficient_detail',
    'ambiguous',
    'policy_argument',
    'other',
  ]),
  explanation: z.string(),
});

export type LawUnsuitableContent = z.infer<typeof LawUnsuitableContentSchema>;

/**
 * Full Claude output for LAW card generation.
 */
export const LawGenerateOutputSchema = z.object({
  cards: z.array(LawCardSchema),
  unsuitable_content: z.array(LawUnsuitableContentSchema).default([]),
});

export type LawGenerateOutput = z.infer<typeof LawGenerateOutputSchema>;

// ---------------------------------------------------------------------------
// API response schemas
// ---------------------------------------------------------------------------

/**
 * Rejected card detail in API response.
 */
export const RejectedCardSchema = z.object({
  card: LANGCardSchema,
  errors: z.array(z.string()),
});

export type RejectedCard = z.infer<typeof RejectedCardSchema>;

/**
 * Usage info returned in generation response.
 */
export const GenerateUsageSchema = z.object({
  cards_generated: z.number().int().nonnegative(),
  cards_rejected: z.number().int().nonnegative(),
  free_remaining: z.number().int().nonnegative().nullable(),
  tokens_used: z.number().int().nonnegative(),
});

export type GenerateUsage = z.infer<typeof GenerateUsageSchema>;

/**
 * POST /cards/generate response body.
 */
export const GenerateResponseSchema = z.object({
  request_id: z.string(),
  cards: z.array(LANGCardSchema),
  rejected: z.array(RejectedCardSchema).optional(),
  unsuitable_content: z.array(UnsuitableContentSchema).optional(),
  usage: GenerateUsageSchema,
  warnings: z.array(z.string()),
});

export type GenerateResponse = z.infer<typeof GenerateResponseSchema>;
