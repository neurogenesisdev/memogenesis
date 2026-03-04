import type { MiddlewareHandler } from 'hono';
import type { Env, Variables } from '../types';

export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  handler: string;
}

// In-memory fallback when KV is not available (local dev, tests)
const counters = new Map<string, number>();

/**
 * Fixed-window rate limiting middleware with KV backend.
 *
 * Requires auth middleware to have run first (uses `c.get('userId')`).
 * Skips enforcement when RATE_LIMIT_ENABLED !== "true".
 *
 * Uses Cloudflare KV for distributed state in production.
 * Falls back to in-memory Map when RATE_LIMIT_KV binding is absent
 * (local dev, tests).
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
    const windowId = Math.floor(now / config.windowMs);
    const key = `ratelimit:${userId}:${config.handler}:${windowId}`;
    const nextWindowStart = (windowId + 1) * config.windowMs;
    const resetTimestamp = Math.ceil(nextWindowStart / 1000);

    // Read current count
    const kv = c.env.RATE_LIMIT_KV;
    let count: number;

    if (kv) {
      const raw = await kv.get(key);
      count = raw !== null ? parseInt(raw, 10) : 0;
    } else {
      count = counters.get(key) ?? 0;
    }

    // Check limit
    if (enabled && count >= config.maxRequests) {
      const requestId = c.get('requestId');
      const retryAfter = Math.ceil((nextWindowStart - now) / 1000);

      c.header('X-RateLimit-Remaining', '0');
      c.header('X-RateLimit-Reset', String(resetTimestamp));
      c.header('Retry-After', String(Math.max(1, retryAfter)));

      return c.json(
        {
          request_id: requestId,
          error: 'Rate limit exceeded',
          code: 'RATE_LIMITED',
          retry_after: Math.max(1, retryAfter),
        },
        429,
      );
    }

    // Increment counter
    const newCount = count + 1;
    const ttlSeconds = Math.ceil(config.windowMs / 1000);

    if (kv) {
      await kv.put(key, String(newCount), { expirationTtl: ttlSeconds });
    } else {
      counters.set(key, newCount);
    }

    // Set headers before proceeding
    const remaining = Math.max(0, config.maxRequests - newCount);
    c.header('X-RateLimit-Remaining', String(remaining));
    c.header('X-RateLimit-Reset', String(resetTimestamp));

    await next();
  };
}

/**
 * IP-based fixed-window rate limiting for unauthenticated endpoints.
 *
 * Uses `CF-Connecting-IP` (Cloudflare edge) or `X-Forwarded-For` as the key
 * instead of userId. Designed for auth endpoints where no JWT is available.
 *
 * Same KV/in-memory backend and RATE_LIMIT_ENABLED flag as `rateLimit()`.
 */
export function ipRateLimit(config: RateLimitConfig): MiddlewareHandler<{
  Bindings: Env;
  Variables: Variables;
}> {
  return async (c, next) => {
    const ip = c.req.header('cf-connecting-ip')
      ?? c.req.header('x-forwarded-for')?.split(',')[0]?.trim()
      ?? 'unknown';

    const env = c.env ?? ({} as Env);
    const enabled = env.RATE_LIMIT_ENABLED === 'true';
    const now = Date.now();
    const windowId = Math.floor(now / config.windowMs);
    const key = `ratelimit:ip:${ip}:${config.handler}:${windowId}`;
    const nextWindowStart = (windowId + 1) * config.windowMs;
    const resetTimestamp = Math.ceil(nextWindowStart / 1000);

    // Read current count
    const kv = env.RATE_LIMIT_KV;
    let count: number;

    if (kv) {
      const raw = await kv.get(key);
      count = raw !== null ? parseInt(raw, 10) : 0;
    } else {
      count = counters.get(key) ?? 0;
    }

    // Check limit
    if (enabled && count >= config.maxRequests) {
      const requestId = c.get('requestId');
      const retryAfter = Math.ceil((nextWindowStart - now) / 1000);

      c.header('X-RateLimit-Remaining', '0');
      c.header('X-RateLimit-Reset', String(resetTimestamp));
      c.header('Retry-After', String(Math.max(1, retryAfter)));

      return c.json(
        {
          request_id: requestId,
          error: 'Rate limit exceeded',
          code: 'RATE_LIMITED',
          retry_after: Math.max(1, retryAfter),
        },
        429,
      );
    }

    // Increment counter
    const newCount = count + 1;
    const ttlSeconds = Math.ceil(config.windowMs / 1000);

    if (kv) {
      await kv.put(key, String(newCount), { expirationTtl: ttlSeconds });
    } else {
      counters.set(key, newCount);
    }

    // Set headers before proceeding
    const remaining = Math.max(0, config.maxRequests - newCount);
    c.header('X-RateLimit-Remaining', String(remaining));
    c.header('X-RateLimit-Reset', String(resetTimestamp));

    await next();
  };
}

/**
 * Clears the in-memory rate limit counters.
 * Exposed for testing only.
 */
export function _resetBuckets(): void {
  counters.clear();
}
