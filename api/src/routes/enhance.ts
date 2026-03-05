import { Hono } from 'hono';
import type { Env, Variables } from '../types';
import {
  EnhanceRequestSchema,
  EnhanceClaudeOutputSchema,
  type EnhancedCardResponse,
  type FailedCardOutput,
} from '../lib/validation/enhance';
import { generateCompletion, ClaudeError } from '../services/claude';
import { recordUsage } from '../services/usage';
import { processEnhancementOutput } from '../services/enhancementProcessor';
import { createSupabaseAdminClient } from '../lib/supabase';
import { getEnhancementConfig } from '../lib/prompts/enhancement';
import { rateLimit } from '../middleware/rateLimit';
import { tieredRateLimit } from '../middleware/tieredRateLimit';
import { generateTTS, TTSError } from '../services/tts';
import { searchImages, triggerDownload, UnsplashError } from '../services/unsplash';
import { extractSearchQuery } from '../services/imageQueryExtractor';
import { extractTtsContent, extractBackTtsSections, stripHtmlTags, redactClozeForTts } from '../lib/htmlUtils';

/**
 * Extract the primary term from a card's HTML content.
 * Uses fc-word for structured HTML, falls back to full stripped text.
 */
function extractPrimaryTerm(html: string): string {
  const match = html.match(/<div[^>]*class="fc-word"[^>]*>([\s\S]*?)<\/div>/);
  if (match?.[1]) return stripHtmlTags(match[1]).trim().toLowerCase();
  return stripHtmlTags(html).trim().toLowerCase();
}

/**
 * Group cards that are content-pairs (Basic + Basic Reverse).
 * Uses fc-word extraction for structured HTML, substring matching for detection.
 * Returns array of groups — each group shares one Unsplash call.
 */
function groupPairedCards(cards: EnhancedCardResponse[]): EnhancedCardResponse[][] {
  const used = new Set<number>();
  const groups: EnhancedCardResponse[][] = [];

  for (let i = 0; i < cards.length; i++) {
    const cardI = cards[i];
    if (!cardI || used.has(i)) continue;
    const group: EnhancedCardResponse[] = [cardI];
    used.add(i);

    const termI = extractPrimaryTerm(cardI.front);
    if (termI.length < 2) { groups.push(group); continue; }

    for (let j = i + 1; j < cards.length; j++) {
      const cardJ = cards[j];
      if (!cardJ || used.has(j)) continue;
      const termJ = extractPrimaryTerm(cardJ.front);
      if (termJ.length < 2) continue;

      // Cross-containment: A's front term in B's back AND B's front term in A's back
      const backI = stripHtmlTags(cardI.back).toLowerCase();
      const backJ = stripHtmlTags(cardJ.back).toLowerCase();

      if (backJ.includes(termI) && backI.includes(termJ) && termI !== termJ) {
        group.push(cardJ);
        used.add(j);
      }
    }
    groups.push(group);
  }
  return groups;
}

export const enhanceRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>();

// Rate limit: 10 requests per minute for card enhancement
enhanceRoutes.use('/enhance', rateLimit({ maxRequests: 10, windowMs: 60_000, handler: 'enhance' }));
// Tiered rate limit: daily operation cap
enhanceRoutes.use('/enhance', tieredRateLimit({ type: 'operation' }));

/**
 * POST /cards/enhance
 *
 * Enhance existing flashcards with AI-generated context, tags, formatting fixes,
 * TTS audio, and images.
 */
