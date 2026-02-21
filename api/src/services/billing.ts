import type { SupabaseClient } from '@supabase/supabase-js';
import type Stripe from 'stripe';
import type { SubscriptionTier } from '../types';

// ---------------------------------------------------------------------------
// Tier mapping
// ---------------------------------------------------------------------------

/**
 * Maps Stripe price IDs to subscription tiers.
 *
 * These placeholder IDs match the constants in stripe.ts.
 * Replace with real Stripe price IDs once products are created in the dashboard.
 */
const PRICE_TO_TIER: Record<string, SubscriptionTier> = {
  price_pro_monthly_placeholder: 'pro',
  price_power_monthly_placeholder: 'power',
};

/**
 * Returns the subscription tier for a Stripe price ID.
 * Defaults to 'free' for unknown price IDs (defensive).
 */
export function tierFromPriceId(priceId: string): SubscriptionTier {
  return PRICE_TO_TIER[priceId] ?? 'free';
}

/**
 * Returns the card limits and overage rate for a subscription tier.
 */
export function limitsForTier(tier: SubscriptionTier): {
  cardsLimitMonthly: number;
  overageRateCents: number;
} {
  switch (tier) {
    case 'pro':
      return { cardsLimitMonthly: 500, overageRateCents: 2 };
    case 'power':
      return { cardsLimitMonthly: 2000, overageRateCents: 2 };
    case 'free':
    default:
      return { cardsLimitMonthly: 50, overageRateCents: 0 };
  }
}

// ---------------------------------------------------------------------------
// Webhook handlers — all idempotent (declaratively set state to match Stripe)
// ---------------------------------------------------------------------------

/**
 * Handles `checkout.session.completed` events.
 *
 * Stores the Stripe customer ID on the user row. The subscription details
 * come from the separate `customer.subscription.created` event.
 */
export async function handleCheckoutCompleted(
  session: Stripe.Checkout.Session,
  supabase: SupabaseClient,
): Promise<void> {
  const userId = session.metadata?.['user_id'];
  if (!userId) {
    console.warn('[billing] checkout.session.completed missing metadata.user_id', {
      sessionId: session.id,
    });
    return;
  }

  const customerId = typeof session.customer === 'string'
    ? session.customer
    : session.customer?.id;

  if (!customerId) {
    console.warn('[billing] checkout.session.completed missing customer', {
      sessionId: session.id,
    });
    return;
  }

  const { error } = await supabase
    .from('users')
    .update({ stripe_customer_id: customerId })
    .eq('id', userId);

  if (error) {
    console.error('[billing] Failed to update stripe_customer_id', {
      userId,
      customerId,
      error: error.message,
    });
    throw error; // Rethrow so Stripe retries
  }
}

/**
 * Handles `customer.subscription.created` and `customer.subscription.updated` events.
 *
 * Identical logic for both — declaratively sets the user's subscription state
 * to match the Stripe subscription object.
 */
export async function handleSubscriptionCreatedOrUpdated(
  subscription: Stripe.Subscription,
  supabase: SupabaseClient,
): Promise<void> {
  const userId = subscription.metadata['user_id'];
  if (!userId) {
    console.warn('[billing] subscription event missing metadata.user_id', {
      subscriptionId: subscription.id,
    });
    return;
  }

  const firstItem = subscription.items.data[0];
  const priceId = firstItem?.price.id;
  if (!priceId || !firstItem) {
    console.warn('[billing] subscription has no price items', {
      subscriptionId: subscription.id,
    });
    return;
  }

  const tier = tierFromPriceId(priceId);
  const limits = limitsForTier(tier);

  const { error } = await supabase
    .from('users')
    .update({
      subscription_tier: tier,
      subscription_status: subscription.status,
      stripe_subscription_id: subscription.id,
      stripe_price_id: priceId,
      subscription_period_start: new Date(firstItem.current_period_start * 1000).toISOString(),
      subscription_period_end: new Date(firstItem.current_period_end * 1000).toISOString(),
      cards_limit_monthly: limits.cardsLimitMonthly,
      overage_rate_cents: limits.overageRateCents,
    })
    .eq('id', userId);

  if (error) {
    console.error('[billing] Failed to update subscription state', {
      userId,
      subscriptionId: subscription.id,
      error: error.message,
    });
    throw error; // Rethrow so Stripe retries
  }
}

