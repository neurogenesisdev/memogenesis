import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getUserUsageStatus,
  canGenerateCards,
  recordUsage,
  checkAndReserveUsage,
  finalizeReservation,
  cancelReservation,
  UsageServiceError,
} from '../../../src/services/usage';
import type { SubscriptionTier, SubscriptionStatus } from '../../../src/types';

// --- Mock Supabase ---

interface MockUserData {
  subscription_tier: SubscriptionTier;
  subscription_status: SubscriptionStatus;
  subscription_period_start: string | null;
  subscription_period_end: string | null;
  cards_limit_monthly: number;
  overage_rate_cents: number;
}

function createMockSupabase(options?: {
  userData?: Partial<MockUserData>;
  usageRecords?: Array<{ card_count: number }>;
  insertError?: { message: string };
  userQueryError?: { message: string };
  usageQueryError?: { message: string };
}) {
  const {
    userData: userDataOverrides,
    usageRecords = [],
    insertError,
    userQueryError,
    usageQueryError,
  } = options ?? {};

  // Default: free-tier user with no Stripe subscription
  const userData: MockUserData = {
    subscription_tier: 'free',
    subscription_status: 'active',
    subscription_period_start: null,
    subscription_period_end: null,
    cards_limit_monthly: 50,
    overage_rate_cents: 0,
    ...userDataOverrides,
  };

  const mockInsert = vi.fn().mockResolvedValue({
    error: insertError ?? null,
  });

  return {
    from: vi.fn((table: string) => {
      if (table === 'users') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              single: vi.fn(() =>
                Promise.resolve({
                  data: userQueryError ? null : userData,
                  error: userQueryError ?? null,
                }),
              ),
            })),
          })),
        };
      }
      if (table === 'usage_records') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(function eqChain() {
              return {
                eq: vi.fn(function eqChain2() {
                  return {
                    gte: vi.fn(() =>
                      Promise.resolve({
                        data: usageQueryError ? null : usageRecords,
                        error: usageQueryError ?? null,
                      }),
                    ),
                  };
                }),
              };
            }),
          })),
          insert: mockInsert,
        };
      }
      return {};
    }),
    _mockInsert: mockInsert,
  };
}

// Helpers for common tier configs
function plusUser(overrides?: Partial<MockUserData>): Partial<MockUserData> {
  return {
    subscription_tier: 'plus',
    subscription_status: 'active',
    subscription_period_start: '2026-02-01T00:00:00Z',
    subscription_period_end: '2026-03-01T00:00:00Z',
    cards_limit_monthly: 500,
    overage_rate_cents: 2,
    ...overrides,
  };
}

function proUser(overrides?: Partial<MockUserData>): Partial<MockUserData> {
  return {
    subscription_tier: 'pro',
    subscription_status: 'active',
    subscription_period_start: '2026-02-01T00:00:00Z',
    subscription_period_end: '2026-03-01T00:00:00Z',
    cards_limit_monthly: 2000,
    overage_rate_cents: 2,
    ...overrides,
  };
}

// --- Tests ---

