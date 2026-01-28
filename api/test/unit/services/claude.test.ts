import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { generateCompletion, ClaudeError } from '../../../src/services/claude';
import type { Env } from '../../../src/types';

// --- Mock setup ---

const mockFetch = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', mockFetch);
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

// --- Helpers ---

const TEST_ENV = {
  ANTHROPIC_API_KEY: 'test-api-key',
} as unknown as Env;

const TEST_REQUEST = {
  systemPrompt: 'You are a flashcard generator.',
  userContent: 'Generate cards about photosynthesis.',
  promptVersion: '1.0.0',
  requestId: '550e8400-e29b-41d4-a716-446655440000',
};

function makeClaudeResponse(content: string, inputTokens: number, outputTokens: number) {
  return {
    ok: true,
    status: 200,
    json: () =>
      Promise.resolve({
        content: [{ type: 'text', text: content }],
        usage: { input_tokens: inputTokens, output_tokens: outputTokens },
      }),
  };
}

function makeErrorResponse(status: number) {
  return {
    ok: false,
    status,
    text: () => Promise.resolve('{"error": {"message": "API error"}}'),
    json: () => Promise.resolve({ error: { message: 'API error' } }),
  };
}

// --- Tests ---

describe('generateCompletion', () => {
  it('returns correct shape on successful completion', async () => {
    mockFetch.mockResolvedValue(makeClaudeResponse('Generated cards', 100, 200));

    const result = await generateCompletion(TEST_REQUEST, TEST_ENV);

    expect(result.content).toBe('Generated cards');
    expect(result.usage.inputTokens).toBe(100);
    expect(result.usage.outputTokens).toBe(200);
    expect(typeof result.latencyMs).toBe('number');
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('sends correct headers and body to Claude API', async () => {
    mockFetch.mockResolvedValue(makeClaudeResponse('OK', 10, 20));

    await generateCompletion(TEST_REQUEST, TEST_ENV);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(options.method).toBe('POST');

    const headers = options.headers as Record<string, string>;
    expect(headers['x-api-key']).toBe('test-api-key');
    expect(headers['anthropic-version']).toBe('2023-06-01');
    expect(headers['Content-Type']).toBe('application/json');

    const body = JSON.parse(options.body as string) as Record<string, unknown>;
    expect(body['model']).toBe('claude-sonnet-4-5-20250929');
    expect(body['max_tokens']).toBe(4096);
    expect(body['system']).toBe(TEST_REQUEST.systemPrompt);
  });

  it('uses custom maxTokens when provided', async () => {
    mockFetch.mockResolvedValue(makeClaudeResponse('OK', 10, 20));

    await generateCompletion({ ...TEST_REQUEST, maxTokens: 2048 }, TEST_ENV);

    const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(options.body as string) as Record<string, unknown>;
    expect(body['max_tokens']).toBe(2048);
  });

  it('throws CLAUDE_TIMEOUT on abort', async () => {
    mockFetch.mockImplementation(() => {
      const err = new DOMException('The operation was aborted', 'AbortError');
      return Promise.reject(err);
    });

    await expect(generateCompletion(TEST_REQUEST, TEST_ENV)).rejects.toThrow(ClaudeError);
    await expect(generateCompletion(TEST_REQUEST, TEST_ENV)).rejects.toMatchObject({
      code: 'CLAUDE_TIMEOUT',
    });
  });

  it('retries once on 5xx then throws CLAUDE_UNAVAILABLE', async () => {
    mockFetch
      .mockResolvedValueOnce(makeErrorResponse(500))
      .mockResolvedValueOnce(makeErrorResponse(503));

    await expect(generateCompletion(TEST_REQUEST, TEST_ENV)).rejects.toThrow(ClaudeError);
    await expect(
      generateCompletion(TEST_REQUEST, TEST_ENV).catch((e: ClaudeError) => {
        throw e;
      }),
    ).rejects.toMatchObject({ code: 'CLAUDE_UNAVAILABLE' });

    // 2 calls per invocation (initial + retry), 2 invocations
    expect(mockFetch).toHaveBeenCalledTimes(4);
  });

  it('succeeds on retry after initial 5xx', async () => {
    mockFetch
      .mockResolvedValueOnce(makeErrorResponse(500))
      .mockResolvedValueOnce(makeClaudeResponse('Retry success', 50, 75));

    const result = await generateCompletion(TEST_REQUEST, TEST_ENV);
    expect(result.content).toBe('Retry success');
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('does not retry on 4xx, throws CLAUDE_REQUEST_ERROR', async () => {
    mockFetch.mockResolvedValue(makeErrorResponse(400));

    await expect(generateCompletion(TEST_REQUEST, TEST_ENV)).rejects.toThrow(ClaudeError);
    await expect(generateCompletion(TEST_REQUEST, TEST_ENV)).rejects.toMatchObject({
      code: 'CLAUDE_REQUEST_ERROR',
    });
  });

  it('logs observability data on success', async () => {
    const consoleSpy = vi.spyOn(console, 'log');
    mockFetch.mockResolvedValue(makeClaudeResponse('OK', 100, 200));

    await generateCompletion(TEST_REQUEST, TEST_ENV);

    const logCalls = consoleSpy.mock.calls.filter((call) => {
      const msg = call[0] as string;
      return typeof msg === 'string' && msg.includes('claude_api_call');
    });
    expect(logCalls.length).toBe(1);

    const logData = JSON.parse(logCalls[0]![0] as string) as Record<string, unknown>;
    expect(logData['event']).toBe('claude_api_call');
    expect(logData['request_id']).toBe(TEST_REQUEST.requestId);
    expect(logData['prompt_version']).toBe('1.0.0');
    expect(logData['status']).toBe('success');
    expect(logData['input_tokens']).toBe(100);
    expect(logData['output_tokens']).toBe(200);
  });

  it('logs observability data on error', async () => {
    const consoleSpy = vi.spyOn(console, 'log');
    mockFetch.mockResolvedValue(makeErrorResponse(400));

    await generateCompletion(TEST_REQUEST, TEST_ENV).catch(() => {});

    const logCalls = consoleSpy.mock.calls.filter((call) => {
      const msg = call[0] as string;
      return typeof msg === 'string' && msg.includes('claude_api_call');
    });
    expect(logCalls.length).toBe(1);

    const logData = JSON.parse(logCalls[0]![0] as string) as Record<string, unknown>;
    expect(logData['status']).toBe('error');
    expect(logData['error_code']).toBe('CLAUDE_REQUEST_ERROR');
  });
});
