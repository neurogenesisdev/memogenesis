import { isFcHtml, stripHtmlTags } from '../lib/htmlUtils';
import type {
  LANGv2Card,
  LANGv2GenerateOutput,
  UnsuitableContent,
  GeneralCard,
  GeneralGenerateOutput,
  GeneralUnsuitableContent,
  MedCard,
  MedGenerateOutput,
  MedUnsuitableContent,
  StemMCard,
  StemMGenerateOutput,
  StemMUnsuitableContent,
  StemCSCard,
  StemCSGenerateOutput,
  StemCSUnsuitableContent,
  FinCard,
  FinGenerateOutput,
  FinUnsuitableContent,
  LawCard,
  LawGenerateOutput,
  LawUnsuitableContent,
  ArtsCard,
  ArtsGenerateOutput,
  ArtsUnsuitableContent,
  SkillCard,
  SkillGenerateOutput,
  SkillUnsuitableContent,
  MemCard,
  MemGenerateOutput,
  MemUnsuitableContent,
} from '../lib/validation/cards';
import type { LangHook } from '../lib/prompts/hooks/types';

// Quality gates filter cards independently of max_cards.
// A request for max_cards=10 may return 3-15 cards depending on
// content density and quality gate pass rate. See max_cards contract
// in memogenesis-vault/features/card-generation.md.
export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Checks if text is primarily CJK (Chinese, Japanese, Korean).
 * Returns true if more than 30% of non-whitespace characters are CJK.
 */
export function isCJKDominant(text: string): boolean {
  const cjkChars = (text.match(/[\u3000-\u9fff\uf900-\ufaff]/g) || []).length;
  const nonWhitespaceLength = text.replace(/\s/g, '').length;
  return nonWhitespaceLength > 0 && cjkChars > nonWhitespaceLength * 0.3;
}

/**
 * Checks answer length in a script-aware way.
 * For CJK-dominant text, uses character count with a 40-character hard limit.
 * For Latin/other scripts, uses word count with a 20-word hard limit.
 * Returns null if within limits, or an error string if exceeded.
 */