const TEST_USER_ID = '550e8400-e29b-41d4-a716-446655440000';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('getUserUsageStatus', () => {
  describe('free tier (default / backward compat)', () => {
    it('returns zero usage for new user with no records', async () => {
      const supabase = createMockSupabase({ usageRecords: [] });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const status = await getUserUsageStatus(TEST_USER_ID, supabase as any);

      expect(status.tier).toBe('free');
      expect(status.status).toBe('active');
      expect(status.cardsUsedThisPeriod).toBe(0);
      expect(status.cardsLimit).toBe(50);
      expect(status.cardsRemaining).toBe(50);
      expect(status.overageAllowed).toBe(false);
      expect(status.overageRateCents).toBe(0);
      expect(status.periodStart).toBeInstanceOf(Date);
      expect(status.periodEnd).toBeNull();
    });

    it('calculates remaining cards from usage records', async () => {
      const supabase = createMockSupabase({
        usageRecords: [{ card_count: 10 }, { card_count: 15 }],
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const status = await getUserUsageStatus(TEST_USER_ID, supabase as any);

      expect(status.cardsUsedThisPeriod).toBe(25);
      expect(status.cardsRemaining).toBe(25);
    });

    it('does not go below zero remaining', async () => {
      const supabase = createMockSupabase({
        usageRecords: [{ card_count: 60 }],
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const status = await getUserUsageStatus(TEST_USER_ID, supabase as any);

      expect(status.cardsUsedThisPeriod).toBe(60);
      expect(status.cardsRemaining).toBe(0);
    });

    it('falls back to calendar month start when subscription_period_start is null', async () => {
      const supabase = createMockSupabase();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const status = await getUserUsageStatus(TEST_USER_ID, supabase as any);

      const now = new Date();
      expect(status.periodStart.getUTCDate()).toBe(1);
      expect(status.periodStart.getUTCMonth()).toBe(now.getUTCMonth());
      expect(status.periodStart.getUTCFullYear()).toBe(now.getUTCFullYear());
      expect(status.periodEnd).toBeNull();
    });
  });

  describe('plus tier', () => {
    it('returns plus tier status with Stripe billing period', async () => {
      const supabase = createMockSupabase({
        userData: plusUser(),
        usageRecords: [{ card_count: 100 }],
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const status = await getUserUsageStatus(TEST_USER_ID, supabase as any);

      expect(status.tier).toBe('plus');
      expect(status.status).toBe('active');
      expect(status.cardsLimit).toBe(500);
      expect(status.cardsUsedThisPeriod).toBe(100);
      expect(status.cardsRemaining).toBe(400);
      expect(status.overageAllowed).toBe(true);
      expect(status.overageRateCents).toBe(2);
      expect(status.periodStart).toEqual(new Date('2026-02-01T00:00:00Z'));
      expect(status.periodEnd).toEqual(new Date('2026-03-01T00:00:00Z'));
    });
  });

  describe('pro tier', () => {
    it('returns pro tier status with correct limits', async () => {
      const supabase = createMockSupabase({
        userData: proUser(),
        usageRecords: [{ card_count: 1500 }],
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const status = await getUserUsageStatus(TEST_USER_ID, supabase as any);

      expect(status.tier).toBe('pro');
      expect(status.cardsLimit).toBe(2000);
      expect(status.cardsRemaining).toBe(500);
      expect(status.overageAllowed).toBe(true);
    });
  });

  describe('defensive parsing', () => {
    it('defaults to free tier for unrecognized subscription_tier', async () => {
      const supabase = createMockSupabase({
        userData: { subscription_tier: 'enterprise' as SubscriptionTier },
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const status = await getUserUsageStatus(TEST_USER_ID, supabase as any);

      expect(status.tier).toBe('free');
      expect(status.overageAllowed).toBe(false);
    });

    it('defaults to active for unrecognized subscription_status', async () => {
      const supabase = createMockSupabase({
        userData: { subscription_status: 'trialing' as SubscriptionStatus },
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const status = await getUserUsageStatus(TEST_USER_ID, supabase as any);

      expect(status.status).toBe('active');
    });
  });

  describe('error handling', () => {
    it('throws UsageServiceError when user lookup fails', async () => {
      const supabase = createMockSupabase({
        userQueryError: { message: 'users table unavailable' },
      });

      await expect(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        getUserUsageStatus(TEST_USER_ID, supabase as any),
      ).rejects.toBeInstanceOf(UsageServiceError);
    });

    it('throws UsageServiceError when usage lookup fails', async () => {
      const supabase = createMockSupabase({
        usageQueryError: { message: 'usage_records table unavailable' },
      });

      await expect(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        getUserUsageStatus(TEST_USER_ID, supabase as any),
      ).rejects.toBeInstanceOf(UsageServiceError);
    });
  });
});

describe('canGenerateCards', () => {
  describe('free tier', () => {
    it('allows generation when under free limit', async () => {
      const supabase = createMockSupabase({ usageRecords: [{ card_count: 10 }] });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await canGenerateCards(TEST_USER_ID, 5, supabase as any);

      expect(result.allowed).toBe(true);
      expect(result.isOverage).toBe(false);
      expect(result.cardsRemaining).toBe(40);
    });

    it('rejects when free tier exhausted', async () => {
      const supabase = createMockSupabase({ usageRecords: [{ card_count: 50 }] });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await canGenerateCards(TEST_USER_ID, 5, supabase as any);

      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('limit_reached');
      expect(result.cardsRemaining).toBe(0);
    });

    it('rejects when requested count exceeds remaining', async () => {
      const supabase = createMockSupabase({ usageRecords: [{ card_count: 48 }] });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await canGenerateCards(TEST_USER_ID, 5, supabase as any);

      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('limit_reached');
      expect(result.cardsRemaining).toBe(2);
    });
  });

  describe('plus tier', () => {
    it('allows generation under included quota', async () => {
      const supabase = createMockSupabase({
        userData: plusUser(),
        usageRecords: [{ card_count: 100 }],
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await canGenerateCards(TEST_USER_ID, 10, supabase as any);

      expect(result.allowed).toBe(true);
      expect(result.isOverage).toBe(false);
      expect(result.cardsRemaining).toBe(400);
    });

    it('allows overage generation when limit reached', async () => {
      const supabase = createMockSupabase({
        userData: plusUser(),
        usageRecords: [{ card_count: 500 }],
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await canGenerateCards(TEST_USER_ID, 10, supabase as any);

      expect(result.allowed).toBe(true);
      expect(result.isOverage).toBe(true);
      expect(result.cardsRemaining).toBe(0);
    });

    it('allows generation when request exceeds remaining quota', async () => {
      const supabase = createMockSupabase({
        userData: plusUser(),
        usageRecords: [{ card_count: 498 }],
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await canGenerateCards(TEST_USER_ID, 5, supabase as any);

      expect(result.allowed).toBe(true);
      expect(result.isOverage).toBe(true);
      expect(result.cardsRemaining).toBe(2);
    });
  });

  describe('pro tier', () => {
    it('allows overage generation when limit reached', async () => {
      const supabase = createMockSupabase({
        userData: proUser(),
        usageRecords: [{ card_count: 2500 }],
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await canGenerateCards(TEST_USER_ID, 50, supabase as any);

      expect(result.allowed).toBe(true);
      expect(result.isOverage).toBe(true);
      expect(result.cardsRemaining).toBe(0);
    });
  });

  describe('edge cases', () => {
    it('rejects when downgraded mid-period (plus → free with existing usage)', async () => {
      // User had 450 cards on plus, downgraded to free (50 limit)
      const supabase = createMockSupabase({
        userData: {
          subscription_tier: 'free',
          subscription_status: 'active',
          subscription_period_start: null,
          subscription_period_end: null,
          cards_limit_monthly: 50,
          overage_rate_cents: 0,
        },
        usageRecords: [{ card_count: 450 }],
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await canGenerateCards(TEST_USER_ID, 5, supabase as any);

      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('limit_reached');
      expect(result.cardsRemaining).toBe(0);
    });

    it('allows generation after resubscribe with fresh billing period', async () => {
      // New plus subscription started 2026-02-15, zero usage in new period
      const supabase = createMockSupabase({
        userData: plusUser({ subscription_period_start: '2026-02-15T00:00:00Z' }),
        usageRecords: [], // No usage in new period (gte filters old usage)
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await canGenerateCards(TEST_USER_ID, 10, supabase as any);

      expect(result.allowed).toBe(true);
      expect(result.cardsRemaining).toBe(500);
    });

    it('allows overage for past_due user with high usage', async () => {
      const supabase = createMockSupabase({
        userData: plusUser({ subscription_status: 'past_due' }),
        usageRecords: [{ card_count: 600 }],
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await canGenerateCards(TEST_USER_ID, 10, supabase as any);

      expect(result.allowed).toBe(true);
      expect(result.isOverage).toBe(true);
      expect(result.cardsRemaining).toBe(0);
    });
  });

  describe('inactive subscriptions', () => {
    it('denies canceled subscription', async () => {
      const supabase = createMockSupabase({
        userData: plusUser({ subscription_status: 'canceled' }),
        usageRecords: [],
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await canGenerateCards(TEST_USER_ID, 5, supabase as any);

      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('subscription_inactive');
    });

    it('denies unpaid subscription', async () => {
      const supabase = createMockSupabase({
        userData: plusUser({ subscription_status: 'unpaid' }),
        usageRecords: [],
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await canGenerateCards(TEST_USER_ID, 5, supabase as any);

      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('subscription_inactive');
    });

    it('allows past_due subscription (grace period)', async () => {
      const supabase = createMockSupabase({
        userData: plusUser({ subscription_status: 'past_due' }),
        usageRecords: [{ card_count: 100 }],
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await canGenerateCards(TEST_USER_ID, 5, supabase as any);

      expect(result.allowed).toBe(true);
    });
  });
});

describe('recordUsage', () => {
  it('inserts usage record with correct fields', async () => {
    const supabase = createMockSupabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await recordUsage(TEST_USER_ID, 'generate', 'browser_extension', 10, 500, supabase as any);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((supabase as any)._mockInsert).toHaveBeenCalledWith({
      user_id: TEST_USER_ID,
      action_type: 'generate',
      product_source: 'browser_extension',
      card_count: 10,
      tokens_used: 500,
      cost_cents: 0,
    });
  });

  it('accepts web_app as product_source', async () => {
    const supabase = createMockSupabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await recordUsage(TEST_USER_ID, 'generate', 'web_app', 5, 300, supabase as any);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((supabase as any)._mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ product_source: 'web_app' }),
    );
  });

  it('logs warning but does not throw on insert failure', async () => {
    const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const supabase = createMockSupabase({
      insertError: { message: 'Database error' },
    });

    // Should not throw
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await recordUsage(TEST_USER_ID, 'generate', 'api', 5, 200, supabase as any);

    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});

// ---------------------------------------------------------------------------
// Atomic reservation functions (TOCTOU fix)
// ---------------------------------------------------------------------------

describe('checkAndReserveUsage', () => {
  function createRpcMock(response: {
    allowed: boolean;
    reason?: string;
    is_overage?: boolean;
    cards_remaining?: number;
    reservation_id?: string;
  }) {
    return {
      rpc: vi.fn().mockResolvedValue({ data: response, error: null }),
    };
  }

  it('returns allowed result with reservation ID when usage is within limits', async () => {
    const supabase = createRpcMock({
      allowed: true,
      is_overage: false,
      cards_remaining: 45,
      reservation_id: 'res-123',
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await checkAndReserveUsage(TEST_USER_ID, 5, 'anki_addon', supabase as any);

    expect(result.allowed).toBe(true);
    expect(result.isOverage).toBe(false);
    expect(result.cardsRemaining).toBe(45);
    expect(result.reservationId).toBe('res-123');

    expect(supabase.rpc).toHaveBeenCalledWith('check_and_reserve_usage', {
      p_user_id: TEST_USER_ID,
      p_requested_count: 5,
      p_product_source: 'anki_addon',
    });
  });

  it('returns denied result when subscription is inactive', async () => {
    const supabase = createRpcMock({
      allowed: false,
      reason: 'subscription_inactive',
      cards_remaining: 0,
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await checkAndReserveUsage(TEST_USER_ID, 5, 'web_app', supabase as any);

    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('subscription_inactive');
    expect(result.reservationId).toBeUndefined();
  });

  it('returns denied result when free tier limit reached', async () => {
    const supabase = createRpcMock({
      allowed: false,
      reason: 'limit_reached',
      cards_remaining: 0,
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await checkAndReserveUsage(TEST_USER_ID, 10, 'anki_addon', supabase as any);

    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('limit_reached');
  });

  it('returns allowed with overage flag for paid tier at limit', async () => {
    const supabase = createRpcMock({
      allowed: true,
      is_overage: true,
      cards_remaining: 0,
      reservation_id: 'res-456',
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await checkAndReserveUsage(TEST_USER_ID, 10, 'web_app', supabase as any);

    expect(result.allowed).toBe(true);
    expect(result.isOverage).toBe(true);
    expect(result.reservationId).toBe('res-456');
  });

  it('throws UsageServiceError when RPC fails', async () => {
    const supabase = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'function does not exist' },
      }),
    };

    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      checkAndReserveUsage(TEST_USER_ID, 5, 'anki_addon', supabase as any),
    ).rejects.toBeInstanceOf(UsageServiceError);
  });
});

describe('finalizeReservation', () => {
  it('updates reservation with actual card count and tokens', async () => {
    const mockUpdate = vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: null }),
    });
    const supabase = {
      from: vi.fn().mockReturnValue({ update: mockUpdate }),
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await finalizeReservation('res-123', 8, 750, supabase as any);

    expect(supabase.from).toHaveBeenCalledWith('usage_records');
    expect(mockUpdate).toHaveBeenCalledWith({
      card_count: 8,
      tokens_used: 750,
    });
  });

  it('logs error but does not throw on update failure', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const mockUpdate = vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: { message: 'update failed' } }),
    });
    const supabase = {
      from: vi.fn().mockReturnValue({ update: mockUpdate }),
    };

    // Should not throw
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await finalizeReservation('res-123', 8, 750, supabase as any);

    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});

describe('cancelReservation', () => {
  it('deletes reservation record', async () => {
    const mockDelete = vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: null }),
    });
    const supabase = {
      from: vi.fn().mockReturnValue({ delete: mockDelete }),
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await cancelReservation('res-123', supabase as any);

    expect(supabase.from).toHaveBeenCalledWith('usage_records');
    expect(mockDelete).toHaveBeenCalled();
  });

  it('logs error but does not throw on delete failure', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const mockDelete = vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: { message: 'delete failed' } }),
    });
    const supabase = {
      from: vi.fn().mockReturnValue({ delete: mockDelete }),
    };

    // Should not throw
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await cancelReservation('res-123', supabase as any);

    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
