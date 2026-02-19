/**
 * Hook Architecture Type Definitions
 *
 * Interfaces for the composable prompt system. Domain hooks provide
 * card-type logic; language sub-hooks provide script-specific features.
 */

/**
 * A few-shot example embedded in the prompt.
 */
export interface FewShotExample {
  name: string;
  input: string;
  output: Record<string, unknown>;
  explanation: string;
}

/**
 * Base domain hook — provides domain-specific prompt fragments that the
 * master base assembles into a complete prompt.
 */
export interface DomainHook {
  hookKey: string;
  displayName: string;
  domain: string;
  /** Domain-specific rules inserted after universal core rules */
  specializedRules: string;
  /** Card type rules (e.g. vocab, grammar, cloze policies) */
  cardTypeRules: string;
  /** Metadata rules (fields, required vs optional) */
  metadataRules: string;
  /** Tagging conventions specific to this domain */
  taggingRules: string;
  /** HTML template overrides for fc-* structure */
  htmlTemplateOverrides: string;
  /** Few-shot examples for this hook */
  fewShotExamples: FewShotExample[];
  /** JSON Schema extensions for domain-specific metadata fields */
  metadataSchemaExtensions: Record<string, unknown>;
  /** Optional additional validation function */
  additionalValidation?: (card: unknown) => { errors: string[]; warnings: string[] };
  /** Optional content detector returning 0–1 confidence */
  contentDetector?: (content: string) => number;
}

/**
 * Language sub-hook — extends DomainHook with script-specific features.
 */
export interface LangHook extends DomainHook {
  langCode: string;
  targetScript: string;
  proficiencyLevels: string[];
  /** Regex to detect inline readings that should be annotated instead */
  annotationPattern?: RegExp;
  /** Whether the target script is phonetic (no annotations needed) */
  isPhoneticScript: boolean;
  /** The annotation system used (e.g. 'furigana', null for phonetic scripts) */
  annotationSystem: string | null;
  /** HTML method for annotations (e.g. 'ruby', null for phonetic scripts) */
  annotationHtmlMethod: string | null;
}

/**
 * Warning returned when content detection suggests a different hook
 * than the one selected by the user.
 */
export interface MismatchWarning {
  selectedKey: string;
  suggestedKey: string;
  confidence: number;
  message: string;
}

// ---------------------------------------------------------------------------
// Enhancement hook types
// ---------------------------------------------------------------------------

/**
 * A few-shot example for enhancement prompts.
 */
export interface EnhanceFewShotExample {
  name: string;
  input: {
    cards: Array<{
      id: string;
      front: string;
      back: string;
      existing_tags: string[];
      existing_notes: string;
    }>;
    requested_enhancements: {
      add_context: boolean;
      add_tags: boolean;
      fix_formatting: boolean;
    };
  };
  output: {
    enhanced_cards: Array<{
      id: string;
      front: string;
      back: string;
      suggested_tags: string[];
      context_notes: string;
      skipped_enhancements: Array<{
        type: 'add_context' | 'add_tags' | 'fix_formatting';
        reason: string;
      }>;
      image_search_query: string | null;
    }>;
    failed_cards: Array<{
      id: string;
      error: string;
    }>;
  };
  explanation: string;
}

/**
 * Enhancement domain hook — provides domain-specific prompt fragments
 * that the master enhance base assembles into a complete enhancement prompt.
 */
export interface EnhancementDomainHook {
  domain: string;
  displayName: string;
  promptVersion: string;

  /** Bullet list of expertise areas for the role preamble */
  expertiseDescription: string;
  /** Optional disclaimer (MED only) */
  disclaimer?: string;

  /** Additions to Principle 1 (e.g., LANG furigana/ruby bullets) */
  principle1Additions?: string;

  /** Example skip reason for Principle 3 intro */
  triageExampleReason: string;
  /** Domain-specific skip criteria for add_context (markdown bullets) */
  contextSkipCriteria: string;
  /** Domain-specific skip criteria for add_tags (markdown bullets) */
  tagsSkipCriteria: string;

  /** Numbered priority list for add_context */
  contextPriorityList: string;
  /** Good context examples (markdown bullets) */
  contextGoodExamples: string;
  /** Bad context examples (markdown bullets) */
  contextBadExamples: string;

  /** Tag namespace prefix (e.g., "lang::", "med::") */
  tagNamespace: string;
  /** Tag categories with examples (markdown bullets) */
  tagCategories: string;
  /** Good tag examples (markdown bullets) */
  tagGoodExamples: string;
  /** Bad tag examples (markdown bullets) */
  tagBadExamples: string;

  /** Domain-specific fc-* CSS classes reference */
  formattingCssClasses: string;
  /** Additional formatting rules (LaTeX, code blocks, ruby) */
  formattingAdditionalRules?: string;
  /** Domain-specific issues to flag in context_notes */
  formattingFlagRules?: string;
  /** Override default formatting skip criteria */
  formattingSkipCriteria?: string;

  /** Domain-specific image query guidance */
  imageQueryGuidance: string;
  /** Conditions where image_search_query should be null */
  imageQueryNullConditions: string;
  /** Good/bad image query examples */
  imageQueryExamples: string;

  /** Few-shot examples (3 per domain) */
  fewShotExamples: EnhanceFewShotExample[];

  /** Domain label for user message (e.g., "Japanese-English", "medical") */
  userMessageDomainLabel: string;
  /** Extra text for user message (MED disclaimer) */
  userMessageExtra?: string;
}
