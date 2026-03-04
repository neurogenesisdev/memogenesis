import type { SupabaseClient } from '@supabase/supabase-js';
import type Stripe from 'stripe';
import type { SubscriptionTier } from '../types';
import { PRICE_IDS, OVERAGE_PRICE_IDS, METER_EVENT_NAME } from './stripe';

// ---------------------------------------------------------------------------
// Tier mapping
// ---------------------------------------------------------------------------

/**
 * Maps Stripe price IDs to subscription tiers.
 *
 * Derived from the canonical PRICE_IDS in stripe.ts — single source of truth.
 */
const PRICE_TO_TIER: Record<string, SubscriptionTier> = {
  [PRICE_IDS.plus]: 'plus',
  [PRICE_IDS.pro]: 'pro',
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
    case 'plus':
      return { cardsLimitMonthly: 500, overageRateCents: 2 };
    case 'pro':
      return { cardsLimitMonthly: 2000, overageRateCents: 2 };
    case 'free':
    default:
      return { cardsLimitMonthly: 50, overageRateCents: 0 };
  }
}

/**
 * Set of all known overage (metered) price IDs — used to exclude them
 * when searching for the base subscription price item.
 */
const OVERAGE_PRICE_ID_SET = new Set<string>(Object.values(OVERAGE_PRICE_IDS));

/**
 * Finds the base (licensed) subscription item from subscription.items.data.
 *
 * Stripe does not guarantee ordering of subscription items. A subscription
 * created via Checkout with both a base price and a metered overage price
 * may return either item first. This function iterates all items and returns
 * the first one that is NOT a known overage price.
 */
