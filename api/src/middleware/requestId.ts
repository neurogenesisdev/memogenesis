import type { MiddlewareHandler } from 'hono';
import type { Env, Variables } from '../types';

/**
 * Generates a UUID v4 request ID and attaches it to the context.
 * Also sets the X-Request-ID response header.
 */
export function requestId(): MiddlewareHandler<{
  Bindings: Env;
  Variables: Variables;
}> {
  return async (c, next) => {
    // Use existing request ID from header if present (for tracing)
    const existingId = c.req.header('X-Request-ID');
    const id = existingId ?? crypto.randomUUID();

    c.set('requestId', id);
    c.header('X-Request-ID', id);

    await next();
  };
}
