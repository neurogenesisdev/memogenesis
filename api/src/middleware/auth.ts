import type { MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { Env, Variables } from '../types';
import { createSupabaseAdminClient, validateSupabaseToken } from '../lib/supabase';

/**
 * JWT validation middleware.
 *
 * Extracts Bearer token from Authorization header, validates it via
 * Supabase admin client, and sets userId/userEmail on context.
 *
 * Throws 401 HTTPException for missing, malformed, or invalid tokens.
 */
export function auth(): MiddlewareHandler<{
  Bindings: Env;
  Variables: Variables;
}> {
  return async (c, next) => {
    const authHeader = c.req.header('Authorization');

    if (!authHeader) {
      throw new HTTPException(401, {
        message: 'Authorization header is required',
      });
    }

    const match = authHeader.match(/^Bearer\s+(.+)$/);
    if (!match) {
      throw new HTTPException(401, {
        message: 'Invalid authorization format. Use: Bearer <token>',
      });
    }

    const token = match[1]!;
    const adminClient = createSupabaseAdminClient(c.env);

    let user: { id: string; email: string } | null;
    try {
      user = await validateSupabaseToken(adminClient, token);
    } catch {
      // Network/service error (not an auth error) — return 503
      throw new HTTPException(503, {
        message: 'Authentication service temporarily unavailable',
      });
    }

    if (!user) {
      throw new HTTPException(401, {
        message: 'Invalid or expired token',
      });
    }

    c.set('userId', user.id);
    c.set('userEmail', user.email);

    await next();
  };
}
