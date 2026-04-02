import type { Env } from '../types';

const CLAUDE_MODEL = 'claude-sonnet-4-5-20250929';
const CLAUDE_API_URL = 'https://api.anthropic.com/v1/messages';
const DEFAULT_MAX_TOKENS = 4096;
const TIMEOUT_MS = 75_000;

export interface ClaudeRequest {
  systemPrompt: string;
  userContent: string;
  /** Multimodal content blocks (e.g., PDF document + text). Overrides userContent when provided. */
  userContentBlocks?: Array<Record<string, unknown>>;
  promptVersion: string;
  requestId: string;
  maxTokens?: number;
}

export interface ClaudeResponse {
  content: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
  latencyMs: number;
}

export class ClaudeError extends Error {
  constructor(
    message: string,
    public readonly code: 'CLAUDE_TIMEOUT' | 'CLAUDE_UNAVAILABLE' | 'CLAUDE_REQUEST_ERROR',
    public readonly details?: string,
  ) {
    super(message);
    this.name = 'ClaudeError';
  }
}

/**
 * Sends a completion request to the Claude API.
 *
 * - Model: claude-sonnet-4-5-20250929
 * - Timeout: 60 seconds via AbortController
 * - Retry: Once on 5xx, no retry on 4xx or timeout
 * - Logs observability data on every call (success and failure)
 */
export async function generateCompletion(
  request: ClaudeRequest,
  env: Env,
): Promise<ClaudeResponse> {
  const maxTokens = request.maxTokens ?? DEFAULT_MAX_TOKENS;

  const bodyObj: Record<string, unknown> = {
    model: CLAUDE_MODEL,
    max_tokens: maxTokens,
    system: request.systemPrompt,
    messages: [{
      role: 'user',
      content: request.userContentBlocks?.length
        ? request.userContentBlocks
        : request.userContent,
    }],
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-api-key': env.ANTHROPIC_API_KEY,
    'anthropic-version': '2023-06-01',
  };

  const body = JSON.stringify(bodyObj);

  // First attempt
  const result = await attemptRequest(body, headers, request);

  // Retry once on 5xx / 529
  if (result.type === 'server_error' || result.type === 'overloaded') {
    // 529 (overloaded): sleep 2s before retry to let the API recover
    if (result.type === 'overloaded') {
      await sleep(2_000);
    }
    const retryResult = await attemptRequest(body, headers, request);
    if (retryResult.type === 'success') {
      return retryResult.response;
    }
    // Both attempts failed
    logCall(request, {
      status: 'error',
      errorCode: 'CLAUDE_UNAVAILABLE',
      latencyMs: result.latencyMs + retryResult.latencyMs,
    });
    throw new ClaudeError(
      'Claude API unavailable after retry',
      'CLAUDE_UNAVAILABLE',
    );
  }

  if (result.type === 'timeout') {
    logCall(request, {
      status: 'error',
      errorCode: 'CLAUDE_TIMEOUT',
      latencyMs: result.latencyMs,
    });
    throw new ClaudeError(
      'Claude API request timed out',
      'CLAUDE_TIMEOUT',
    );
  }

  if (result.type === 'client_error') {
    logCall(request, {
      status: 'error',
      errorCode: 'CLAUDE_REQUEST_ERROR',
      latencyMs: result.latencyMs,
    });
    throw new ClaudeError(
      'Claude API request error',
      'CLAUDE_REQUEST_ERROR',
      result.errorBody,
    );
  }

  // Success
  logCall(request, {
    status: 'success',
    inputTokens: result.response.usage.inputTokens,
    outputTokens: result.response.usage.outputTokens,
    latencyMs: result.response.latencyMs,
  });

  return result.response;
}

// --- Internal helpers ---

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

type AttemptResult =
  | { type: 'success'; response: ClaudeResponse; latencyMs: number }
  | { type: 'timeout'; latencyMs: number }
  | { type: 'client_error'; latencyMs: number; errorBody?: string }
  | { type: 'server_error'; latencyMs: number }
  | { type: 'overloaded'; latencyMs: number };

async function attemptRequest(
  body: string,
  headers: Record<string, string>,
  _request: ClaudeRequest,
): Promise<AttemptResult> {
  const start = Date.now();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(CLAUDE_API_URL, {
      method: 'POST',
      headers,
      body,
      signal: controller.signal,
    });

    const latencyMs = Date.now() - start;

    if (res.status === 529) {
      return { type: 'overloaded', latencyMs };
    }

    if (res.status >= 500) {
      return { type: 'server_error', latencyMs };
    }

    if (res.status >= 400) {
      const errorBody = await res.text();
      console.error(JSON.stringify({
        event: 'claude_api_client_error',
        status: res.status,
        error_body: errorBody,
      }));
      return { type: 'client_error', latencyMs, errorBody };
    }

    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };

    const textBlock = data.content?.find((b) => b.type === 'text');
    const content = textBlock?.text ?? '';

    return {
      type: 'success',
      response: {
        content,
        usage: {
          inputTokens: data.usage?.input_tokens ?? 0,
          outputTokens: data.usage?.output_tokens ?? 0,
        },
        latencyMs,
      },
      latencyMs,
    };
  } catch (err: unknown) {
    const latencyMs = Date.now() - start;

    if (err instanceof DOMException && err.name === 'AbortError') {
      return { type: 'timeout', latencyMs };
    }

    // Network errors treated as server errors (retriable)
    return { type: 'server_error', latencyMs };
  } finally {
    clearTimeout(timeoutId);
  }
}

interface LogData {
  status: 'success' | 'error';
  errorCode?: string;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs: number;
}

function logCall(request: ClaudeRequest, data: LogData): void {
  // eslint-disable-next-line no-console -- Structured observability logging
  console.log(
    JSON.stringify({
      event: 'claude_api_call',
      request_id: request.requestId,
      prompt_version: request.promptVersion,
      input_tokens: data.inputTokens,
      output_tokens: data.outputTokens,
      latency_ms: data.latencyMs,
      status: data.status,
      ...(data.errorCode ? { error_code: data.errorCode } : {}),
    }),
  );
}
