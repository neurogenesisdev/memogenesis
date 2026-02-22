import { Hono } from 'hono';
import type { Env, Variables } from '../types';
import { createSupabaseAdminClient } from '../lib/supabase';
import { getUserUsageStatus, UsageServiceError } from '../services/usage';

export const usageRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>();

// ---------------------------------------------------------------------------
// GET /usage/current — current billing period usage
// ---------------------------------------------------------------------------

usageRoutes.get('/current', async (c) => {
  const requestId = c.get('requestId');
  const userId = c.get('userId');

  if (!userId) {
    return c.json(
      { request_id: requestId, error: 'Authentication required', code: 'UNAUTHORIZED' },
      401,
    );
  }

  const supabase = createSupabaseAdminClient(c.env);

  try {
    const usageStatus = await getUserUsageStatus(userId, supabase);

    // Query action breakdown for the current period
    const { data: actionData, error: actionError } = await supabase
      .from('usage_records')
      .select('action_type, card_count')
      .eq('user_id', userId)
      .gte('created_at', usageStatus.periodStart.toISOString());

    if (actionError) {
      console.error('[usage] Failed to read action breakdown', {
        userId,
        error: actionError.message,
      });
      return c.json(
        { request_id: requestId, error: 'Failed to read usage data', code: 'INTERNAL_ERROR' },
        500,
      );
    }

    // Aggregate counts by action type
    const actions = { generate: 0, enhance: 0, tts: 0, image: 0 };
    for (const row of actionData ?? []) {
      const actionType = row.action_type as keyof typeof actions;
      if (actionType in actions) {
        actions[actionType] += row.card_count ?? 0;
      }
    }

    // Calculate overage
    const overageCards = Math.max(0, usageStatus.cardsUsedThisPeriod - usageStatus.cardsLimit);
    const overageCostCents = overageCards * usageStatus.overageRateCents;

    return c.json({
      request_id: requestId,
      tier: usageStatus.tier,
      status: usageStatus.status,
      period: {
        start: usageStatus.periodStart.toISOString(),
        end: usageStatus.periodEnd?.toISOString() ?? null,
      },
      usage: {
        cards_generated: usageStatus.cardsUsedThisPeriod,
        cards_limit: usageStatus.cardsLimit,
        cards_remaining: usageStatus.cardsRemaining,
        overage_cards: overageCards,
        overage_cost_cents: overageCostCents,
      },
      actions,
    });
  } catch (error) {
    if (error instanceof UsageServiceError) {
      return c.json(
        { request_id: requestId, error: 'Failed to read usage data', code: 'INTERNAL_ERROR' },
        500,
      );
    }
    throw error;
  }
});
