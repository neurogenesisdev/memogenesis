import type { ErrorHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { Env, Variables, ErrorCode } from '../types';

/**
 * Global error handler that ensures consistent error response format.
 * 
 * CRITICAL: Never expose internal error details to clients.
 * Log full error server-side, return sanitized message to client.
 */
export function errorHandler(): ErrorHandler<{
  Bindings: Env;
  Variables: Variables;
}> {
  return (err, c) => {
    const requestId = c.get('requestId') ?? 'unknown';

    // Log full error for debugging (server-side only)
    console.error(`[${requestId}] Error:`, {
      message: err.message,
      stack: err.stack,
      name: err.name,
    });

    // Handle Hono HTTPException (intentional errors)
    if (err instanceof HTTPException) {
      const status = err.status;
      const code = httpStatusToErrorCode(status);

      return c.json(
        {
          request_id: requestId,
          error: err.message,
          code,
        },
        status
      );
    }

    // Handle Zod validation errors
    if (err.name === 'ZodError') {
      return c.json(
        {
          request_id: requestId,
          error: 'Validation failed',
          code: 'VALIDATION_ERROR' as ErrorCode,
          details: {
            issues: (err as { issues?: unknown[] }).issues ?? [],
          },
        },
        400
      );
    }

    // Generic server error - never expose details
    return c.json(
      {
        request_id: requestId,
        error: 'An unexpected error occurred',
        code: 'INTERNAL_ERROR' as ErrorCode,
      },
      500
    );
  };
}

function httpStatusToErrorCode(status: number): ErrorCode {
  switch (status) {
    case 400:
      return 'VALIDATION_ERROR';
    case 401:
      return 'UNAUTHORIZED';
    case 402:
      return 'USAGE_EXCEEDED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 413:
      return 'CONTENT_TOO_LARGE';
    case 409:
      return 'CONFLICT';
    case 429:
      return 'RATE_LIMITED';
    default:
      return 'INTERNAL_ERROR';
  }
}
