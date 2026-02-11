import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getUserUsageStatus,
  canGenerateCards,
  recordUsage,
  UsageServiceError,
} from '../../../src/services/usage';

// --- Mock Supabase ---

function createMockSupabase(options?: {
  stripeCustomerId?: string | null;
  usageRecords?: Array<{ card_count: number }>;
  insertError?: { message: string };
  userQueryError?: { message: string };
  usageQueryError?: { message: string };
}) {
  const {
    stripeCustomerId = null,
    usageRecords = [],
    insertError,
    userQueryError,
    usageQueryError,
  } = options ?? {};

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
                  data: { stripe_customer_id: stripeCustomerId },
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
                        data: usageRecords,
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

// --- Tests ---

const TEST_USER_ID = '550e8400-e29b-41d4-a716-446655440000';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('getUserUsageStatus', () => {
  it('returns zero usage for new user with no records', async () => {
    const supabase = createMockSupabase({ usageRecords: [] });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const status = await getUserUsageStatus(TEST_USER_ID, supabase as any);

    expect(status.freeCardsUsed).toBe(0);
    expect(status.freeCardsRemaining).toBe(50);
    expect(status.isPaidUser).toBe(false);
    expect(status.currentPeriodStart).toBeInstanceOf(Date);
  });

  it('calculates remaining cards from usage records', async () => {
    const supabase = createMockSupabase({
      usageRecords: [{ card_count: 10 }, { card_count: 15 }],
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const status = await getUserUsageStatus(TEST_USER_ID, supabase as any);

    expect(status.freeCardsUsed).toBe(25);
    expect(status.freeCardsRemaining).toBe(25);
  });

  it('does not go below zero remaining', async () => {
    const supabase = createMockSupabase({
      usageRecords: [{ card_count: 60 }],
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const status = await getUserUsageStatus(TEST_USER_ID, supabase as any);

    expect(status.freeCardsUsed).toBe(60);
    expect(status.freeCardsRemaining).toBe(0);
  });

  it('identifies paid user via stripe_customer_id', async () => {
    const supabase = createMockSupabase({
      stripeCustomerId: 'cus_abc123',
      usageRecords: [],
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const status = await getUserUsageStatus(TEST_USER_ID, supabase as any);

    expect(status.isPaidUser).toBe(true);
  });

  it('returns period start as first of current month UTC', async () => {
    const supabase = createMockSupabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const status = await getUserUsageStatus(TEST_USER_ID, supabase as any);

    const now = new Date();
    expect(status.currentPeriodStart.getUTCDate()).toBe(1);
    expect(status.currentPeriodStart.getUTCMonth()).toBe(now.getUTCMonth());
    expect(status.currentPeriodStart.getUTCFullYear()).toBe(now.getUTCFullYear());
  });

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

describe('canGenerateCards', () => {
  it('allows generation when under free limit', async () => {
    const supabase = createMockSupabase({ usageRecords: [{ card_count: 10 }] });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await canGenerateCards(TEST_USER_ID, 5, supabase as any);

    expect(result.allowed).toBe(true);
    expect(result.freeRemaining).toBe(40);
  });

  it('rejects when free tier exhausted', async () => {
    const supabase = createMockSupabase({ usageRecords: [{ card_count: 50 }] });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await canGenerateCards(TEST_USER_ID, 5, supabase as any);

    expect(result.allowed).toBe(false);
    expect(result.freeRemaining).toBe(0);
    expect(result.reason).toContain('Free tier limit reached');
  });

  it('rejects when requested count exceeds remaining', async () => {
    const supabase = createMockSupabase({ usageRecords: [{ card_count: 48 }] });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await canGenerateCards(TEST_USER_ID, 5, supabase as any);

    expect(result.allowed).toBe(false);
    expect(result.freeRemaining).toBe(2);
    expect(result.reason).toContain('only 2 free cards remaining');
  });

  it('allows paid user regardless of usage', async () => {
    const supabase = createMockSupabase({
      stripeCustomerId: 'cus_paid',
      usageRecords: [{ card_count: 500 }],
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await canGenerateCards(TEST_USER_ID, 100, supabase as any);

    expect(result.allowed).toBe(true);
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

  it('logs error but does not throw on insert failure', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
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
