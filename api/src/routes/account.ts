import { Hono } from 'hono';
import type { Env, Variables } from '../types';
import { createSupabaseAdminClient } from '../lib/supabase';
import { createStripeClient } from '../services/stripe';
import { DeleteAccountSchema, UpdateLanguageSchema } from '../lib/validation/account';

export const accountRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>();

// ---------------------------------------------------------------------------
// DELETE /account — GDPR account deletion
// ---------------------------------------------------------------------------

accountRoutes.delete('/', async (c) => {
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

  const parsed = DeleteAccountSchema.safeParse(body);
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

  // 1. Read Stripe IDs before cascade wipes them
  const { data: userData } = await supabase
    .from('users')
    .select('stripe_customer_id, stripe_subscription_id')
    .eq('id', userId)
    .single();

  // 2. Best-effort Stripe cleanup
  if (userData?.stripe_subscription_id || userData?.stripe_customer_id) {
    const stripe = createStripeClient(c.env);

    // Cancel active subscription
    if (userData.stripe_subscription_id) {
      try {
        await stripe.subscriptions.cancel(userData.stripe_subscription_id);
      } catch (error) {
        console.error('[account] Stripe subscription cancel failed (best-effort)', {
          requestId,
          userId,
          subscriptionId: userData.stripe_subscription_id,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    // Delete Stripe customer
    if (userData.stripe_customer_id) {
      try {
        await stripe.customers.del(userData.stripe_customer_id);
      } catch (error) {
        console.error('[account] Stripe customer delete failed (best-effort)', {
          requestId,
          userId,
          customerId: userData.stripe_customer_id,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }
  }

  // 3. Best-effort vector cleanup (Vectorize has no FK cascade)
  if (c.env.CARD_FRONTS_INDEX) {
    try {
      const { data: vectorRows } = await supabase
        .from('vector_index')
        .select('vector_id')
        .eq('user_id', userId);
      if (vectorRows && vectorRows.length > 0) {
        const vectorIds = vectorRows.map((r: { vector_id: string }) => r.vector_id);
        for (let i = 0; i < vectorIds.length; i += 1000) {
          const batch = vectorIds.slice(i, i + 1000);
          try {
            await c.env.CARD_FRONTS_INDEX.deleteByIds(batch);
          } catch (err) {
            console.error('[account] Vectorize batch delete failed (best-effort)', {
              requestId,
              userId,
              batchStart: i,
              error: err instanceof Error ? err.message : 'Unknown error',
            });
          }
        }
      }
    } catch (err) {
      console.error('[account] Vector cleanup failed (best-effort)', {
        requestId,
        userId,
        error: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  }

  // 4. Delete auth user — cascades public.users, usage_records, generation_requests, cards, vector_index
  const { error: deleteError } = await supabase.auth.admin.deleteUser(userId);

  if (deleteError) {
    console.error('[account] User deletion failed', {
      requestId,
      userId,
      error: deleteError.message,
    });
    return c.json(
      { request_id: requestId, error: 'Account deletion failed', code: 'INTERNAL_ERROR' },
      500,
    );
  }

  return c.json({ request_id: requestId, deleted: true });
});

// ---------------------------------------------------------------------------
// PATCH /account/language — update user language preference
// ---------------------------------------------------------------------------

accountRoutes.patch('/language', async (c) => {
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

  const parsed = UpdateLanguageSchema.safeParse(body);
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

  const storedLanguage = parsed.data.user_language ?? 'en';

  const supabase = createSupabaseAdminClient(c.env);
  const { error: updateError } = await supabase
    .from('users')
    .update({ user_language: storedLanguage })
    .eq('id', userId);

  if (updateError) {
    console.error('[account] Language update failed', {
      requestId,
      userId,
      error: updateError.message,
    });
    return c.json(
      { request_id: requestId, error: 'Failed to update language', code: 'INTERNAL_ERROR' },
      500,
    );
  }

  return c.json({ request_id: requestId, user_language: storedLanguage });
});

// ---------------------------------------------------------------------------
// GET /account/export — GDPR data export
// ---------------------------------------------------------------------------

accountRoutes.get('/export', async (c) => {
  const requestId = c.get('requestId');
  const userId = c.get('userId');

  if (!userId) {
    return c.json(
      { request_id: requestId, error: 'Authentication required', code: 'UNAUTHORIZED' },
      401,
    );
  }

  const supabase = createSupabaseAdminClient(c.env);

  // Fetch auth user info
  const { data: authData, error: authError } = await supabase.auth.admin.getUserById(userId);

  if (authError || !authData?.user) {
    console.error('[account] Auth user lookup failed', { requestId, userId, error: authError?.message });
    return c.json(
      { request_id: requestId, error: 'Failed to export account data', code: 'INTERNAL_ERROR' },
      500,
    );
  }

  // Fetch all tables in parallel
  const [usersResult, cardsResult, usageResult, generationResult, vectorResult] = await Promise.all([
    supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .single(),
    supabase
      .from('cards')
      .select('*')
      .eq('user_id', userId),
    supabase
      .from('usage_records')
      .select('*')
      .eq('user_id', userId),
    supabase
      .from('generation_requests')
      .select('*')
      .eq('user_id', userId),
    supabase
      .from('vector_index')
      .select('*')
      .eq('user_id', userId),
  ]);

  if (usersResult.error || cardsResult.error || usageResult.error || generationResult.error) {
    console.error('[account] Data export query failed', {
      requestId,
      userId,
      errors: {
        users: usersResult.error?.message,
        cards: cardsResult.error?.message,
        usage: usageResult.error?.message,
        generation: generationResult.error?.message,
      },
    });
    return c.json(
      { request_id: requestId, error: 'Failed to export account data', code: 'INTERNAL_ERROR' },
      500,
    );
  }

  return c.json({
    request_id: requestId,
    account: {
      email: authData.user.email,
      created_at: authData.user.created_at,
      ...usersResult.data,
    },
    cards: cardsResult.data ?? [],
    usage_records: usageResult.data ?? [],
    generation_requests: generationResult.data ?? [],
    vector_index: vectorResult.data ?? [],
  });
});
