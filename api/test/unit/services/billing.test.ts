import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type Stripe from 'stripe';
import {
  tierFromPriceId,
  limitsForTier,
  findBaseSubscriptionItem,
  handleCheckoutCompleted,
  handleSubscriptionCreatedOrUpdated,
  handleSubscriptionDeleted,
  handleInvoicePaid,
  handleInvoicePaymentFailed,
  handleInvoiceCreated,
} from '../../../src/services/billing';
import { PRICE_IDS, OVERAGE_PRICE_IDS, METER_EVENT_NAME } from '../../../src/services/stripe';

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
          price: { id: PRICE_IDS.plus },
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
          parent: { type: 'subscription_item_details' },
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
    it('maps plus price to plus tier', () => {
      expect(tierFromPriceId(PRICE_IDS.plus)).toBe('plus');
    });

    it('maps pro price to pro tier', () => {
      expect(tierFromPriceId(PRICE_IDS.pro)).toBe('pro');
    });

    it('returns free for unknown price ID', () => {
      expect(tierFromPriceId('price_unknown_xyz')).toBe('free');
    });
  });

  describe('limitsForTier', () => {
    it('returns free tier limits', () => {
      expect(limitsForTier('free')).toEqual({ cardsLimitMonthly: 50, overageRateCents: 0 });
    });

    it('returns plus tier limits', () => {
      expect(limitsForTier('plus')).toEqual({ cardsLimitMonthly: 500, overageRateCents: 2 });
    });

    it('returns pro tier limits', () => {
      expect(limitsForTier('pro')).toEqual({ cardsLimitMonthly: 2000, overageRateCents: 2 });
    });
  });

  // -------------------------------------------------------------------
  // findBaseSubscriptionItem
  // -------------------------------------------------------------------

  describe('findBaseSubscriptionItem', () => {
    it('returns the base price item when it is first', () => {
      const items = [
        { price: { id: PRICE_IDS.plus } },
        { price: { id: OVERAGE_PRICE_IDS.plus } },
      ] as Stripe.SubscriptionItem[];

      expect(findBaseSubscriptionItem(items)?.price.id).toBe(PRICE_IDS.plus);
    });

    it('returns the base price item when overage is first', () => {
      const items = [
        { price: { id: OVERAGE_PRICE_IDS.pro } },
        { price: { id: PRICE_IDS.pro } },
      ] as Stripe.SubscriptionItem[];

      expect(findBaseSubscriptionItem(items)?.price.id).toBe(PRICE_IDS.pro);
    });

    it('returns undefined when only overage items exist', () => {
      const items = [
        { price: { id: OVERAGE_PRICE_IDS.plus } },
      ] as Stripe.SubscriptionItem[];

      expect(findBaseSubscriptionItem(items)).toBeUndefined();
    });

    it('returns undefined for empty items array', () => {
      expect(findBaseSubscriptionItem([])).toBeUndefined();
    });
  });

  // -------------------------------------------------------------------
  // handleSubscriptionCreatedOrUpdated — overage-first ordering
  // -------------------------------------------------------------------

  describe('handleSubscriptionCreatedOrUpdated with mixed item ordering', () => {
    it('correctly identifies plus tier when overage item is first', async () => {
      const supabase = createMockSupabase();
      const subscription = makeSubscription({
        items: {
          data: [
            {
              price: { id: OVERAGE_PRICE_IDS.plus },
              current_period_start: 1700000000,
              current_period_end: 1702592000,
            },
            {
              price: { id: PRICE_IDS.plus },
              current_period_start: 1700000000,
              current_period_end: 1702592000,
            },
          ],
        },
      });

      await handleSubscriptionCreatedOrUpdated(subscription, supabase as never);

      const updateCall = supabase._mockUpdate.mock.calls[0]![0];
      expect(updateCall.subscription_tier).toBe('plus');
      expect(updateCall.stripe_price_id).toBe(PRICE_IDS.plus);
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
    it('sets correct subscription state for plus tier', async () => {
      const supabase = createMockSupabase();
      const subscription = makeSubscription();

      await handleSubscriptionCreatedOrUpdated(subscription, supabase as never);

      expect(supabase.from).toHaveBeenCalledWith('users');
      expect(supabase._mockUpdate).toHaveBeenCalledWith({
        subscription_tier: 'plus',
        subscription_status: 'active',
        stripe_subscription_id: 'sub_test_789',
        stripe_price_id: PRICE_IDS.plus,
        subscription_period_start: expect.any(String),
        subscription_period_end: expect.any(String),
        cards_limit_monthly: 500,
        overage_rate_cents: 2,
      });
    });

    it('sets correct subscription state for pro tier', async () => {
      const supabase = createMockSupabase();
      const subscription = makeSubscription({
        items: {
          data: [
            {
              price: { id: PRICE_IDS.pro },
              current_period_start: 1700000000,
              current_period_end: 1702592000,
            },
          ],
        },
      });

      await handleSubscriptionCreatedOrUpdated(subscription, supabase as never);

      const updateCall = supabase._mockUpdate.mock.calls[0]![0];
      expect(updateCall.subscription_tier).toBe('pro');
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

    it('returns without error when subscription has no recognizable base items', async () => {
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

    it('rethrows DB errors for Stripe retry', async () => {
      const supabase = createMockSupabase({ updateError: { message: 'DB error' } });
      const invoice = makeInvoice();

      await expect(handleInvoicePaymentFailed(invoice, supabase as never)).rejects.toEqual({
        message: 'DB error',
      });
    });
  });

  // -------------------------------------------------------------------
  // handleInvoiceCreated
  // -------------------------------------------------------------------

  describe('handleInvoiceCreated', () => {
    // Mock factory for handleInvoiceCreated's more complex query chains
    function createOverageMockSupabase(options?: {
      userData?: Record<string, unknown> | null;
      userError?: { message: string } | null;
      usageRecords?: Array<{ card_count: number }>;
      usageError?: { message: string } | null;
    }) {
      const {
        userData = {
          id: 'user-1',
          stripe_customer_id: 'cus_test_456',
          subscription_tier: 'plus',
          subscription_period_start: '2026-02-01T00:00:00Z',
          cards_limit_monthly: 500,
          overage_rate_cents: 2,
        },
        userError = null,
        usageRecords = [{ card_count: 550 }],
        usageError = null,
      } = options ?? {};

      return {
        from: vi.fn((table: string) => {
          if (table === 'users') {
            return {
              select: vi.fn(() => ({
                eq: vi.fn(() => ({
                  single: vi.fn(() =>
                    Promise.resolve({
                      data: userError ? null : userData,
                      error: userError,
                    }),
                  ),
                })),
              })),
            };
          }
          if (table === 'usage_records') {
            return {
              select: vi.fn(() => ({
                eq: vi.fn(() => ({
                  eq: vi.fn(() => ({
                    gte: vi.fn(() =>
                      Promise.resolve({
                        data: usageError ? null : usageRecords,
                        error: usageError,
                      }),
                    ),
                  })),
                })),
              })),
            };
          }
          return {};
        }),
      };
    }

    function createMockStripeClient() {
      return {
        billing: {
          meterEvents: {
            create: vi.fn().mockResolvedValue({ identifier: 'test' }),
          },
        },
      };
    }

    it('reports overage meter event when cards exceed limit (plus tier)', async () => {
      const supabase = createOverageMockSupabase({
        usageRecords: [{ card_count: 550 }], // 500 limit → 50 overage
      });
      const stripe = createMockStripeClient();
      const invoice = makeInvoice();

      await handleInvoiceCreated(invoice, supabase as never, stripe as never);

      expect(stripe.billing.meterEvents.create).toHaveBeenCalledWith({
        event_name: METER_EVENT_NAME,
        payload: {
          stripe_customer_id: 'cus_test_456',
          value: '50',
        },
        identifier: 'overage_sub_test_789_in_test_abc',
      });
    });

    it('reports correct overage for pro tier', async () => {
      const supabase = createOverageMockSupabase({
        userData: {
          id: 'user-1',
          stripe_customer_id: 'cus_test_456',
          subscription_tier: 'pro',
          subscription_period_start: '2026-02-01T00:00:00Z',
          cards_limit_monthly: 2000,
          overage_rate_cents: 2,
        },
        usageRecords: [{ card_count: 2100 }], // 2000 limit → 100 overage
      });
      const stripe = createMockStripeClient();
      const invoice = makeInvoice();

      await handleInvoiceCreated(invoice, supabase as never, stripe as never);

      expect(stripe.billing.meterEvents.create).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: expect.objectContaining({ value: '100' }),
        }),
      );
    });

    it('does nothing when no overage (under limit)', async () => {
      const supabase = createOverageMockSupabase({
        usageRecords: [{ card_count: 300 }], // 500 limit → 0 overage
      });
      const stripe = createMockStripeClient();
      const invoice = makeInvoice();

      await handleInvoiceCreated(invoice, supabase as never, stripe as never);

      expect(stripe.billing.meterEvents.create).not.toHaveBeenCalled();
    });

    it('does nothing for free tier', async () => {
      const supabase = createOverageMockSupabase({
        userData: {
          id: 'user-1',
          stripe_customer_id: 'cus_test_456',
          subscription_tier: 'free',
          subscription_period_start: '2026-02-01T00:00:00Z',
          cards_limit_monthly: 50,
          overage_rate_cents: 0,
        },
      });
      const stripe = createMockStripeClient();
      const invoice = makeInvoice();

      await handleInvoiceCreated(invoice, supabase as never, stripe as never);

      expect(stripe.billing.meterEvents.create).not.toHaveBeenCalled();
    });

    it('does nothing for non-subscription invoice', async () => {
      const supabase = createOverageMockSupabase();
      const stripe = createMockStripeClient();
      const invoice = makeInvoice({
        parent: { subscription_details: null, quote_details: null, type: 'quote_details' },
      });

      await handleInvoiceCreated(invoice, supabase as never, stripe as never);

      expect(supabase.from).not.toHaveBeenCalled();
      expect(stripe.billing.meterEvents.create).not.toHaveBeenCalled();
    });

    it('does nothing when user not found by subscription ID', async () => {
      const supabase = createOverageMockSupabase({
        userData: null,
        userError: null,
      });
      const stripe = createMockStripeClient();
      const invoice = makeInvoice();

      await handleInvoiceCreated(invoice, supabase as never, stripe as never);

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('user not found'),
        expect.any(Object),
      );
      expect(stripe.billing.meterEvents.create).not.toHaveBeenCalled();
    });

    it('does nothing when no stripe_customer_id on user', async () => {
      const supabase = createOverageMockSupabase({
        userData: {
          id: 'user-1',
          stripe_customer_id: null,
          subscription_tier: 'plus',
          subscription_period_start: '2026-02-01T00:00:00Z',
          cards_limit_monthly: 500,
          overage_rate_cents: 2,
        },
      });
      const stripe = createMockStripeClient();
      // Invoice also has no customer
      const invoice = makeInvoice({ customer: null });

      await handleInvoiceCreated(invoice, supabase as never, stripe as never);

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('no stripe_customer_id'),
        expect.any(Object),
      );
      expect(stripe.billing.meterEvents.create).not.toHaveBeenCalled();
    });

    it('does nothing when no subscription_period_start', async () => {
      const supabase = createOverageMockSupabase({
        userData: {
          id: 'user-1',
          stripe_customer_id: 'cus_test_456',
          subscription_tier: 'plus',
          subscription_period_start: null,
          cards_limit_monthly: 500,
          overage_rate_cents: 2,
        },
      });
      const stripe = createMockStripeClient();
      const invoice = makeInvoice();

      await handleInvoiceCreated(invoice, supabase as never, stripe as never);

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('no subscription_period_start'),
        expect.any(Object),
      );
      expect(stripe.billing.meterEvents.create).not.toHaveBeenCalled();
    });

    it('does not throw on Stripe API failure', async () => {
      const supabase = createOverageMockSupabase({
        usageRecords: [{ card_count: 600 }],
      });
      const stripe = createMockStripeClient();
      stripe.billing.meterEvents.create.mockRejectedValue(new Error('Stripe API error'));
      const invoice = makeInvoice();

      // Should not throw
      await handleInvoiceCreated(invoice, supabase as never, stripe as never);

      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('failed to report meter event'),
        expect.any(Object),
      );
    });

    it('does not throw on DB usage query failure', async () => {
      const supabase = createOverageMockSupabase({
        usageError: { message: 'DB error' },
      });
      const stripe = createMockStripeClient();
      const invoice = makeInvoice();

      // Should not throw
      await handleInvoiceCreated(invoice, supabase as never, stripe as never);

      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('failed to query usage records'),
        expect.any(Object),
      );
      expect(stripe.billing.meterEvents.create).not.toHaveBeenCalled();
    });

    it('passes correct identifier for idempotency', async () => {
      const supabase = createOverageMockSupabase({
        usageRecords: [{ card_count: 600 }],
      });
      const stripe = createMockStripeClient();
      const invoice = makeInvoice();

      await handleInvoiceCreated(invoice, supabase as never, stripe as never);

      expect(stripe.billing.meterEvents.create).toHaveBeenCalledWith(
        expect.objectContaining({
          identifier: 'overage_sub_test_789_in_test_abc',
        }),
      );
    });

    it('uses correct event_name from METER_EVENT_NAME', async () => {
      const supabase = createOverageMockSupabase({
        usageRecords: [{ card_count: 600 }],
      });
      const stripe = createMockStripeClient();
      const invoice = makeInvoice();

      await handleInvoiceCreated(invoice, supabase as never, stripe as never);

      expect(stripe.billing.meterEvents.create).toHaveBeenCalledWith(
        expect.objectContaining({
          event_name: METER_EVENT_NAME,
        }),
      );
    });

    it('falls back to invoice customer when user has no stripe_customer_id', async () => {
      const supabase = createOverageMockSupabase({
        userData: {
          id: 'user-1',
          stripe_customer_id: null,
          subscription_tier: 'plus',
          subscription_period_start: '2026-02-01T00:00:00Z',
          cards_limit_monthly: 500,
          overage_rate_cents: 2,
        },
        usageRecords: [{ card_count: 600 }],
      });
      const stripe = createMockStripeClient();
      // Invoice has customer — falls back to this
      const invoice = makeInvoice({ customer: 'cus_from_invoice' });

      await handleInvoiceCreated(invoice, supabase as never, stripe as never);

      expect(stripe.billing.meterEvents.create).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: expect.objectContaining({ stripe_customer_id: 'cus_from_invoice' }),
        }),
      );
    });

    it('does nothing when downgraded to free tier mid-period', async () => {
      // User was plus, downgraded to free — overage_rate_cents becomes 0
      const supabase = createOverageMockSupabase({
        userData: {
          id: 'user-1',
          stripe_customer_id: 'cus_test_456',
          subscription_tier: 'free',
          subscription_period_start: '2026-02-01T00:00:00Z',
          cards_limit_monthly: 50,
          overage_rate_cents: 0,
        },
        usageRecords: [{ card_count: 450 }], // Had lots of usage on old plan
      });
      const stripe = createMockStripeClient();
      const invoice = makeInvoice();

      await handleInvoiceCreated(invoice, supabase as never, stripe as never);

      expect(stripe.billing.meterEvents.create).not.toHaveBeenCalled();
    });
  });
});
