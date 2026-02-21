import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type Stripe from 'stripe';
import {
  tierFromPriceId,
  limitsForTier,
  handleCheckoutCompleted,
  handleSubscriptionCreatedOrUpdated,
  handleSubscriptionDeleted,
  handleInvoicePaid,
  handleInvoicePaymentFailed,
} from '../../../src/services/billing';

// --- Mock Supabase ---

function createMockSupabase(options?: { updateError?: { message: string } }) {
  const mockUpdate = vi.fn().mockReturnValue({
    eq: vi.fn().mockResolvedValue({
      error: options?.updateError ?? null,
    }),
  });

  return {
    from: vi.fn(() => ({
      update: mockUpdate,
    })),
    _mockUpdate: mockUpdate,
  };
}

// --- Test data factories ---

function makeCheckoutSession(overrides?: Partial<Stripe.Checkout.Session>): Stripe.Checkout.Session {
  return {
    id: 'cs_test_123',
    object: 'checkout.session',
    metadata: { user_id: 'user-1' },
    customer: 'cus_test_456',
    ...overrides,
  } as Stripe.Checkout.Session;
}

function makeSubscription(overrides?: Record<string, unknown>): Stripe.Subscription {
  return {
    id: 'sub_test_789',
    object: 'subscription',
    status: 'active',
    metadata: { user_id: 'user-1' },
    items: {
      data: [
        {
          price: { id: 'price_pro_monthly_placeholder' },
          current_period_start: 1700000000,
          current_period_end: 1702592000,
        },
      ],
    },
    ...overrides,
  } as unknown as Stripe.Subscription;
}

function makeInvoice(overrides?: Record<string, unknown>): Stripe.Invoice {
  return {
    id: 'in_test_abc',
    object: 'invoice',
    parent: {
      subscription_details: {
        subscription: 'sub_test_789',
        metadata: null,
      },
      quote_details: null,
      type: 'subscription_details',
    },
    lines: {
      data: [
        {
          period: { start: 1702592000, end: 1705184000 },
        },
      ],
    },
    ...overrides,
  } as unknown as Stripe.Invoice;
}

// Store spy references so we can assert on them directly
let warnSpy: ReturnType<typeof vi.spyOn>;
let errorSpy: ReturnType<typeof vi.spyOn>;

