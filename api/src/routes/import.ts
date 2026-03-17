import { Hono } from 'hono';
import type { Env, Variables } from '../types';
import { createSupabaseAdminClient } from '../lib/supabase';
import { ImportRequestSchema } from '../lib/validation/cards';
import { indexCards } from '../services/embeddings';

export const importRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>();

/**
 * POST /cards/import — bulk-import user-owned cards (e.g. from .apkg).
 * No billing check — imported cards don't consume generation tokens.
 */
importRoutes.post('/import', async (c) => {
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

  const parsed = ImportRequestSchema.safeParse(body);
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

  const { cards, domain, source_deck, product_source } = parsed.data;
  const generationRequestId = `import:${requestId}`;

  // Build insert rows with safe defaults for AI-only fields
  const rows = cards.map((card) => ({
    user_id: userId,
    generation_request_id: generationRequestId,
    front: card.front,
    back: card.back,
    card_type: card.card_type,
    tags: card.tags,
    notes: '',
    source_quote: '',
    domain,
    metadata: {},
    confidence_scores: { atomicity: 1, self_contained: 1 },
  }));

  const supabase = createSupabaseAdminClient(c.env);

  const { data, error } = await supabase
    .from('cards')
    .insert(rows)
    .select('id, front, domain');

  if (error) {
    console.error(
      JSON.stringify({
        event: 'import_persistence_failed',
        user_id: userId,
        generation_request_id: generationRequestId,
        card_count: cards.length,
        error: error.message,
      }),
    );
    return c.json(
      { request_id: requestId, error: 'Failed to import cards', code: 'INTERNAL_ERROR' },
      500,
    );
  }

  const imported = data?.length ?? 0;
  const failed = cards.length - imported;

  // Index into Vectorize in background (fire-and-forget)
  if (data && data.length > 0) {
    c.executionCtx.waitUntil(
      (async (): Promise<void> => {
        try {
          await indexCards(userId, data, c.env, supabase, 'imported');
        } catch {
          // Never let indexing fail the import response
        }
      })(),
    );
  }

  // Record usage (import action, no billing impact)
  c.executionCtx.waitUntil(
    (async (): Promise<void> => {
      try {
        await supabase.from('usage_records').insert({
          user_id: userId,
          action: 'import',
          product_source,
          cards_count: imported,
          request_id: requestId,
        });
      } catch {
        // Non-blocking
      }
    })(),
  );

  return c.json({
    request_id: requestId,
    imported,
    failed,
    ...(source_deck ? { source_deck } : {}),
  });
});
