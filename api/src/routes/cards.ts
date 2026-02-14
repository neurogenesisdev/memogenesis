import { Hono } from 'hono';
import type { Env, Variables } from '../types';
import {
  GenerateRequestSchema,
  LANGv2GenerateOutputSchema,
  GeneralGenerateOutputSchema,
  MedGenerateOutputSchema,
  StemMGenerateOutputSchema,
  StemCSGenerateOutputSchema,
  FinGenerateOutputSchema,
  LawGenerateOutputSchema,
  ArtsGenerateOutputSchema,
  SkillGenerateOutputSchema,
  MemGenerateOutputSchema,
  type CardDomain,
} from '../lib/validation/cards';
import {
  EnhanceRequestSchema,
  EnhanceClaudeOutputSchema,
  type EnhancedCardResponse,
  type FailedCardOutput,
} from '../lib/validation/enhance';
import { generateCompletion, ClaudeError } from '../services/claude';
import {
  canGenerateCards,
  getUserUsageStatus,
  recordUsage,
  UsageServiceError,
} from '../services/usage';
import {
  filterAndValidateLANGv2Cards,
  filterAndValidateGeneralCards,
  filterAndValidateMedCards,
  filterAndValidateStemMCards,
  filterAndValidateStemCSCards,
  filterAndValidateFinCards,
  filterAndValidateLawCards,
  filterAndValidateArtsCards,
  filterAndValidateSkillCards,
  filterAndValidateMemCards,
} from '../services/cardValidator';
import { processEnhancementOutput } from '../services/enhancementProcessor';
import { createSupabaseAdminClient } from '../lib/supabase';
import { getHook, getHookOptionsForUI } from '../lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../lib/prompts/hooks/master-base';
import { LANG_DOMAIN_HOOK, buildLangOutputSchema, buildLangUserMessage as buildLangHookUserMessage } from '../lib/prompts/hooks/lang/lang-domain-hook';
import type { LangHook } from '../lib/prompts/hooks/types';
import {
  buildSystemPrompt as buildGeneralSystemPrompt,
  buildUserMessage as buildGeneralUserMessage,
  PROMPT_VERSION as GENERAL_PROMPT_VERSION,
} from '../lib/prompts/general-v1.2.0';
import {
  buildSystemPrompt as buildMedSystemPrompt,
  buildUserMessage as buildMedUserMessage,
  PROMPT_VERSION as MED_PROMPT_VERSION,
} from '../lib/prompts/med-v1.2.0';
import {
  buildSystemPrompt as buildStemMSystemPrompt,
  buildUserMessage as buildStemMUserMessage,
  PROMPT_VERSION as STEM_M_PROMPT_VERSION,
} from '../lib/prompts/stem-m-v1.2.0';
import {
  buildSystemPrompt as buildStemCSSystemPrompt,
  buildUserMessage as buildStemCSUserMessage,
  PROMPT_VERSION as STEM_CS_PROMPT_VERSION,
} from '../lib/prompts/stem-cs-v1.2.0';
import {
  buildSystemPrompt as buildFinSystemPrompt,
  buildUserMessage as buildFinUserMessage,
  PROMPT_VERSION as FIN_PROMPT_VERSION,
} from '../lib/prompts/fin-v1.2.0';
import {
  buildSystemPrompt as buildLawSystemPrompt,
  buildUserMessage as buildLawUserMessage,
  PROMPT_VERSION as LAW_PROMPT_VERSION,
} from '../lib/prompts/law-v1.2.0';
import {
  buildSystemPrompt as buildArtsSystemPrompt,
  buildUserMessage as buildArtsUserMessage,
  PROMPT_VERSION as ARTS_PROMPT_VERSION,
} from '../lib/prompts/arts-v1.2.0';
import {
  buildSystemPrompt as buildSkillSystemPrompt,
  buildUserMessage as buildSkillUserMessage,
  PROMPT_VERSION as SKILL_PROMPT_VERSION,
} from '../lib/prompts/skill-v1.2.0';
import {
  buildSystemPrompt as buildMemSystemPrompt,
  buildUserMessage as buildMemUserMessage,
  PROMPT_VERSION as MEM_PROMPT_VERSION,
} from '../lib/prompts/mem-v1.2.0';
import {
  buildEnhanceSystemPrompt,
  buildEnhanceUserMessage,
  ENHANCE_PROMPT_VERSION,
} from '../lib/prompts/enhance-v1.2.0';
import {
  buildEnhanceLangSystemPrompt,
  buildEnhanceLangUserMessage,
  ENHANCE_LANG_PROMPT_VERSION,
} from '../lib/prompts/enhance-lang-v1.2.0';
import {
  buildEnhanceMedSystemPrompt,
  buildEnhanceMedUserMessage,
  ENHANCE_MED_PROMPT_VERSION,
} from '../lib/prompts/enhance-med-v1.2.0';
import {
  buildEnhanceGeneralSystemPrompt,
  buildEnhanceGeneralUserMessage,
  ENHANCE_GENERAL_PROMPT_VERSION,
} from '../lib/prompts/enhance-general-v1.2.0';
import {
  buildEnhanceStemMSystemPrompt,
  buildEnhanceStemMUserMessage,
  ENHANCE_STEM_M_PROMPT_VERSION,
} from '../lib/prompts/enhance-stem-m-v1.2.0';
import {
  buildEnhanceStemCSSystemPrompt,
  buildEnhanceStemCSUserMessage,
  ENHANCE_STEM_CS_PROMPT_VERSION,
} from '../lib/prompts/enhance-stem-cs-v1.2.0';
import {
  buildEnhanceFinSystemPrompt,
  buildEnhanceFinUserMessage,
  ENHANCE_FIN_PROMPT_VERSION,
} from '../lib/prompts/enhance-fin-v1.2.0';
import {
  buildEnhanceLawSystemPrompt,
  buildEnhanceLawUserMessage,
  ENHANCE_LAW_PROMPT_VERSION,
} from '../lib/prompts/enhance-law-v1.2.0';
import {
  buildEnhanceArtsSystemPrompt,
  buildEnhanceArtsUserMessage,
  ENHANCE_ARTS_PROMPT_VERSION,
} from '../lib/prompts/enhance-arts-v1.2.0';
import {
  buildEnhanceSkillSystemPrompt,
  buildEnhanceSkillUserMessage,
  ENHANCE_SKILL_PROMPT_VERSION,
} from '../lib/prompts/enhance-skill-v1.2.0';
import {
  buildEnhanceMemSystemPrompt,
  buildEnhanceMemUserMessage,
  ENHANCE_MEM_PROMPT_VERSION,
} from '../lib/prompts/enhance-mem-v1.2.0';
import { rateLimit } from '../middleware/rateLimit';
import { generateTTS, TTSError } from '../services/tts';
import { searchImages, triggerDownload, UnsplashError } from '../services/unsplash';
import { extractSearchQuery } from '../services/imageQueryExtractor';
import { extractTtsContent } from '../lib/html-utils';
import type { z } from 'zod';

