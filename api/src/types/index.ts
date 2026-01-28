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

  // KV namespace for rate limiting (Phase 2)
  // RATE_LIMIT: KVNamespace;

  // R2 bucket for TTS cache (Phase 4)
  // TTS_CACHE: R2Bucket;

  // Claude API (Phase 2)
  ANTHROPIC_API_KEY: string;

  // OpenAI (Phase 4)
  // OPENAI_API_KEY: string;

  // Unsplash (Phase 4)
  // UNSPLASH_ACCESS_KEY: string;

  // Stripe (Phase 5b)
  // STRIPE_SECRET_KEY: string;
  // STRIPE_WEBHOOK_SECRET: string;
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
  | 'CONTENT_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

// Product source tracking
export type ProductSource =
  | 'anki_addon'
  | 'browser_extension'
  | 'android_app'
  | 'api';

// Action types for usage tracking
export type ActionType = 'generate' | 'enhance' | 'tts' | 'image';

// Card types
export type CardType = 'basic' | 'cloze';
export type CardStyle = 'basic' | 'cloze' | 'mixed';
export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

// Content types for generation
export type ContentType = 'text' | 'url' | 'pdf' | 'transcript';

// Generation request status
export type GenerationStatus = 'pending' | 'processing' | 'completed' | 'failed';

// Generated card structure
export interface GeneratedCard {
  front: string;
  back: string;
  card_type: CardType;
  tags: string[];
  notes: string;
}

// Enhancement options
export interface EnhancementOptions {
  add_tts: boolean;
  add_images: boolean;
  add_context: boolean;
  add_tags: boolean;
  fix_formatting: boolean;
}

// Usage information returned in responses
export interface UsageInfo {
  cards_generated?: number;
  cards_enhanced?: number;
  tts_characters?: number;
  free_remaining: number | null; // null if on paid plan
  cost_cents: number;
}
