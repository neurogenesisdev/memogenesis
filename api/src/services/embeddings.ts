import type { SupabaseClient } from '@supabase/supabase-js';
import type { Env } from '../types';

// --- Error class ---

export class EmbeddingError extends Error {
  constructor(
    message: string,
    public readonly code: 'AI_UNAVAILABLE' | 'AI_RATE_LIMITED' | 'VECTORIZE_ERROR',
  ) {
    super(message);
    this.name = 'EmbeddingError';
  }
}

// --- Types ---

export interface CardForIndexing {
  id: string;
  front: string;
  domain: string;
}

export interface IndexResult {
  indexed: number;
  failed: number;
}

export interface SimilarCard {
  vectorId: string;
  cardId: string;
  score: number;
  frontPreview: string;
}

// --- Helpers ---

function stripHtml(text: string): string {
  return text.replace(/<[^>]*>/g, '');
}

const EMBED_BATCH_SIZE = 100;
const VECTORIZE_UPSERT_BATCH_SIZE = 1000;
const SHADOW_UPSERT_BATCH_SIZE = 500;
const MAX_RETRIES = 3;
const INITIAL_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30_000;

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --- Core functions ---

/**
 * Embed texts using Workers AI (bge-m3, 1024 dimensions).
 * Strips HTML, batches into chunks of 100.
 * Retries on 429 with exponential backoff.
 */
export async function embedTexts(texts: string[], env: Env): Promise<number[][]> {
  if (!env.AI) {
    throw new EmbeddingError('Workers AI binding not available', 'AI_UNAVAILABLE');
  }

  const cleaned = texts.map((t) => stripHtml(t));
  const allEmbeddings: number[][] = [];

  for (let i = 0; i < cleaned.length; i += EMBED_BATCH_SIZE) {
    const batch = cleaned.slice(i, i + EMBED_BATCH_SIZE);
    let lastError: unknown;

    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      try {
        const result = await env.AI.run('@cf/baai/bge-m3', { text: batch });
        const data = result as { data: number[][] };
        allEmbeddings.push(...data.data);
        lastError = undefined;
        break;
      } catch (err: unknown) {
        lastError = err;
        const isRateLimit =
          err instanceof Error && (err.message.includes('429') || err.message.includes('rate'));
        if (isRateLimit && attempt < MAX_RETRIES - 1) {
          const backoff = Math.min(INITIAL_BACKOFF_MS * Math.pow(2, attempt), MAX_BACKOFF_MS);
          await sleep(backoff);
          continue;
        }
        break;
      }
    }

    if (lastError) {
      const isRateLimit =
        lastError instanceof Error &&
        (lastError.message.includes('429') || lastError.message.includes('rate'));
      throw new EmbeddingError(
        lastError instanceof Error ? lastError.message : 'Embedding failed',
        isRateLimit ? 'AI_RATE_LIMITED' : 'AI_UNAVAILABLE',
      );
    }
  }

  return allEmbeddings;
}

/**
 * Index cards into Vectorize with shadow table tracking.
 * Shadow-first write order: upsert shadow rows → upsert Vectorize.
 * Never throws — logs errors, returns IndexResult.
 */
