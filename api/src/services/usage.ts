import type { SupabaseClient } from '@supabase/supabase-js';
import type { ProductSource, ActionType } from '../types';

const FREE_TIER_CARDS_PER_MONTH = 50;

export class UsageServiceError extends Error {
  constructor(
    message: string,
    public readonly code: 'USAGE_READ_FAILED',
  ) {
    super(message);
    this.name = 'UsageServiceError';
  }
}

export interface UsageStatus {
  freeCardsUsed: number;
  freeCardsRemaining: number;
  currentPeriodStart: Date;
  isPaidUser: boolean;
}

export interface CanGenerateResult {
  allowed: boolean;
  reason?: string;
  freeRemaining?: number;
}

/**
 * Returns the start of the current calendar month in UTC.
 */
function getCurrentPeriodStart(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/**
 * Gets the current usage status for a user.
 * Queries usage_records for 'generate' actions in the current billing period.
 */
export async function getUserUsageStatus(
  userId: string,
  supabase: SupabaseClient,
): Promise<UsageStatus> {
  const periodStart = getCurrentPeriodStart();

  // Check if user has a Stripe customer ID (paid user)
  const { data: userData, error: userError } = await supabase
    .from('users')
    .select('stripe_customer_id')
    .eq('id', userId)
    .single();
  if (userError) {
    throw new UsageServiceError('Failed to read user usage status', 'USAGE_READ_FAILED');
  }

  const isPaidUser = !!(userData?.stripe_customer_id);

  // Sum card_count for 'generate' actions in current period
  const { data: usageData, error: usageError } = await supabase
    .from('usage_records')
    .select('card_count')
    .eq('user_id', userId)
    .eq('action_type', 'generate')
    .gte('created_at', periodStart.toISOString());
  if (usageError) {
    throw new UsageServiceError('Failed to read usage records', 'USAGE_READ_FAILED');
  }

  const freeCardsUsed = usageData
    ? usageData.reduce((sum: number, r: { card_count: number }) => sum + r.card_count, 0)
    : 0;

  const freeCardsRemaining = Math.max(0, FREE_TIER_CARDS_PER_MONTH - freeCardsUsed);

  return {
    freeCardsUsed,
    freeCardsRemaining,
    currentPeriodStart: periodStart,
    isPaidUser,
  };
}

/**
 * Checks whether a user can generate the requested number of cards.
 * Paid users always allowed. Free users checked against monthly quota.
 */
export async function canGenerateCards(
  userId: string,
  requestedCount: number,
  supabase: SupabaseClient,
): Promise<CanGenerateResult> {
  const status = await getUserUsageStatus(userId, supabase);

  // Paid users bypass free tier
  if (status.isPaidUser) {
    return { allowed: true };
  }

  if (status.freeCardsRemaining <= 0) {
    return {
      allowed: false,
      reason: `Free tier limit reached (${FREE_TIER_CARDS_PER_MONTH} cards/month). Upgrade to continue.`,
      freeRemaining: 0,
    };
  }

  if (requestedCount > status.freeCardsRemaining) {
    return {
      allowed: false,
      reason: `Requested ${requestedCount} cards but only ${status.freeCardsRemaining} free cards remaining this month.`,
      freeRemaining: status.freeCardsRemaining,
    };
  }

  return {
    allowed: true,
    freeRemaining: status.freeCardsRemaining,
  };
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
    cost_cents: 0, // Calculated during billing phase
  });

  if (error) {
    console.error('Failed to record usage:', {
      userId,
      action,
      productSource,
      error: error.message,
    });
    // Non-fatal: don't block the request if usage recording fails
  }
}