/**
 * Filter result type returned by domain validators
 */
interface FilterResult {
  valid: unknown[];
  rejected: Array<{ card: unknown; errors: string[] }>;
  unsuitable: unknown[];
  warnings?: string[];
}

/**
 * Enhancement domain configuration type for type-safe dispatch
 */
interface EnhanceDomainConfig {
  buildSystemPrompt: () => string;
  buildUserMessage: (
    cards: Array<{
      id: string;
      front: string;
      back: string;
      existing_tags: string[];
      existing_notes: string;
    }>,
    enhancements: {
      add_context: boolean;
      add_tags: boolean;
      fix_formatting: boolean;
    },
  ) => string;
  promptVersion: string;
}

/**
 * Domain configuration type for type-safe dispatch
 */
interface DomainConfig {
  buildSystemPrompt: () => string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  buildUserMessage: (content: string, options: any) => string;
  promptVersion: string;
  zodSchema: z.ZodTypeAny;
  validateAndFilter: (output: unknown) => FilterResult;
}

/**
 * Get domain-specific configuration for prompt building, parsing, and validation
 */
function getDomainConfig(domain: CardDomain, hookKey?: string): DomainConfig {
  switch (domain) {
    case 'lang': {
      const subHook = getHook('lang', hookKey ?? 'ja') as LangHook;
      const schema = buildLangOutputSchema(subHook);
      return {
        buildSystemPrompt: () => buildMasterPrompt(LANG_DOMAIN_HOOK, subHook, schema),
        buildUserMessage: (content: string, options: { max_cards: number; card_style: string; difficulty: string; include_context: boolean }) =>
          buildLangHookUserMessage(content, subHook, options),
        promptVersion: '2.0.0',
        zodSchema: LANGv2GenerateOutputSchema,
        validateAndFilter: (output): FilterResult => {
          const parsed = LANGv2GenerateOutputSchema.parse(output);
          return filterAndValidateLANGv2Cards(parsed, subHook);
        },
      };
    }
    case 'general':
      return {
        buildSystemPrompt: buildGeneralSystemPrompt,
        buildUserMessage: buildGeneralUserMessage,
        promptVersion: GENERAL_PROMPT_VERSION,
        zodSchema: GeneralGenerateOutputSchema,
        validateAndFilter: (output): FilterResult => {
          const parsed = GeneralGenerateOutputSchema.parse(output);
          const result = filterAndValidateGeneralCards(parsed);
          return { ...result, warnings: [] };
        },
      };
    case 'med':
      return {
        buildSystemPrompt: buildMedSystemPrompt,
        buildUserMessage: buildMedUserMessage,
        promptVersion: MED_PROMPT_VERSION,
        zodSchema: MedGenerateOutputSchema,
        validateAndFilter: (output): FilterResult => {
          const parsed = MedGenerateOutputSchema.parse(output);
          return filterAndValidateMedCards(parsed);
        },
      };
    case 'stem-m':
      return {
        buildSystemPrompt: buildStemMSystemPrompt,
        buildUserMessage: buildStemMUserMessage,
        promptVersion: STEM_M_PROMPT_VERSION,
        zodSchema: StemMGenerateOutputSchema,
        validateAndFilter: (output): FilterResult => {
          const parsed = StemMGenerateOutputSchema.parse(output);
          return filterAndValidateStemMCards(parsed);
        },
      };
    case 'stem-cs':
      return {
        buildSystemPrompt: buildStemCSSystemPrompt,
        buildUserMessage: buildStemCSUserMessage,
        promptVersion: STEM_CS_PROMPT_VERSION,
        zodSchema: StemCSGenerateOutputSchema,
        validateAndFilter: (output): FilterResult => {
          const parsed = StemCSGenerateOutputSchema.parse(output);
          return filterAndValidateStemCSCards(parsed);
        },
      };
    case 'fin':
      return {
        buildSystemPrompt: buildFinSystemPrompt,
        buildUserMessage: buildFinUserMessage,
        promptVersion: FIN_PROMPT_VERSION,
        zodSchema: FinGenerateOutputSchema,
        validateAndFilter: (output): FilterResult => {
          const parsed = FinGenerateOutputSchema.parse(output);
          return filterAndValidateFinCards(parsed);
        },
      };
    case 'law':
      return {
        buildSystemPrompt: buildLawSystemPrompt,
        buildUserMessage: buildLawUserMessage,
        promptVersion: LAW_PROMPT_VERSION,
        zodSchema: LawGenerateOutputSchema,
        validateAndFilter: (output): FilterResult => {
          const parsed = LawGenerateOutputSchema.parse(output);
          return filterAndValidateLawCards(parsed);
        },
      };
    case 'arts':
      return {
        buildSystemPrompt: buildArtsSystemPrompt,
        buildUserMessage: buildArtsUserMessage,
        promptVersion: ARTS_PROMPT_VERSION,
        zodSchema: ArtsGenerateOutputSchema,
        validateAndFilter: (output): FilterResult => {
          const parsed = ArtsGenerateOutputSchema.parse(output);
          return filterAndValidateArtsCards(parsed);
        },
      };
    case 'skill':
      return {
        buildSystemPrompt: buildSkillSystemPrompt,
        buildUserMessage: buildSkillUserMessage,
        promptVersion: SKILL_PROMPT_VERSION,
        zodSchema: SkillGenerateOutputSchema,
        validateAndFilter: (output): FilterResult => {
          const parsed = SkillGenerateOutputSchema.parse(output);
          return filterAndValidateSkillCards(parsed);
        },
      };
    case 'mem':
      return {
        buildSystemPrompt: buildMemSystemPrompt,
        buildUserMessage: buildMemUserMessage,
        promptVersion: MEM_PROMPT_VERSION,
        zodSchema: MemGenerateOutputSchema,
        validateAndFilter: (output): FilterResult => {
          const parsed = MemGenerateOutputSchema.parse(output);
          return filterAndValidateMemCards(parsed);
        },
      };
  }
}

