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
  'arts', // Arts & Humanities (art history, music, literature)
  'skill', // Hobbies & Skills (chess, cooking, sports, crafts)
  'mem', // Memory Techniques (mnemonics, memory palaces, PAO systems)
]);

export type CardDomain = z.infer<typeof CardDomainSchema>;

// ---------------------------------------------------------------------------
// Shared enums
// ---------------------------------------------------------------------------

export const CardStyleSchema = z.enum(['basic', 'cloze', 'mixed']);
export const DifficultySchema = z.enum(['beginner', 'intermediate', 'advanced']);
export const ContentTypeSchema = z.enum(['text', 'url', 'pdf', 'prompt']);
export const ProductSourceSchema = z.enum([
  'anki_addon',
  'browser_extension',
  'android_app',
  'api',
  'web_app',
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
    difficulty: DifficultySchema.optional().default('intermediate'),
    include_context: z.boolean().default(false),
  })
  .strict();

export type GenerateOptions = z.infer<typeof GenerateOptionsSchema>;

/**
 * POST /cards/generate request body.
 */
/**
 * BCP-47 language code pattern (e.g., 'en', 'ja', 'zh-TW', 'pt-BR').
 */
export const Bcp47Schema = z.string().regex(
  /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/,
  'Must be a valid BCP-47 language code (e.g., "en", "ja", "zh-TW")',
);

/**
 * POST /cards/generate request body.
 */
export const GenerateRequestSchema = z
  .object({
    content: z.string().min(1, 'Content is required'),
    content_type: ContentTypeSchema,
    domain: CardDomainSchema,
    product_source: ProductSourceSchema,
    options: GenerateOptionsSchema.default({
      max_cards: 10,
      card_style: 'mixed' as const,
      difficulty: 'intermediate' as const,
      include_context: false,
    }),
    hook_key: z.string().optional(),
    user_guidance: z.string().max(500).optional(),
    source_language: Bcp47Schema.optional(),
    output_language: Bcp47Schema.optional(),
    target_language: Bcp47Schema.optional(),
    existing_card_fronts: z.array(z.string().max(500)).max(200).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const { content, content_type } = data;
    const contentBytes = new TextEncoder().encode(content).length;

    switch (content_type) {
      case 'text':
      case 'prompt': {
        if (content.length < 10) {
          ctx.addIssue({
            code: 'too_small',
            minimum: 10,
            origin: 'string',
            inclusive: true,
            message: content_type === 'prompt'
              ? 'Directive must be at least 10 characters'
              : 'Content must be at least 10 characters',
            path: ['content'],
          });
        }
        if (contentBytes > 102_400) {
          ctx.addIssue({
            code: 'custom',
            message: 'Content exceeds 100KB limit',
            path: ['content'],
          });
        }
        break;
      }
      case 'url': {
        if (content.length > 2048) {
          ctx.addIssue({
            code: 'custom',
            message: 'URL exceeds 2048 character limit',
            path: ['content'],
          });
        }
        try {
          const parsed = new URL(content);
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            ctx.addIssue({
              code: 'custom',
              message: 'URL must use http or https protocol',
              path: ['content'],
            });
          }
        } catch {
          ctx.addIssue({
            code: 'custom',
            message: 'Content must be a valid URL when content_type is "url"',
            path: ['content'],
          });
        }
        break;
      }
      case 'pdf': {
        // ~13.9MB: ceil(10MB / 3) * 4 for base64 encoding overhead
        if (contentBytes > 14_680_064) {
          ctx.addIssue({
            code: 'custom',
            message: 'PDF content exceeds maximum size (~10MB file)',
            path: ['content'],
          });
        }
        if (content.length < 100) {
          ctx.addIssue({
            code: 'too_small',
            minimum: 100,
            origin: 'string',
            inclusive: true,
            message: 'PDF content is too short to be valid',
            path: ['content'],
          });
        }
        break;
      }
    }
  });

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
 * Content that Claude determined is unsuitable for flashcards.
 */
export const UnsuitableContentSchema = z.object({
  content: z.string(),
  reason: z.enum(['too_abstract', 'insufficient_detail', 'ambiguous', 'other']),
  explanation: z.string(),
});

export type UnsuitableContent = z.infer<typeof UnsuitableContentSchema>;