enhanceRoutes.post('/enhance', async (c) => {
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
  const enhanceDomainConfig = getEnhancementConfig(domain);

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
          raw_preview: claudeResponse.content.slice(0, 200),
        }),
      );
      return c.json(
        {
          request_id: requestId,
          error: 'Card enhancement failed: malformed AI response. Please try again.',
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
          error: 'Card enhancement failed: output did not match expected schema. Please try again.',
          code: 'INTERNAL_ERROR',
        },
        500,
      );
    }

    // Process enhancements (validate, merge)
    const result = processEnhancementOutput(outputParsed.data, cards);
    enhancedCards = result.enhanced;
    failedCards = result.failed;
    const totalTokens = claudeResponse.usage.inputTokens + claudeResponse.usage.outputTokens;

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
      tts_answer_url: null,
      tts_example_url: null,
      image_url: null,
      image_attribution: null,
      image_search_query: null,
    }));
  }

  // 5. Process TTS if requested (parallel with Promise.allSettled)
  let totalTTSCharacters = 0;
  if (enhancements.add_tts) {
    // LANG domain: override voice and speed for better non-English pronunciation
    const voice = domain === 'lang' ? 'nova' as const : enhancements.tts_voice;
    const speed = domain === 'lang' ? 0.85 : enhancements.tts_speed;
    const { tts_language: language } = enhancements;

    // Build card_type lookup from input cards
    const cardTypeMap = new Map<string, string>();
    for (const card of cards) {
      cardTypeMap.set(card.id, card.card_type);
    }

    // Build TTS tasks for all cards (front + per-section back)
    // Skip front TTS for cloze cards — reading the front aloud would reveal the answer
    const ttsTasks = enhancedCards.flatMap((card) => {
      const tasks: Array<{
        card: EnhancedCardResponse;
        field: 'front' | 'answer' | 'example';
        text: string;
      }> = [];

      const isCloze = cardTypeMap.get(card.id) === 'cloze';

      if (!isCloze) {
        const frontText = extractTtsContent(card.front, domain).slice(0, 500);
        if (frontText.length > 0) {
          tasks.push({ card, field: 'front', text: frontText });
        }
      } else {
        // Cloze front: redact answers so TTS reads "blank" instead of the answer
        const redactedFront = redactClozeForTts(card.front);
        const frontText = extractTtsContent(redactedFront, domain).slice(0, 500);
        if (frontText.length > 0) {
          tasks.push({ card, field: 'front', text: frontText });
        }
      }

      const { answer: answerText, example: exampleText } = extractBackTtsSections(card.back, domain);
      if (answerText.length > 0) {
        tasks.push({ card, field: 'answer', text: answerText.slice(0, 500) });
      }
      if (exampleText.length > 0) {
        tasks.push({ card, field: 'example', text: exampleText.slice(0, 500) });
      }

      return tasks;
    });

    // Execute all TTS requests in parallel
    const ttsResults = await Promise.allSettled(
      ttsTasks.map(async ({ card, field, text }) => {
        const result = await generateTTS(
          { text, voice, language, speed, requestId },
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
        } else if (field === 'answer') {
          card.tts_answer_url = result.url;
        } else if (field === 'example') {
          card.tts_example_url = result.url;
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

  // 6. Process images if requested (group paired cards → one Unsplash call per group)
  if (enhancements.add_images) {
    const groups = groupPairedCards(enhancedCards);

    const imageResults = await Promise.allSettled(
      groups.map(async (group) => {
        // group always has at least one element (from groupPairedCards)
        const representative = group[0]!;
        const searchQuery = representative.image_search_query
          ? representative.image_search_query.slice(0, 100)
          : await extractSearchQuery(
              extractTtsContent(representative.front, domain),
              requestId,
              c.env,
            );

        console.warn(JSON.stringify({
          event: 'image_query_resolved',
          request_id: requestId,
          card_ids: group.map((gc) => gc.id),
          query: searchQuery,
          query_source: representative.image_search_query ? 'claude' : 'fallback',
          group_size: group.length,
        }));

        const imageResult = await searchImages({ query: searchQuery, requestId }, c.env);
        return { group, imageResult, searchQuery };
      }),
    );

    for (const settledResult of imageResults) {
      if (settledResult.status === 'fulfilled') {
        const { group, imageResult, searchQuery } = settledResult.value;
        if (imageResult) {
          for (const card of group) {
            card.image_url = imageResult.url;
            card.image_attribution = imageResult.attribution;
            card.image_search_query = searchQuery;
          }
          c.executionCtx.waitUntil(triggerDownload(imageResult.downloadLocation, c.env));

          for (const card of group) {
            await recordUsage(userId, 'image', product_source, 1, 0, supabase);
            console.warn(JSON.stringify({
              event: 'image_attached',
              request_id: requestId,
              card_id: card.id,
              query: searchQuery,
              image_url: imageResult.url,
            }));
          }
        } else {
          for (const card of group) {
            console.warn(JSON.stringify({
              event: 'image_no_results',
              request_id: requestId,
              card_id: card.id,
              query: searchQuery,
            }));
          }
        }
      } else {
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
    detected_language: null,
    enhanced_cards: enhancedCards,
    failed_cards: failedCards as FailedCardOutput[],
    usage: {
      cards_enhanced: enhancedCards.length,
      tts_characters: totalTTSCharacters,
      cost_cents: 0, // Calculated by billing system
    },
  });
});
