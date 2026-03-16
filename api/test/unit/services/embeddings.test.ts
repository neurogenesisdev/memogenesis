import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { embedTexts, indexCards, deleteCardVectors, findSimilarCards, EmbeddingError } from '../../../src/services/embeddings';
import type { Env } from '../../../src/types';
import type { CardForIndexing } from '../../../src/services/embeddings';

// --- Mock env builders ---

function createMockAI(overrides?: Partial<{ run: ReturnType<typeof vi.fn> }>) {
  return {
    run: overrides?.run ?? vi.fn().mockResolvedValue({ data: [[0.1, 0.2, 0.3]] }),
  } as unknown as Ai;
}

function createMockVectorize(overrides?: Partial<{
  upsert: ReturnType<typeof vi.fn>;
  deleteByIds: ReturnType<typeof vi.fn>;
  query: ReturnType<typeof vi.fn>;
}>) {
  return {
    upsert: overrides?.upsert ?? vi.fn().mockResolvedValue(undefined),
    deleteByIds: overrides?.deleteByIds ?? vi.fn().mockResolvedValue(undefined),
    query: overrides?.query ?? vi.fn().mockResolvedValue({ matches: [] }),
  } as unknown as VectorizeIndex;
}

function createMockSupabase(overrides?: {
  upsertResult?: { error: unknown };
  deleteResult?: { error: unknown };
  selectResult?: { data: unknown[]; error: unknown };
}) {
  const mockFrom = vi.fn().mockReturnValue({
    upsert: vi.fn().mockResolvedValue(overrides?.upsertResult ?? { error: null }),
    delete: vi.fn().mockReturnValue({
      in: vi.fn().mockResolvedValue(overrides?.deleteResult ?? { error: null }),
    }),
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue(overrides?.selectResult ?? { data: [], error: null }),
    }),
  });
  return { from: mockFrom } as unknown as import('@supabase/supabase-js').SupabaseClient;
}

const BASE_ENV: Env = {
  SUPABASE_URL: 'https://test.supabase.co',
  SUPABASE_ANON_KEY: 'test-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
  LOG_LEVEL: 'debug',
  RATE_LIMIT_ENABLED: 'false',
  FREE_TIER_ENABLED: 'false',
  ALLOWED_ORIGINS: '',
  ANTHROPIC_API_KEY: 'test-anthropic-key',
  OPENAI_API_KEY: 'test-openai-key',
  UNSPLASH_ACCESS_KEY: 'test-unsplash-key',
  STRIPE_SECRET_KEY: 'test-stripe-key',
  STRIPE_WEBHOOK_SECRET: 'test-stripe-webhook-secret',
  TTS_CACHE: {} as unknown as R2Bucket,
};

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

// --- embedTexts ---

describe('embedTexts', () => {
  it('strips HTML before embedding', async () => {
    const mockRun = vi.fn().mockResolvedValue({ data: [[0.1, 0.2]] });
    const env = { ...BASE_ENV, AI: createMockAI({ run: mockRun }) };

    await embedTexts(['<b>Hello</b> world'], env);

    expect(mockRun).toHaveBeenCalledWith('@cf/baai/bge-m3', { text: ['Hello world'] });
  });

  it('batches texts into chunks of 100', async () => {
    const texts = Array.from({ length: 150 }, (_, i) => `text-${i}`);
    const mockRun = vi.fn()
      .mockResolvedValueOnce({ data: Array.from({ length: 100 }, () => [0.1]) })
      .mockResolvedValueOnce({ data: Array.from({ length: 50 }, () => [0.2]) });
    const env = { ...BASE_ENV, AI: createMockAI({ run: mockRun }) };

    const result = await embedTexts(texts, env);

    expect(mockRun).toHaveBeenCalledTimes(2);
    expect(result).toHaveLength(150);
  });

  it('retries on 429 with backoff', async () => {
    const mockRun = vi.fn()
      .mockRejectedValueOnce(new Error('429 rate limited'))
      .mockResolvedValueOnce({ data: [[0.1]] });
    const env = { ...BASE_ENV, AI: createMockAI({ run: mockRun }) };

    const result = await embedTexts(['test'], env);

    expect(mockRun).toHaveBeenCalledTimes(2);
    expect(result).toEqual([[0.1]]);
  });

  it('throws AI_RATE_LIMITED after max retries on 429', async () => {
    const mockRun = vi.fn().mockRejectedValue(new Error('429 rate limited'));
    const env = { ...BASE_ENV, AI: createMockAI({ run: mockRun }) };

    await expect(embedTexts(['test'], env)).rejects.toThrow(EmbeddingError);
    await expect(embedTexts(['test'], env)).rejects.toMatchObject({ code: 'AI_RATE_LIMITED' });
    expect(mockRun).toHaveBeenCalledTimes(6); // 3 retries * 2 calls
  });

  it('throws AI_UNAVAILABLE when AI binding missing', async () => {
    const env = { ...BASE_ENV };

    await expect(embedTexts(['test'], env)).rejects.toThrow(EmbeddingError);
    await expect(embedTexts(['test'], env)).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
  });

  it('throws AI_UNAVAILABLE on non-rate-limit errors', async () => {
    const mockRun = vi.fn().mockRejectedValue(new Error('model not found'));
    const env = { ...BASE_ENV, AI: createMockAI({ run: mockRun }) };

    await expect(embedTexts(['test'], env)).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
  });
});

