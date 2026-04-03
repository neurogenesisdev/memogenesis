import { Hono } from 'hono';
import type { Env, Variables } from '../types';
import { GenerateRequestSchema, LANGv2GenerateOutputSchema } from '../lib/validation/cards';
import { generateCompletion, ClaudeError } from '../services/claude';
import {
  checkAndReserveUsage,
  finalizeReservation,
  cancelReservation,
  getUserUsageStatus,
  recordUsage,
  UsageServiceError,
  type ReservationResult,
} from '../services/usage';
import { filterAndValidateLANGv2Cards } from '../services/cardValidator';
import { createSupabaseAdminClient } from '../lib/supabase';
import { sanitizeClaudeJson } from '../lib/jsonRepair';
import { getHook, getHookOptionsForUI } from '../lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../lib/prompts/hooks/master-base';
import {
  LANG_DOMAIN_HOOK,
  buildLangOutputSchema,
  buildLangUserMessage as buildLangHookUserMessage,
} from '../lib/prompts/hooks/lang/lang-domain-hook';
import type { DomainHook, LangHook } from '../lib/prompts/hooks/types';
import {
  getGenerationConfig,
  type FilterResult,
  type GenerationPromptConfig,
} from '../lib/prompts/generation';
import { persistGeneratedCards } from '../services/cards';
import { rateLimit } from '../middleware/rateLimit';
import { tieredRateLimit } from '../middleware/tieredRateLimit';
import { getUserLanguage } from '../services/user';
import { detectContentLanguage, buildLanguageInstruction } from '../lib/prompts/hooks/detection';
import { fetchAndExtractUrl, UrlFetchError, URL_ERROR_MESSAGES } from '../services/urlFetcher';
import { buildDedupContext } from '../lib/prompts/dedup-context';
import { findSimilarCards } from '../services/embeddings';

/**
 * Compose a sub-hook with its parent domain config.
 * Overrides `buildSystemPrompt` to include the sub-hook's rules;
 * preserves the parent's schema, validator, user message, and version.
 */
export function composeWithSubHook(
  parentConfig: GenerationPromptConfig,
  subHook: DomainHook,
): GenerationPromptConfig {
  const { hookMeta } = parentConfig;
  if (!hookMeta) {
    throw new Error('Domain does not support sub-hooks (missing hookMeta)');
  }
  return {
    ...parentConfig,
    buildSystemPrompt: (opts) =>
      buildMasterPrompt(hookMeta.domainHook, subHook, hookMeta.buildOutputSchema(subHook), opts),
  };
}

/**
 * Build domain config for LANG (hook system) — special case
 */
function getLangGenerationPromptConfig(hookKey?: string, sourceLanguage?: string, targetLanguage?: string): GenerationPromptConfig {
  const subHook = getHook('lang', hookKey ?? 'ja') as LangHook;
  const schema = buildLangOutputSchema(subHook);
  return {
    buildSystemPrompt: (opts) => buildMasterPrompt(LANG_DOMAIN_HOOK, subHook, schema, opts),
    buildUserMessage: (
      content: string,
      options: { max_cards: number; card_style: string; difficulty?: string; include_context: boolean },
      _languageInstruction?: string,
      directiveOptions?: { isDirective?: boolean },
    ) => buildLangHookUserMessage(content, subHook, options, sourceLanguage, directiveOptions, targetLanguage),
    promptVersion: '2.1.0',
    zodSchema: LANGv2GenerateOutputSchema,
    validateAndFilter: (output, options): FilterResult => {
      const parsed = LANGv2GenerateOutputSchema.parse(output);
      return filterAndValidateLANGv2Cards(parsed, subHook, options);
    },
  };
}

export const generateRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>();

// Rate limit: 10 requests per minute for card generation
generateRoutes.use('/generate', rateLimit({ maxRequests: 10, windowMs: 60_000, handler: 'generate' }));
// Tiered rate limits: hourly generation cap + daily operation cap
generateRoutes.use('/generate', tieredRateLimit({ type: 'generation' }));
generateRoutes.use('/generate', tieredRateLimit({ type: 'operation' }));

/**
 * POST /cards/generate
 *
 * Generate flashcards from content using Claude.
 * Supports all 10 domains.
 */