/**
 * Get domain-specific configuration for enhancement prompts.
 * All 10 domains have dedicated enhancement prompts. The generic
 * enhance prompt is used as a fallback for safety.
 */
function getEnhanceDomainConfig(domain: CardDomain): EnhanceDomainConfig {
  switch (domain) {
    case 'lang':
      return {
        buildSystemPrompt: buildEnhanceLangSystemPrompt,
        buildUserMessage: buildEnhanceLangUserMessage,
        promptVersion: ENHANCE_LANG_PROMPT_VERSION,
      };
    case 'med':
      return {
        buildSystemPrompt: buildEnhanceMedSystemPrompt,
        buildUserMessage: buildEnhanceMedUserMessage,
        promptVersion: ENHANCE_MED_PROMPT_VERSION,
      };
    case 'general':
      return {
        buildSystemPrompt: buildEnhanceGeneralSystemPrompt,
        buildUserMessage: buildEnhanceGeneralUserMessage,
        promptVersion: ENHANCE_GENERAL_PROMPT_VERSION,
      };
    case 'stem-m':
      return {
        buildSystemPrompt: buildEnhanceStemMSystemPrompt,
        buildUserMessage: buildEnhanceStemMUserMessage,
        promptVersion: ENHANCE_STEM_M_PROMPT_VERSION,
      };
    case 'stem-cs':
      return {
        buildSystemPrompt: buildEnhanceStemCSSystemPrompt,
        buildUserMessage: buildEnhanceStemCSUserMessage,
        promptVersion: ENHANCE_STEM_CS_PROMPT_VERSION,
      };
    case 'fin':
      return {
        buildSystemPrompt: buildEnhanceFinSystemPrompt,
        buildUserMessage: buildEnhanceFinUserMessage,
        promptVersion: ENHANCE_FIN_PROMPT_VERSION,
      };
    case 'law':
      return {
        buildSystemPrompt: buildEnhanceLawSystemPrompt,
        buildUserMessage: buildEnhanceLawUserMessage,
        promptVersion: ENHANCE_LAW_PROMPT_VERSION,
      };
    case 'arts':
      return {
        buildSystemPrompt: buildEnhanceArtsSystemPrompt,
        buildUserMessage: buildEnhanceArtsUserMessage,
        promptVersion: ENHANCE_ARTS_PROMPT_VERSION,
      };
    case 'skill':
      return {
        buildSystemPrompt: buildEnhanceSkillSystemPrompt,
        buildUserMessage: buildEnhanceSkillUserMessage,
        promptVersion: ENHANCE_SKILL_PROMPT_VERSION,
      };
    case 'mem':
      return {
        buildSystemPrompt: buildEnhanceMemSystemPrompt,
        buildUserMessage: buildEnhanceMemUserMessage,
        promptVersion: ENHANCE_MEM_PROMPT_VERSION,
      };
    default:
      return {
        buildSystemPrompt: buildEnhanceSystemPrompt,
        buildUserMessage: buildEnhanceUserMessage,
        promptVersion: ENHANCE_PROMPT_VERSION,
      };
  }
}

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
 * Supports LANG (Japanese-English), GENERAL, and MED domains.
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

  const { content, domain, product_source, options, hook_key } = parsed.data;

  // 2. Get domain configuration
  let domainConfig: DomainConfig;
  try {
    domainConfig = getDomainConfig(domain, hook_key);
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

  // 3. Check usage allowance
  const supabase = createSupabaseAdminClient(c.env);
  const freeTierEnabled = c.env.FREE_TIER_ENABLED === 'true';

  if (freeTierEnabled) {
    let usageCheck;
    try {
      usageCheck = await canGenerateCards(userId, options.max_cards, supabase);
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

  // 4. Build prompt using domain configuration
  const systemPrompt = domainConfig.buildSystemPrompt();
  const userMessage = domainConfig.buildUserMessage(content, options);

  // 5. Call Claude
  let claudeResponse;
  try {
    claudeResponse = await generateCompletion(
      {
        systemPrompt,
        userContent: userMessage,
        promptVersion: domainConfig.promptVersion,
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
  let rawOutput: unknown;
  try {
    // Strip markdown code fences if present
    let responseContent = claudeResponse.content.trim();
    if (responseContent.startsWith('```')) {
      responseContent = responseContent.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    }
    rawOutput = JSON.parse(responseContent);
  } catch {
    console.error(
      JSON.stringify({
        event: 'malformed_claude_output',
        request_id: requestId,
        prompt_version: domainConfig.promptVersion,
        domain,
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

  // 7. Validate with domain-specific Zod schema
  const zodResult = domainConfig.zodSchema.safeParse(rawOutput);
  if (!zodResult.success) {
    console.error(
      JSON.stringify({
        event: 'claude_output_validation_failed',
        request_id: requestId,
        prompt_version: domainConfig.promptVersion,
        domain,
        zod_errors: zodResult.error.issues,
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

  // 8. Post-process validation using domain-specific validator
  const { valid, rejected, unsuitable, warnings: validationWarnings = [] } =
    domainConfig.validateAndFilter(zodResult.data);

  // 9. Record usage (only count valid cards, non-fatal)
  const totalTokens = claudeResponse.usage.inputTokens + claudeResponse.usage.outputTokens;
  await recordUsage(
    userId,
    'generate',
    product_source,
    (valid as unknown[]).length,
    totalTokens,
    supabase,
  );

  // 10. Get updated usage status (best-effort — don't discard generated cards on failure)
  let freeRemaining: number | null = null;
  if (freeTierEnabled) {
    try {
      const usageStatus = await getUserUsageStatus(userId, supabase);
      freeRemaining = usageStatus.freeCardsRemaining;
    } catch {
      // DB read failed — return cards with free_remaining: null rather than 503
      freeRemaining = null;
    }
  }

  // 11. Return response
  return c.json({
    request_id: requestId,
    cards: valid,
    ...(rejected.length > 0 ? { rejected } : {}),
    ...(unsuitable.length > 0 ? { unsuitable_content: unsuitable } : {}),
    usage: {
      cards_generated: (valid as unknown[]).length,
      cards_rejected: rejected.length,
      free_remaining: freeRemaining,
      tokens_used: totalTokens,
    },
    warnings: validationWarnings,
  });
});

/**
 * POST /cards/enhance
 *
 * Enhance existing flashcards with AI-generated context, tags, formatting fixes,
 * TTS audio, and images.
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

  const { cards, product_source, domain, enhancements } = parsed.data;

  // Get domain-specific enhancement configuration
  const enhanceDomainConfig = getEnhanceDomainConfig(domain);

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

  const supabase = createSupabaseAdminClient(c.env);
  const hasClaudeEnhancement =
    enhancements.add_context || enhancements.add_tags || enhancements.fix_formatting;

  // 4. Process Claude enhancements if requested
  let enhancedCards: EnhancedCardResponse[];
  let failedCards: FailedCardOutput[] = [];
  let totalTokens = 0;

  if (hasClaudeEnhancement) {
    // Build prompt using domain-specific configuration
    const systemPrompt = enhanceDomainConfig.buildSystemPrompt();
    const userMessage = enhanceDomainConfig.buildUserMessage(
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
          promptVersion: enhanceDomainConfig.promptVersion,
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

    // Parse Claude output
    let outputParsed;
    try {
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
          prompt_version: enhanceDomainConfig.promptVersion,
          domain,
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
          prompt_version: enhanceDomainConfig.promptVersion,
          domain,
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

    // Process enhancements (validate, merge)
    const result = processEnhancementOutput(outputParsed.data, cards);
    enhancedCards = result.enhanced;
    failedCards = result.failed;
    totalTokens = claudeResponse.usage.inputTokens + claudeResponse.usage.outputTokens;

    // Record Claude usage
    await recordUsage(userId, 'enhance', product_source, enhancedCards.length, totalTokens, supabase);
  } else {
    // No Claude enhancements — start with original card data
    enhancedCards = cards.map((card) => ({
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
      image_search_query: null,
    }));
  }

  // 5. Process TTS if requested (parallel with Promise.allSettled)
  let totalTTSCharacters = 0;
  if (enhancements.add_tts) {
    const { tts_voice: voice, tts_language: language } = enhancements;

    // Build TTS tasks for all cards (front and back)
    const ttsTasks = enhancedCards.flatMap((card) => {
      const tasks: Array<{
        card: EnhancedCardResponse;
        field: 'front' | 'back';
        text: string;
      }> = [];

      const frontText = extractTtsContent(card.front).slice(0, 500);
      if (frontText.length > 0) {
        tasks.push({ card, field: 'front', text: frontText });
      }

      const backText = extractTtsContent(card.back).slice(0, 500);
      if (backText.length > 0) {
        tasks.push({ card, field: 'back', text: backText });
      }

      return tasks;
    });

    // Execute all TTS requests in parallel
    const ttsResults = await Promise.allSettled(
      ttsTasks.map(async ({ card, field, text }) => {
        const result = await generateTTS(
          { text, voice, language, requestId },
          c.env,
        );
        return { card, field, result };
      }),
    );

    // Process results and update cards
    for (const settledResult of ttsResults) {
      if (settledResult.status === 'fulfilled') {
        const { card, field, result } = settledResult.value;
        if (field === 'front') {
          card.tts_front_url = result.url;
        } else {
          card.tts_back_url = result.url;
        }
        totalTTSCharacters += result.characterCount;

        // Record TTS usage (characterCount = 0 for cache hit)
        await recordUsage(userId, 'tts', product_source, 0, result.characterCount, supabase);
      } else {
        // Log failure but continue
        const error = settledResult.reason;
        if (error instanceof TTSError) {
          console.error(JSON.stringify({
            event: 'tts_generation_failed',
            request_id: requestId,
            error_code: error.code,
          }));
        } else {
          console.error(JSON.stringify({
            event: 'tts_generation_failed',
            request_id: requestId,
            error: error instanceof Error ? error.message : 'Unknown error',
          }));
        }
      }
    }
  }

  // 6. Process images if requested (parallel with Promise.allSettled)
  if (enhancements.add_images) {
    // Execute all image searches in parallel
    const imageResults = await Promise.allSettled(
      enhancedCards.map(async (card) => {
        const searchQuery = card.image_search_query
          ? card.image_search_query.slice(0, 100)
          : await extractSearchQuery(extractTtsContent(card.front), requestId, c.env);
        const imageResult = await searchImages({ query: searchQuery, requestId }, c.env);
        return { card, imageResult };
      }),
    );

    // Process results and update cards
    for (const settledResult of imageResults) {
      if (settledResult.status === 'fulfilled') {
        const { card, imageResult } = settledResult.value;
        if (imageResult) {
          card.image_url = imageResult.url;
          card.image_attribution = imageResult.attribution;

          // Trigger download for Unsplash ToS compliance (fire-and-forget)
          triggerDownload(imageResult.downloadLocation, c.env);

          // Record image usage
          await recordUsage(userId, 'image', product_source, 1, 0, supabase);
        }
      } else {
        // Log failure but continue
        const error = settledResult.reason;
        if (error instanceof UnsplashError) {
          console.error(JSON.stringify({
            event: 'image_search_failed',
            request_id: requestId,
            error_code: error.code,
          }));
        } else {
          console.error(JSON.stringify({
            event: 'image_search_failed',
            request_id: requestId,
            error: error instanceof Error ? error.message : 'Unknown error',
          }));
        }
      }
    }
  }

  // 7. Return response
  return c.json({
    request_id: requestId,
    enhanced_cards: enhancedCards,
    failed_cards: failedCards as FailedCardOutput[],
    usage: {
      cards_enhanced: enhancedCards.length,
      tts_characters: totalTTSCharacters,
      cost_cents: 0, // Calculated by billing system
    },
  });
});
