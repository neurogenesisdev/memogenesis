import type { LANGCard, LANGGenerateOutput, UnsuitableContent } from '../lib/validation/cards';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates a single LANG flashcard against quality thresholds and format rules.
 *
 * Checks:
 * - Confidence score thresholds (atomicity >= 0.7, self_contained >= 0.7)
 * - Required source_quote field
 * - Required reading and register in lang_metadata
 * - Example sentence required for vocab/expression cards
 * - No inline furigana in front/back fields
 * - Cloze syntax for cloze cards
 */
export function validateLANGCard(card: LANGCard): ValidationResult {
  const errors: string[] = [];

  // Confidence thresholds
  if (card.confidence_scores.atomicity < 0.7) {
    errors.push('Atomicity score below 0.7 threshold');
  }
  if (card.confidence_scores.self_contained < 0.7) {
    errors.push('Self-containment score below 0.7 threshold');
  }

  // Required source quote
  if (!card.source_quote || card.source_quote.length < 10) {
    errors.push('Missing or insufficient source quote');
  }

  // Required metadata fields
  if (!card.lang_metadata.reading) {
    errors.push('Missing reading field');
  }
  if (!card.lang_metadata.register) {
    errors.push('Missing register marking');
  }

  // Vocab and expression cards require example sentences
  if (card.lang_metadata.word_type !== 'grammar') {
    if (!card.lang_metadata.example_sentence) {
      errors.push('Vocabulary/expression card missing example sentence');
    }
  }

  // Inline reading detection: parenthesized kana in front/back
  // Matches patterns like (たべる) or （たべる） containing hiragana/katakana
  const inlineReadingPattern = /[(\uff08][ぁ-んァ-ヴー]+[)\uff09]/;
  if (inlineReadingPattern.test(card.front)) {
    errors.push('Inline reading detected in front field — use lang_metadata.reading instead');
  }
  if (inlineReadingPattern.test(card.back)) {
    errors.push('Inline reading detected in back field — use lang_metadata.reading instead');
  }

  // Cloze syntax validation
  if (card.card_type === 'cloze') {
    if (!/\{\{c1::.*?\}\}/.test(card.front)) {
      errors.push('Cloze card missing {{c1::...}} deletion in front field');
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Filters and validates all cards from a Claude LANG generation output.
 * Returns valid cards, rejected cards with reasons, and unsuitable content.
 */
export function filterAndValidateCards(output: LANGGenerateOutput): {
  valid: LANGCard[];
  rejected: Array<{ card: LANGCard; errors: string[] }>;
  unsuitable: UnsuitableContent[];
} {
  const valid: LANGCard[] = [];
  const rejected: Array<{ card: LANGCard; errors: string[] }> = [];

  for (const card of output.cards) {
    const result = validateLANGCard(card);
    if (result.valid) {
      valid.push(card);
    } else {
      rejected.push({ card, errors: result.errors });
    }
  }

  return { valid, rejected, unsuitable: output.unsuitable_content };
}
