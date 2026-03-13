import type { MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { Env, Variables } from '../types';

// Size limits from PRD
const MAX_TEXT_SIZE = 100 * 1024; // 100KB for text/JSON
const MAX_PDF_SIZE = 10 * 1024 * 1024; // 10MB for PDF files

export interface ContentSizeConfig {
  overrides?: Record<string, number>;
}

/**
 * Validates Content-Length header before processing request body.
 * Returns 413 if content exceeds limits.
 *
 * CRITICAL: Must check Content-Length BEFORE reading body to prevent
 * resource exhaustion attacks.
 *
 * @param config.overrides - Per-route size limits. Keys are path suffixes
 *   matched via endsWith() (e.g., '/cards/generate' → 15MB for base64 PDF in JSON).
 */
export function contentSize(config?: ContentSizeConfig): MiddlewareHandler<{
  Bindings: Env;
  Variables: Variables;
}> {
  const overrides = config?.overrides ?? {};

  return async (c, next) => {
    const method = c.req.method;

    // Only validate methods with request bodies
    if (!['POST', 'PUT', 'PATCH'].includes(method)) {
      await next();
      return;
    }

    const contentLength = c.req.header('Content-Length');
    const contentType = c.req.header('Content-Type') ?? '';

    // No Content-Length header — let Cloudflare edge enforce body limits
    if (!contentLength) {
      await next();
      return;
    }

    const size = parseInt(contentLength, 10);

    if (isNaN(size) || size < 0) {
      throw new HTTPException(400, {
        message: 'Invalid Content-Length header',
      });
    }

    // Check per-route overrides first
    const path = c.req.path;
    let maxSize: number | undefined;
    for (const [suffix, limit] of Object.entries(overrides)) {
      if (path.endsWith(suffix)) {
        maxSize = limit;
        break;
      }
    }

    // Fallback to Content-Type based limits
    if (maxSize === undefined) {
      const isPdf = contentType.includes('application/pdf');
      maxSize = isPdf ? MAX_PDF_SIZE : MAX_TEXT_SIZE;
    }

    if (size > maxSize) {
      const requestId = c.get('requestId');
      return c.json(
        {
          request_id: requestId,
          error: `Content exceeds maximum size of ${formatBytes(maxSize)}`,
          code: 'CONTENT_TOO_LARGE',
          details: {
            max_bytes: maxSize,
            received_bytes: size,
          },
        },
        413
      );
    }

    await next();
  };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${Math.round(bytes / (1024 * 1024))}MB`;
}