export function findBaseSubscriptionItem(
  items: Stripe.SubscriptionItem[],
): Stripe.SubscriptionItem | undefined {
  return items.find((item) => {
    const priceId = item.price?.id;
    return priceId && !OVERAGE_PRICE_ID_SET.has(priceId);
  });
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
    console.debug('[billing] handleCheckoutCompleted full error:', { error }); // eslint-disable-line no-console -- dev-only detail
    console.error('[billing] handleCheckoutCompleted: database update failed', { userId, customerId });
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

  const baseItem = findBaseSubscriptionItem(subscription.items.data);
  if (!baseItem) {
    console.warn('[billing] subscription has no recognizable base price item', {
      subscriptionId: subscription.id,
      itemCount: subscription.items.data.length,
      priceIds: subscription.items.data.map((i) => i.price?.id),
    });
    return;
  }

  const priceId = baseItem.price.id;
  const tier = tierFromPriceId(priceId);
  const limits = limitsForTier(tier);

  const { error } = await supabase
    .from('users')
    .update({
      subscription_tier: tier,
      subscription_status: subscription.status,
      stripe_subscription_id: subscription.id,
      stripe_price_id: priceId,
      subscription_period_start: new Date(baseItem.current_period_start * 1000).toISOString(),
      subscription_period_end: new Date(baseItem.current_period_end * 1000).toISOString(),
      cards_limit_monthly: limits.cardsLimitMonthly,
      overage_rate_cents: limits.overageRateCents,
    })
    .eq('id', userId);

  if (error) {
    console.debug('[billing] handleSubscriptionCreatedOrUpdated full error:', { error }); // eslint-disable-line no-console -- dev-only detail
    console.error('[billing] handleSubscriptionCreatedOrUpdated: database update failed', {
      userId,
      subscriptionId: subscription.id,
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
    console.debug('[billing] handleSubscriptionDeleted full error:', { error }); // eslint-disable-line no-console -- dev-only detail
    console.error('[billing] handleSubscriptionDeleted: database update failed', {
      userId,
      subscriptionId: subscription.id,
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

  // Update period dates from the subscription line item (not metered/overage).
  // In Stripe v20, line items use parent.type to distinguish subscription vs invoice_item.
  const subscriptionLine = invoice.lines?.data?.find(
    (line) => line.parent?.type === 'subscription_item_details',
  );
  if (subscriptionLine?.period) {
    const period = subscriptionLine.period;
    update['subscription_period_start'] = new Date(period.start * 1000).toISOString();
    update['subscription_period_end'] = new Date(period.end * 1000).toISOString();
  }

  const { error } = await supabase
    .from('users')
    .update(update)
    .eq('stripe_subscription_id', subscriptionId);

  if (error) {
    console.debug('[billing] handleInvoicePaid full error:', { error }); // eslint-disable-line no-console -- dev-only detail
    console.error('[billing] handleInvoicePaid: database update failed', {
      subscriptionId,
      invoiceId: invoice.id,
    });
    // Don't throw for invoice.paid — subscription events are the primary source of truth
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
    console.debug('[billing] handleInvoicePaymentFailed full error:', { error }); // eslint-disable-line no-console -- dev-only detail
    console.error('[billing] handleInvoicePaymentFailed: database update failed', {
      subscriptionId,
      invoiceId: invoice.id,
    });
    throw error; // Rethrow so Stripe retries — user must be marked past_due
  }
}

// ---------------------------------------------------------------------------
// invoice.created — overage reporting via Billing Meters
// ---------------------------------------------------------------------------

/**
 * Extracts the customer ID string from invoice.customer union.
 */
function getCustomerIdFromInvoice(
  customer: string | Stripe.Customer | Stripe.DeletedCustomer | null,
): string | undefined {
  if (!customer) return undefined;
  return typeof customer === 'string' ? customer : customer.id;
}

/**
 * Handles `invoice.created` events.
 *
 * When Stripe creates an invoice for a subscription renewal, this handler
 * checks if the user generated cards above their included quota and reports
 * the overage via the Billing Meters API so Stripe adds it to the invoice.
 *
 * Non-throwing: logs errors but never rethrows to prevent retry-induced
 * duplicate meter events (the `identifier` field provides 24h idempotency).
 */
export async function handleInvoiceCreated(
  invoice: Stripe.Invoice,
  supabase: SupabaseClient,
  stripe: Stripe,
): Promise<void> {
  const subscriptionId = getSubscriptionIdFromInvoice(invoice);
  if (!subscriptionId) {
    return; // Not a subscription invoice
  }

  // Look up user by stripe_subscription_id
  const { data: userData, error: userError } = await supabase
    .from('users')
    .select('id, stripe_customer_id, subscription_tier, subscription_period_start, cards_limit_monthly, overage_rate_cents')
    .eq('stripe_subscription_id', subscriptionId)
    .single();

  if (userError || !userData) {
    console.warn('[billing] invoice.created: user not found for subscription', {
      subscriptionId,
      invoiceId: invoice.id,
      error: userError?.message,
    });
    return;
  }

  // Free tier or no overage rate — nothing to report
  if (userData.subscription_tier === 'free' || userData.overage_rate_cents === 0) {
    return;
  }

  const customerId = userData.stripe_customer_id ?? getCustomerIdFromInvoice(invoice.customer);
  if (!customerId) {
    console.warn('[billing] invoice.created: no stripe_customer_id', {
      subscriptionId,
      invoiceId: invoice.id,
      userId: userData.id,
    });
    return;
  }

  if (!userData.subscription_period_start) {
    console.warn('[billing] invoice.created: no subscription_period_start', {
      subscriptionId,
      invoiceId: invoice.id,
      userId: userData.id,
    });
    return;
  }

  // Count cards generated in the current billing period
  const { data: usageRecords, error: usageError } = await supabase
    .from('usage_records')
    .select('card_count')
    .eq('user_id', userData.id)
    .eq('action_type', 'generate')
    .gte('created_at', userData.subscription_period_start);

  if (usageError) {
    console.debug('[billing] handleInvoiceCreated usage query full error:', { error: usageError }); // eslint-disable-line no-console -- dev-only detail
    console.error('[billing] handleInvoiceCreated: failed to query usage records', {
      subscriptionId,
      invoiceId: invoice.id,
      userId: userData.id,
    });
    return;
  }

  const cardsGenerated = (usageRecords ?? []).reduce(
    (sum: number, r: { card_count: number }) => sum + r.card_count,
    0,
  );
  const overageCards = Math.max(0, cardsGenerated - userData.cards_limit_monthly);

  if (overageCards === 0) {
    // No overage — nothing to report (warn-level per project convention)
    console.warn('[billing] invoice.created: no overage', {
      subscriptionId,
      cardsGenerated,
      limit: userData.cards_limit_monthly,
    });
    return;
  }

  // Report overage via Billing Meters API
  try {
    await stripe.billing.meterEvents.create({
      event_name: METER_EVENT_NAME,
      payload: {
        stripe_customer_id: customerId,
        value: String(overageCards),
      },
      identifier: `overage_${subscriptionId}_${invoice.id}`,
    });

    console.warn('[billing] invoice.created: reported overage', {
      subscriptionId,
      invoiceId: invoice.id,
      overageCards,
      customerId,
    });
  } catch (error) {
    console.error('[billing] invoice.created: failed to report meter event', {
      subscriptionId,
      invoiceId: invoice.id,
      overageCards,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    // Non-throwing: don't rethrow to prevent Stripe retry duplicates
  }
}