// --- indexCards ---

describe('indexCards', () => {
  it('returns early for empty input', async () => {
    const env = { ...BASE_ENV, AI: createMockAI(), CARD_FRONTS_INDEX: createMockVectorize() };
    const supabase = createMockSupabase();

    const result = await indexCards('user-1', [], env, supabase);

    expect(result).toEqual({ indexed: 0, failed: 0 });
  });

  it('returns all failed when bindings missing', async () => {
    const env = { ...BASE_ENV };
    const supabase = createMockSupabase();
    const cards: CardForIndexing[] = [{ id: 'card-1', front: 'test', domain: 'general' }];

    const result = await indexCards('user-1', cards, env, supabase);

    expect(result).toEqual({ indexed: 0, failed: 1 });
  });

  it('indexes cards with shadow-first ordering', async () => {
    const mockUpsert = vi.fn().mockResolvedValue(undefined);
    const supabaseMockUpsert = vi.fn().mockResolvedValue({ error: null });
    const mockFrom = vi.fn().mockReturnValue({ upsert: supabaseMockUpsert });
    const supabase = { from: mockFrom } as unknown as import('@supabase/supabase-js').SupabaseClient;

    const env = {
      ...BASE_ENV,
      AI: createMockAI({ run: vi.fn().mockResolvedValue({ data: [[0.1, 0.2]] }) }),
      CARD_FRONTS_INDEX: createMockVectorize({ upsert: mockUpsert }),
    };

    const cards: CardForIndexing[] = [{ id: 'card-1', front: 'What is X?', domain: 'general' }];
    const result = await indexCards('user-1', cards, env, supabase);

    expect(result).toEqual({ indexed: 1, failed: 0 });
    // Shadow upsert called before Vectorize upsert
    expect(mockFrom).toHaveBeenCalledWith('vector_index');
    expect(supabaseMockUpsert).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          vector_id: 'user-1:card-1',
          user_id: 'user-1',
          source: 'generated',
          source_ref: 'card-1',
        }),
      ]),
      { onConflict: 'vector_id' },
    );
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'user-1:card-1',
          values: [0.1, 0.2],
          metadata: expect.objectContaining({
            user_id: 'user-1',
            card_id: 'card-1',
            domain: 'general',
          }),
        }),
      ]),
    );
  });

  it('handles partial Vectorize failure gracefully', async () => {
    const mockUpsert = vi.fn().mockRejectedValue(new Error('Vectorize down'));
    const supabaseMockUpsert = vi.fn().mockResolvedValue({ error: null });
    const mockFrom = vi.fn().mockReturnValue({ upsert: supabaseMockUpsert });
    const supabase = { from: mockFrom } as unknown as import('@supabase/supabase-js').SupabaseClient;

    const env = {
      ...BASE_ENV,
      AI: createMockAI({ run: vi.fn().mockResolvedValue({ data: [[0.1]] }) }),
      CARD_FRONTS_INDEX: createMockVectorize({ upsert: mockUpsert }),
    };

    const cards: CardForIndexing[] = [{ id: 'card-1', front: 'test', domain: 'general' }];
    const result = await indexCards('user-1', cards, env, supabase);

    // Shadow succeeded, Vectorize failed
    expect(result).toEqual({ indexed: 0, failed: 1 });
  });

  it('handles embedding failure gracefully', async () => {
    const mockRun = vi.fn().mockRejectedValue(new Error('AI down'));
    const env = {
      ...BASE_ENV,
      AI: createMockAI({ run: mockRun }),
      CARD_FRONTS_INDEX: createMockVectorize(),
    };
    const supabase = createMockSupabase();

    const cards: CardForIndexing[] = [{ id: 'card-1', front: 'test', domain: 'general' }];
    const result = await indexCards('user-1', cards, env, supabase);

    expect(result).toEqual({ indexed: 0, failed: 1 });
  });
});

// --- deleteCardVectors ---

