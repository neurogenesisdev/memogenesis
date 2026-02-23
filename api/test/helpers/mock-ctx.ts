import { vi } from 'vitest';

/**
 * Creates a mock ExecutionContext for Hono's `app.fetch(req, env, ctx)`.
 *
 * Required because `generate.ts` calls `c.executionCtx.waitUntil()` for
 * async card persistence. Without the 3rd arg, Hono throws
 * "This context has no ExecutionContext".
 */
export function createMockExecutionContext(): ExecutionContext {
  return {
    waitUntil: vi.fn(),
    passThroughOnException: vi.fn(),
    props: {},
  };
}