describe('billing service', () => {
  beforeEach(() => {
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // -------------------------------------------------------------------
  // Tier mapping
  // -------------------------------------------------------------------

  describe('tierFromPriceId', () => {
    it('maps pro price to pro tier', () => {
      expect(tierFromPriceId('price_pro_monthly_placeholder')).toBe('pro');
    });

    it('maps power price to power tier', () => {
      expect(tierFromPriceId('price_power_monthly_placeholder')).toBe('power');
    });

    it('returns free for unknown price ID', () => {
      expect(tierFromPriceId('price_unknown_xyz')).toBe('free');
    });
  });

  describe('limitsForTier', () => {
    it('returns free tier limits', () => {
      expect(limitsForTier('free')).toEqual({ cardsLimitMonthly: 50, overageRateCents: 0 });
    });

    it('returns pro tier limits', () => {
      expect(limitsForTier('pro')).toEqual({ cardsLimitMonthly: 500, overageRateCents: 2 });
    });

    it('returns power tier limits', () => {
      expect(limitsForTier('power')).toEqual({ cardsLimitMonthly: 2000, overageRateCents: 2 });
    });
  });

  // -------------------------------------------------------------------
  // handleCheckoutCompleted
  // -------------------------------------------------------------------

  describe('handleCheckoutCompleted', () => {
    it('updates stripe_customer_id on user row', async () => {
      const supabase = createMockSupabase();
      const session = makeCheckoutSession();

      await handleCheckoutCompleted(session, supabase as never);

      expect(supabase.from).toHaveBeenCalledWith('users');
      expect(supabase._mockUpdate).toHaveBeenCalledWith({
        stripe_customer_id: 'cus_test_456',
      });
    });

    it('handles customer as object with id', async () => {
      const supabase = createMockSupabase();
      const session = makeCheckoutSession({
        customer: { id: 'cus_obj_123' } as Stripe.Customer,
      });

      await handleCheckoutCompleted(session, supabase as never);

      expect(supabase._mockUpdate).toHaveBeenCalledWith({
        stripe_customer_id: 'cus_obj_123',
      });
    });

    it('returns without error when metadata.user_id is missing', async () => {
      const supabase = createMockSupabase();
      const session = makeCheckoutSession({ metadata: {} });

      await handleCheckoutCompleted(session, supabase as never);

      expect(supabase.from).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('missing metadata.user_id'),
        expect.any(Object),
      );
    });

    it('returns without error when customer is missing', async () => {
      const supabase = createMockSupabase();
      const session = makeCheckoutSession({ customer: null });

      await handleCheckoutCompleted(session, supabase as never);

      expect(supabase._mockUpdate).not.toHaveBeenCalled();
    });

    it('rethrows DB errors for Stripe retry', async () => {
      const supabase = createMockSupabase({ updateError: { message: 'DB down' } });
      const session = makeCheckoutSession();

      await expect(handleCheckoutCompleted(session, supabase as never)).rejects.toEqual({
        message: 'DB down',
      });
    });
  });

  // -------------------------------------------------------------------
  // handleSubscriptionCreatedOrUpdated
  // -------------------------------------------------------------------

  describe('handleSubscriptionCreatedOrUpdated', () => {
    it('sets correct subscription state for pro tier', async () => {
      const supabase = createMockSupabase();
      const subscription = makeSubscription();

      await handleSubscriptionCreatedOrUpdated(subscription, supabase as never);

      expect(supabase.from).toHaveBeenCalledWith('users');
      expect(supabase._mockUpdate).toHaveBeenCalledWith({
        subscription_tier: 'pro',
        subscription_status: 'active',
        stripe_subscription_id: 'sub_test_789',
        stripe_price_id: 'price_pro_monthly_placeholder',
        subscription_period_start: expect.any(String),
        subscription_period_end: expect.any(String),
        cards_limit_monthly: 500,
        overage_rate_cents: 2,
      });
    });

    it('sets correct subscription state for power tier', async () => {
      const supabase = createMockSupabase();
      const subscription = makeSubscription({
        items: {
          data: [
            {
              price: { id: 'price_power_monthly_placeholder' },
              current_period_start: 1700000000,
              current_period_end: 1702592000,
            },
          ],
        },
      });

      await handleSubscriptionCreatedOrUpdated(subscription, supabase as never);

      const updateCall = supabase._mockUpdate.mock.calls[0]![0];
      expect(updateCall.subscription_tier).toBe('power');
      expect(updateCall.cards_limit_monthly).toBe(2000);
      expect(updateCall.overage_rate_cents).toBe(2);
    });

    it('is idempotent — same event twice produces same result', async () => {
      const supabase = createMockSupabase();
      const subscription = makeSubscription();

      await handleSubscriptionCreatedOrUpdated(subscription, supabase as never);
      await handleSubscriptionCreatedOrUpdated(subscription, supabase as never);

      const call1 = supabase._mockUpdate.mock.calls[0]![0];
      const call2 = supabase._mockUpdate.mock.calls[1]![0];
      expect(call1).toEqual(call2);
    });

    it('returns without error when metadata.user_id is missing', async () => {
      const supabase = createMockSupabase();
      const subscription = makeSubscription({ metadata: {} });

      await handleSubscriptionCreatedOrUpdated(subscription, supabase as never);

      expect(supabase.from).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalled();
    });

    it('returns without error when subscription has no items', async () => {
      const supabase = createMockSupabase();
      const subscription = makeSubscription({ items: { data: [] } });

      await handleSubscriptionCreatedOrUpdated(subscription, supabase as never);

      expect(supabase._mockUpdate).not.toHaveBeenCalled();
    });

    it('rethrows DB errors for Stripe retry', async () => {
      const supabase = createMockSupabase({ updateError: { message: 'DB down' } });
      const subscription = makeSubscription();

      await expect(
        handleSubscriptionCreatedOrUpdated(subscription, supabase as never),
      ).rejects.toEqual({ message: 'DB down' });
    });
  });

  // -------------------------------------------------------------------
  // handleSubscriptionDeleted
  // -------------------------------------------------------------------

  describe('handleSubscriptionDeleted', () => {
    it('resets to free tier defaults', async () => {
      const supabase = createMockSupabase();
      const subscription = makeSubscription();

      await handleSubscriptionDeleted(subscription, supabase as never);

      expect(supabase._mockUpdate).toHaveBeenCalledWith({
        subscription_tier: 'free',
        subscription_status: 'active',
        stripe_subscription_id: null,
        stripe_price_id: null,
        subscription_period_start: null,
        subscription_period_end: null,
        cards_limit_monthly: 50,
        overage_rate_cents: 0,
      });
    });

    it('returns without error when metadata.user_id is missing', async () => {
      const supabase = createMockSupabase();
      const subscription = makeSubscription({ metadata: {} });

      await handleSubscriptionDeleted(subscription, supabase as never);

      expect(supabase.from).not.toHaveBeenCalled();
    });

    it('rethrows DB errors', async () => {
      const supabase = createMockSupabase({ updateError: { message: 'DB down' } });
      const subscription = makeSubscription();

      await expect(handleSubscriptionDeleted(subscription, supabase as never)).rejects.toEqual({
        message: 'DB down',
      });
    });
  });

  // -------------------------------------------------------------------
  // handleInvoicePaid
  // -------------------------------------------------------------------

  describe('handleInvoicePaid', () => {
    it('sets status to active and updates period dates', async () => {
      const supabase = createMockSupabase();
      const invoice = makeInvoice();

      await handleInvoicePaid(invoice, supabase as never);

      expect(supabase.from).toHaveBeenCalledWith('users');
      const updateCall = supabase._mockUpdate.mock.calls[0]![0];
      expect(updateCall.subscription_status).toBe('active');
      expect(updateCall.subscription_period_start).toBeDefined();
      expect(updateCall.subscription_period_end).toBeDefined();
    });

    it('skips non-subscription invoices silently', async () => {
      const supabase = createMockSupabase();
      const invoice = makeInvoice({
        parent: { subscription_details: null, quote_details: null, type: 'quote_details' },
      });

      await handleInvoicePaid(invoice, supabase as never);

      expect(supabase.from).not.toHaveBeenCalled();
    });

    it('looks up user by stripe_subscription_id', async () => {
      const supabase = createMockSupabase();
      const invoice = makeInvoice();

      await handleInvoicePaid(invoice, supabase as never);

      const eqCall = supabase._mockUpdate.mock.results[0]!.value.eq;
      expect(eqCall).toHaveBeenCalledWith('stripe_subscription_id', 'sub_test_789');
    });

    it('does not throw on DB error (non-critical)', async () => {
      const supabase = createMockSupabase({ updateError: { message: 'DB error' } });
      const invoice = makeInvoice();

      // Should not throw
      await handleInvoicePaid(invoice, supabase as never);

      expect(errorSpy).toHaveBeenCalled();
    });
  });

  // -------------------------------------------------------------------
  // handleInvoicePaymentFailed
  // -------------------------------------------------------------------

  describe('handleInvoicePaymentFailed', () => {
    it('sets subscription status to past_due', async () => {
      const supabase = createMockSupabase();
      const invoice = makeInvoice();

      await handleInvoicePaymentFailed(invoice, supabase as never);

      expect(supabase._mockUpdate).toHaveBeenCalledWith({
        subscription_status: 'past_due',
      });
    });

    it('skips non-subscription invoices silently', async () => {
      const supabase = createMockSupabase();
      const invoice = makeInvoice({
        parent: { subscription_details: null, quote_details: null, type: 'quote_details' },
      });

      await handleInvoicePaymentFailed(invoice, supabase as never);

      expect(supabase.from).not.toHaveBeenCalled();
    });

    it('does not throw on DB error', async () => {
      const supabase = createMockSupabase({ updateError: { message: 'DB error' } });
      const invoice = makeInvoice();

      await handleInvoicePaymentFailed(invoice, supabase as never);

      expect(errorSpy).toHaveBeenCalled();
    });
  });
});