// ---------------------------------------------------------------------------
// LANGv2 domain output schemas (hook-based architecture)
// ---------------------------------------------------------------------------

/**
 * LANGv2-specific metadata — extends LANG with target_language and proficiency_level.
 * Used by the hook-based prompt architecture for multi-language support.
 */
export const LANGv2MetadataSchema = z.object({
  reading: z.string(),
  example_sentence: z.string(),
  example_translation: z.string(),
  register: z.enum(['formal', 'neutral', 'casual', 'vulgar']),
  target_language: z.string(),
  proficiency_level: z.string().nullable(),
  jlpt_level: z.enum(['N5', 'N4', 'N3', 'N2', 'N1']).nullish(), // backwards-compatible alias
  hsk_level: z.enum(['HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6', 'HSK 7-9']).nullish(),
  topik_level: z.enum(['TOPIK 1', 'TOPIK 2', 'TOPIK 3', 'TOPIK 4', 'TOPIK 5', 'TOPIK 6']).nullish(),
  speech_level: z.enum(['해요체', '합쇼체', '해체', '하게체', '하오체', '해라체']).nullish(),
  hanja_form: z.string().nullish(),
  aspect: z.enum(['perfective', 'imperfective']).nullish(),
  aspect_pair: z.string().nullish(),
  case_form: z.string().nullish(),
  gender: z.enum(['masculine', 'feminine', 'neuter']).nullish(),
  root: z.string().nullish(),
  dialect: z.enum(['msa', 'egyptian', 'levantine', 'gulf', 'moroccan']).nullish(),
  verbal_noun: z.string().nullish(),
  derived_forms: z.string().nullish(),
  word_type: z.enum(['vocab', 'grammar', 'expression']).optional(),
  audio_recommended: z.boolean().optional(),
  image_recommended: z.boolean().optional(),
  image_search_query: z.string().nullish(),
});

export type LANGv2Metadata = z.infer<typeof LANGv2MetadataSchema>;

/**
 * A single LANGv2 flashcard produced by the hook-based system.
 */
export const LANGv2CardSchema = z.object({
  front: z.string().min(1),
  back: z.string().min(1),
  card_type: CardTypeSchema,
  tags: z.array(z.string()),
  notes: z.string(),
  source_quote: z.string(),
  confidence_scores: ConfidenceScoresSchema,
  lang_metadata: LANGv2MetadataSchema,
});

export type LANGv2Card = z.infer<typeof LANGv2CardSchema>;

/**
 * Full Claude output for LANGv2 card generation.
 */
export const LANGv2GenerateOutputSchema = z.object({
  cards: z.array(LANGv2CardSchema),
  unsuitable_content: z.array(UnsuitableContentSchema).default([]),
});