export async function indexCards(
  userId: string,
  cards: CardForIndexing[],
  env: Env,
  supabase: SupabaseClient,
  source: 'generated' | 'imported' | 'anki' = 'generated',
): Promise<IndexResult> {
  if (cards.length === 0) {
    return { indexed: 0, failed: 0 };
  }

  if (!env.AI || !env.CARD_FRONTS_INDEX) {
    return { indexed: 0, failed: cards.length };
  }

  // 1. Generate embeddings
  let embeddings: number[][];
  try {
    embeddings = await embedTexts(
      cards.map((c) => c.front),
      env,
    );
  } catch (err) {
    console.error(
      JSON.stringify({
        event: 'embedding_generation_failed',
        user_id: userId,
        card_count: cards.length,
        error: err instanceof Error ? err.message : 'Unknown error',
      }),
    );
    return { indexed: 0, failed: cards.length };
  }

  // 2. Build vector IDs and shadow rows
  const vectorIds = cards.map((card) => `${userId}:${card.id}`);

  // 3. Shadow-first: upsert shadow rows in batches
  for (let i = 0; i < cards.length; i += SHADOW_UPSERT_BATCH_SIZE) {
    const batchCards = cards.slice(i, i + SHADOW_UPSERT_BATCH_SIZE);
    const batchIds = vectorIds.slice(i, i + SHADOW_UPSERT_BATCH_SIZE);

    const shadowRows = batchCards.map((card, j) => ({
      vector_id: batchIds[j],
      user_id: userId,
      source,
      source_ref: card.id,
      created_at: new Date().toISOString(),
    }));

    try {
      const { error } = await supabase
        .from('vector_index')
        .upsert(shadowRows, { onConflict: 'vector_id' });
      if (error) {
        console.error(
          JSON.stringify({
            event: 'shadow_upsert_failed',
            user_id: userId,
            batch_start: i,
            error: error.message,
          }),
        );
      }
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'shadow_upsert_error',
          user_id: userId,
          batch_start: i,
          error: err instanceof Error ? err.message : 'Unknown error',
        }),
      );
    }
  }

  // 4. Upsert Vectorize in batches
  let indexed = 0;
  let failed = 0;

  for (let i = 0; i < cards.length; i += VECTORIZE_UPSERT_BATCH_SIZE) {
    const batchCards = cards.slice(i, i + VECTORIZE_UPSERT_BATCH_SIZE);
    const batchEmbeddings = embeddings.slice(i, i + VECTORIZE_UPSERT_BATCH_SIZE);
    const batchIds = vectorIds.slice(i, i + VECTORIZE_UPSERT_BATCH_SIZE);

    const vectors: VectorizeVector[] = batchCards.map((card, j) => ({
      id: batchIds[j]!,
      values: batchEmbeddings[j]!,
      metadata: {
        user_id: userId,
        card_id: card.id,
        domain: card.domain,
        front_preview: card.front.slice(0, 200),
        created_at: new Date().toISOString(),
      },
    }));

    try {
      await env.CARD_FRONTS_INDEX.upsert(vectors);
      indexed += batchCards.length;
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'vectorize_upsert_failed',
          user_id: userId,
          batch_start: i,
          batch_size: batchCards.length,
          error: err instanceof Error ? err.message : 'Unknown error',
        }),
      );
      failed += batchCards.length;
    }
  }

  console.warn(
    JSON.stringify({
      event: 'cards_indexed',
      user_id: userId,
      indexed,
      failed,
      total: cards.length,
    }),
  );

  return { indexed, failed };
}

/**
 * Delete card vectors from Vectorize and shadow table.
 * Vectorize-first write order: delete from Vectorize → delete from shadow.
 * Never throws — logs errors.
 */
export async function deleteCardVectors(
  userId: string,
  cardIds: string[],
  env: Env,
  supabase: SupabaseClient,
): Promise<void> {
  if (cardIds.length === 0) return;
  if (!env.CARD_FRONTS_INDEX) return;

  const vectorIds = cardIds.map((cardId) => `${userId}:${cardId}`);

  // 1. Vectorize-first: delete from Vectorize in batches
  for (let i = 0; i < vectorIds.length; i += VECTORIZE_UPSERT_BATCH_SIZE) {
    const batch = vectorIds.slice(i, i + VECTORIZE_UPSERT_BATCH_SIZE);
    try {
      await env.CARD_FRONTS_INDEX.deleteByIds(batch);
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'vectorize_delete_failed',
          user_id: userId,
          batch_start: i,
          error: err instanceof Error ? err.message : 'Unknown error',
        }),
      );
    }
  }

  // 2. Delete from shadow table
  try {
    const { error } = await supabase.from('vector_index').delete().in('vector_id', vectorIds);
    if (error) {
      console.error(
        JSON.stringify({
          event: 'shadow_delete_failed',
          user_id: userId,
          count: vectorIds.length,
          error: error.message,
        }),
      );
    }
  } catch (err) {
    console.error(
      JSON.stringify({
        event: 'shadow_delete_error',
        user_id: userId,
        error: err instanceof Error ? err.message : 'Unknown error',
      }),
    );
  }
}

/**
 * Find similar cards using Vectorize.
 * Embeds query text → queries Vectorize with user_id filter.
 * Returns matches above threshold, sorted by score desc.
 */
export async function findSimilarCards(
  userId: string,
  queryText: string,
  env: Env,
  opts?: { threshold?: number; topK?: number },
): Promise<SimilarCard[]> {
  if (!env.AI || !env.CARD_FRONTS_INDEX) {
    return [];
  }

  const threshold = opts?.threshold ?? 0.5;
  const topK = opts?.topK ?? 20;

  // 1. Embed query text
  let queryEmbedding: number[];
  try {
    const embeddings = await embedTexts([queryText], env);
    queryEmbedding = embeddings[0]!;
  } catch {
    return [];
  }

  // 2. Query Vectorize
  try {
    const results = await env.CARD_FRONTS_INDEX.query(queryEmbedding, {
      topK,
      filter: { user_id: userId },
      returnMetadata: 'all',
    });

    return results.matches
      .filter((m) => m.score >= threshold)
      .map((m) => ({
        vectorId: m.id,
        cardId: (m.metadata?.['card_id'] as string) ?? '',
        score: m.score,
        frontPreview: (m.metadata?.['front_preview'] as string) ?? '',
      }));
  } catch (err) {
    console.error(
      JSON.stringify({
        event: 'vectorize_query_failed',
        user_id: userId,
        error: err instanceof Error ? err.message : 'Unknown error',
      }),
    );
    return [];
  }
}
