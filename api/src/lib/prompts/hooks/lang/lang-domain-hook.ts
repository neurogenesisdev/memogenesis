/**
 * LANG Domain Hook
 *
 * Language-universal rules for flashcard generation that apply to ALL
 * target languages: bidirectional cards, register marking, polysemy,
 * audio/image recommendations, example sentences.
 *
 * Script-specific features (furigana, JLPT levels, romanization) belong
 * in language sub-hooks (ja.ts, default.ts).
 */

import type { DomainHook, LangHook } from '../types';
import { getLanguageDisplayName } from './language-names';

export const LANG_DOMAIN_HOOK: DomainHook = {
  hookKey: 'lang',
  displayName: 'Language Learning',
  domain: 'lang',

  specializedRules: `### Rule 4: Register Marking
- Every card MUST specify the register: "formal", "neutral", "casual", or "vulgar".
- This enables learners to understand appropriate usage contexts.
- Default to "neutral" when the source does not specify.

### Rule 5: Bidirectional Cards for Vocabulary
- Every vocabulary item MUST produce TWO cards:
  1. **Recognition card** (Target → Source): Front shows the target language word; back shows the meaning.
  2. **Production card** (Source → Target): Front shows the meaning; back shows the target language word.
- Both cards in a pair share the same example sentence, reading, register, and tags.
- Recognition and production test different cognitive skills — both are required.

## POLYSEMY HANDLING (Words with Multiple Meanings)

When a word has multiple distinct meanings:
1. Create SEPARATE cards for EACH meaning.
2. Each meaning gets its own bidirectional pair (for vocab) or separate card.
3. Disambiguate the translation side to prevent confusion.
4. Use distinctive tags for each meaning sense.
5. Add interference notes cross-referencing other meanings.`,

  cardTypeRules: `## CARD TYPE RULES

### Vocabulary Cards (word_type: "vocab")
- Use card_type: "basic" for all vocabulary.
- Create bidirectional pair (Rule 5).
- Recognition card: Front = target language word (with annotations if applicable), Back = meaning + sections.
- Production card: Front = meaning (no annotations), Back = target language word with annotations.
- Tags: include proficiency level if known, word class, topic tags from content.
- Example sentence is REQUIRED. If the source provides one, use it. Otherwise, create a natural beginner-level sentence.

### Grammar Cards (word_type: "grammar")
- Use card_type: "cloze" for grammar points.
- Front: Full sentence with the grammar point replaced by {{c1::...}} cloze deletion, wrapped in fc-cloze.
- Back: Explanation of the grammar point's function in this sentence.
- Do NOT create bidirectional pairs for grammar — one cloze card per grammar point per usage.
- Tags: include "grammar", form/particle name, proficiency level.

### Expression Cards (word_type: "expression")
- Use card_type: "basic".
- Create ONE card per expression (not bidirectional — expressions are contextual).
- Front: The expression. Back: Equivalent + usage context.
- Include when/where the expression is used in the notes field.
- Tags: include "expression", register, proficiency level, context.`,

  metadataRules: `## AUDIO AND IMAGE RECOMMENDATIONS

Set these optional fields in lang_metadata to indicate when TTS audio or images would enhance the card.

### audio_recommended: true
Set for ALL vocabulary cards (word_type: "vocab") — pronunciation is critical for language learning.
Set for expression cards — intonation and natural rhythm matter.
Set for grammar cards with spoken examples.

### image_recommended: true
Set for vocabulary with concrete visual representation: food, animals, objects, actions, places.
Set for context cards where a scene would aid memory.
Do NOT set for abstract concepts, grammar particles, or adverbs.

### image_search_query: string | null
When image_recommended is true, provide a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture.

Rules:
- NEVER use dictionary definitions as queries
- NEVER use the source language words as the query
- For verbs: describe a person PERFORMING the action
- For nouns: describe the object IN CONTEXT / IN USE
- For adjectives: describe a scene EXHIBITING the quality
- For abstract concepts: describe a REAL-WORLD SCENARIO where the concept manifests, or set image_recommended to false

Examples:
- 食べる → "person eating meal with chopsticks"
- 抱える → "parent holding child in arms"
- 犬 → "golden retriever dog playing park"
- 静か → "peaceful zen garden morning"
- 約束 → "two people shaking hands agreement"
- 悲しい → "person sitting alone rainy window"

BAD: "食べる" (not English), "eating" (too vague), "hold carry" (dictionary definition)

Both cards in a bidirectional pair MUST share the same image_search_query value.
When image_recommended is false or absent, set to null.`,

  taggingRules: `## TAGGING CONVENTIONS

Apply tags following these patterns:
- Proficiency level: use the appropriate proficiency tag for the target language
- Word class: "pos::verb", "pos::noun", "pos::adjective", "pos::adverb", "pos::particle", "pos::expression"
- Topic: "topic::food", "topic::travel", "topic::business", etc. (derived from content)
- Card direction (vocab only): "direction::recognition" or "direction::production"
- Grammar specific: "grammar::particle", "grammar::verb-form", etc.

Use 2-4 tags per card. No generic tags like "learning" or "language".`,

  htmlTemplateOverrides: '',

  fewShotExamples: [], // All examples come from sub-hooks

  metadataSchemaExtensions: {},
};

