import type { MiddlewareHandler } from 'hono';
import type { Env, Variables, SubscriptionTier } from '../types';
import { createSupabaseAdminClient } from '../lib/supabase';

/**
 * Tier-based rate limits from the PRD.
 * Generation limits are per hour; operation limits are per day.
 */
const TIER_LIMITS = {
  free: { genPerHour: 20, opsPerDay: 100 },
  plus: { genPerHour: 100, opsPerDay: 500 },
  pro: { genPerHour: 200, opsPerDay: 1000 },
} as const;

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

// In-memory tier cache fallback (when KV is absent)
interface TierCacheEntry {
  tier: SubscriptionTier;
  expiresAt: number;
}
const memoryTierCache = new Map<string, TierCacheEntry>();

const TIER_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const TIER_CACHE_TTL_SECONDS = 300;

// In-memory counter fallback (when KV is absent)
const memoryCounters = new Map<string, number>();

/**
 * Looks up a user's subscription tier with caching.
 *
 * Cache hierarchy:
 * 1. KV cache (distributed, 5-minute TTL)
 * 2. In-memory cache (per-isolate, 5-minute TTL)
 * 3. Supabase query (authoritative source)
 *
 * On any error, defaults to 'free' (most restrictive = safe-fail).
 */
async function getUserTier(
  userId: string,
  env: Env,
): Promise<SubscriptionTier> {
  const kv = env.RATE_LIMIT_KV;
  const cacheKey = `tiercache:${userId}`;

  // Check KV cache
  if (kv) {
    try {
      const cached = await kv.get(cacheKey);
      if (cached === 'plus' || cached === 'pro') return cached;
      if (cached === 'free') return 'free';
    } catch {
      // KV read failed — fall through to Supabase
    }
  } else {
    // Check in-memory cache
    const cached = memoryTierCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.tier;
    }
  }

  // Cache miss — query Supabase
  try {
    const supabase = createSupabaseAdminClient(env);
    const { data, error } = await supabase
      .from('users')
      .select('subscription_tier')
      .eq('id', userId)
      .single();

    if (error || !data) return 'free';

    const tier: SubscriptionTier =
      data.subscription_tier === 'plus' || data.subscription_tier === 'pro'
        ? data.subscription_tier
        : 'free';

    // Write to cache
    if (kv) {
      await kv.put(cacheKey, tier, { expirationTtl: TIER_CACHE_TTL_SECONDS }).catch(() => {});
    } else {
      memoryTierCache.set(cacheKey, {
        tier,
        expiresAt: Date.now() + TIER_CACHE_TTL_MS,
      });
    }

    return tier;
  } catch {
    return 'free'; // Safe-fail: most restrictive tier
  }
}

/**
 * Reads a counter from KV or in-memory fallback.
 */
async function getCounter(key: string, kv: KVNamespace | undefined): Promise<number> {
  if (kv) {
    const raw = await kv.get(key);
    return raw !== null ? parseInt(raw, 10) : 0;
  }
  return memoryCounters.get(key) ?? 0;
}

/**
 * Increments a counter in KV or in-memory fallback.
 */
async function incrementCounter(
  key: string,
  newCount: number,
  ttlSeconds: number,
  kv: KVNamespace | undefined,
): Promise<void> {
  if (kv) {
    await kv.put(key, String(newCount), { expirationTtl: ttlSeconds });
  } else {
    memoryCounters.set(key, newCount);
  }
}

export interface TieredRateLimitConfig {
  type: 'generation' | 'operation';
}

/**
 * Tiered rate limiting middleware — enforces per-tier hourly/daily caps.
 *
 * - `generation` type: checks hourly generation cap (genPerHour)
 * - `operation` type: checks daily operation cap (opsPerDay)
 *
 * Requires auth middleware to have run first (uses `c.get('userId')`).
 * Skips enforcement when RATE_LIMIT_ENABLED !== "true".
 */
export function tieredRateLimit(options: TieredRateLimitConfig): MiddlewareHandler<{
  Bindings: Env;
  Variables: Variables;
}> {
  return async (c, next) => {
    const userId = c.get('userId');

    // If no userId (unauthenticated route), skip
    if (!userId) {
      await next();
      return;
    }

    const enabled = c.env.RATE_LIMIT_ENABLED === 'true';
    if (!enabled) {
      await next();
      return;
    }

    const kv = c.env.RATE_LIMIT_KV;
    const now = Date.now();
    const tier = await getUserTier(userId, c.env);
    const limits = TIER_LIMITS[tier];

    let key: string;
    let maxRequests: number;
    let windowMs: number;
    let ttlSeconds: number;

    if (options.type === 'generation') {
      const hourWindowId = Math.floor(now / HOUR_MS);
      key = `tiered:gen:${userId}:${hourWindowId}`;
      maxRequests = limits.genPerHour;
      windowMs = HOUR_MS;
      ttlSeconds = 3600;
    } else {
      const dayWindowId = Math.floor(now / DAY_MS);
      key = `tiered:ops:${userId}:${dayWindowId}`;
      maxRequests = limits.opsPerDay;
      windowMs = DAY_MS;
      ttlSeconds = 86400;
    }

    const count = await getCounter(key, kv);

    if (count >= maxRequests) {
      const requestId = c.get('requestId');
      const windowId = options.type === 'generation'
        ? Math.floor(now / HOUR_MS)
        : Math.floor(now / DAY_MS);
      const nextWindowStart = (windowId + 1) * windowMs;
      const retryAfter = Math.ceil((nextWindowStart - now) / 1000);

      const limitType = options.type === 'generation' ? 'hourly generation' : 'daily operation';

      return c.json(
        {
          request_id: requestId,
          error: `${tier} tier ${limitType} limit reached (${maxRequests}). Please try again later.`,
          code: 'RATE_LIMITED',
          retry_after: Math.max(1, retryAfter),
        },
        429,
      );
    }

    await incrementCounter(key, count + 1, ttlSeconds, kv);
    await next();
  };
}

/**
 * Clears the in-memory tier cache and counters.
 * Exposed for testing only.
 */
export function _resetTierCache(): void {
  memoryTierCache.clear();
  memoryCounters.clear();
}
