import { describe, it, expect, vi } from 'vitest';
import { getUserLanguage } from '../../src/services/user';

function createMockSupabase(returnData: unknown, returnError: unknown = null) {
  return {
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({ data: returnData, error: returnError }),
        }),
      }),
    }),
  } as unknown as Parameters<typeof getUserLanguage>[1];
}

describe('getUserLanguage', () => {
  it('returns user_language when set', async () => {
    const supabase = createMockSupabase({ user_language: 'ja' });
    const result = await getUserLanguage('user-123', supabase);
    expect(result).toBe('ja');
  });

  it('returns null when user not found', async () => {
    const supabase = createMockSupabase(null, { message: 'Not found' });
    const result = await getUserLanguage('user-123', supabase);
    expect(result).toBeNull();
  });

  it('returns null when user_language is empty string', async () => {
    const supabase = createMockSupabase({ user_language: '' });
    const result = await getUserLanguage('user-123', supabase);
    expect(result).toBeNull();
  });

  it('returns null on database error', async () => {
    const supabase = createMockSupabase(null, { message: 'Connection error' });
    const result = await getUserLanguage('user-123', supabase);
    expect(result).toBeNull();
  });
});
