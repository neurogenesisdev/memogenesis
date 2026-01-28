import { z } from 'zod';

// ---------------------------------------------------------------------------
// Domain taxonomy
// ---------------------------------------------------------------------------

/**
 * Supported card generation domains.
 * MVP: LANG (Japanese-English) only. Expand as domains are validated.
 */
export const CardDomainSchema = z.enum([
  'lang', // Japanese-English (MVP)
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