export function checkAnswerLength(text: string): string | null {
  if (isCJKDominant(text)) {
    const cjkChars = (text.match(/[\u3000-\u9fff\uf900-\ufaff]/g) || []).length;
    if (cjkChars > 40) {
      return `Answer is ${cjkChars} CJK characters, exceeding 40-character hard limit`;
    }
    return null;
  }
  const wordCount = text.split(/\s+/).length;
  if (wordCount > 20) {
    return `Answer is ${wordCount} words, exceeding 20-word hard limit`;
  }
  return null;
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
export function validateGeneralCard(card: GeneralCard, options?: { isDirective?: boolean }): ValidationResult {
  const errors: string[] = [];
  const frontText = stripHtmlTags(card.front);
  const backText = stripHtmlTags(card.back);

  // Confidence thresholds
  if (card.confidence_scores.atomicity < 0.7) {
    errors.push(`Atomicity score ${card.confidence_scores.atomicity} is below 0.7 threshold`);
  }
  if (card.confidence_scores.self_contained < 0.7) {
    errors.push(
      `Self-contained score ${card.confidence_scores.self_contained} is below 0.7 threshold`,
    );
  }

  // Required source quote (skip in directive mode — no source document)
  if (!options?.isDirective && (!card.source_quote || card.source_quote.length < 10)) {
    errors.push('Source quote is missing or too short');
  }

  // Answer length check (script-aware: CJK uses character count, Latin uses word count)
  const answerLengthError = checkAnswerLength(backText);
  if (answerLengthError) {
    errors.push(answerLengthError);
  }

  // Context leakage detection
  const contextLeaks = /\b(this|that|the above|as mentioned|it)\b/i;
  if (contextLeaks.test(frontText)) {
    errors.push('Question may not be self-contained (contains "this", "that", etc.)');
  }

  // Cloze syntax validation (check raw HTML — {{c1::}} markers are in the raw string)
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
export function filterAndValidateGeneralCards(output: GeneralGenerateOutput, options?: { isDirective?: boolean }): {
  valid: GeneralCard[];
  rejected: Array<{ card: GeneralCard; errors: string[] }>;
  unsuitable: GeneralUnsuitableContent[];
} {
  const valid: GeneralCard[] = [];
  const rejected: Array<{ card: GeneralCard; errors: string[] }> = [];

  for (const card of output.cards) {
    const result = validateGeneralCard(card, options);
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
export function validateMedCard(card: MedCard, options?: { isDirective?: boolean }): ValidationResult & { warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const frontText = stripHtmlTags(card.front);
  const backText = stripHtmlTags(card.back);

  // Confidence thresholds
  if (card.confidence_scores.atomicity < 0.7) {
    errors.push(`Atomicity score ${card.confidence_scores.atomicity} is below 0.7 threshold`);
  }
  if (card.confidence_scores.self_contained < 0.7) {
    errors.push(
      `Self-contained score ${card.confidence_scores.self_contained} is below 0.7 threshold`,
    );
  }

  // Required source quote (skip in directive mode — no source document)
  if (!options?.isDirective && (!card.source_quote || card.source_quote.length < 10)) {
    errors.push('Source quote is missing or too short');
  }

  // Answer length check (more lenient for drug summary cards, script-aware for CJK)
  const isDrugSummary = card.med_metadata.card_subtype === 'drug_card' && backText.includes('•');

  if (!isDrugSummary) {
    if (isCJKDominant(backText)) {
      const cjkChars = (backText.match(/[\u3000-\u9fff\uf900-\ufaff]/g) || []).length;
      if (cjkChars > 40) {
        errors.push(`Answer is ${cjkChars} CJK characters, exceeding 40-character hard limit`);
      } else if (cjkChars > 30) {
        warnings.push(`Answer is ${cjkChars} CJK characters (soft limit is 30)`);
      }
    } else {
      const wordCount = backText.split(/\s+/).length;
      if (wordCount > 20) {
        errors.push(`Answer is ${wordCount} words, exceeding 20-word hard limit`);
      }
      if (wordCount > 15 && wordCount <= 20) {
        warnings.push(`Answer is ${wordCount} words (soft limit is 15)`);
      }
    }
  }

  // Context leakage detection
  const contextLeaks = /\b(this patient|the drug above|as mentioned|the above)\b/i;
  if (contextLeaks.test(frontText)) {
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
export function filterAndValidateMedCards(output: MedGenerateOutput, options?: { isDirective?: boolean }): {
  valid: MedCard[];
  rejected: Array<{ card: MedCard; errors: string[] }>;
  unsuitable: MedUnsuitableContent[];
  warnings: string[];
} {
  const valid: MedCard[] = [];
  const rejected: Array<{ card: MedCard; errors: string[] }> = [];
  const allWarnings: string[] = [];

  for (const card of output.cards) {
    const result = validateMedCard(card, options);
    if (result.valid) {
      valid.push(card);
    } else {
      rejected.push({ card, errors: result.errors });
    }
    allWarnings.push(...result.warnings);
  }

  return { valid, rejected, unsuitable: output.unsuitable_content, warnings: allWarnings };
}

// ---------------------------------------------------------------------------
// STEM-M domain validators
// ---------------------------------------------------------------------------

/**
 * Validates LaTeX syntax in a string.
 * Checks for proper math delimiters and common plain-text math patterns.
 */
export function validateLatex(content: string): { valid: boolean; issues: string[] } {
  const issues: string[] = [];

  // Check for common plain text math that should be LaTeX
  const plainTextPatterns = [
    { pattern: /[^\\]\^[0-9](?![}])/, issue: 'Plain text exponent found—use ^{} in LaTeX' },
    { pattern: /[0-9]+\/[0-9]+(?![}])/, issue: 'Plain text fraction found—use \\frac{}{} in LaTeX' },
    { pattern: /sqrt\(/, issue: 'Plain text sqrt found—use \\sqrt{} in LaTeX' },
    {
      pattern: /(?<![\\])alpha|(?<![\\])beta|(?<![\\])gamma|(?<![\\])lambda/,
      issue: 'Plain text Greek letter—use LaTeX command (\\alpha, etc.)',
    },
  ];

  for (const { pattern, issue } of plainTextPatterns) {
    if (pattern.test(content)) {
      issues.push(issue);
    }
  }

  // Check for unbalanced delimiters
  const inlineCount = (content.match(/\\\(/g) || []).length;
  const inlineCloseCount = (content.match(/\\\)/g) || []).length;
  if (inlineCount !== inlineCloseCount) {
    issues.push('Unbalanced \\( \\) delimiters');
  }

  const displayCount = (content.match(/\$\$/g) || []).length;
  if (displayCount % 2 !== 0) {
    issues.push('Unbalanced $$ delimiters');
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

/**
 * Validates a single STEM-M flashcard against quality thresholds and format rules.
 *
 * Checks:
 * - Confidence score thresholds (atomicity >= 0.7, self_contained >= 0.7)
 * - Required source_quote field (minimum 10 characters)
 * - LaTeX syntax validation
 * - Formula cards should have variables defined
 * - Cloze syntax for cloze cards
 * - Context leakage detection
 */
export function validateStemMCard(card: StemMCard, options?: { isDirective?: boolean }): ValidationResult & { warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const frontText = stripHtmlTags(card.front);
  const backText = stripHtmlTags(card.back);

  // Confidence thresholds
  if (card.confidence_scores.atomicity < 0.7) {
    errors.push(`Atomicity score ${card.confidence_scores.atomicity} is below 0.7 threshold`);
  }
  if (card.confidence_scores.self_contained < 0.7) {
    errors.push(
      `Self-contained score ${card.confidence_scores.self_contained} is below 0.7 threshold`,
    );
  }

  // Required source quote (skip in directive mode — no source document)
  if (!options?.isDirective && (!card.source_quote || card.source_quote.length < 10)) {
    errors.push('Source quote is missing or too short');
  }

  // Validate LaTeX in back field (use stripped text to avoid false positives from HTML)
  const latexValidation = validateLatex(backText);
  if (!latexValidation.valid) {
    warnings.push(...latexValidation.issues);
  }

  // Check formula cards have variables defined
  if (card.stem_m_metadata.card_subtype === 'formula_card') {
    const hasVariablesInBack = /where\s+/.test(backText.toLowerCase());
    const hasVariablesInMetadata =
      card.stem_m_metadata.variables && Object.keys(card.stem_m_metadata.variables).length > 0;

    if (!hasVariablesInBack && !hasVariablesInMetadata) {
      warnings.push('Formula card should have variables defined in back field or metadata');
    }
  }

  // Cloze syntax validation (check raw HTML — {{c1::}} markers are in the raw string)
  if (card.card_type === 'cloze') {
    const clozePattern = /\{\{c\d+::.*?\}\}/;
    if (!clozePattern.test(card.front)) {
      errors.push('Cloze card missing valid cloze syntax {{c1::...}}');
    }
  }

  // Context leakage detection
  const contextLeaks = /\b(this equation|the above|as shown|this formula)\b/i;
  if (contextLeaks.test(frontText)) {
    errors.push('Question may not be self-contained');
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Filters and validates all cards from a Claude STEM-M generation output.
 * Returns valid cards, rejected cards with reasons, unsuitable content, and warnings.
 */
export function filterAndValidateStemMCards(output: StemMGenerateOutput, options?: { isDirective?: boolean }): {
  valid: StemMCard[];
  rejected: Array<{ card: StemMCard; errors: string[] }>;
  unsuitable: StemMUnsuitableContent[];
  warnings: string[];
} {
  const valid: StemMCard[] = [];
  const rejected: Array<{ card: StemMCard; errors: string[] }> = [];
  const allWarnings: string[] = [];

  for (const card of output.cards) {
    const result = validateStemMCard(card, options);
    if (result.valid) {
      valid.push(card);
    } else {
      rejected.push({ card, errors: result.errors });
    }
    allWarnings.push(...result.warnings);
  }

  // Global warning: formula cards without application cards
  const formulaCards = output.cards.filter((c) => c.stem_m_metadata.card_subtype === 'formula_card');
  const applicationCards = output.cards.filter(
    (c) => c.stem_m_metadata.card_subtype === 'application_card',
  );

  if (formulaCards.length > 0 && applicationCards.length === 0) {
    allWarnings.push(
      'Formula cards present but no application cards—consider adding "when to use" cards',
    );
  }

  return { valid, rejected, unsuitable: output.unsuitable_content, warnings: allWarnings };
}

// ---------------------------------------------------------------------------
// STEM-CS domain validators
// ---------------------------------------------------------------------------

/**
 * Validates code block formatting in a string.
 * Checks for language specification and appropriate block length.
 */
export function validateCodeBlock(content: string): { valid: boolean; issues: string[] } {
  const issues: string[] = [];

  // Check for code blocks without language specification
  const codeBlockWithoutLang =
    /```\n(?!python|javascript|typescript|java|c\+\+|csharp|go|rust|ruby|php|swift|kotlin|sql|bash|html|css)/;
  if (codeBlockWithoutLang.test(content)) {
    issues.push('Code block found without language specification');
  }

  // Check for inline code that should be a block
  const multiLineInline = /`[^`]*\n[^`]*`/;
  if (multiLineInline.test(content)) {
    issues.push('Multi-line code should use code blocks (```), not inline backticks');
  }

  // Check for code blocks that are too long
  const codeBlocks = content.match(/```[\s\S]*?```/g) || [];
  for (const block of codeBlocks) {
    const lines = block.split('\n').length - 2; // Subtract opening and closing ```
    if (lines > 10) {
      issues.push(`Code block has ${lines} lines (recommended: under 5, max: 10)`);
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

/**
 * Checks if content is likely IDE-answerable trivia (e.g., parameter lists, method signatures).
 * Such questions should be avoided as they don't test understanding.
 */
export function isIDEAnswerable(content: string): boolean {
  const triviaPatterns = [
    /what (is|are) the parameters? of/i,
    /what (is|are) the arguments? (to|of)/i,
    /what is the return type of/i,
    /what is the signature of/i,
    /how many parameters does .* take/i,
    /what is the (first|second|third|\d+(?:st|nd|rd|th)) parameter/i,
    /list the (methods|properties|attributes) of/i,
  ];

  return triviaPatterns.some((pattern) => pattern.test(content));
}

/**
 * Validates a single STEM-CS flashcard against quality thresholds and format rules.
 *
 * Checks:
 * - Confidence score thresholds (atomicity >= 0.7, self_contained >= 0.7)
 * - Required source_quote field (minimum 10 characters)
 * - Code block formatting validation
 * - Output prediction cards should have expected_output
 * - Gotcha cards should have common_mistake
 * - Cloze syntax (should be rare in STEM-CS)
 * - Context leakage detection
 */
export function validateStemCSCard(card: StemCSCard, options?: { isDirective?: boolean }): ValidationResult & { warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const frontText = stripHtmlTags(card.front);
  const backText = stripHtmlTags(card.back);

  // Confidence thresholds
  if (card.confidence_scores.atomicity < 0.7) {
    errors.push(`Atomicity score ${card.confidence_scores.atomicity} is below 0.7 threshold`);
  }
  if (card.confidence_scores.self_contained < 0.7) {
    errors.push(
      `Self-contained score ${card.confidence_scores.self_contained} is below 0.7 threshold`,
    );
  }

  // Required source quote (skip in directive mode — no source document)
  if (!options?.isDirective && (!card.source_quote || card.source_quote.length < 10)) {
    errors.push('Source quote is missing or too short');
  }

  // Validate code blocks (use stripped text to avoid matching HTML tags as code issues)
  const codeValidation = validateCodeBlock(frontText + backText);
  if (!codeValidation.valid) {
    warnings.push(...codeValidation.issues);
  }

  // Check output prediction cards have expected_output
  if (card.stem_cs_metadata.card_subtype === 'output_prediction') {
    if (!card.stem_cs_metadata.expected_output) {
      warnings.push('Output prediction card should have expected_output in metadata');
    }
  }

  // Check gotcha cards have common_mistake
  if (card.stem_cs_metadata.card_subtype === 'gotcha_card') {
    if (!card.stem_cs_metadata.common_mistake) {
      warnings.push('Gotcha card should have common_mistake in metadata');
    }
  }

  // Cloze syntax validation (check raw HTML — {{c1::}} markers are in the raw string)
  if (card.card_type === 'cloze') {
    const clozePattern = /\{\{c\d+::.*?\}\}/;
    if (!clozePattern.test(card.front)) {
      errors.push('Cloze card missing valid cloze syntax {{c1::...}}');
    }
    warnings.push('Cloze used in STEM-CS card—verify this is appropriate (should be rare)');
  }

  // Context leakage detection
  const contextLeaks = /\b(the function above|this variable|as shown|the code above)\b/i;
  if (contextLeaks.test(frontText)) {
    errors.push('Question may not be self-contained');
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Filters and validates all cards from a Claude STEM-CS generation output.
 * Returns valid cards, rejected cards with reasons, unsuitable content, and warnings.
 */
export function filterAndValidateStemCSCards(output: StemCSGenerateOutput, options?: { isDirective?: boolean }): {
  valid: StemCSCard[];
  rejected: Array<{ card: StemCSCard; errors: string[] }>;
  unsuitable: StemCSUnsuitableContent[];
  warnings: string[];
} {
  const valid: StemCSCard[] = [];
  const rejected: Array<{ card: StemCSCard; errors: string[] }> = [];
  const allWarnings: string[] = [];

  for (const card of output.cards) {
    const result = validateStemCSCard(card, options);
    if (result.valid) {
      valid.push(card);
    } else {
      rejected.push({ card, errors: result.errors });
    }
    allWarnings.push(...result.warnings);
  }

  // Global warning: low proportion of output prediction cards
  const outputPredictionCount = output.cards.filter(
    (c) => c.stem_cs_metadata.card_subtype === 'output_prediction',
  ).length;
  const totalCards = output.cards.length;

  if (totalCards > 2 && outputPredictionCount / totalCards < 0.3) {
    allWarnings.push(
      'Low proportion of output prediction cards—consider adding more "What does this output?" cards',
    );
  }

  // Global warning: excessive cloze cards
  const clozeCount = output.cards.filter((c) => c.card_type === 'cloze').length;
  if (clozeCount > 1) {
    allWarnings.push(
      `${clozeCount} cloze cards detected—verify cloze usage is appropriate for STEM-CS`,
    );
  }

  return { valid, rejected, unsuitable: output.unsuitable_content, warnings: allWarnings };
}

// ---------------------------------------------------------------------------
// FIN domain validators
// ---------------------------------------------------------------------------

/**
 * Validates formula has variable definitions.
 * Checks for formula pattern and ensures variables are defined.
 */
export function validateFormula(
  content: string,
  variables?: Record<string, string>,
): { valid: boolean; issues: string[] } {
  const issues: string[] = [];

  // Check for formula pattern
  const hasFormula = /[A-Z]+\s*=/.test(content) || /\\frac/.test(content);

  if (hasFormula) {
    // Check if variables are defined
    const hasWhereClause = /where:?/i.test(content);
    const hasVariablesInMetadata = variables && Object.keys(variables).length > 0;

    if (!hasWhereClause && !hasVariablesInMetadata) {
      issues.push('Formula should have variables defined (in back field or metadata)');
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

/**
 * Validates a single FIN flashcard against quality thresholds and format rules.
 *
 * Checks:
 * - Confidence score thresholds (atomicity >= 0.7, self_contained >= 0.7)
 * - Required source_quote field (minimum 10 characters)
 * - Formula cards should have variable definitions
 * - Ethics cards should specify violation
 * - Standard cards should specify which standard
 * - Cloze syntax for cloze cards
 * - Context leakage detection
 */
export function validateFinCard(card: FinCard, options?: { isDirective?: boolean }): ValidationResult & { warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const frontText = stripHtmlTags(card.front);
  const backText = stripHtmlTags(card.back);

  // Confidence thresholds
  if (card.confidence_scores.atomicity < 0.7) {
    errors.push(`Atomicity score ${card.confidence_scores.atomicity} is below 0.7 threshold`);
  }
  if (card.confidence_scores.self_contained < 0.7) {
    errors.push(
      `Self-contained score ${card.confidence_scores.self_contained} is below 0.7 threshold`,
    );
  }

  // Required source quote (skip in directive mode — no source document)
  if (!options?.isDirective && (!card.source_quote || card.source_quote.length < 10)) {
    errors.push('Source quote is missing or too short');
  }

  // Validate formula cards have variable definitions
  if (card.fin_metadata.card_subtype === 'formula_card') {
    const formulaValidation = validateFormula(backText, card.fin_metadata.variables);
    if (!formulaValidation.valid) {
      warnings.push(...formulaValidation.issues);
    }
  }

  // Check ethics cards have violation specified
  if (card.fin_metadata.card_subtype === 'ethics_card') {
    if (!card.fin_metadata.ethical_violation && backText.toLowerCase().includes('yes')) {
      warnings.push('Ethics violation card should specify which standard was violated in metadata');
    }
  }

  // Check standard cards have standard specified
  if (card.fin_metadata.card_subtype === 'standard_card' && !card.fin_metadata.standard) {
    warnings.push('Standard card should specify which standard (GAAP, IFRS, etc.) in metadata');
  }

  // Cloze syntax validation (check raw HTML — {{c1::}} markers are in the raw string)
  if (card.card_type === 'cloze') {
    const clozePattern = /\{\{c\d+::.*?\}\}/;
    if (!clozePattern.test(card.front)) {
      errors.push('Cloze card missing valid cloze syntax {{c1::...}}');
    }
  }

  // Context leakage detection
  const contextLeaks = /\b(this ratio|the company above|as calculated|this stock)\b/i;
  if (contextLeaks.test(frontText)) {
    errors.push('Question may not be self-contained');
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Filters and validates all cards from a Claude FIN generation output.
 * Returns valid cards, rejected cards with reasons, unsuitable content, and warnings.
 */
export function filterAndValidateFinCards(output: FinGenerateOutput, options?: { isDirective?: boolean }): {
  valid: FinCard[];
  rejected: Array<{ card: FinCard; errors: string[] }>;
  unsuitable: FinUnsuitableContent[];
  warnings: string[];
} {
  const valid: FinCard[] = [];
  const rejected: Array<{ card: FinCard; errors: string[] }> = [];
  const allWarnings: string[] = [];

  for (const card of output.cards) {
    const result = validateFinCard(card, options);
    if (result.valid) {
      valid.push(card);
    } else {
      rejected.push({ card, errors: result.errors });
    }
    allWarnings.push(...result.warnings);
  }

  // Global warning: GAAP/IFRS content without difference flag
  const hasGaap = output.cards.some((c) => c.fin_metadata.standard === 'gaap');
  const hasIfrs = output.cards.some((c) => c.fin_metadata.standard === 'ifrs');
  const hasDifferenceFlag = output.cards.some((c) => c.fin_metadata.gaap_ifrs_difference);

  if (hasGaap && hasIfrs && !hasDifferenceFlag) {
    allWarnings.push(
      'Both GAAP and IFRS content present—consider flagging gaap_ifrs_difference where relevant',
    );
  }

  // Global warning: formula cards without interpretation cards
  const formulaCards = output.cards.filter((c) => c.fin_metadata.card_subtype === 'formula_card');
  const ratioCards = output.cards.filter((c) => c.fin_metadata.card_subtype === 'ratio_card');

  if (formulaCards.length > 0 && ratioCards.length === 0) {
    allWarnings.push(
      'Formula cards present but no interpretation cards—consider adding "what does this measure" cards',
    );
  }

  return { valid, rejected, unsuitable: output.unsuitable_content, warnings: allWarnings };
}

// ---------------------------------------------------------------------------
// LAW domain validators
// ---------------------------------------------------------------------------

/**
 * Validates case citation format.
 * Checks for proper case or statute citation formatting.
 */
export function validateCitation(citation: string): { valid: boolean; issues: string[] } {
  const issues: string[] = [];

  // Check for case citation pattern: *Case Name*, Vol. Rptr. Page (Year)
  const casePattern = /\*[^*]+\*,?\s*\d+\s+\S+\.?\s*\d+\s*\(\d{4}\)/;
  const statutePattern = /\d+\s+U\.S\.C\.\s*§\s*\d+/;

  if (!casePattern.test(citation) && !statutePattern.test(citation)) {
    // Check for common issues
    if (citation.includes('v.') && !citation.includes('*')) {
      issues.push('Case name should be italicized with asterisks: *Case v. Name*');
    }
    if (/\d{4}/.test(citation) && !citation.includes('(')) {
      issues.push('Year should be in parentheses: (Year)');
    }
    if (!casePattern.test(citation) && !statutePattern.test(citation)) {
      issues.push(
        'Citation format not recognized. Use: *Case*, Vol. Rptr. Page (Year) or Title U.S.C. § Section',
      );
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

/**
 * Validates a single LAW flashcard against quality thresholds and format rules.
 *
 * Checks:
 * - Confidence score thresholds (atomicity >= 0.7, self_contained >= 0.7)
 * - Required source_quote field (minimum 10 characters)
 * - Jurisdiction must be specified
 * - Citation format validation
 * - Case holding cards should have citation
 * - Rule elements cards should have elements array
 * - Cloze syntax for cloze cards
 * - Context leakage detection
 */
export function validateLawCard(card: LawCard, options?: { isDirective?: boolean }): ValidationResult & { warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const frontText = stripHtmlTags(card.front);

  // Confidence thresholds
  if (card.confidence_scores.atomicity < 0.7) {
    errors.push(`Atomicity score ${card.confidence_scores.atomicity} is below 0.7 threshold`);
  }
  if (card.confidence_scores.self_contained < 0.7) {
    errors.push(
      `Self-contained score ${card.confidence_scores.self_contained} is below 0.7 threshold`,
    );
  }

  // Required source quote (skip in directive mode — no source document)
  if (!options?.isDirective && (!card.source_quote || card.source_quote.length < 10)) {
    errors.push('Source quote is missing or too short');
  }

  // Check jurisdiction is specified
  if (!card.law_metadata.jurisdiction) {
    errors.push('Jurisdiction must be specified');
  }

  // Validate citation if present
  if (card.law_metadata.citation) {
    const citationValidation = validateCitation(card.law_metadata.citation);
    if (!citationValidation.valid) {
      warnings.push(...citationValidation.issues);
    }
  }

  // Check case_holding cards have citation
  if (card.law_metadata.card_subtype === 'case_holding' && !card.law_metadata.citation) {
    warnings.push('Case holding card should include citation');
  }

  // Check rule_elements cards have elements array
  if (
    card.law_metadata.card_subtype === 'rule_elements' &&
    (!card.law_metadata.elements || card.law_metadata.elements.length === 0)
  ) {
    warnings.push('Rule elements card should have elements array in metadata');
  }

  // Cloze syntax validation (check raw HTML — {{c1::}} markers are in the raw string)
  if (card.card_type === 'cloze') {
    const clozePattern = /\{\{c\d+::.*?\}\}/;
    if (!clozePattern.test(card.front)) {
      errors.push('Cloze card missing valid cloze syntax {{c1::...}}');
    }
  }

  // Context leakage detection
  const contextLeaks = /\b(this case|the rule above|as discussed|this statute)\b/i;
  if (contextLeaks.test(frontText)) {
    errors.push('Question may not be self-contained');
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Filters and validates all cards from a Claude LAW generation output.
 * Returns valid cards, rejected cards with reasons, unsuitable content, and warnings.
 */
export function filterAndValidateLawCards(output: LawGenerateOutput, options?: { isDirective?: boolean }): {
  valid: LawCard[];
  rejected: Array<{ card: LawCard; errors: string[] }>;
  unsuitable: LawUnsuitableContent[];
  warnings: string[];
} {
  const valid: LawCard[] = [];
  const rejected: Array<{ card: LawCard; errors: string[] }> = [];
  const allWarnings: string[] = [];

  for (const card of output.cards) {
    const result = validateLawCard(card, options);
    if (result.valid) {
      valid.push(card);
    } else {
      rejected.push({ card, errors: result.errors });
    }
    allWarnings.push(...result.warnings);
  }

  // Global warning: multiple jurisdictions without majority/minority notation
  const jurisdictions = new Set(output.cards.map((c) => c.law_metadata.jurisdiction));
  if (jurisdictions.size > 1) {
    const hasMajorityNote = output.cards.some((c) => c.law_metadata.majority_rule !== undefined);
    if (!hasMajorityNote) {
      allWarnings.push('Multiple jurisdictions present—consider noting majority/minority status');
    }
  }

  return { valid, rejected, unsuitable: output.unsuitable_content, warnings: allWarnings };
}

// ---------------------------------------------------------------------------
// ARTS domain validators
// ---------------------------------------------------------------------------

/**
 * Validates a single ARTS flashcard against quality thresholds and format rules.
 *
 * Checks:
 * - Confidence score thresholds (atomicity >= 0.7, self_contained >= 0.7)
 * - Required source_quote field (minimum 10 characters)
 * - Identification cards should have image_recommended flag or description
 * - No subjective/interpretive language in answers
 * - Cloze syntax (should be rare in ARTS)
 * - Context leakage detection
 */
export function validateArtsCard(card: ArtsCard, options?: { isDirective?: boolean }): ValidationResult & { warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const frontText = stripHtmlTags(card.front);
  const backText = stripHtmlTags(card.back);

  // Confidence thresholds
  if (card.confidence_scores.atomicity < 0.7) {
    errors.push(`Atomicity score ${card.confidence_scores.atomicity} is below 0.7 threshold`);
  }
  if (card.confidence_scores.self_contained < 0.7) {
    errors.push(
      `Self-contained score ${card.confidence_scores.self_contained} is below 0.7 threshold`,
    );
  }

  // Required source quote (skip in directive mode — no source document)
  if (!options?.isDirective && (!card.source_quote || card.source_quote.length < 10)) {
    errors.push('Source quote is missing or too short');
  }

  // Check identification cards have image flag or description
  if (card.arts_metadata.card_subtype === 'identification_card') {
    if (!frontText.includes('[Image:') && !card.arts_metadata.image_recommended) {
      warnings.push('Identification card may need image_recommended flag or [Image: description]');
    }
  }

  // Check for interpretive language that shouldn't be in factual cards
  const interpretivePatterns = /\b(seems to|might|perhaps|could represent|evokes|symbolize)\b/i;
  if (interpretivePatterns.test(backText)) {
    warnings.push('Card may contain subjective interpretation—verify only facts are included');
  }

  // Cloze syntax validation (check raw HTML — {{c1::}} markers are in the raw string)
  if (card.card_type === 'cloze') {
    const clozePattern = /\{\{c\d+::.*?\}\}/;
    if (!clozePattern.test(card.front)) {
      errors.push('Cloze card missing valid cloze syntax {{c1::...}}');
    }
    warnings.push('Cloze used in ARTS card—verify this is appropriate (should be rare)');
  }

  // Context leakage detection
  const contextLeaks = /\b(this painting|the piece above|as shown|this work)\b/i;
  if (contextLeaks.test(frontText) && !frontText.includes('[Image:')) {
    errors.push('Question may not be self-contained');
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Filters and validates all cards from a Claude ARTS generation output.
 * Returns valid cards, rejected cards with reasons, unsuitable content, and warnings.
 */
export function filterAndValidateArtsCards(output: ArtsGenerateOutput, options?: { isDirective?: boolean }): {
  valid: ArtsCard[];
  rejected: Array<{ card: ArtsCard; errors: string[] }>;
  unsuitable: ArtsUnsuitableContent[];
  warnings: string[];
} {
  const valid: ArtsCard[] = [];
  const rejected: Array<{ card: ArtsCard; errors: string[] }> = [];
  const allWarnings: string[] = [];

  for (const card of output.cards) {
    const result = validateArtsCard(card, options);
    if (result.valid) {
      valid.push(card);
    } else {
      rejected.push({ card, errors: result.errors });
    }
    allWarnings.push(...result.warnings);
  }

  // Global warning: excessive cloze cards
  const clozeCount = output.cards.filter((c) => c.card_type === 'cloze').length;
  if (clozeCount > 1) {
    allWarnings.push(
      `${clozeCount} cloze cards detected—cloze should be rare in ARTS domain`,
    );
  }

  return { valid, rejected, unsuitable: output.unsuitable_content, warnings: allWarnings };
}

// ---------------------------------------------------------------------------
// SKILL domain validators
// ---------------------------------------------------------------------------

/**
 * Validates a single SKILL flashcard against quality thresholds and format rules.
 *
 * Checks:
 * - Confidence score thresholds (atomicity >= 0.7, self_contained >= 0.7)
 * - Required source_quote field (minimum 10 characters)
 * - Situation cards should end with a question
 * - No vague responses in situation cards
 * - Cloze syntax (should be rare in SKILL)
 * - Context leakage detection
 */
export function validateSkillCard(card: SkillCard, options?: { isDirective?: boolean }): ValidationResult & { warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const frontText = stripHtmlTags(card.front);
  const backText = stripHtmlTags(card.back);

  // Confidence thresholds
  if (card.confidence_scores.atomicity < 0.7) {
    errors.push(`Atomicity score ${card.confidence_scores.atomicity} is below 0.7 threshold`);
  }
  if (card.confidence_scores.self_contained < 0.7) {
    errors.push(
      `Self-contained score ${card.confidence_scores.self_contained} is below 0.7 threshold`,
    );
  }

  // Required source quote (skip in directive mode — no source document)
  if (!options?.isDirective && (!card.source_quote || card.source_quote.length < 10)) {
    errors.push('Source quote is missing or too short');
  }

  // Check situation cards end with a question
  if (card.skill_metadata.card_subtype === 'situation_response') {
    if (!frontText.includes('?')) {
      warnings.push('Situation card should end with a question');
    }
  }

  // Check for vague responses in situation cards
  const vaguePatterns = /\b(it depends|sometimes|usually|often|maybe)\b/i;
  if (vaguePatterns.test(backText) && card.skill_metadata.card_subtype === 'situation_response') {
    warnings.push('Situation response should be definitive—avoid vague answers');
  }

  // Cloze syntax validation (check raw HTML — {{c1::}} markers are in the raw string)
  if (card.card_type === 'cloze') {
    const clozePattern = /\{\{c\d+::.*?\}\}/;
    if (!clozePattern.test(card.front)) {
      errors.push('Cloze card missing valid cloze syntax {{c1::...}}');
    }
    warnings.push('Cloze used in SKILL card—verify this is appropriate (should be rare)');
  }

  // Context leakage detection
  const contextLeaks = /\b(this position|the move above|as shown|this board)\b/i;
  if (contextLeaks.test(frontText) && !frontText.includes('[Position:') && !frontText.includes('[Image:')) {
    errors.push('Question may not be self-contained');
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Filters and validates all cards from a Claude SKILL generation output.
 * Returns valid cards, rejected cards with reasons, unsuitable content, and warnings.
 */
export function filterAndValidateSkillCards(output: SkillGenerateOutput, options?: { isDirective?: boolean }): {
  valid: SkillCard[];
  rejected: Array<{ card: SkillCard; errors: string[] }>;
  unsuitable: SkillUnsuitableContent[];
  warnings: string[];
} {
  const valid: SkillCard[] = [];
  const rejected: Array<{ card: SkillCard; errors: string[] }> = [];
  const allWarnings: string[] = [];

  for (const card of output.cards) {
    const result = validateSkillCard(card, options);
    if (result.valid) {
      valid.push(card);
    } else {
      rejected.push({ card, errors: result.errors });
    }
    allWarnings.push(...result.warnings);
  }

  // Global warning: no situation-response cards (most valuable for skills)
  const situationCards = output.cards.filter(
    (c) => c.skill_metadata.card_subtype === 'situation_response',
  );

  if (output.cards.length > 2 && situationCards.length === 0) {
    allWarnings.push(
      'No situation → response cards—consider adding "What should you do?" cards',
    );
  }

  // Global warning: excessive cloze cards
  const clozeCount = output.cards.filter((c) => c.card_type === 'cloze').length;
  if (clozeCount > 1) {
    allWarnings.push(
      `${clozeCount} cloze cards detected—cloze should be rare in SKILL domain`,
    );
  }

  return { valid, rejected, unsuitable: output.unsuitable_content, warnings: allWarnings };
}

// ---------------------------------------------------------------------------
// MEM domain validators
// ---------------------------------------------------------------------------

/**
 * Validates a single MEM flashcard against quality thresholds and format rules.
 *
 * Checks:
 * - Confidence score thresholds (atomicity >= 0.7, self_contained >= 0.7)
 * - Required source_quote field (minimum 10 characters)
 * - NO cloze allowed (cloze is PROHIBITED in MEM domain)
 * - requires_personal_imagery flag must be set
 * - Encoding cards should NOT require personal imagery
 * - Context leakage detection
 */
export function validateMemCard(card: MemCard, options?: { isDirective?: boolean }): ValidationResult & { warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const frontText = stripHtmlTags(card.front);

  // Confidence thresholds
  if (card.confidence_scores.atomicity < 0.7) {
    errors.push(`Atomicity score ${card.confidence_scores.atomicity} is below 0.7 threshold`);
  }
  if (card.confidence_scores.self_contained < 0.7) {
    errors.push(
      `Self-contained score ${card.confidence_scores.self_contained} is below 0.7 threshold`,
    );
  }

  // Required source quote (skip in directive mode — no source document)
  if (!options?.isDirective && (!card.source_quote || card.source_quote.length < 10)) {
    errors.push('Source quote is missing or too short');
  }

  // CRITICAL: No cloze allowed in MEM domain
  if (card.card_type === 'cloze') {
    errors.push('Cloze is PROHIBITED in MEM domain—use basic Q&A only');
  }

  // Check requires_personal_imagery is set
  if (card.mem_metadata.requires_personal_imagery === undefined) {
    errors.push('requires_personal_imagery flag must be set on every MEM card');
  }

  // If requires_personal_imagery is true, check notes guide user
  if (card.mem_metadata.requires_personal_imagery && (!card.notes || card.notes.length < 10)) {
    warnings.push('Card requires personal imagery but notes don\'t guide user—consider explaining what to create');
  }

  // Encoding cards should NOT require personal imagery (they're factual)
  if (card.mem_metadata.card_subtype === 'encoding_card' && card.mem_metadata.requires_personal_imagery) {
    warnings.push('Encoding cards are factual rules—requires_personal_imagery should typically be false');
  }

  // Context leakage detection
  const contextLeaks = /\b(this technique|the method above|as described|as shown)\b/i;
  if (contextLeaks.test(frontText)) {
    errors.push('Question may not be self-contained');
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Filters and validates all cards from a Claude MEM generation output.
 * Returns valid cards, rejected cards with reasons, unsuitable content, and warnings.
 */
export function filterAndValidateMemCards(output: MemGenerateOutput, options?: { isDirective?: boolean }): {
  valid: MemCard[];
  rejected: Array<{ card: MemCard; errors: string[] }>;
  unsuitable: MemUnsuitableContent[];
  warnings: string[];
} {
  const valid: MemCard[] = [];
  const rejected: Array<{ card: MemCard; errors: string[] }> = [];
  const allWarnings: string[] = [];

  for (const card of output.cards) {
    const result = validateMemCard(card, options);
    if (result.valid) {
      valid.push(card);
    } else {
      rejected.push({ card, errors: result.errors });
    }
    allWarnings.push(...result.warnings);
  }

  // Global error: any cloze cards (should be zero)
  const clozeCount = output.cards.filter((c) => c.card_type === 'cloze').length;
  if (clozeCount > 0) {
    allWarnings.push(
      `ERROR: ${clozeCount} cloze card(s) detected—cloze is PROHIBITED in MEM domain`,
    );
  }

  // Global warning: missing requires_personal_imagery flag
  const missingFlag = output.cards.filter(
    (c) => c.mem_metadata.requires_personal_imagery === undefined,
  ).length;
  if (missingFlag > 0) {
    allWarnings.push(`${missingFlag} card(s) missing requires_personal_imagery flag`);
  }

  return { valid, rejected, unsuitable: output.unsuitable_content, warnings: allWarnings };
}

// ---------------------------------------------------------------------------
// LANGv2 pair sync (image fields across bidirectional pairs)
// ---------------------------------------------------------------------------

/**
 * Syncs image_search_query and image_recommended across bidirectional vocab pairs.
 * Recognition cards often have image data that production cards lack — this copies
 * values from recognition → production when production is missing them.
 *
 * Pairs are matched by source_quote + reading (same vocab item).
 * Direction is identified via "direction::recognition" / "direction::production" tags.
 */
export function syncImageFieldsAcrossPairs(cards: LANGv2Card[]): void {
  // Group vocab cards by source_quote + reading to find pairs
  const pairMap = new Map<string, { recognition?: LANGv2Card; production?: LANGv2Card }>();

  for (const card of cards) {
    if (card.lang_metadata.word_type !== 'vocab') continue;

    const key = `${card.source_quote}|${card.lang_metadata.reading}`;
    const isRecognition = card.tags.includes('direction::recognition');
    const isProduction = card.tags.includes('direction::production');

    if (!isRecognition && !isProduction) continue;

    if (!pairMap.has(key)) {
      pairMap.set(key, {});
    }
    const pair = pairMap.get(key)!;

    if (isRecognition) pair.recognition = card;
    if (isProduction) pair.production = card;
  }

  // Copy image fields from recognition → production where production is missing them
  for (const { recognition, production } of pairMap.values()) {
    if (!recognition || !production) continue;

    if (recognition.lang_metadata.image_recommended && !production.lang_metadata.image_recommended) {
      production.lang_metadata.image_recommended = recognition.lang_metadata.image_recommended;
    }

    if (recognition.lang_metadata.image_search_query && !production.lang_metadata.image_search_query) {
      production.lang_metadata.image_search_query = recognition.lang_metadata.image_search_query;
    }
  }
}

// ---------------------------------------------------------------------------
// LANGv2 domain validators (hook-based architecture)
// ---------------------------------------------------------------------------

/**
 * Validates a single LANGv2 flashcard against quality thresholds and format rules.
 * Uses the language sub-hook for script-specific checks (annotation patterns, etc.).
 */
export function validateLANGv2Card(
  card: LANGv2Card,
  hook?: LangHook,
  options?: { isDirective?: boolean },
): ValidationResult & { warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Confidence thresholds
  if (card.confidence_scores.atomicity < 0.7) {
    errors.push('Atomicity score below 0.7 threshold');
  }
  if (card.confidence_scores.self_contained < 0.7) {
    errors.push('Self-containment score below 0.7 threshold');
  }

  // Required source quote (skip in directive mode — no source document)
  if (!options?.isDirective && (!card.source_quote || card.source_quote.length < 10)) {
    errors.push('Missing or insufficient source quote');
  }

  // Required target_language
  if (!card.lang_metadata.target_language) {
    errors.push('Missing target_language in lang_metadata');
  }

  // Required reading (unless phonetic script — no annotations needed)
  if (!(hook?.isPhoneticScript === true) && !card.lang_metadata.reading) {
    errors.push('Missing reading field');
  }

  // Required register
  if (!card.lang_metadata.register) {
    errors.push('Missing register marking');
  }

  // Vocab and expression cards require example sentences
  if (card.lang_metadata.word_type !== 'grammar') {
    if (!card.lang_metadata.example_sentence) {
      errors.push('Vocabulary/expression card missing example sentence');
    }
  }

  // Inline reading detection via hook's annotation pattern
  if (hook?.annotationPattern) {
    if (hook.annotationPattern.test(card.front)) {
      errors.push('Inline reading detected in front field — use lang_metadata.reading instead');
    }
    if (hook.annotationPattern.test(card.back)) {
      errors.push('Inline reading detected in back field — use lang_metadata.reading instead');
    }
  }

  // Cloze syntax validation
  if (card.card_type === 'cloze') {
    if (!/\{\{c\d+::.*?\}\}/.test(card.front)) {
      errors.push('Cloze card missing {{c1::...}} deletion in front field');
    }

    // Check for ruby/rt inside cloze deletions
    const clozeContentPattern = /\{\{c\d+::([\s\S]*?)\}\}/g;
    let clozeMatch;
    while ((clozeMatch = clozeContentPattern.exec(card.front)) !== null) {
      const clozeContent = clozeMatch[1]!;
      if (/<ruby>|<rt>/i.test(clozeContent)) {
        errors.push('Ruby furigana detected inside cloze deletion — Anki cannot render HTML inside {{c1::}}');
        break;
      }
    }
  }

  // Soft warning: fc-* classes present but fc-front missing
  if (isFcHtml(card.front) && !card.front.includes('class="fc-front"')) {
    warnings.push('Card uses fc-* classes but missing fc-front wrapper');
  }

  // Delegate to hook-specific additional validation
  if (hook?.additionalValidation) {
    const hookResult = hook.additionalValidation(card);
    errors.push(...hookResult.errors);
    warnings.push(...hookResult.warnings);
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Filters and validates all cards from a Claude LANGv2 generation output.
 */
export function filterAndValidateLANGv2Cards(
  output: LANGv2GenerateOutput,
  hook?: LangHook,
  options?: { isDirective?: boolean },
): {
  valid: LANGv2Card[];
  rejected: Array<{ card: LANGv2Card; errors: string[] }>;
  unsuitable: UnsuitableContent[];
  warnings: string[];
} {
  const valid: LANGv2Card[] = [];
  const rejected: Array<{ card: LANGv2Card; errors: string[] }> = [];
  const allWarnings: string[] = [];

  for (const card of output.cards) {
    const result = validateLANGv2Card(card, hook, options);
    if (result.valid) {
      valid.push(card);
    } else {
      rejected.push({ card, errors: result.errors });
    }
    allWarnings.push(...result.warnings);
  }

  // Sync image fields across bidirectional pairs before returning.
  // Skip in directive mode — all cards have source_quote: "" which would
  // incorrectly collapse unrelated cards into the same pair group.
  if (!options?.isDirective) {
    syncImageFieldsAcrossPairs(valid);
  }

  return { valid, rejected, unsuitable: output.unsuitable_content, warnings: allWarnings };
}