export type LANGv2GenerateOutput = z.infer<typeof LANGv2GenerateOutputSchema>;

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
  image_recommended: z.boolean().optional(), // Image hint: figures, landmarks, specimens
  image_search_query: z.string().nullish(),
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
  image_recommended: z.boolean().optional(), // Image hint: anatomy, pathology, findings
  image_search_query: z.string().nullish(),
  // Pharmacology sub-hook extensions (optional — populated when hook_key='pharmacology')
  mechanism: z.string().optional(),
  adverse_effects_summary: z.string().optional(),
  contraindications: z.string().optional(),
  board_relevance: z.enum(['high-yield', 'low-yield', 'supplementary']).nullish(),
  // Pathology sub-hook extensions (optional — populated when hook_key='pathology')
  system: z.string().optional(),
  buzzword: z.string().optional(),
  classic_presentation: z.string().optional(),
  // Anatomy sub-hook extensions (optional — populated when hook_key='anatomy')
  structure_type: z.string().optional(),
  innervation: z.string().optional(),
  blood_supply: z.string().optional(),
  clinical_relevance: z.string().optional(),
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
  'hypothesis_test_card',
  'distribution_card',
  'p_value_card',
  'proof_strategy_card',
  'counterexample_card',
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
  variables: z.record(z.string(), z.string()).optional(),
  domain_restrictions: z.string().optional(),
  application_context: z.string().optional(),
  related_formulas: z.array(z.string()).optional(),
  prerequisites: z.array(z.string()).optional(),
  image_recommended: z.boolean().optional(), // Image hint: geometry, graphs, diagrams
  image_search_query: z.string().nullish(),
  // Statistics sub-hook extensions (optional — populated when hook_key='statistics')
  test_type: z.enum(['z', 't', 'chi2', 'f', 'anova']).nullish(),
  distribution: z.string().optional(),
  significance_level: z.string().optional(),
  // Proofs sub-hook extensions (optional — populated when hook_key='proofs')
  proof_technique: z.enum(['direct', 'contradiction', 'induction', 'contrapositive', 'construction']).nullish(),
  theorem_name: z.string().optional(),
  proof_prerequisites: z.array(z.string()).optional(),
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
  algorithm_class: z.string().optional(),   // e.g., "sorting", "graph-traversal", "dynamic-programming"
  related_concepts: z.array(z.string()).optional(),
  image_recommended: z.boolean().optional(),
  image_search_query: z.string().nullish(),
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
  'journal_entry_card',
  'ethics_scenario_card',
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
  variables: z.record(z.string(), z.string()).optional(),
  ethical_violation: z.string().optional(),
  gaap_ifrs_difference: z.boolean().optional(),
  related_concepts: z.array(z.string()).optional(),
  exam_weight: z.enum(['high', 'medium', 'low']).optional(),
  image_recommended: z.boolean().optional(),
  image_search_query: z.string().nullish(),
  // Exam prep sub-hook extensions (optional — populated when hook_key='exam-prep')
  exam_subject: z.string().optional(),
  los_reference: z.string().optional(),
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
  mbe_subject: z.enum(['contracts', 'torts', 'property', 'criminal-law', 'evidence', 'con-law', 'civil-procedure']).nullish(),
  mnemonic: z.string().optional(),
  image_recommended: z.boolean().optional(),
  image_search_query: z.string().nullish(),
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
// ARTS domain output schemas (Claude response parsing)
// ---------------------------------------------------------------------------

/**
 * ARTS card subtypes for arts & humanities.
 */
export const ArtsCardSubtypeSchema = z.enum([
  'identification_card',
  'artist_card',
  'work_card',
  'movement_card',
  'period_card',
  'term_card',
  'comparison_card',
  'context_card',
]);
export type ArtsCardSubtype = z.infer<typeof ArtsCardSubtypeSchema>;

/**
 * Arts fields.
 */
export const ArtsFieldSchema = z.enum([
  'visual_arts',
  'music',
  'literature',
  'architecture',
  'film',
  'theater',
  'philosophy',
  'history',
  'cultural_studies',
  'art_history',
]);
export type ArtsField = z.infer<typeof ArtsFieldSchema>;

/**
 * Art movements.
 */
export const ArtMovementSchema = z.enum([
  'renaissance',
  'baroque',
  'rococo',
  'neoclassicism',
  'romanticism',
  'realism',
  'impressionism',
  'post_impressionism',
  'expressionism',
  'cubism',
  'surrealism',
  'abstract_expressionism',
  'pop_art',
  'minimalism',
  'contemporary',
  'other',
]);
export type ArtMovement = z.infer<typeof ArtMovementSchema>;

/**
 * ARTS difficulty levels.
 */
export const ArtsDifficultySchema = z.enum(['survey', 'intermediate', 'specialized']);
export type ArtsDifficulty = z.infer<typeof ArtsDifficultySchema>;

/**
 * ARTS-specific metadata for arts & humanities flashcards.
 */
export const ArtsMetadataSchema = z.object({
  card_subtype: ArtsCardSubtypeSchema,
  field: ArtsFieldSchema,
  difficulty_level: ArtsDifficultySchema,
  movement: ArtMovementSchema.optional(),
  period: z.string().optional(),
  artist: z.string().optional(),
  work_title: z.string().optional(),
  medium: z.string().optional(),
  location: z.string().optional(),
  date_created: z.string().optional(),
  cultural_context: z.string().optional(),
  related_works: z.array(z.string()).optional(),
  related_artists: z.array(z.string()).optional(),
  image_recommended: z.boolean().optional(), // Image hint: visual identification cards
  audio_recommended: z.boolean().optional(), // Audio hint: music identification cards
  image_search_query: z.string().nullish(),
  // Music theory sub-hook extensions
  notation_system: z.enum(['scientific_pitch', 'helmholtz', 'solfege', 'nashville', 'roman_numeral']).nullish(),
  key_signature: z.string().nullish(),
  music_level: z.enum(['beginner', 'intermediate', 'advanced', 'conservatory']).nullish(),
  theory_topic: z.enum(['intervals', 'scales', 'chords', 'harmony', 'rhythm', 'form', 'counterpoint', 'orchestration', 'ear_training', 'sight_reading', 'general']).nullish(),
});

