import { Hono } from 'hono';
import type { Env, Variables } from '../types';
import { createSupabaseAdminClient } from '../lib/supabase';
import { DeckIndexRequestSchema } from '../lib/validation/cards';
import { indexCards, deleteCardVectors } from '../services/embeddings';
import { recordUsage } from '../services/usage';

export const deckIndexRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>();

/**
 * POST /cards/deck-index — index Anki deck cards into Vectorize or clean up stale vectors.
 * No billing check — indexing enables dedup, not generation tokens.
 */
deckIndexRoutes.post('/deck-index', async (c) => {
  const requestId = c.get('requestId');
  const userId = c.get('userId');

  if (!userId) {
    return c.json(
      { request_id: requestId, error: 'Authentication required', code: 'UNAUTHORIZED' },
      401,
    );
  }

  // Parse body
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(
      { request_id: requestId, error: 'Invalid JSON body', code: 'VALIDATION_ERROR' },
      400,
    );
  }

  const parsed = DeckIndexRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        request_id: requestId,
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: { issues: parsed.error.issues },
      },
      400,
    );
  }

  const supabase = createSupabaseAdminClient(c.env);

  if (parsed.data.action === 'index') {
    const { deck_id, cards, domain, product_source } = parsed.data;

    // Map cards: set id to "ext:anki:{deckId}:{noteId}" so indexCards() builds
    // vector IDs as "{userId}:ext:anki:{deckId}:{noteId}"
    const mappedCards = cards.map((card) => ({
      id: `ext:anki:${deck_id}:${card.note_id}`,
      front: card.front,
      domain,
    }));

    // Await directly (not waitUntil) so client can track per-batch success
    const result = await indexCards(userId, mappedCards, c.env, supabase, 'anki');

    // Record usage in background
    c.executionCtx.waitUntil(
      (async (): Promise<void> => {
        try {
          await recordUsage(userId, 'deck_index', product_source, result.indexed, 0, supabase);
        } catch {
          // Non-blocking
        }
      })(),
    );

    return c.json({
      request_id: requestId,
      indexed: result.indexed,
      failed: result.failed,
    });
  }

  // --- Cleanup action ---
  const { deck_id, all_note_ids } = parsed.data;
  const deckPrefix = `ext:anki:${deck_id}:`;

  // Query shadow table for THIS deck only
  const { data: shadowRows, error: shadowError } = await supabase
    .from('vector_index')
    .select('source_ref')
    .eq('user_id', userId)
    .eq('source', 'anki')
    .like('source_ref', `ext:anki:${deck_id}:%`);

  if (shadowError) {
    console.error(
      JSON.stringify({
        event: 'deck_index_cleanup_shadow_query_failed',
        user_id: userId,
        deck_id,
        error: shadowError.message,
      }),
    );
    return c.json(
      { request_id: requestId, error: 'Failed to query indexed cards', code: 'INTERNAL_ERROR' },
      500,
    );
  }

  const shadowRefs = (shadowRows ?? []).map((r) => r.source_ref as string);

  let staleRefs: string[];
  if (all_note_ids.length === 0) {
    // Empty array = delete all vectors for this deck (deck was emptied)
    staleRefs = shadowRefs;
  } else {
    const currentRefs = new Set(all_note_ids.map((id: string) => `${deckPrefix}${id}`));
    staleRefs = shadowRefs.filter((ref) => !currentRefs.has(ref));
  }

  if (staleRefs.length > 0) {
    // staleRefs are already full card IDs ("ext:anki:deckId:noteId") — pass directly
    await deleteCardVectors(userId, staleRefs, c.env, supabase);
  }

  return c.json({
    request_id: requestId,
    stale_deleted: staleRefs.length,
  });
});
