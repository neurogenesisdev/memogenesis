import { Hono } from 'hono';
import type { Env, Variables } from '../types';
import { GenerateRequestSchema, LANGGenerateOutputSchema } from '../lib/validation/cards';
import {
  EnhanceRequestSchema,
  EnhanceClaudeOutputSchema,
  type EnhancedCardResponse,
  type FailedCardOutput,
} from '../lib/validation/enhance';
import { generateCompletion, ClaudeError } from '../services/claude';
import { canGenerateCards, getUserUsageStatus, recordUsage } from '../services/usage';
import { filterAndValidateCards } from '../services/cardValidator';
import { processEnhancementOutput } from '../services/enhancementProcessor';
import { createSupabaseAdminClient } from '../lib/supabase';
import {
  buildSystemPrompt,
  buildUserMessage,
  PROMPT_VERSION,
  LANG_OUTPUT_JSON_SCHEMA,
} from '../lib/prompts/lang-v1.0.0';
import {
  buildEnhanceSystemPrompt,
  buildEnhanceUserMessage,
  ENHANCE_PROMPT_VERSION,
} from '../lib/prompts/enhance-v1.0.0';
import { rateLimit } from '../middleware/rateLimit';

export const cardsRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>();

// Rate limit: 10 requests per minute for card operations
cardsRoutes.use('/generate', rateLimit({ maxRequests: 10, windowMs: 60_000 }));
cardsRoutes.use('/enhance', rateLimit({ maxRequests: 10, windowMs: 60_000 }));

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

/**
 * POST /cards/enhance
 *
 * Enhance existing flashcards with AI-generated context, tags, and formatting fixes.
 * TTS and images are Phase 4 (return null).
 */
cardsRoutes.post('/enhance', async (c) => {
  const requestId = c.get('requestId');
  const userId = c.get('userId');

  // 1. Auth check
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

  // 2. Parse and validate request body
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

  const parsed = EnhanceRequestSchema.safeParse(body);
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

  const { cards, product_source, enhancements } = parsed.data;

  // 3. Check if any enhancements requested
  const hasAnyEnhancement =
    enhancements.add_tts ||
    enhancements.add_images ||
    enhancements.add_context ||
    enhancements.add_tags ||
    enhancements.fix_formatting;

  if (!hasAnyEnhancement) {
    return c.json(
      {
        request_id: requestId,
        error: 'No enhancements requested. At least one enhancement option must be true.',
        code: 'VALIDATION_ERROR',
      },
      400,
    );
  }

  // 4. Check if only TTS/images requested (Phase 4 placeholder)
  const hasClaudeEnhancement =
    enhancements.add_context || enhancements.add_tags || enhancements.fix_formatting;

  if (!hasClaudeEnhancement) {
    // Only TTS/images requested — return unchanged cards with null media URLs
    const unchangedCards: EnhancedCardResponse[] = cards.map((card) => ({
      id: card.id,
      front: card.front,
      back: card.back,
      tags: card.existing_tags,
      notes: card.existing_notes,
      skipped_enhancements: [],
      tts_front_url: null,
      tts_back_url: null,
      image_url: null,
      image_attribution: null,
    }));

    return c.json({
      request_id: requestId,
      enhanced_cards: unchangedCards,
      failed_cards: [],
      usage: {
        cards_enhanced: cards.length,
        tts_characters: 0,
        cost_cents: 0,
      },
    });
  }

  // 5. Build prompt and call Claude
  const systemPrompt = buildEnhanceSystemPrompt();
  const userMessage = buildEnhanceUserMessage(
    cards.map((card) => ({
      id: card.id,
      front: card.front,
      back: card.back,
      existing_tags: card.existing_tags,
      existing_notes: card.existing_notes,
    })),
    {
      add_context: enhancements.add_context,
      add_tags: enhancements.add_tags,
      fix_formatting: enhancements.fix_formatting,
    },
  );

  let claudeResponse;
  try {
    claudeResponse = await generateCompletion(
      {
        systemPrompt,
        userContent: userMessage,
        promptVersion: ENHANCE_PROMPT_VERSION,
        requestId,
        maxTokens: 8192,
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
              ? 'Card enhancement timed out. Please try again.'
              : 'Card enhancement service temporarily unavailable.',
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
    outputParsed = EnhanceClaudeOutputSchema.safeParse(rawOutput);
  } catch {
    console.error(
      JSON.stringify({
        event: 'malformed_claude_output',
        request_id: requestId,
        prompt_version: ENHANCE_PROMPT_VERSION,
        raw_length: claudeResponse.content.length,
      }),
    );
    return c.json(
      {
        request_id: requestId,
        error: 'Card enhancement produced invalid output. Please try again.',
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
        prompt_version: ENHANCE_PROMPT_VERSION,
        zod_errors: outputParsed.error.issues,
      }),
    );
    return c.json(
      {
        request_id: requestId,
        error: 'Card enhancement produced invalid output. Please try again.',
        code: 'INTERNAL_ERROR',
      },
      500,
    );
  }

  // 7. Process enhancements (validate, merge)
  const { enhanced, failed } = processEnhancementOutput(outputParsed.data, cards);

  // 8. Record usage (non-fatal)
  const supabase = createSupabaseAdminClient(c.env);
  const totalTokens = claudeResponse.usage.inputTokens + claudeResponse.usage.outputTokens;
  await recordUsage(userId, 'enhance', product_source, enhanced.length, totalTokens, supabase);

  // 9. Return response
  return c.json({
    request_id: requestId,
    enhanced_cards: enhanced,
    failed_cards: failed as FailedCardOutput[],
    usage: {
      cards_enhanced: enhanced.length,
      tts_characters: 0, // Phase 4 placeholder
      cost_cents: 0,
    },
  });
});