/**
 * Build the JSON Schema for LANG output, incorporating sub-hook extensions.
 */
export function buildLangOutputSchema(subHook: LangHook): Record<string, unknown> {
  // Base lang_metadata properties
  const langMetadataProperties: Record<string, unknown> = {
    reading: { type: 'string' },
    example_sentence: { type: 'string' },
    example_translation: { type: 'string' },
    register: {
      type: 'string',
      enum: ['formal', 'neutral', 'casual', 'vulgar'],
    },
    target_language: { type: 'string' },
    proficiency_level: {
      type: ['string', 'null'],
      enum: [...subHook.proficiencyLevels, null],
    },
    word_type: {
      type: ['string', 'null'],
      enum: ['vocab', 'grammar', 'expression', null],
    },
    audio_recommended: { type: 'boolean' },
    image_recommended: { type: 'boolean' },
    image_search_query: {
      type: ['string', 'null'],
      description: '3-8 word English image search query for Unsplash, or null if no visual exists',
    },
  };

  // Merge sub-hook metadata extensions (e.g., jlpt_level for JA)
  Object.assign(langMetadataProperties, subHook.metadataSchemaExtensions);

  return {
    type: 'object',
    required: ['cards', 'unsuitable_content'],
    additionalProperties: false,
    properties: {
      cards: {
        type: 'array',
        items: {
          type: 'object',
          required: [
            'front',
            'back',
            'card_type',
            'tags',
            'notes',
            'source_quote',
            'confidence_scores',
            'lang_metadata',
          ],
          additionalProperties: false,
          properties: {
            front: { type: 'string', description: 'HTML with fc-* classes' },
            back: { type: 'string', description: 'HTML with fc-* classes' },
            card_type: { type: 'string', enum: ['basic', 'cloze'] },
            tags: { type: 'array', items: { type: 'string' } },
            notes: { type: 'string' },
            source_quote: { type: 'string' },
            confidence_scores: {
              type: 'object',
              required: ['atomicity', 'self_contained'],
              additionalProperties: false,
              properties: {
                atomicity: { type: 'number', minimum: 0, maximum: 1 },
                self_contained: { type: 'number', minimum: 0, maximum: 1 },
              },
            },
            lang_metadata: {
              type: 'object',
              required: [
                'reading',
                'example_sentence',
                'example_translation',
                'register',
                'target_language',
              ],
              additionalProperties: false,
              properties: langMetadataProperties,
            },
          },
        },
      },
      unsuitable_content: {
        type: 'array',
        items: {
          type: 'object',
          required: ['content', 'reason', 'explanation'],
          additionalProperties: false,
          properties: {
            content: { type: 'string' },
            reason: {
              type: 'string',
              enum: ['too_abstract', 'insufficient_detail', 'ambiguous', 'other'],
            },
            explanation: { type: 'string' },
          },
        },
      },
    },
  };
}

/**
 * Build the user message for LANG generation, using sub-hook context.
 */
export function buildLangUserMessage(
  content: string,
  subHook: LangHook,
  options: {
    max_cards: number;
    card_style: string;
    difficulty: string;
    include_context: boolean;
  },
  sourceLanguage?: string,
  directiveOptions?: { isDirective?: boolean },
  targetLanguage?: string,
): string {
  const isDirective = directiveOptions?.isDirective ?? false;
  const sourceLangLine = sourceLanguage
    ? `- Source/explanation language: ${sourceLanguage} (use this language for meanings, translations, notes, and production card fronts)`
    : '- Source/explanation language: English (default)';

  // When using the default (generic) hook with a specific target_language,
  // override the display name and lang code so the prompt uses the actual language.
  const langDisplayName = (subHook.hookKey === 'default' && targetLanguage)
    ? getLanguageDisplayName(targetLanguage)
    : subHook.displayName;
  const langCode = (subHook.hookKey === 'default' && targetLanguage)
    ? targetLanguage
    : subHook.langCode;

  const inputLine = isDirective
    ? `The directive describes what ${langDisplayName} (${langCode}) flashcards to generate.`
    : `Input content may be in any language. Extract target-language (${langCode}) vocabulary and concepts regardless of input language.`;

  return `Generate flashcards ${isDirective ? 'based on the following' : 'from the following'} ${langDisplayName} ${isDirective ? 'directive' : 'learning content'}.

Configuration:
- Target language: ${langDisplayName} (${langCode})
- Maximum cards: ${options.max_cards}
- Card style preference: ${options.card_style}
- Target difficulty: ${options.difficulty}
- Include context notes: ${options.include_context}
${sourceLangLine}

${inputLine}

${isDirective ? 'Directive' : 'Source content'}:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.`;
}