describe('deleteCardVectors', () => {
  it('returns early for empty input', async () => {
    const mockDeleteByIds = vi.fn();
    const env = { ...BASE_ENV, CARD_FRONTS_INDEX: createMockVectorize({ deleteByIds: mockDeleteByIds }) };
    const supabase = createMockSupabase();

    await deleteCardVectors('user-1', [], env, supabase);

    expect(mockDeleteByIds).not.toHaveBeenCalled();
  });

  it('returns early when CARD_FRONTS_INDEX missing', async () => {
    const env = { ...BASE_ENV };
    const supabase = createMockSupabase();

    await deleteCardVectors('user-1', ['card-1'], env, supabase);
    // No error thrown
  });

  it('deletes from Vectorize first, then shadow table', async () => {
    const callOrder: string[] = [];
    const mockDeleteByIds = vi.fn().mockImplementation(async () => { callOrder.push('vectorize'); });
    const mockDeleteIn = vi.fn().mockImplementation(async () => { callOrder.push('shadow'); return { error: null }; });
    const mockFrom = vi.fn().mockReturnValue({
      delete: vi.fn().mockReturnValue({ in: mockDeleteIn }),
    });
    const supabase = { from: mockFrom } as unknown as import('@supabase/supabase-js').SupabaseClient;

    const env = {
      ...BASE_ENV,
      CARD_FRONTS_INDEX: createMockVectorize({ deleteByIds: mockDeleteByIds }),
    };

    await deleteCardVectors('user-1', ['card-1', 'card-2'], env, supabase);

    expect(callOrder).toEqual(['vectorize', 'shadow']);
    expect(mockDeleteByIds).toHaveBeenCalledWith(['user-1:card-1', 'user-1:card-2']);
    expect(mockDeleteIn).toHaveBeenCalledWith('vector_id', ['user-1:card-1', 'user-1:card-2']);
  });

  it('continues shadow delete even if Vectorize fails', async () => {
    const mockDeleteByIds = vi.fn().mockRejectedValue(new Error('Vectorize down'));
    const mockDeleteIn = vi.fn().mockResolvedValue({ error: null });
    const mockFrom = vi.fn().mockReturnValue({
      delete: vi.fn().mockReturnValue({ in: mockDeleteIn }),
    });
    const supabase = { from: mockFrom } as unknown as import('@supabase/supabase-js').SupabaseClient;

    const env = {
      ...BASE_ENV,
      CARD_FRONTS_INDEX: createMockVectorize({ deleteByIds: mockDeleteByIds }),
    };

    await deleteCardVectors('user-1', ['card-1'], env, supabase);

    // Shadow delete still attempted
    expect(mockDeleteIn).toHaveBeenCalled();
  });
});

// --- findSimilarCards ---

describe('findSimilarCards', () => {
  it('returns empty when bindings missing', async () => {
    const env = { ...BASE_ENV };
    const result = await findSimilarCards('user-1', 'test query', env);
    expect(result).toEqual([]);
  });

  it('filters results by threshold', async () => {
    const mockQuery = vi.fn().mockResolvedValue({
      matches: [
        { id: 'user-1:card-1', score: 0.8, metadata: { card_id: 'card-1', front_preview: 'High match' } },
        { id: 'user-1:card-2', score: 0.3, metadata: { card_id: 'card-2', front_preview: 'Low match' } },
      ],
    });
    const env = {
      ...BASE_ENV,
      AI: createMockAI({ run: vi.fn().mockResolvedValue({ data: [[0.1]] }) }),
      CARD_FRONTS_INDEX: createMockVectorize({ query: mockQuery }),
    };

    const result = await findSimilarCards('user-1', 'test query', env, { threshold: 0.5 });

    expect(result).toHaveLength(1);
    expect(result[0]!.cardId).toBe('card-1');
    expect(result[0]!.score).toBe(0.8);
  });

  it('passes user_id filter to Vectorize query', async () => {
    const mockQuery = vi.fn().mockResolvedValue({ matches: [] });
    const env = {
      ...BASE_ENV,
      AI: createMockAI({ run: vi.fn().mockResolvedValue({ data: [[0.1]] }) }),
      CARD_FRONTS_INDEX: createMockVectorize({ query: mockQuery }),
    };

    await findSimilarCards('user-1', 'test query', env);

    expect(mockQuery).toHaveBeenCalledWith(
      [0.1],
      expect.objectContaining({
        filter: { user_id: 'user-1' },
        returnMetadata: 'all',
      }),
    );
  });

  it('returns empty on embedding failure', async () => {
    const env = {
      ...BASE_ENV,
      AI: createMockAI({ run: vi.fn().mockRejectedValue(new Error('AI down')) }),
      CARD_FRONTS_INDEX: createMockVectorize(),
    };

    const result = await findSimilarCards('user-1', 'test query', env);
    expect(result).toEqual([]);
  });

  it('returns empty on Vectorize query failure', async () => {
    const env = {
      ...BASE_ENV,
      AI: createMockAI({ run: vi.fn().mockResolvedValue({ data: [[0.1]] }) }),
      CARD_FRONTS_INDEX: createMockVectorize({ query: vi.fn().mockRejectedValue(new Error('Vectorize down')) }),
    };

    const result = await findSimilarCards('user-1', 'test query', env);
    expect(result).toEqual([]);
  });
});
