import { Hono } from 'hono';
import type { Env, Variables } from '../types';
import { createSupabaseClient } from '../lib/supabase';

export const healthRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>();

/**
 * GET /health
 *
 * Basic health check endpoint. Returns 200 if the worker is running.
 * No authentication required.
 */
healthRoutes.get('/', (c) => {
  return c.json({
    request_id: c.get('requestId'),
    status: 'healthy',
    timestamp: new Date().toISOString(),
  });
});

/**
 * GET /health/ready
 *
 * Readiness check that verifies external dependencies.
 * Used by load balancers to determine if the worker can accept traffic.
 */
healthRoutes.get('/ready', async (c) => {
  const checks: Record<string, 'ok' | 'error'> = {};
  let allHealthy = true;

  // Check Supabase connectivity with a lightweight query
  try {
    const supabase = createSupabaseClient(c.env);
    const { error } = await supabase.from('users').select('id').limit(0);
    if (error) {
      throw error;
    }
    checks['supabase'] = 'ok';
  } catch {
    checks['supabase'] = 'error';
    allHealthy = false;
  }

  const status = allHealthy ? 200 : 503;

  return c.json(
    {
      request_id: c.get('requestId'),
      status: allHealthy ? 'ready' : 'degraded',
      checks,
      timestamp: new Date().toISOString(),
    },
    status
  );
});
