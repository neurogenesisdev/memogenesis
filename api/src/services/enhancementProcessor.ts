import type {
  EnhancedCardOutput,
  EnhancedCardResponse,
  EnhanceClaudeOutput,
  FailedCardOutput,
  InputCard,
} from '../lib/validation/enhance';

export interface CardValidationResult {
  valid: boolean;
  errors: string[];
}

export interface ProcessEnhancementResult {
  enhanced: EnhancedCardResponse[];
  failed: FailedCardOutput[];
}

const MAX_CONTEXT_NOTES_LENGTH = 200;

// Valid tag pattern: lowercase, no spaces, valid `::` hierarchy
// Examples: "biology", "science::physics", "jlpt::n5", "capital-city"
const TAG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*(::([a-z0-9]+(-[a-z0-9]+)*))*$/;

/**
 * Validates a single enhanced card from Claude output.
 *
 * Checks:
 * - context_notes does not exceed 200 characters
 * - suggested_tags follow format rules (lowercase, no spaces, valid hierarchy)
 */
export function validateEnhancedCard(card: EnhancedCardOutput): CardValidationResult {
  const errors: string[] = [];

  // Check context_notes length
  if (card.context_notes.length > MAX_CONTEXT_NOTES_LENGTH) {
    errors.push(`context_notes exceeds ${MAX_CONTEXT_NOTES_LENGTH} character limit (got ${card.context_notes.length})`);
  }

  // Validate tag format for each suggested tag
  for (const tag of card.suggested_tags) {
    if (!tag) {
      errors.push('Empty tag detected');
      continue;
    }

    // Check for uppercase
    if (tag !== tag.toLowerCase()) {
      errors.push(`Tag "${tag}" contains uppercase characters — must be lowercase`);
      continue;
    }

    // Check for spaces
    if (tag.includes(' ')) {
      errors.push(`Tag "${tag}" contains spaces — use hyphens instead`);
      continue;
    }

    // Check overall pattern (allows hierarchies like "science::biology")
    if (!TAG_PATTERN.test(tag)) {
      errors.push(`Tag "${tag}" has invalid format — must match pattern like "topic", "parent::child", or "multi-word"`);
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Merges Claude enhancement output with original card data.
 *
 * - Merges suggested_tags with existing_tags (deduplicated)
 * - Appends context_notes to existing_notes with separator
 * - Sets media URLs to null (Phase 4 placeholder)
 */
export function mergeEnhancements(
  claudeOutput: EnhancedCardOutput,
  originalCard: InputCard,
): EnhancedCardResponse {
  // Merge and dedupe tags
  const allTags = [...originalCard.existing_tags, ...claudeOutput.suggested_tags];
  const uniqueTags = [...new Set(allTags)];

  // Append context_notes to existing_notes
  let notes: string;
  if (originalCard.existing_notes && claudeOutput.context_notes) {
    // Both exist: append with separator
    notes = `${originalCard.existing_notes}\n\n---\n${claudeOutput.context_notes}`;
  } else if (claudeOutput.context_notes) {
    // Only context_notes exists (no leading separator)
    notes = claudeOutput.context_notes;
  } else {
    // No new context, keep existing
    notes = originalCard.existing_notes;
  }

  return {
    id: claudeOutput.id,
    front: claudeOutput.front,
    back: claudeOutput.back,
    tags: uniqueTags,
    notes,
    skipped_enhancements: claudeOutput.skipped_enhancements,
    tts_front_url: null,
    tts_back_url: null,
    tts_answer_url: null,
    tts_example_url: null,
    image_url: null,
    image_attribution: null,
    image_search_query: claudeOutput.image_search_query,
  };
}

/**
 * Processes Claude enhancement output, validating and merging all cards.
 *
 * - Validates each enhanced card
 * - Builds input card lookup map by id
 * - Merges enhancements for valid cards
 * - Collects failed cards (from Claude output + validation failures)
 */
export function processEnhancementOutput(
  claudeOutput: EnhanceClaudeOutput,
  inputCards: InputCard[],
): ProcessEnhancementResult {
  // Build lookup map for original cards
  const inputCardMap = new Map<string, InputCard>();
  for (const card of inputCards) {
    inputCardMap.set(card.id, card);
  }

  const enhanced: EnhancedCardResponse[] = [];
  const failed: FailedCardOutput[] = [];

  // Process enhanced cards from Claude
  for (const claudeCard of claudeOutput.enhanced_cards) {
    // Find the original card
    const originalCard = inputCardMap.get(claudeCard.id);
    if (!originalCard) {
      // Card ID mismatch — treat as failure
      failed.push({
        id: claudeCard.id,
        error: `Card ID "${claudeCard.id}" not found in original request`,
      });
      continue;
    }

    // Validate the enhanced card
    const validation = validateEnhancedCard(claudeCard);
    if (!validation.valid) {
      failed.push({
        id: claudeCard.id,
        error: `Validation failed: ${validation.errors.join('; ')}`,
      });
      continue;
    }

    // Merge enhancements
    const mergedCard = mergeEnhancements(claudeCard, originalCard);
    enhanced.push(mergedCard);
  }

  // Add cards that Claude explicitly failed
  for (const failedCard of claudeOutput.failed_cards) {
    failed.push(failedCard);
  }

  // Detect cards that Claude silently dropped (not in enhanced or failed)
  const accountedIds = new Set<string>([
    ...claudeOutput.enhanced_cards.map((c) => c.id),
    ...claudeOutput.failed_cards.map((c) => c.id),
  ]);
  for (const inputCard of inputCards) {
    if (!accountedIds.has(inputCard.id)) {
      console.error('[enhancement] Card silently dropped by Claude', {
        cardId: inputCard.id,
        inputCount: inputCards.length,
        enhancedCount: claudeOutput.enhanced_cards.length,
        failedCount: claudeOutput.failed_cards.length,
      });
      failed.push({
        id: inputCard.id,
        error: 'Card was not returned by AI (silently dropped)',
      });
    }
  }

  return { enhanced, failed };
}
