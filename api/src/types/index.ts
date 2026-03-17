// Environment bindings (Cloudflare Workers)
export interface Env {
  // Supabase
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;

  // Feature flags
  LOG_LEVEL: 'debug' | 'info' | 'warn' | 'error';
  RATE_LIMIT_ENABLED: string; // "true" | "false"
  FREE_TIER_ENABLED: string; // "true" | "false"

  // CORS origin allowlist (comma-separated)
  ALLOWED_ORIGINS: string;

  // R2 bucket for TTS cache (Phase 4)
  TTS_CACHE: R2Bucket;

  // Claude API
  ANTHROPIC_API_KEY: string;

  // OpenAI TTS (Phase 4)
  OPENAI_API_KEY: string;

  // Unsplash (Phase 4)
  UNSPLASH_ACCESS_KEY: string;

  // Stripe (Phase 7)
  STRIPE_SECRET_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;

  // KV namespace for rate limiting (optional — absent in local dev, uses in-memory fallback)
  RATE_LIMIT_KV?: KVNamespace;

  // Workers AI — embedding pipeline (SP2, optional — absent in local dev)
  AI?: Ai;
  // Vectorize index for card front embeddings (SP2, optional — absent in local dev)
  CARD_FRONTS_INDEX?: VectorizeIndex;
}

// Hono context variables
export interface Variables {
  requestId: string;
  userId?: string;
  userEmail?: string;
}

// Standard API response wrapper
export interface ApiResponse<T> {
  request_id: string;
  data?: T;
  error?: string;
  code?: ErrorCode;
  details?: Record<string, unknown>;
}

// Error codes from PRD
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'USAGE_EXCEEDED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'CONTENT_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

// Product source tracking
export type ProductSource =
  | 'anki_addon'
  | 'browser_extension'
  | 'android_app'
  | 'api'
  | 'web_app';

// Subscription types
export type SubscriptionTier = 'free' | 'plus' | 'pro';
export type SubscriptionStatus = 'active' | 'past_due' | 'canceled' | 'unpaid';

// Action types for usage tracking
export type ActionType = 'generate' | 'enhance' | 'tts' | 'image' | 'import' | 'deck_index';

// Card types
export type CardType = 'basic' | 'cloze';
export type CardStyle = 'basic' | 'cloze' | 'mixed';
export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