/**
 * Handles `customer.subscription.deleted` events.
 *
 * Resets the user to free tier defaults and nulls all Stripe-specific fields.
 */
export async function handleSubscriptionDeleted(
  subscription: Stripe.Subscription,
  supabase: SupabaseClient,
): Promise<void> {
  const userId = subscription.metadata['user_id'];
  if (!userId) {
    console.warn('[billing] subscription.deleted missing metadata.user_id', {
      subscriptionId: subscription.id,
    });
    return;
  }

  const freeLimits = limitsForTier('free');

  const { error } = await supabase
    .from('users')
    .update({
      subscription_tier: 'free',
      subscription_status: 'active',
      stripe_subscription_id: null,
      stripe_price_id: null,
      subscription_period_start: null,
      subscription_period_end: null,
      cards_limit_monthly: freeLimits.cardsLimitMonthly,
      overage_rate_cents: freeLimits.overageRateCents,
    })
    .eq('id', userId);

  if (error) {
    console.error('[billing] Failed to reset subscription state', {
      userId,
      subscriptionId: subscription.id,
      error: error.message,
    });
    throw error;
  }
}

/**
 * Extracts the subscription ID from an invoice.
 * In Stripe v20 (API 2026-01-28), subscription is under parent.subscription_details.
 */
function getSubscriptionIdFromInvoice(invoice: Stripe.Invoice): string | undefined {
  const sub = invoice.parent?.subscription_details?.subscription;
  if (!sub) return undefined;
  return typeof sub === 'string' ? sub : sub.id;
}

/**
 * Handles `invoice.paid` events.
 *
 * Confirms subscription status as 'active' and updates billing period dates.
 * Looks up user by stripe_subscription_id (invoices don't carry our metadata).
 */
export async function handleInvoicePaid(
  invoice: Stripe.Invoice,
  supabase: SupabaseClient,
): Promise<void> {
  const subscriptionId = getSubscriptionIdFromInvoice(invoice);

  if (!subscriptionId) {
    // Not a subscription invoice (e.g., one-off) — skip silently
    return;
  }

  const update: Record<string, unknown> = {
    subscription_status: 'active',
  };

  // Update period dates if available from line items
  if (invoice.lines?.data?.[0]?.period) {
    const period = invoice.lines.data[0].period;
    update['subscription_period_start'] = new Date(period.start * 1000).toISOString();
    update['subscription_period_end'] = new Date(period.end * 1000).toISOString();
  }

  const { error } = await supabase
    .from('users')
    .update(update)
    .eq('stripe_subscription_id', subscriptionId);

  if (error) {
    console.error('[billing] Failed to update invoice.paid state', {
      subscriptionId,
      invoiceId: invoice.id,
      error: error.message,
    });
    // Don't throw for invoice events — they're less critical than subscription events
  }
}

/**
 * Handles `invoice.payment_failed` events.
 *
 * Sets subscription status to 'past_due'.
 * Looks up user by stripe_subscription_id.
 */
export async function handleInvoicePaymentFailed(
  invoice: Stripe.Invoice,
  supabase: SupabaseClient,
): Promise<void> {
  const subscriptionId = getSubscriptionIdFromInvoice(invoice);

  if (!subscriptionId) {
    return;
  }

  const { error } = await supabase
    .from('users')
    .update({ subscription_status: 'past_due' })
    .eq('stripe_subscription_id', subscriptionId);

  if (error) {
    console.error('[billing] Failed to update invoice.payment_failed state', {
      subscriptionId,
      invoiceId: invoice.id,
      error: error.message,
    });
  }
}
