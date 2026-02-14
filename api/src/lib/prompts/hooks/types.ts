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
