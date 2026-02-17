import { z } from 'zod';
import { ProductSourceSchema, CardDomainSchema, CardTypeSchema } from './cards';
import { TTSVoiceSchema } from './assets';

// ---------------------------------------------------------------------------
// Input card schema (request)
// ---------------------------------------------------------------------------

export const InputCardSchema = z
  .object({
    id: z.string().min(1, 'Card ID is required'),
    front: z.string().min(1, 'Front field is required'),
    back: z.string().min(1, 'Back field is required'),
    card_type: CardTypeSchema.default('basic'),
    existing_tags: z.array(z.string()).default([]),
    existing_notes: z.string().default(''),
  })
  .strict();

export type InputCard = z.infer<typeof InputCardSchema>;

// ---------------------------------------------------------------------------
// Enhancements schema (request)
// ---------------------------------------------------------------------------

export const EnhancementsSchema = z
  .object({
    add_tts: z.boolean().default(false),
    tts_voice: TTSVoiceSchema.default('alloy'),
    tts_language: z.string().min(2).max(10).default('en'), // BCP-47 language tag
    tts_speed: z.number().min(0.5).max(2.0).default(1.0),
    add_images: z.boolean().default(false),
    add_context: z.boolean().default(false),
    add_tags: z.boolean().default(false),
    fix_formatting: z.boolean().default(false),
  })
  .strict();

export type Enhancements = z.infer<typeof EnhancementsSchema>;

// ---------------------------------------------------------------------------
// Full enhance request schema
// ---------------------------------------------------------------------------

export const EnhanceRequestSchema = z
  .object({
    cards: z.array(InputCardSchema).min(1, 'At least one card is required').max(50, 'Maximum 50 cards per request'),
    product_source: ProductSourceSchema,
    domain: CardDomainSchema.optional().default('general'),
    enhancements: EnhancementsSchema,
  })
  .strict();

export type EnhanceRequest = z.infer<typeof EnhanceRequestSchema>;

// ---------------------------------------------------------------------------
// Claude output schemas (matches ENHANCE_OUTPUT_JSON_SCHEMA)
// ---------------------------------------------------------------------------

export const EnhancementTypeSchema = z.enum(['add_context', 'add_tags', 'fix_formatting']);
export type EnhancementType = z.infer<typeof EnhancementTypeSchema>;

export const SkippedEnhancementSchema = z.object({
  type: EnhancementTypeSchema,
  reason: z.string(),
});

export type SkippedEnhancement = z.infer<typeof SkippedEnhancementSchema>;

export const EnhancedCardOutputSchema = z.object({
  id: z.string(),
  front: z.string(),
  back: z.string(),
  suggested_tags: z.array(z.string()),
  context_notes: z.string(),
  skipped_enhancements: z.array(SkippedEnhancementSchema),
  image_search_query: z.string().nullable(),
});

export type EnhancedCardOutput = z.infer<typeof EnhancedCardOutputSchema>;

export const FailedCardOutputSchema = z.object({
  id: z.string(),
  error: z.string(),
});

export type FailedCardOutput = z.infer<typeof FailedCardOutputSchema>;

export const EnhanceClaudeOutputSchema = z.object({
  enhanced_cards: z.array(EnhancedCardOutputSchema),
  failed_cards: z.array(FailedCardOutputSchema),
});

export type EnhanceClaudeOutput = z.infer<typeof EnhanceClaudeOutputSchema>;

// ---------------------------------------------------------------------------
// API response schemas
// ---------------------------------------------------------------------------

export const EnhancedCardResponseSchema = z.object({
  id: z.string(),
  front: z.string(),
  back: z.string(),
  tags: z.array(z.string()), // Merged: existing + suggested
  notes: z.string(), // Appended: existing + context
  skipped_enhancements: z.array(SkippedEnhancementSchema),
  tts_front_url: z.string().nullable(),
  tts_back_url: z.string().nullable(),
  tts_answer_url: z.string().nullable(),
  tts_example_url: z.string().nullable(),
  image_url: z.string().nullable(),
  image_attribution: z.string().nullable(),
  image_search_query: z.string().nullable(),
});

export type EnhancedCardResponse = z.infer<typeof EnhancedCardResponseSchema>;

export const EnhanceUsageSchema = z.object({
  cards_enhanced: z.number().int().nonnegative(),
  tts_characters: z.number().int().nonnegative(), // Always 0 for Phase 3
  cost_cents: z.number().int().nonnegative(),
});

export type EnhanceUsage = z.infer<typeof EnhanceUsageSchema>;

export const EnhanceResponseSchema = z.object({
  request_id: z.string(),
  enhanced_cards: z.array(EnhancedCardResponseSchema),
  failed_cards: z.array(FailedCardOutputSchema),
  usage: EnhanceUsageSchema,
});

export type EnhanceResponse = z.infer<typeof EnhanceResponseSchema>;