export type ArtsMetadata = z.infer<typeof ArtsMetadataSchema>;

/**
 * A single ARTS flashcard produced by Claude.
 */
export const ArtsCardSchema = z.object({
  front: z.string().min(1),
  back: z.string().min(1),
  card_type: CardTypeSchema,
  tags: z.array(z.string()),
  notes: z.string().default(''), // Claude sometimes omits notes for music content
  source_quote: z.string(),
  confidence_scores: ConfidenceScoresSchema,
  arts_metadata: ArtsMetadataSchema,
});

export type ArtsCard = z.infer<typeof ArtsCardSchema>;

/**
 * Unsuitable content for ARTS domain.
 */
export const ArtsUnsuitableContentSchema = z.object({
  content: z.string(),
  reason: z.enum([
    'systems_thinking',
    'open_ended',
    'opinion',
    'too_abstract',
    'insufficient_detail',
    'ambiguous',
    'subjective_interpretation',
    'other',
  ]),
  explanation: z.string(),
});

export type ArtsUnsuitableContent = z.infer<typeof ArtsUnsuitableContentSchema>;

/**
 * Full Claude output for ARTS card generation.
 */
export const ArtsGenerateOutputSchema = z.object({
  cards: z.array(ArtsCardSchema),
  unsuitable_content: z.array(ArtsUnsuitableContentSchema).default([]),
});

export type ArtsGenerateOutput = z.infer<typeof ArtsGenerateOutputSchema>;

// ---------------------------------------------------------------------------
// SKILL domain output schemas (Claude response parsing)
// ---------------------------------------------------------------------------

/**
 * SKILL card subtypes for hobbies & skills.
 */
export const SkillCardSubtypeSchema = z.enum([
  'situation_response',
  'pattern_recognition',
  'technique_card',
  'rule_card',
  'term_card',
  'equipment_card',
  'troubleshooting_card',
  'sequence_card',
]);
export type SkillCardSubtype = z.infer<typeof SkillCardSubtypeSchema>;

/**
 * Skill categories.
 */
export const SkillCategorySchema = z.enum([
  'board_games',
  'card_games',
  'video_games',
  'cooking',
  'sports',
  'music_performance',
  'crafts',
  'photography',
  'gardening',
  'fitness',
  'outdoor_skills',
  'home_improvement',
  'automotive',
  'other',
]);
export type SkillCategory = z.infer<typeof SkillCategorySchema>;

/**
 * SKILL difficulty levels.
 */
export const SkillDifficultySchema = z.enum(['beginner', 'intermediate', 'advanced', 'expert']);
export type SkillDifficulty = z.infer<typeof SkillDifficultySchema>;

/**
 * SKILL-specific metadata for hobbies & skills flashcards.
 */
export const SkillMetadataSchema = z.object({
  card_subtype: SkillCardSubtypeSchema,
  category: SkillCategorySchema,
  specific_skill: z.string(),
  difficulty_level: SkillDifficultySchema,
  situation_context: z.string().optional(),
  image_recommended: z.boolean().optional(), // Image hint: positions, form, techniques
  image_search_query: z.string().nullish(),
  equipment_needed: z.array(z.string()).optional(),
  safety_note: z.string().optional(),
  common_mistakes: z.array(z.string()).optional(),
  practice_tip: z.string().optional(),
  related_techniques: z.array(z.string()).optional(),
});

export type SkillMetadata = z.infer<typeof SkillMetadataSchema>;

/**
 * A single SKILL flashcard produced by Claude.
 */
export const SkillCardSchema = z.object({
  front: z.string().min(1),
  back: z.string().min(1),
  card_type: CardTypeSchema,
  tags: z.array(z.string()),
  notes: z.string(),
  source_quote: z.string(),
  confidence_scores: ConfidenceScoresSchema,
  skill_metadata: SkillMetadataSchema,
});

