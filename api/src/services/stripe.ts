import Stripe from 'stripe';
import type { Env, SubscriptionTier } from '../types';

// ---------------------------------------------------------------------------
// Stripe client factory
// ---------------------------------------------------------------------------

/**
 * Creates a Stripe client configured for Cloudflare Workers.
 *
 * The `stripe` package auto-detects the Workers runtime via the "workerd"
 * export condition, using fetch + SubtleCrypto by default — no explicit
 * httpClient needed.
 */
export function createStripeClient(env: Env): Stripe {
  return new Stripe(env.STRIPE_SECRET_KEY, {
    apiVersion: '2026-01-28.clover',
  });
}

// ---------------------------------------------------------------------------
// Price ID constants
// ---------------------------------------------------------------------------

export const PRICE_IDS: Record<Exclude<SubscriptionTier, 'free'>, string> = {
  plus: 'price_1T36QUAN8DCenR0Oa8l2D8yQ',
  pro: 'price_1T36RNAN8DCenR0OW7hTl3H3',
};

/** Billing Meter event name configured in the Stripe Dashboard. */
export const METER_EVENT_NAME = 'card_overage_placeholder'; // Replace with real meter event_name

/** Metered overage price IDs — one per paid tier. */
export const OVERAGE_PRICE_IDS: Record<Exclude<SubscriptionTier, 'free'>, string> = {
  plus: 'price_plus_overage_placeholder',   // Replace with real metered price ID
  pro: 'price_pro_overage_placeholder',     // Replace with real metered price ID
};

/**
 * Returns the Stripe price ID for a subscription tier.
 */
export function getPriceIdForTier(tier: Exclude<SubscriptionTier, 'free'>): string {
  return PRICE_IDS[tier];
}

// ---------------------------------------------------------------------------
// Error class
// ---------------------------------------------------------------------------

export class StripeServiceError extends Error {
  constructor(
    message: string,
    public readonly code: 'STRIPE_CHECKOUT_FAILED' | 'STRIPE_PORTAL_FAILED' | 'STRIPE_WEBHOOK_FAILED',
  ) {
    super(message);
    this.name = 'StripeServiceError';
  }
}

// ---------------------------------------------------------------------------
// Checkout session
// ---------------------------------------------------------------------------

export interface CheckoutParams {
  userId: string;
  userEmail: string;
  tier: Exclude<SubscriptionTier, 'free'>;
  successUrl: string;
  cancelUrl: string;
  stripeCustomerId?: string | null;
}

/**
 * Creates a Stripe Checkout session for a new subscription.
 *
 * - If the user already has a Stripe customer ID, attaches it.
 * - Otherwise, passes customer_email so Stripe creates a new customer.
 * - Stores user_id in subscription metadata for webhook handler lookup.
 */
export async function createCheckoutSession(
  params: CheckoutParams,
  stripe: Stripe,
): Promise<{ url: string }> {
  const { userId, userEmail, tier, successUrl, cancelUrl, stripeCustomerId } = params;

  const sessionParams: Stripe.Checkout.SessionCreateParams = {
    mode: 'subscription',
    line_items: [
      { price: getPriceIdForTier(tier), quantity: 1 },
      { price: OVERAGE_PRICE_IDS[tier] },  // metered price — no quantity
    ],
    success_url: successUrl,
    cancel_url: cancelUrl,
    subscription_data: {
      metadata: { user_id: userId },
    },
    metadata: { user_id: userId },
  };

  if (stripeCustomerId) {
    sessionParams.customer = stripeCustomerId;
  } else {
    sessionParams.customer_email = userEmail;
  }

  try {
    const session = await stripe.checkout.sessions.create(sessionParams);

    if (!session.url) {
      throw new StripeServiceError(
        'Stripe returned a checkout session without a URL',
        'STRIPE_CHECKOUT_FAILED',
      );
    }

    return { url: session.url };
  } catch (error) {
    if (error instanceof StripeServiceError) throw error;
    throw new StripeServiceError(
      `Failed to create checkout session: ${error instanceof Error ? error.message : 'Unknown error'}`,
      'STRIPE_CHECKOUT_FAILED',
    );
  }
}

// ---------------------------------------------------------------------------
// Customer portal session
// ---------------------------------------------------------------------------

/**
 * Creates a Stripe Customer Portal session.
 *
 * Requires an existing Stripe customer ID — free tier users without
 * a Stripe customer will get a 400 error from the route handler.
 */
export async function createPortalSession(
  customerId: string,
  returnUrl: string,
  stripe: Stripe,
): Promise<{ url: string }> {
  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });

    return { url: session.url };
  } catch (error) {
    throw new StripeServiceError(
      `Failed to create portal session: ${error instanceof Error ? error.message : 'Unknown error'}`,
      'STRIPE_PORTAL_FAILED',
    );
  }
}
