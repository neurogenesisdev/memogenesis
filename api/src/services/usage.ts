import type { SupabaseClient } from '@supabase/supabase-js';
import type { ProductSource, ActionType, SubscriptionTier, SubscriptionStatus } from '../types';

export class UsageServiceError extends Error {
  constructor(
    message: string,
    public readonly code: 'USAGE_READ_FAILED' | 'RESERVATION_FAILED',
  ) {
    super(message);
    this.name = 'UsageServiceError';
  }
}

export interface UsageStatus {
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  cardsUsedThisPeriod: number;
  cardsLimit: number;
  cardsRemaining: number;
  overageAllowed: boolean;
  overageRateCents: number;
  periodStart: Date;
  periodEnd: Date | null;
}

export interface CanGenerateResult {
  allowed: boolean;
  reason?: 'limit_reached' | 'subscription_inactive';
  isOverage?: boolean;
  cardsRemaining?: number;
}

/**
 * Returns the start of the current calendar month in UTC.
 * Used as fallback for free-tier users without a Stripe billing period.
 */
function getCalendarMonthStart(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/**
 * Validates and narrows a raw string to SubscriptionTier.
 * Returns 'free' for any unrecognized value (defensive against DB corruption).
 */
function parseSubscriptionTier(raw: string | null | undefined): SubscriptionTier {
  if (raw === 'plus' || raw === 'pro') return raw;
  if (raw != null && raw !== 'free') {
    console.warn('[usage] Unknown subscription tier, defaulting to free', { raw });
  }
  return 'free';
}

/**
 * Validates and narrows a raw string to SubscriptionStatus.
 * Returns 'active' for any unrecognized value (defensive against DB corruption).
 */
function parseSubscriptionStatus(raw: string | null | undefined): SubscriptionStatus {
  if (raw === 'past_due' || raw === 'canceled' || raw === 'unpaid') return raw;
  return 'active';
}

/**
 * Gets the current usage status for a user.
 *
 * Reads subscription state from the users row, then counts usage_records
 * for 'generate' actions within the current billing period.
 *
 * Backward compatibility: if subscription_period_start is null (free tier
 * user without Stripe), falls back to calendar month start.
 */
export async function getUserUsageStatus(
  userId: string,
  supabase: SupabaseClient,
): Promise<UsageStatus> {
  // 1. Read subscription state from users row
  const { data: userData, error: userError } = await supabase
    .from('users')
    .select(
      'subscription_tier, subscription_status, subscription_period_start, subscription_period_end, cards_limit_monthly, overage_rate_cents',
    )
    .eq('id', userId)
    .single();

  if (userError) {
    throw new UsageServiceError('Failed to read user subscription status', 'USAGE_READ_FAILED');
  }

  const tier = parseSubscriptionTier(userData?.subscription_tier);
  const status = parseSubscriptionStatus(userData?.subscription_status);
  const cardsLimit: number = userData?.cards_limit_monthly ?? 50;
  const overageRateCents: number = userData?.overage_rate_cents ?? 0;

  // Determine billing period — fall back to calendar month for free tier / legacy users
  const periodStart = userData?.subscription_period_start
    ? new Date(userData.subscription_period_start)
    : getCalendarMonthStart();
  const periodEnd = userData?.subscription_period_end
    ? new Date(userData.subscription_period_end)
    : null;

  // 2. Count cards generated in current period
  const { data: usageData, error: usageError } = await supabase
    .from('usage_records')
    .select('card_count')
    .eq('user_id', userId)
    .eq('action_type', 'generate')
    .gte('created_at', periodStart.toISOString());

  if (usageError) {
    throw new UsageServiceError('Failed to read usage records', 'USAGE_READ_FAILED');
  }

  const cardsUsedThisPeriod = usageData
    ? usageData.reduce((sum: number, r: { card_count: number }) => sum + r.card_count, 0)
    : 0;

  const cardsRemaining = Math.max(0, cardsLimit - cardsUsedThisPeriod);

  return {
    tier,
    status,
    cardsUsedThisPeriod,
    cardsLimit,
    cardsRemaining,
    overageAllowed: tier !== 'free',
    overageRateCents,
    periodStart,
    periodEnd,
  };
}

/**
 * Checks whether a user can generate the requested number of cards.
 *
 * Logic:
 * - Inactive subscription (canceled/unpaid) → deny
 * - Free tier at limit → deny (must upgrade)
 * - Free tier requesting more than remaining → deny
 * - Pro/Power at limit → allow with isOverage flag
 * - Active/past_due + under limit → allow
 */
export async function canGenerateCards(
  userId: string,
  requestedCount: number,
  supabase: SupabaseClient,
): Promise<CanGenerateResult> {
  const usageStatus = await getUserUsageStatus(userId, supabase);

  // Check subscription status first — canceled/unpaid users can't generate
  if (usageStatus.status === 'canceled' || usageStatus.status === 'unpaid') {
    return {
      allowed: false,
      reason: 'subscription_inactive',
      cardsRemaining: usageStatus.cardsRemaining,
    };
  }

  // Under limit — always allowed
  if (usageStatus.cardsRemaining > 0 && requestedCount <= usageStatus.cardsRemaining) {
    return {
      allowed: true,
      isOverage: false,
      cardsRemaining: usageStatus.cardsRemaining,
    };
  }

  // At or over limit — behavior depends on tier
  if (usageStatus.overageAllowed) {
    // Pro/Power: allow overage generation
    return {
      allowed: true,
      isOverage: usageStatus.cardsRemaining === 0 || requestedCount > usageStatus.cardsRemaining,
      cardsRemaining: usageStatus.cardsRemaining,
    };
  }

  // Free tier: deny
  if (usageStatus.cardsRemaining <= 0) {
    return {
      allowed: false,
      reason: 'limit_reached',
      cardsRemaining: 0,
    };
  }

  // Free tier: some remaining but not enough for this request
  return {
    allowed: false,
    reason: 'limit_reached',
    cardsRemaining: usageStatus.cardsRemaining,
  };
}

// ---------------------------------------------------------------------------
// Atomic usage check + reservation (replaces canGenerateCards in generate route)
// ---------------------------------------------------------------------------

export interface ReservationResult {
  allowed: boolean;
  reason?: 'limit_reached' | 'subscription_inactive' | 'user_not_found';
  isOverage?: boolean;
  cardsRemaining?: number;
  reservationId?: string;
}

/**
 * Atomically checks usage allowance and reserves card slots.
 *
 * Calls the `check_and_reserve_usage` Supabase RPC function which uses
 * SELECT ... FOR UPDATE to serialize concurrent requests for the same user,
 * eliminating the TOCTOU race between checking usage and recording it.
 *
 * On success, inserts a reservation record in `usage_records` with the
 * requested card count. The caller must either:
 * - Call `finalizeReservation()` to update with actual count + tokens (success)
 * - Call `cancelReservation()` to delete the record (failure)
 */
export async function checkAndReserveUsage(
  userId: string,
  requestedCount: number,
  productSource: ProductSource,
  supabase: SupabaseClient,
): Promise<ReservationResult> {
  const { data, error } = await supabase.rpc('check_and_reserve_usage', {
    p_user_id: userId,
    p_requested_count: requestedCount,
    p_product_source: productSource,
  });

  if (error) {
    throw new UsageServiceError(
      'Failed to check and reserve usage',
      'RESERVATION_FAILED',
    );
  }

  if (!data || typeof data !== 'object') {
    console.error(JSON.stringify({
      event: 'usage_rpc_unexpected_response',
      user_id: userId,
      data_type: typeof data,
      data_value: data,
      raw_error: error,
    }));
    throw new UsageServiceError(
      'Usage check returned unexpected response',
      'RESERVATION_FAILED',
    );
  }

  const result = data as {
    allowed: boolean;
    reason?: string;
    is_overage?: boolean;
    cards_remaining?: number;
    reservation_id?: string;
  };

  return {
    allowed: result.allowed,
    reason: result.reason as ReservationResult['reason'],
    isOverage: result.is_overage,
    cardsRemaining: result.cards_remaining,
    reservationId: result.reservation_id,
  };
}

/**
 * Updates a reservation record with actual card count and tokens used.
 * Called after Claude returns successfully.
 */
export async function finalizeReservation(
  reservationId: string,
  actualCardCount: number,
  tokensUsed: number,
  supabase: SupabaseClient,
): Promise<void> {
  const { error } = await supabase
    .from('usage_records')
    .update({
      card_count: actualCardCount,
      tokens_used: tokensUsed,
    })
    .eq('id', reservationId);

  if (error) {
    console.error('Failed to finalize reservation:', {
      reservationId,
      actualCardCount,
      tokensUsed,
      error: error.message,
    });
    // Non-fatal: the reservation record already exists with the estimated count
  }
}

/**
 * Deletes a reservation record when generation fails.
 * Non-fatal — if deletion fails, the reservation record remains
 * (slightly inflates usage count, but is the safer direction).
 */
export async function cancelReservation(
  reservationId: string,
  supabase: SupabaseClient,
): Promise<void> {
  const { error } = await supabase
    .from('usage_records')
    .delete()
    .eq('id', reservationId);

  if (error) {
    console.error('Failed to cancel reservation:', {
      reservationId,
      error: error.message,
    });
    // Non-fatal: slightly inflates usage count (safe direction)
  }
}

/**
 * Records a usage event in the usage_records table.
 */
export async function recordUsage(
  userId: string,
  action: ActionType,
  productSource: ProductSource,
  cardCount: number,
  tokensUsed: number,
  supabase: SupabaseClient,
): Promise<void> {
  const { error } = await supabase.from('usage_records').insert({
    user_id: userId,
    action_type: action,
    product_source: productSource,
    card_count: cardCount,
    tokens_used: tokensUsed,
    cost_cents: 0, // Calculated during billing reconciliation
  });

  if (error) {
    console.warn('[usage] Failed to record usage', {
      userId,
      action,
      productSource,
      timestamp: new Date().toISOString(),
    });
    // Non-fatal: don't block the request if usage recording fails
  }
}