export type SkillCard = z.infer<typeof SkillCardSchema>;

/**
 * Unsuitable content for SKILL domain.
 */
export const SkillUnsuitableContentSchema = z.object({
  content: z.string(),
  reason: z.enum([
    'systems_thinking',
    'open_ended',
    'opinion',
    'too_abstract',
    'insufficient_detail',
    'ambiguous',
    'requires_practice',
    'subjective_preference',
    'other',
  ]),
  explanation: z.string(),
});

export type SkillUnsuitableContent = z.infer<typeof SkillUnsuitableContentSchema>;

/**
 * Full Claude output for SKILL card generation.
 */
export const SkillGenerateOutputSchema = z.object({
  cards: z.array(SkillCardSchema),
  unsuitable_content: z.array(SkillUnsuitableContentSchema).default([]),
});

export type SkillGenerateOutput = z.infer<typeof SkillGenerateOutputSchema>;

// ---------------------------------------------------------------------------
// MEM domain output schemas (Claude response parsing)
// ---------------------------------------------------------------------------

/**
 * MEM card subtypes for memory techniques.
 */
export const MemCardSubtypeSchema = z.enum([
  'technique_definition',
  'technique_steps',
  'technique_application',
  'component_card',
  'encoding_card',
  'history_card',
  'comparison_card',
  'principle_card',
  'template_card',
]);
export type MemCardSubtype = z.infer<typeof MemCardSubtypeSchema>;

/**
 * Memory techniques.
 */
export const MemoryTechniqueSchema = z.enum([
  'method_of_loci',
  'pao_system',
  'major_system',
  'dominic_system',
  'peg_system',
  'link_method',
  'chunking',
  'spaced_repetition',
  'elaborative_encoding',
  'visualization',
  'acronyms_acrostics',
  'other',
]);
export type MemoryTechnique = z.infer<typeof MemoryTechniqueSchema>;

/**
 * Application domains for memory techniques.
 */
export const MemApplicationDomainSchema = z.enum([
  'numbers',
  'names_faces',
  'vocabulary',
  'lists',
  'speeches',
  'cards',
  'abstract_data',
  'general',
]);
export type MemApplicationDomain = z.infer<typeof MemApplicationDomainSchema>;

/**
 * MEM difficulty levels.
 */
export const MemDifficultySchema = z.enum(['beginner', 'intermediate', 'advanced', 'competition']);
export type MemDifficulty = z.infer<typeof MemDifficultySchema>;

/**
 * MEM-specific metadata for memory techniques flashcards.
 */
export const MemMetadataSchema = z.object({
  card_subtype: MemCardSubtypeSchema,
  technique: MemoryTechniqueSchema,
  difficulty_level: MemDifficultySchema,
  application_domain: MemApplicationDomainSchema.optional(),
  requires_personal_imagery: z.boolean(),
  prerequisite_techniques: z.array(z.string()).optional(),
  competition_relevant: z.boolean().optional(),
  historical_figure: z.string().optional(),
  related_techniques: z.array(z.string()).optional(),
  image_recommended: z.boolean().optional(), // Image hint: visualization examples
  image_search_query: z.string().nullish(),
});

export type MemMetadata = z.infer<typeof MemMetadataSchema>;

/**
 * A single MEM flashcard produced by Claude.
 */
export const MemCardSchema = z.object({
  front: z.string().min(1),
  back: z.string().min(1),
  card_type: CardTypeSchema,
  tags: z.array(z.string()),
  notes: z.string(),
  source_quote: z.string(),
  confidence_scores: ConfidenceScoresSchema,
  mem_metadata: MemMetadataSchema,
});

export type MemCard = z.infer<typeof MemCardSchema>;

/**
 * Unsuitable content for MEM domain.
 */
