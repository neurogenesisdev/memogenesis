import { Hono } from 'hono';
import type { Env, Variables } from '../types';
import { GenerateRequestSchema, LANGGenerateOutputSchema } from '../lib/validation/cards';
import { generateCompletion, ClaudeError } from '../services/claude';
import { canGenerateCards, getUserUsageStatus, recordUsage } from '../services/usage';
import { filterAndValidateCards } from '../services/cardValidator';
import { createSupabaseAdminClient } from '../lib/supabase';
import {
  buildSystemPrompt,
  buildUserMessage,
  PROMPT_VERSION,
  LANG_OUTPUT_JSON_SCHEMA,
} from '../lib/prompts/lang-v1.0.0';
import { rateLimit } from '../middleware/rateLimit';

export const cardsRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>();

// Rate limit: 10 requests per minute for card generation
cardsRoutes.use('/generate', rateLimit({ maxRequests: 10, windowMs: 60_000 }));

/**
 * POST /cards/generate
 *
 * Generate flashcards from content using Claude.
 * Currently supports LANG domain (Japanese-English) only.
 */
cardsRoutes.post('/generate', async (c) => {
  const requestId = c.get('requestId');
  const userId = c.get('userId');

  if (!userId) {
    return c.json(
      {
        request_id: requestId,
        error: 'Authentication required',
        code: 'UNAUTHORIZED',
      },
      401,
    );
  }

  // 1. Validate request body
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(
      {
        request_id: requestId,
        error: 'Invalid JSON body',
        code: 'VALIDATION_ERROR',
      },
      400,
    );
  }

  const parsed = GenerateRequestSchema.safeParse(body);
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

  const { content, domain, product_source, options } = parsed.data;

  // 2. Check domain support (MVP: lang only)
  if (domain !== 'lang') {
    return c.json(
      {
        request_id: requestId,
        error: `Domain '${domain}' is not supported. Available domains: lang`,
        code: 'VALIDATION_ERROR',
      },
      400,
    );
  }

  // 3. Check usage allowance
  const supabase = createSupabaseAdminClient(c.env);
  const freeTierEnabled = c.env.FREE_TIER_ENABLED === 'true';

  if (freeTierEnabled) {
    const usageCheck = await canGenerateCards(userId, options.max_cards, supabase);
    if (!usageCheck.allowed) {
      return c.json(
        {
          request_id: requestId,
          error: usageCheck.reason,
          code: 'USAGE_EXCEEDED',
          details: { free_remaining: usageCheck.freeRemaining ?? 0 },
        },
        402,
      );
    }
  }

  // 4. Build prompt
  const systemPrompt = buildSystemPrompt();
  const userMessage = buildUserMessage(content, options);

  // 5. Call Claude
  let claudeResponse;
  try {
    claudeResponse = await generateCompletion(
      {
        systemPrompt,
        userContent: userMessage,
        promptVersion: PROMPT_VERSION,
        requestId,
        maxTokens: 8192,
        responseSchema: LANG_OUTPUT_JSON_SCHEMA as unknown as Record<string, unknown>,
      },
      c.env,
    );
  } catch (error) {
    if (error instanceof ClaudeError) {
      const statusMap: Record<string, number> = {
        CLAUDE_TIMEOUT: 504,
        CLAUDE_UNAVAILABLE: 502,
        CLAUDE_REQUEST_ERROR: 500,
      };
      return c.json(
        {
          request_id: requestId,
          error:
            error.code === 'CLAUDE_TIMEOUT'
              ? 'Card generation timed out. Please try again.'
              : 'Card generation service temporarily unavailable.',
          code: 'INTERNAL_ERROR',
        },
        (statusMap[error.code] ?? 500) as 500 | 502 | 504,
      );
    }
    throw error;
  }

  // 6. Parse Claude output
  let outputParsed;
  try {
    // Strip markdown code fences if present
    let content = claudeResponse.content.trim();
    if (content.startsWith('```')) {
      content = content.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    }
    const rawOutput: unknown = JSON.parse(content);
    outputParsed = LANGGenerateOutputSchema.safeParse(rawOutput);
  } catch {
    console.error(
      JSON.stringify({
        event: 'malformed_claude_output',
        request_id: requestId,
        prompt_version: PROMPT_VERSION,
        raw_length: claudeResponse.content.length,
      }),
    );
    return c.json(
      {
        request_id: requestId,
        error: 'Card generation produced invalid output. Please try again.',
        code: 'INTERNAL_ERROR',
      },
      500,
    );
  }

  if (!outputParsed.success) {
    console.error(
      JSON.stringify({
        event: 'claude_output_validation_failed',
        request_id: requestId,
        prompt_version: PROMPT_VERSION,
        zod_errors: outputParsed.error.issues,
      }),
    );
    return c.json(
      {
        request_id: requestId,
        error: 'Card generation produced invalid output. Please try again.',
        code: 'INTERNAL_ERROR',
      },
      500,
    );
  }

  // 7. Post-process validation
  const { valid, rejected, unsuitable } = filterAndValidateCards(outputParsed.data);

  // 8. Record usage (only count valid cards, non-fatal)
  const totalTokens = claudeResponse.usage.inputTokens + claudeResponse.usage.outputTokens;
  await recordUsage(userId, 'generate', product_source, valid.length, totalTokens, supabase);

  // 9. Get updated usage status
  let freeRemaining: number | null = null;
  if (freeTierEnabled) {
    const usageStatus = await getUserUsageStatus(userId, supabase);
    freeRemaining = usageStatus.freeCardsRemaining;
  }

  // 10. Return response
  return c.json({
    request_id: requestId,
    cards: valid,
    ...(rejected.length > 0 ? { rejected } : {}),
    ...(unsuitable.length > 0 ? { unsuitable_content: unsuitable } : {}),
    usage: {
      cards_generated: valid.length,
      cards_rejected: rejected.length,
      free_remaining: freeRemaining,
      tokens_used: totalTokens,
    },
    warnings: [],
  });
});
