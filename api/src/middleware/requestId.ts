import type { MiddlewareHandler } from 'hono';
import type { Env, Variables } from '../types';

const REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]+$/;
const REQUEST_ID_MAX_LENGTH = 128;

/**
 * Validates a client-supplied request ID.
 * Must be 1-128 chars matching [a-zA-Z0-9._-].
 */
export function isValidRequestId(id: string): boolean {
  return (
    id.length >= 1 &&
    id.length <= REQUEST_ID_MAX_LENGTH &&
    REQUEST_ID_PATTERN.test(id)
  );
}

/**
 * Generates or validates a request ID and attaches it to the context.
 * Client-supplied IDs are validated; non-conforming values are silently replaced.
 * Also sets the X-Request-ID response header.
 */
export function requestId(): MiddlewareHandler<{
  Bindings: Env;
  Variables: Variables;
}> {
  return async (c, next) => {
    const clientId = c.req.header('X-Request-ID');
    const id =
      clientId && isValidRequestId(clientId)
        ? clientId
        : crypto.randomUUID();

    c.set('requestId', id);
    c.header('X-Request-ID', id);

    await next();
  };
}
