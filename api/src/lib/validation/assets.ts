import { z } from 'zod';
import { ProductSourceSchema } from './cards';

// ---------------------------------------------------------------------------
// TTS Voice enum
// ---------------------------------------------------------------------------

export const TTSVoiceSchema = z.enum([
  'alloy',
  'ash',
  'ballad',
  'coral',
  'echo',
  'fable',
  'marin',
  'nova',
  'onyx',
  'sage',
  'shimmer',
  'verse',
  'cedar',
]);

export type TTSVoice = z.infer<typeof TTSVoiceSchema>;

// ---------------------------------------------------------------------------
// TTS Request schema
// ---------------------------------------------------------------------------

export const TTSRequestSchema = z
  .object({
    text: z
      .string()
      .min(1, 'Text is required')
      .max(500, 'Text must be 500 characters or less'),
    voice: TTSVoiceSchema.default('alloy'),
    language: z.string().min(2).max(5).default('en'),
    speed: z.number().min(0.5).max(2.0).default(1.0),
    product_source: ProductSourceSchema,
  })
  .strict();

export type TTSRequest = z.infer<typeof TTSRequestSchema>;

// ---------------------------------------------------------------------------
// TTS Response schema
// ---------------------------------------------------------------------------

export const TTSResponseSchema = z.object({
  request_id: z.string(),
  url: z.string(), // Proxy URL: /assets/tts/{cacheKey}
  cache_key: z.string(),
  cache_hit: z.boolean(),
  character_count: z.number().int().nonnegative(),
});

export type TTSResponse = z.infer<typeof TTSResponseSchema>;

// ---------------------------------------------------------------------------
// Image Search Request schema
// ---------------------------------------------------------------------------

export const ImageSearchRequestSchema = z
  .object({
    query: z
      .string()
      .min(1, 'Search query is required')
      .max(200, 'Search query must be 200 characters or less'),
    product_source: ProductSourceSchema,
  })
  .strict();

export type ImageSearchRequest = z.infer<typeof ImageSearchRequestSchema>;

// ---------------------------------------------------------------------------
// Image Search Response schema
// ---------------------------------------------------------------------------

export const ImageSearchResponseSchema = z.object({
  request_id: z.string(),
  url: z.string().url(),
  thumbnail_url: z.string().url(),
  attribution: z.string(), // "Photo by {name} on Unsplash"
  photographer: z.string(),
  photographer_url: z.string().url(),
  unsplash_url: z.string().url(), // Link to photo on Unsplash (required by ToS)
  download_location: z.string().url(), // For triggering download per Unsplash ToS
});

export type ImageSearchResponse = z.infer<typeof ImageSearchResponseSchema>;

// ---------------------------------------------------------------------------
// No results response (for image search)
// ---------------------------------------------------------------------------

export const NoResultsResponseSchema = z.object({
  request_id: z.string(),
  url: z.null(),
  message: z.string(),
});

export type NoResultsResponse = z.infer<typeof NoResultsResponseSchema>;