export const MemUnsuitableContentSchema = z.object({
  content: z.string(),
  reason: z.enum([
    'requires_personal_imagery',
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

export type MemUnsuitableContent = z.infer<typeof MemUnsuitableContentSchema>;

/**
 * Full Claude output for MEM card generation.
 */
export const MemGenerateOutputSchema = z.object({
  cards: z.array(MemCardSchema),
  unsuitable_content: z.array(MemUnsuitableContentSchema).default([]),
});

export type MemGenerateOutput = z.infer<typeof MemGenerateOutputSchema>;

// ---------------------------------------------------------------------------
// Import schemas
// ---------------------------------------------------------------------------

/**
 * A single card in a POST /cards/import request.
 */
export const ImportCardSchema = z
  .object({
    front: z.string().min(1, 'Front is required').max(10_000),
    back: z.string().min(1, 'Back is required').max(10_000),
    tags: z.array(z.string().max(100)).max(50).default([]),
    card_type: CardTypeSchema.default('basic'),
  })
  .strict();

export type ImportCard = z.infer<typeof ImportCardSchema>;

/**
 * POST /cards/import request body.
 */
export const ImportRequestSchema = z
  .object({
    cards: z.array(ImportCardSchema).min(1).max(500),
    domain: CardDomainSchema,
    source_deck: z.string().max(500).optional(),
    product_source: ProductSourceSchema,
  })
  .strict();

export type ImportRequest = z.infer<typeof ImportRequestSchema>;

// ---------------------------------------------------------------------------
// Deck index schemas (SP5 — Anki deck indexing into Vectorize)
// ---------------------------------------------------------------------------

// Anki IDs are always integers — strict numeric pattern prevents LIKE wildcard injection
const AnkiIdSchema = z.string().regex(/^\d+$/, 'Must be a numeric Anki ID').max(20);

export const DeckIndexCardSchema = z
  .object({
    note_id: AnkiIdSchema,
    front: z.string().min(1).max(10_000),
  })
  .strict();
export type DeckIndexCard = z.infer<typeof DeckIndexCardSchema>;

export const DeckIndexRequestSchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('index'),
      deck_id: AnkiIdSchema,
      cards: z.array(DeckIndexCardSchema).min(1).max(500),
      domain: CardDomainSchema,
      product_source: ProductSourceSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal('cleanup'),
      deck_id: AnkiIdSchema,
      all_note_ids: z.array(AnkiIdSchema).max(20_000),
      product_source: ProductSourceSchema,
    })
    .strict(),
]);
export type DeckIndexRequest = z.infer<typeof DeckIndexRequestSchema>;

// ---------------------------------------------------------------------------
// API response schemas
// ---------------------------------------------------------------------------

/**
 * Usage info returned in generation response.
 */
export const GenerateUsageSchema = z.object({
  cards_generated: z.number().int().nonnegative(),
  cards_rejected: z.number().int().nonnegative(),
  cards_remaining: z.number().int().nonnegative().nullable(),
  tokens_used: z.number().int().nonnegative(),
});

export type GenerateUsage = z.infer<typeof GenerateUsageSchema>;

// ---------------------------------------------------------------------------
// Library query / delete schemas
// ---------------------------------------------------------------------------

/**
 * Query params for GET /cards (library).
 * Accepts string values from query params and coerces to proper types.
 */
export const LibraryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  domain: CardDomainSchema.optional(),
  search: z.string().max(200).optional(),
  sort: z.enum(['created_at', 'updated_at', 'domain']).default('created_at'),
  order: z.enum(['asc', 'desc']).default('desc'),
  tag: z.string().max(100).optional(),
  created_after: z.string().datetime().optional(),
  created_before: z.string().datetime().optional(),
});

export type LibraryQuery = z.infer<typeof LibraryQuerySchema>;

/**
 * Path params for DELETE /cards/:id.
 */
export const DeleteCardParamsSchema = z.object({
  id: z.string().uuid(),
});

/**
 * Body for DELETE /cards (bulk delete).
 */
export const BulkDeleteRequestSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
});

/**
 * Path params for PATCH /cards/:id.
 */
export const UpdateCardParamsSchema = z.object({
  id: z.string().uuid(),
});

/**
 * Body for PATCH /cards/:id (partial update).
 */
export const UpdateCardBodySchema = z.object({
  front: z.string().min(1).optional(),
  back: z.string().min(1).optional(),
  tags: z.array(z.string()).optional(),
  notes: z.string().optional(),
  domain: CardDomainSchema.optional(),
  product_source: ProductSourceSchema,
}).strict();

export type UpdateCardBody = z.infer<typeof UpdateCardBodySchema>;
