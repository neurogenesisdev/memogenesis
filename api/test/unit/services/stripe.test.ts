import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createStripeClient,
  getPriceIdForTier,
  createCheckoutSession,
  createPortalSession,
  StripeServiceError,
  PRICE_IDS,
  OVERAGE_PRICE_IDS,
  METER_EVENT_NAME,
} from '../../../src/services/stripe';
import type { Env } from '../../../src/types';

// --- Mock Stripe ---

function createMockStripe() {
  return {
    checkout: {
      sessions: {
        create: vi.fn(),
      },
    },
    billingPortal: {
      sessions: {
        create: vi.fn(),
      },
    },
  };
}

const TEST_ENV: Pick<Env, 'STRIPE_SECRET_KEY' | 'STRIPE_WEBHOOK_SECRET'> = {
  STRIPE_SECRET_KEY: 'sk_test_123',
  STRIPE_WEBHOOK_SECRET: 'whsec_test_123',
};

describe('stripe service', () => {
  describe('createStripeClient', () => {
    it('returns a Stripe instance', () => {
      const stripe = createStripeClient(TEST_ENV as Env);
      expect(stripe).toBeDefined();
      expect(stripe.checkout).toBeDefined();
      expect(stripe.webhooks).toBeDefined();
    });
  });

  describe('getPriceIdForTier', () => {
    it('returns correct price ID for plus', () => {
      expect(getPriceIdForTier('plus')).toBe('price_1T36QUAN8DCenR0Oa8l2D8yQ');
    });

    it('returns correct price ID for pro', () => {
      expect(getPriceIdForTier('pro')).toBe('price_1T36RNAN8DCenR0OW7hTl3H3');
    });

    it('PRICE_IDS contains exactly plus and pro', () => {
      expect(Object.keys(PRICE_IDS)).toEqual(['plus', 'pro']);
    });

    it('OVERAGE_PRICE_IDS contains exactly plus and pro', () => {
      expect(Object.keys(OVERAGE_PRICE_IDS)).toEqual(['plus', 'pro']);
    });

    it('METER_EVENT_NAME is a non-empty string', () => {
      expect(typeof METER_EVENT_NAME).toBe('string');
      expect(METER_EVENT_NAME.length).toBeGreaterThan(0);
    });
  });

  describe('createCheckoutSession', () => {
    let mockStripe: ReturnType<typeof createMockStripe>;

    beforeEach(() => {
      mockStripe = createMockStripe();
    });

    it('creates session with customer_email when no stripeCustomerId', async () => {
      mockStripe.checkout.sessions.create.mockResolvedValue({
        url: 'https://checkout.stripe.com/session_123',
      });

      const result = await createCheckoutSession(
        {
          userId: 'user-1',
          userEmail: 'test@example.com',
          tier: 'plus',
          successUrl: 'https://app.example.com/success',
          cancelUrl: 'https://app.example.com/cancel',
        },
        mockStripe as never,
      );

      expect(result.url).toBe('https://checkout.stripe.com/session_123');

      const createCall = mockStripe.checkout.sessions.create.mock.calls[0]![0];
      expect(createCall.mode).toBe('subscription');
      expect(createCall.customer_email).toBe('test@example.com');
      expect(createCall.customer).toBeUndefined();
      expect(createCall.line_items).toEqual([
        { price: PRICE_IDS.plus, quantity: 1 },
        { price: OVERAGE_PRICE_IDS.plus },
      ]);
      expect(createCall.subscription_data.metadata.user_id).toBe('user-1');
      expect(createCall.metadata.user_id).toBe('user-1');
    });

    it('creates session with customer ID when stripeCustomerId is provided', async () => {
      mockStripe.checkout.sessions.create.mockResolvedValue({
        url: 'https://checkout.stripe.com/session_456',
      });

      await createCheckoutSession(
        {
          userId: 'user-1',
          userEmail: 'test@example.com',
          tier: 'pro',
          successUrl: 'https://app.example.com/success',
          cancelUrl: 'https://app.example.com/cancel',
          stripeCustomerId: 'cus_existing',
        },
        mockStripe as never,
      );

      const createCall = mockStripe.checkout.sessions.create.mock.calls[0]![0];
      expect(createCall.customer).toBe('cus_existing');
      expect(createCall.customer_email).toBeUndefined();
      expect(createCall.line_items[0].price).toBe(PRICE_IDS.pro);
      expect(createCall.line_items[1].price).toBe(OVERAGE_PRICE_IDS.pro);
      expect(createCall.line_items[1].quantity).toBeUndefined();
    });

    it('throws StripeServiceError when session has no URL', async () => {
      mockStripe.checkout.sessions.create.mockResolvedValue({ url: null });

      await expect(
        createCheckoutSession(
          {
            userId: 'user-1',
            userEmail: 'test@example.com',
            tier: 'plus',
            successUrl: 'https://app.example.com/success',
            cancelUrl: 'https://app.example.com/cancel',
          },
          mockStripe as never,
        ),
      ).rejects.toThrow(StripeServiceError);
    });

    it('wraps Stripe SDK errors in StripeServiceError', async () => {
      mockStripe.checkout.sessions.create.mockRejectedValue(new Error('Stripe API error'));

      await expect(
        createCheckoutSession(
          {
            userId: 'user-1',
            userEmail: 'test@example.com',
            tier: 'plus',
            successUrl: 'https://app.example.com/success',
            cancelUrl: 'https://app.example.com/cancel',
          },
          mockStripe as never,
        ),
      ).rejects.toThrow(StripeServiceError);
    });
  });

  describe('createPortalSession', () => {
    let mockStripe: ReturnType<typeof createMockStripe>;

    beforeEach(() => {
      mockStripe = createMockStripe();
    });

    it('creates portal session with correct params', async () => {
      mockStripe.billingPortal.sessions.create.mockResolvedValue({
        url: 'https://billing.stripe.com/portal_123',
      });

      const result = await createPortalSession(
        'cus_123',
        'https://app.example.com/settings',
        mockStripe as never,
      );

      expect(result.url).toBe('https://billing.stripe.com/portal_123');

      const createCall = mockStripe.billingPortal.sessions.create.mock.calls[0]![0];
      expect(createCall.customer).toBe('cus_123');
      expect(createCall.return_url).toBe('https://app.example.com/settings');
    });

    it('wraps Stripe SDK errors in StripeServiceError', async () => {
      mockStripe.billingPortal.sessions.create.mockRejectedValue(new Error('Portal error'));

      await expect(
        createPortalSession('cus_123', 'https://app.example.com', mockStripe as never),
      ).rejects.toThrow(StripeServiceError);
    });
  });
});