generateRoutes.post('/generate', async (c) => {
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

  const { content: rawContent, content_type, domain, product_source, options, hook_key, user_guidance, source_language, output_language, target_language, existing_card_fronts } = parsed.data;
  let content = rawContent;
  const isDirective = content_type === 'prompt';
  const warnings: string[] = [];

  // 2a. Resolve user language setting
  const supabaseForLang = createSupabaseAdminClient(c.env);
  const userLanguage = await getUserLanguage(userId, supabaseForLang);

  // NOTE: Language detection moved to step 5a (after URL/PDF content resolution)

  // 3. Get domain configuration
  let domainConfig: GenerationPromptConfig;
  if (domain === 'lang') {
    // LANG: special path — LangHook interface, custom schema/validator/user message
    const resolvedSourceLanguage = source_language ?? userLanguage ?? 'en';
    try {
      domainConfig = getLangGenerationPromptConfig(hook_key, resolvedSourceLanguage, target_language);
    } catch (error) {
      if (error instanceof Error && error.message.includes('Hook not found')) {
        return c.json(
          {
            request_id: requestId,
            error: `Unknown hook_key '${hook_key}' for domain '${domain}'. Available: ${getHookOptionsForUI(domain).map((h) => h.key).join(', ')}`,
            code: 'VALIDATION_ERROR',
          },
          400,
        );
      }
      throw error;
    }
  } else {
    // All other domains: registry config, optional sub-hook composition
    const parentConfig = getGenerationConfig(domain);
    if (!parentConfig) {
      return c.json(
        {
          request_id: requestId,
          error: `Unsupported domain: ${domain}`,
          code: 'VALIDATION_ERROR',
        },
        400,
      );
    }

    if (hook_key && hook_key !== domain) {
      // Sub-hook requested — compose with parent
      try {
        const subHook = getHook(domain, hook_key);
        domainConfig = composeWithSubHook(parentConfig, subHook);
      } catch (error) {
        if (error instanceof Error && error.message.includes('Hook not found')) {
          return c.json(
            {
              request_id: requestId,
              error: `Unknown hook_key '${hook_key}' for domain '${domain}'. Available: ${getHookOptionsForUI(domain).map((h) => h.key).join(', ')}`,
              code: 'VALIDATION_ERROR',
            },
            400,
          );
        }
        throw error;
      }
    } else {
      domainConfig = parentConfig;
    }
  }

  // 4. Check usage allowance (atomic check + reserve)
  const supabase = createSupabaseAdminClient(c.env);
  const freeTierEnabled = c.env.FREE_TIER_ENABLED === 'true';
  let reservation: ReservationResult | undefined;

  if (freeTierEnabled) {
    try {
      reservation = await checkAndReserveUsage(
        userId,
        options.max_cards,
        product_source,
        supabase,
      );
    } catch (error) {
      if (error instanceof UsageServiceError) {
        return c.json(
          {
            request_id: requestId,
            error: 'Usage service temporarily unavailable. Please try again.',
            code: 'INTERNAL_ERROR',
          },
          503,
        );
      }
      throw error;
    }

    if (!reservation.allowed) {
      const errorMessage =
        reservation.reason === 'subscription_inactive'
          ? 'Your subscription is inactive. Please update your payment method or resubscribe.'
          : `Card generation limit reached (${reservation.cardsRemaining ?? 0} cards remaining). Upgrade to continue.`;
      return c.json(
        {
          request_id: requestId,
          error: errorMessage,
          code: 'USAGE_EXCEEDED',
          details: {
            cards_remaining: reservation.cardsRemaining ?? 0,
            reason: reservation.reason,
          },
        },
        402,
      );
    }
  }

  // 4a. URL processing: fetch + extract text
  if (content_type === 'url') {
    try {
      const result = await fetchAndExtractUrl(content, { timeoutMs: 10_000, maxBytes: 10 * 1024 * 1024 });
      content = result.text;
      if (result.truncated) {
        warnings.push('URL content was truncated to 100KB.');
      }
    } catch (error) {
      if (reservation?.reservationId) {
        await cancelReservation(reservation.reservationId, supabase).catch(() => {});
      }
      if (error instanceof UrlFetchError) {
        return c.json(
          {
            request_id: requestId,
            error: URL_ERROR_MESSAGES[error.code],
            code: 'VALIDATION_ERROR' as const,
          },
          422,
        );
      }
      throw error;
    }
  }

  // 4b. PDF processing: validate base64
  if (content_type === 'pdf') {
    try {
      // Validate base64 by decoding a prefix (256 chars is 4-byte aligned)
      atob(content.slice(0, 256));
    } catch {
      if (reservation?.reservationId) {
        await cancelReservation(reservation.reservationId, supabase).catch(() => {});
      }
      return c.json(
        {
          request_id: requestId,
          error: 'Invalid PDF: content is not valid base64',
          code: 'VALIDATION_ERROR' as const,
        },
        400,
      );
    }
  }

  // 5a. Language detection (after content resolution so URL text is used, not URL string)
  let languageInstruction: string | undefined;
  let detectedLanguage: string | null = null;

  if (domain !== 'lang') {
    if (content_type === 'pdf') {
      // PDF: can't detect language from base64; skip auto-detection
      detectedLanguage = source_language ?? null;
      const resolvedOutputLanguage = output_language ?? userLanguage ?? null;
      languageInstruction = buildLanguageInstruction(
        { langCode: detectedLanguage, confidence: detectedLanguage ? 1.0 : 0, source: detectedLanguage ? 'user_hint' : 'detection' },
        resolvedOutputLanguage,
      );
    } else {
      const contentLang = detectContentLanguage(content, source_language);
      detectedLanguage = contentLang.langCode;
      const resolvedOutputLanguage = output_language ?? userLanguage ?? null;
      languageInstruction = buildLanguageInstruction(contentLang, resolvedOutputLanguage);
    }
  }

  // 5b. Collect existing card fronts for dedup context
  const allFronts: string[] = [];
  let dedupSource: 'vectorize' | 'supabase' | 'none' = 'none';

  // Semantic retrieval via Vectorize (when available and content is text-based)
  const canUseVectorize = !!(c.env.AI && c.env.CARD_FRONTS_INDEX);
  const hasEmbeddableContent = content_type !== 'pdf';

  if (canUseVectorize && hasEmbeddableContent) {
    try {
      const queryText = content.slice(0, 2000);
      const similarCards = await findSimilarCards(userId, queryText, c.env, {
        topK: 50,
        threshold: 0.5,
      });
      // Filter to non-empty trimmed previews — frontPreview defaults to '' when metadata is absent
      const usableFronts = similarCards.map((r) => r.frontPreview.trim()).filter(Boolean);
      if (usableFronts.length > 0) {
        allFronts.push(...usableFronts);
        dedupSource = 'vectorize';
      }
      // else: fall through to Supabase fallback
    } catch {
      // Non-fatal — fall through to Supabase fallback
    }
  }

  // Supabase fallback: when Vectorize unavailable, PDF content, or no usable Vectorize results
  // Cards indexed via waitUntil() may not yet be in Vectorize on back-to-back
  // generations. Supabase fallback only runs when Vectorize returns no usable fronts.
  if (allFronts.length === 0) {
    try {
      const { data: recentCards } = await supabase
        .from('cards')
        .select('front')
        .eq('user_id', userId)
        .eq('is_deleted', false)
        .order('created_at', { ascending: false })
        .limit(100);
      if (recentCards && recentCards.length > 0) {
        for (const row of recentCards) {
          allFronts.push(row.front);
        }
        dedupSource = 'supabase';
      }
    } catch {
      // Non-fatal — dedup is best-effort
    }
  }

  // Client-provided fronts (Anki add-on sends target deck fronts)
  if (existing_card_fronts) {
    allFronts.push(...existing_card_fronts);
  }

  const dedupResult = buildDedupContext(allFronts);

  console.warn(JSON.stringify({
    event: 'dedup_retrieval',
    request_id: requestId,
    source: dedupSource,
    fronts_in_prompt: dedupResult?.frontsInPrompt ?? 0,
  }));

  // 5c. Build prompt using domain configuration
  let systemPrompt: string;
  let userMessage: string;
  try {
    systemPrompt = domainConfig.buildSystemPrompt({ isDirective });
    // max_cards is a SOFT TARGET — passed to Claude as a preference ("Maximum cards: N").
    // The response may contain fewer cards (quality gates reject some) or more cards
    // (Claude generates above target and all pass validation). No post-response trimming.
    const baseUserMessage = domainConfig.buildUserMessage(content, options, languageInstruction, { isDirective });
    // Skip user_guidance in directive mode — the directive IS the guidance
    userMessage = !isDirective && user_guidance
      ? `${baseUserMessage}\n\nUser guidance: ${user_guidance}`
      : baseUserMessage;
    // Append dedup context after user message (all domains)
    if (dedupResult) {
      userMessage += '\n\n' + dedupResult.text;
    }
  } catch (err) {
    console.error(JSON.stringify({
      event: 'prompt_build_failed',
      domain,
      hook_key,
      error: err instanceof Error ? err.message : String(err),
      request_id: requestId,
    }));
    if (reservation?.reservationId) {
      await cancelReservation(reservation.reservationId, supabase).catch(() => {});
    }
    throw err;
  }

  // 6. Call Claude
  let claudeResponse;
  try {
    // PDF: send document as multimodal content block alongside text prompt
    const userContentBlocks = content_type === 'pdf'
      ? [
          {
            type: 'document',
            source: {
              type: 'base64',
              media_type: 'application/pdf',
              data: rawContent,
            },
          },
          { type: 'text', text: userMessage },
        ]
      : undefined;

    claudeResponse = await generateCompletion(
      {
        systemPrompt,
        userContent: userMessage,
        userContentBlocks,
        promptVersion: domainConfig.promptVersion,
        requestId,
        maxTokens: 8192,
      },
      c.env,
    );
  } catch (error) {
    // Cancel reservation on Claude failure
    if (reservation?.reservationId) {
      await cancelReservation(reservation.reservationId, supabase).catch(() => {});
    }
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

  // 7. Parse Claude output
  let rawOutput: unknown;
  try {
    rawOutput = JSON.parse(sanitizeClaudeJson(claudeResponse.content));
  } catch {
    // Cancel reservation on parse failure
    if (reservation?.reservationId) {
      await cancelReservation(reservation.reservationId, supabase).catch(() => {});
    }
    console.error(
      JSON.stringify({
        event: 'malformed_claude_output',
        request_id: requestId,
        prompt_version: domainConfig.promptVersion,
        domain,
        raw_length: claudeResponse.content.length,
        raw_preview: claudeResponse.content.slice(0, 500),
      }),
    );
    return c.json(
      {
        request_id: requestId,
        error: 'Card generation failed: malformed AI response. Please try again.',
        code: 'INTERNAL_ERROR',
      },
      500,
    );
  }

  // 8. Validate with domain-specific Zod schema
  const zodResult = domainConfig.zodSchema.safeParse(rawOutput);
  if (!zodResult.success) {
    // Cancel reservation on validation failure
    if (reservation?.reservationId) {
      await cancelReservation(reservation.reservationId, supabase).catch(() => {});
    }
    console.error(
      JSON.stringify({
        event: 'claude_output_validation_failed',
        request_id: requestId,
        prompt_version: domainConfig.promptVersion,
        domain,
        zod_errors: zodResult.error?.issues,
      }),
    );
    return c.json(
      {
        request_id: requestId,
        error: 'Card generation failed: output did not match expected schema. Please try again.',
        code: 'INTERNAL_ERROR',
      },
      500,
    );
  }

  // 9. Post-process validation using domain-specific validator
  const { valid, rejected, unsuitable, warnings: validationWarnings = [] } =
    domainConfig.validateAndFilter(zodResult.data, { isDirective });

  // 9b. Normalize source_quote in directive mode — enforce empty string contract
  // at the server boundary rather than relying on prompt instructions alone.
  if (isDirective) {
    for (const card of valid) {
      (card as { source_quote: string }).source_quote = '';
    }
  }

  // 10. Finalize or record usage
  const totalTokens = claudeResponse.usage.inputTokens + claudeResponse.usage.outputTokens;
  const validCount = valid.length;

  if (reservation?.reservationId) {
    // Atomic path: update reservation with actual count + tokens
    await finalizeReservation(reservation.reservationId, validCount, totalTokens, supabase);
  } else {
    // Non-atomic path (free tier disabled): record usage directly
    await recordUsage(userId, 'generate', product_source, validCount, totalTokens, supabase);
  }

  // 11. Get updated usage status (best-effort — don't discard generated cards on failure)
  let cardsRemaining: number | null = null;
  if (freeTierEnabled) {
    try {
      const usageStatus = await getUserUsageStatus(userId, supabase);
      cardsRemaining = usageStatus.cardsRemaining;
    } catch {
      // DB read failed — return cards with cards_remaining: null rather than 503
      cardsRemaining = null;
    }
  }

  // 12. Persist cards asynchronously (after response is sent)
  c.executionCtx.waitUntil(
    persistGeneratedCards(supabase, userId, requestId, domain, valid, c.env),
  );

  // 13. Return response
  return c.json({
    request_id: requestId,
    cards: valid,
    ...(rejected.length > 0 ? { rejected } : {}),
    ...(unsuitable.length > 0 ? { unsuitable_content: unsuitable } : {}),
    detected_language: detectedLanguage,
    dedup_context: {
      fronts_in_prompt: dedupResult?.frontsInPrompt ?? 0,
      source: dedupSource,
    },
    usage: {
      cards_generated: validCount,
      cards_rejected: rejected.length,
      cards_remaining: cardsRemaining,
      tokens_used: totalTokens,
    },
    warnings: [...warnings, ...validationWarnings],
  });
});
