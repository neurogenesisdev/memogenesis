import type {
  LANGCard,
  LANGGenerateOutput,
  UnsuitableContent,
  GeneralCard,
  GeneralGenerateOutput,
  GeneralUnsuitableContent,
  MedCard,
  MedGenerateOutput,
  MedUnsuitableContent,
} from '../lib/validation/cards';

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

// ---------------------------------------------------------------------------
// GENERAL domain validators
// ---------------------------------------------------------------------------

/**
 * Validates a single GENERAL flashcard against quality thresholds and format rules.
 *
 * Checks:
 * - Confidence score thresholds (atomicity >= 0.7, self_contained >= 0.7)
 * - Required source_quote field (minimum 10 characters)
 * - Answer length (max 20 words hard limit)
 * - Context leakage detection ("this", "that", "the above", etc.)
 * - Cloze syntax for cloze cards
 */
export function validateGeneralCard(card: GeneralCard): ValidationResult {
  const errors: string[] = [];

  // Confidence thresholds
  if (card.confidence_scores.atomicity < 0.7) {
    errors.push(`Atomicity score ${card.confidence_scores.atomicity} is below 0.7 threshold`);
  }
  if (card.confidence_scores.self_contained < 0.7) {
    errors.push(
      `Self-contained score ${card.confidence_scores.self_contained} is below 0.7 threshold`,
    );
  }

  // Required source quote
  if (!card.source_quote || card.source_quote.length < 10) {
    errors.push('Source quote is missing or too short');
  }

  // Answer length check
  const wordCount = card.back.split(/\s+/).length;
  if (wordCount > 20) {
    errors.push(`Answer is ${wordCount} words, exceeding 20-word hard limit`);
  }

  // Context leakage detection
  const contextLeaks = /\b(this|that|the above|as mentioned|it)\b/i;
  if (contextLeaks.test(card.front)) {
    errors.push('Question may not be self-contained (contains "this", "that", etc.)');
  }

  // Cloze syntax validation
  if (card.card_type === 'cloze') {
    const clozePattern = /\{\{c\d+::.*?\}\}/;
    if (!clozePattern.test(card.front)) {
      errors.push('Cloze card missing valid cloze syntax {{c1::...}}');
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Filters and validates all cards from a Claude GENERAL generation output.
 * Returns valid cards, rejected cards with reasons, and unsuitable content.
 */
export function filterAndValidateGeneralCards(output: GeneralGenerateOutput): {
  valid: GeneralCard[];
  rejected: Array<{ card: GeneralCard; errors: string[] }>;
  unsuitable: GeneralUnsuitableContent[];
} {
  const valid: GeneralCard[] = [];
  const rejected: Array<{ card: GeneralCard; errors: string[] }> = [];

  for (const card of output.cards) {
    const result = validateGeneralCard(card);
    if (result.valid) {
      valid.push(card);
    } else {
      rejected.push({ card, errors: result.errors });
    }
  }

  return { valid, rejected, unsuitable: output.unsuitable_content };
}

// ---------------------------------------------------------------------------
// MED domain validators
// ---------------------------------------------------------------------------

/**
 * Validates a single MED flashcard against quality thresholds and format rules.
 *
 * Checks:
 * - Confidence score thresholds (atomicity >= 0.7, self_contained >= 0.7)
 * - Required source_quote field (minimum 10 characters)
 * - Answer length (max 20 words hard limit, relaxed for drug summary cards)
 * - Context leakage detection ("this patient", "the drug above", etc.)
 * - Cloze syntax for cloze cards
 * - Drug class presence for pharmacology drug cards
 */
export function validateMedCard(card: MedCard): ValidationResult & { warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Confidence thresholds
  if (card.confidence_scores.atomicity < 0.7) {
    errors.push(`Atomicity score ${card.confidence_scores.atomicity} is below 0.7 threshold`);
  }
  if (card.confidence_scores.self_contained < 0.7) {
    errors.push(
      `Self-contained score ${card.confidence_scores.self_contained} is below 0.7 threshold`,
    );
  }

  // Required source quote
  if (!card.source_quote || card.source_quote.length < 10) {
    errors.push('Source quote is missing or too short');
  }

  // Answer length check (more lenient for drug summary cards)
  const wordCount = card.back.split(/\s+/).length;
  const isDrugSummary = card.med_metadata.card_subtype === 'drug_card' && card.back.includes('•');

  if (!isDrugSummary && wordCount > 20) {
    errors.push(`Answer is ${wordCount} words, exceeding 20-word hard limit`);
  }
  if (!isDrugSummary && wordCount > 15 && wordCount <= 20) {
    warnings.push(`Answer is ${wordCount} words (soft limit is 15)`);
  }

  // Context leakage detection
  const contextLeaks = /\b(this patient|the drug above|as mentioned|the above)\b/i;
  if (contextLeaks.test(card.front)) {
    errors.push('Question may not be self-contained');
  }

  // Cloze syntax validation
  if (card.card_type === 'cloze') {
    const clozePattern = /\{\{c\d+::.*?\}\}/;
    if (!clozePattern.test(card.front)) {
      errors.push('Cloze card missing valid cloze syntax {{c1::...}}');
    }

    // Warn if cloze used for clinical reasoning
    if (card.med_metadata.card_subtype === 'vignette_card') {
      warnings.push('Cloze format used for clinical vignette—consider basic Q&A');
    }
  }

  // Domain-specific checks
  if (card.med_metadata.sub_domain === 'pharmacology') {
    if (card.med_metadata.card_subtype === 'drug_card' && !card.med_metadata.drug_class) {
      warnings.push('Drug card missing drug_class in metadata');
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Filters and validates all cards from a Claude MED generation output.
 * Returns valid cards, rejected cards with reasons, and unsuitable content.
 */
export function filterAndValidateMedCards(output: MedGenerateOutput): {
  valid: MedCard[];
  rejected: Array<{ card: MedCard; errors: string[] }>;
  unsuitable: MedUnsuitableContent[];
  warnings: string[];
} {
  const valid: MedCard[] = [];
  const rejected: Array<{ card: MedCard; errors: string[] }> = [];
  const allWarnings: string[] = [];

  for (const card of output.cards) {
    const result = validateMedCard(card);
    if (result.valid) {
      valid.push(card);
    } else {
      rejected.push({ card, errors: result.errors });
    }
    allWarnings.push(...result.warnings);
  }

  return { valid, rejected, unsuitable: output.unsuitable_content, warnings: allWarnings };
}
