import { Hono } from 'hono';
import type { Env, Variables } from '../types';
import { TTSRequestSchema, ImageSearchRequestSchema } from '../lib/validation/assets';
import { generateTTS, getCachedTTS, TTSError } from '../services/tts';
import { searchImages, UnsplashError } from '../services/unsplash';
import { extractSearchQuery } from '../services/imageQueryExtractor';
import { createSupabaseAdminClient } from '../lib/supabase';
import { recordUsage } from '../services/usage';
import { rateLimit } from '../middleware/rateLimit';
import { tieredRateLimit } from '../middleware/tieredRateLimit';

export const assetsRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>();

// Rate limit: 30 requests per minute for asset operations (higher due to caching)
assetsRoutes.use('/tts', rateLimit({ maxRequests: 30, windowMs: 60_000, handler: 'tts' }));
assetsRoutes.use('/image', rateLimit({ maxRequests: 30, windowMs: 60_000, handler: 'image' }));
// Tiered rate limit: daily operation cap
assetsRoutes.use('/tts', tieredRateLimit({ type: 'operation' }));
assetsRoutes.use('/image', tieredRateLimit({ type: 'operation' }));

/**
 * POST /assets/tts
 *
 * Generate TTS audio from text.
 * Checks R2 cache first, calls OpenAI TTS if cache miss.
 * Returns a proxy URL to the cached audio.
 */
assetsRoutes.post('/tts', async (c) => {
  const requestId = c.get('requestId');
  const userId = c.get('userId');

  if (!userId) {
    return c.json(
      {
        request_id: requestId,
        error: 'Authentication required',
        code: 'UNAUTHORIZED',
      },
      401,
    );
  }

  // Parse and validate request body
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(
      {
        request_id: requestId,
        error: 'Invalid JSON body',
        code: 'VALIDATION_ERROR',
      },
      400,
    );
  }

  const parsed = TTSRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        request_id: requestId,
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: { issues: parsed.error.issues },
      },
      400,
    );
  }

  const { text, voice, language, speed, product_source } = parsed.data;

  // Generate TTS (with caching)
  let result;
  try {
    result = await generateTTS(
      { text, voice, language, speed, requestId },
      c.env,
    );
  } catch (error) {
    if (error instanceof TTSError) {
      const statusMap: Record<string, number> = {
        TTS_TIMEOUT: 504,
        TTS_UNAVAILABLE: 502,
        TTS_REQUEST_ERROR: 500,
      };
      return c.json(
        {
          request_id: requestId,
          error:
            error.code === 'TTS_TIMEOUT'
              ? 'TTS generation timed out. Please try again.'
              : 'TTS service temporarily unavailable.',
          code: 'INTERNAL_ERROR',
        },
        (statusMap[error.code] ?? 500) as 500 | 502 | 504,
      );
    }
    throw error;
  }

  // Record usage (always, for audit trail)
  // Cache hit: characterCount = 0, Cache miss: characterCount = text.length
  const supabase = createSupabaseAdminClient(c.env);
  await recordUsage(userId, 'tts', product_source, 0, result.characterCount, supabase);

  return c.json({
    request_id: requestId,
    url: result.url,
    cache_key: result.cacheKey,
    cache_hit: result.cacheHit,
    character_count: result.characterCount,
  });
});

/**
 * GET /assets/tts/:cacheKey
 *
 * Proxy endpoint to serve cached TTS audio from R2.
 * Auth-gated to prevent unauthorized access.
 */
assetsRoutes.get('/tts/:cacheKey', async (c) => {
  const requestId = c.get('requestId');
  const userId = c.get('userId');

  if (!userId) {
    return c.json(
      {
        request_id: requestId,
        error: 'Authentication required',
        code: 'UNAUTHORIZED',
      },
      401,
    );
  }

  const cacheKey = c.req.param('cacheKey');

  // Validate cache key format (should be hex SHA256)
  if (!/^[a-f0-9]{64}$/.test(cacheKey)) {
    return c.json(
      {
        request_id: requestId,
        error: 'Invalid cache key format',
        code: 'VALIDATION_ERROR',
      },
      400,
    );
  }

  const cached = await getCachedTTS(cacheKey, c.env);
  if (!cached) {
    return c.json(
      {
        request_id: requestId,
        error: 'Audio not found',
        code: 'NOT_FOUND',
      },
      404,
    );
  }

  return new Response(cached.data, {
    headers: {
      'Content-Type': cached.contentType,
      'Cache-Control': 'private, max-age=3600', // 1 hour client cache
    },
  });
});

/**
 * POST /assets/image
 *
 * Search for images on Unsplash.
 * Automatically translates non-Latin text to English for better search results.
 */
assetsRoutes.post('/image', async (c) => {
  const requestId = c.get('requestId');
  const userId = c.get('userId');

  if (!userId) {
    return c.json(
      {
        request_id: requestId,
        error: 'Authentication required',
        code: 'UNAUTHORIZED',
      },
      401,
    );
  }

  // Parse and validate request body
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(
      {
        request_id: requestId,
        error: 'Invalid JSON body',
        code: 'VALIDATION_ERROR',
      },
      400,
    );
  }

  const parsed = ImageSearchRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        request_id: requestId,
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: { issues: parsed.error.issues },
      },
      400,
    );
  }

  const { query, product_source } = parsed.data;

  // Extract search query (translate if non-Latin)
  const searchQuery = await extractSearchQuery(query, requestId, c.env);

  // Search Unsplash
  let result;
  try {
    result = await searchImages({ query: searchQuery, requestId }, c.env);
  } catch (error) {
    if (error instanceof UnsplashError) {
      const statusMap: Record<string, number> = {
        UNSPLASH_TIMEOUT: 504,
        UNSPLASH_UNAVAILABLE: 502,
        UNSPLASH_REQUEST_ERROR: 500,
      };
      return c.json(
        {
          request_id: requestId,
          error:
            error.code === 'UNSPLASH_TIMEOUT'
              ? 'Image search timed out. Please try again.'
              : 'Image search service temporarily unavailable.',
          code: 'INTERNAL_ERROR',
        },
        (statusMap[error.code] ?? 500) as 500 | 502 | 504,
      );
    }
    throw error;
  }

  // No results found
  if (!result) {
    return c.json({
      request_id: requestId,
      url: null,
      message: 'No images found for the given query',
    });
  }

  // Record usage
  const supabase = createSupabaseAdminClient(c.env);
  await recordUsage(userId, 'image', product_source, 1, 0, supabase);

  return c.json({
    request_id: requestId,
    url: result.url,
    thumbnail_url: result.thumbnailUrl,
    attribution: result.attribution,
    photographer: result.photographer,
    photographer_url: result.photographerUrl,
    unsplash_url: result.unsplashUrl,
    download_location: result.downloadLocation,
  });
});
