import type { MiddlewareHandler } from 'hono';
import type { Env, Variables } from '../types';

export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
}

interface BucketEntry {
  tokens: number;
  lastRefill: number;
}

// TODO: Replace with KV for production (in-memory resets on worker restart)
const buckets = new Map<string, BucketEntry>();

/**
 * Token bucket rate limiting middleware.
 *
 * Requires auth middleware to have run first (uses `c.get('userId')`).
 * Skips enforcement when RATE_LIMIT_ENABLED !== "true".
 *
 * Adds X-RateLimit-Remaining and X-RateLimit-Reset headers to all responses.
 * Returns 429 with standard error format when limit exceeded.
 */
export function rateLimit(config: RateLimitConfig): MiddlewareHandler<{
  Bindings: Env;
  Variables: Variables;
}> {
  return async (c, next) => {
    const userId = c.get('userId');

    // If no userId (unauthenticated route), skip rate limiting
    if (!userId) {
      await next();
      return;
    }

    const enabled = c.env.RATE_LIMIT_ENABLED === 'true';
    const now = Date.now();
    const key = `rate:${userId}`;

    let bucket = buckets.get(key);

    if (!bucket) {
      bucket = { tokens: config.maxRequests, lastRefill: now };
      buckets.set(key, bucket);
    }

    // Refill tokens based on elapsed time
    const elapsed = now - bucket.lastRefill;
    const refillRate = config.maxRequests / config.windowMs;
    const tokensToAdd = elapsed * refillRate;
    bucket.tokens = Math.min(config.maxRequests, bucket.tokens + tokensToAdd);
    bucket.lastRefill = now;

    const resetMs = bucket.tokens < 1
      ? Math.ceil((1 - bucket.tokens) / refillRate)
      : 0;
    const resetTimestamp = Math.ceil((now + resetMs) / 1000);

    if (enabled && bucket.tokens < 1) {
      const requestId = c.get('requestId');
      const retryAfter = Math.ceil((1 - bucket.tokens) / refillRate / 1000);

      c.header('X-RateLimit-Remaining', '0');
      c.header('X-RateLimit-Reset', String(resetTimestamp));
      c.header('Retry-After', String(retryAfter));

      return c.json(
        {
          request_id: requestId,
          error: 'Rate limit exceeded',
          code: 'RATE_LIMITED',
          retry_after: retryAfter,
        },
        429,
      );
    }

    // Consume a token
    bucket.tokens -= 1;

    // Set headers before proceeding
    c.header('X-RateLimit-Remaining', String(Math.max(0, Math.floor(bucket.tokens))));
    c.header('X-RateLimit-Reset', String(resetTimestamp));

    await next();
  };
}

/**
 * Clears the in-memory rate limit buckets.
 * Exposed for testing only.
 */
export function _resetBuckets(): void {
  buckets.clear();
}
