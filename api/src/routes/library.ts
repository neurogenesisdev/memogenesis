import { Hono } from 'hono';
import type { Env, Variables } from '../types';
import { createSupabaseAdminClient } from '../lib/supabase';
import { LibraryQuerySchema, DeleteCardParamsSchema, BulkDeleteRequestSchema } from '../lib/validation/cards';

export const libraryRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>();

/**
 * GET /cards — paginated card library
 */
libraryRoutes.get('/', async (c) => {
  const requestId = c.get('requestId');
  const userId = c.get('userId');

  if (!userId) {
    return c.json(
      { request_id: requestId, error: 'Authentication required', code: 'UNAUTHORIZED' },
      401,
    );
  }

  const parsed = LibraryQuerySchema.safeParse({
    page: c.req.query('page'),
    limit: c.req.query('limit'),
    domain: c.req.query('domain'),
    search: c.req.query('search'),
    sort: c.req.query('sort'),
    order: c.req.query('order'),
  });

  if (!parsed.success) {
    return c.json(
      {
        request_id: requestId,
        error: 'Invalid query parameters',
        code: 'VALIDATION_ERROR',
        details: { issues: parsed.error.issues },
      },
      400,
    );
  }

  const { page, limit, domain, search, sort, order } = parsed.data;
  const offset = (page - 1) * limit;

  const supabase = createSupabaseAdminClient(c.env);

  // Build query
  let query = supabase
    .from('cards')
    .select('*', { count: 'exact' })
    .eq('user_id', userId)
    .eq('is_deleted', false);

  if (domain) {
    query = query.eq('domain', domain);
  }

  if (search) {
    query = query.or(`front.ilike.%${search}%,back.ilike.%${search}%`);
  }

  query = query.order(sort, { ascending: order === 'asc' }).range(offset, offset + limit - 1);

  const { data, count, error } = await query;

  if (error) {
    console.error('[library] Query failed', { userId, error: error.message });
    return c.json(
      { request_id: requestId, error: 'Failed to fetch cards', code: 'INTERNAL_ERROR' },
      500,
    );
  }

  return c.json({
    request_id: requestId,
    cards: data ?? [],
    pagination: {
      page,
      limit,
      total: count ?? 0,
      total_pages: Math.ceil((count ?? 0) / limit),
    },
  });
});

/**
 * DELETE /cards/:id — soft delete single card
 */
libraryRoutes.delete('/:id', async (c) => {
  const requestId = c.get('requestId');
  const userId = c.get('userId');

  if (!userId) {
    return c.json(
      { request_id: requestId, error: 'Authentication required', code: 'UNAUTHORIZED' },
      401,
    );
  }

  const parsed = DeleteCardParamsSchema.safeParse({ id: c.req.param('id') });
  if (!parsed.success) {
    return c.json(
      { request_id: requestId, error: 'Invalid card ID', code: 'VALIDATION_ERROR' },
      400,
    );
  }

  const supabase = createSupabaseAdminClient(c.env);

  const { error, count } = await supabase
    .from('cards')
    .update({ is_deleted: true }, { count: 'exact' })
    .eq('id', parsed.data.id)
    .eq('user_id', userId)
    .eq('is_deleted', false);

  if (error) {
    console.error('[library] Delete failed', { userId, cardId: parsed.data.id, error: error.message });
    return c.json(
      { request_id: requestId, error: 'Failed to delete card', code: 'INTERNAL_ERROR' },
      500,
    );
  }

  if (count === 0) {
    return c.json(
      { request_id: requestId, error: 'Card not found', code: 'NOT_FOUND' },
      404,
    );
  }

  return c.json({ request_id: requestId, deleted: true });
});

/**
 * DELETE /cards — bulk soft delete (max 100)
 */
libraryRoutes.delete('/', async (c) => {
  const requestId = c.get('requestId');
  const userId = c.get('userId');

  if (!userId) {
    return c.json(
      { request_id: requestId, error: 'Authentication required', code: 'UNAUTHORIZED' },
      401,
    );
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(
      { request_id: requestId, error: 'Invalid JSON body', code: 'VALIDATION_ERROR' },
      400,
    );
  }

  const parsed = BulkDeleteRequestSchema.safeParse(body);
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

  const { error } = await supabase
    .from('cards')
    .update({ is_deleted: true })
    .in('id', parsed.data.ids)
    .eq('user_id', userId)
    .eq('is_deleted', false);

  if (error) {
    console.error('[library] Bulk delete failed', { userId, count: parsed.data.ids.length, error: error.message });
    return c.json(
      { request_id: requestId, error: 'Failed to delete cards', code: 'INTERNAL_ERROR' },
      500,
    );
  }

  return c.json({ request_id: requestId, deleted: true, count: parsed.data.ids.length });
});
