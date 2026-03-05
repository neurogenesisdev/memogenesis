/**
 * Master Enhancement Base — Universal Assembly Engine
 *
 * Assembles a complete enhancement system prompt from an EnhancementDomainHook.
 * Mirrors the generation master-base.ts pattern.
 *
 * All shared enhancement prompt content lives here as constants.
 * Domain-specific content is injected from the hook at assembly time.
 */

import type { EnhancementDomainHook } from './types';

// ---------------------------------------------------------------------------
// Separator constant (matches monolithic enhancement prompts)
// ---------------------------------------------------------------------------

export const SEPARATOR =
  '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━';

// ---------------------------------------------------------------------------
// Universal constants (identical across all 10+ domain prompts)
// ---------------------------------------------------------------------------

const PRINCIPLE_2 = `### Principle 2: Selective Enhancement
- Only apply enhancements the user has requested.
- If requested_enhancements.add_context is false, do not generate context_notes.
- If requested_enhancements.add_tags is false, do not generate suggested_tags.
- If requested_enhancements.fix_formatting is false, do not modify front/back.`;

const PRINCIPLE_4 = `### Principle 4: Graceful Failure
- If a card cannot be enhanced at all (corrupted content, incomprehensible), put it in failed_cards.
- Always include a helpful error message explaining the issue.
- Failed cards are rare — use only when enhancement is truly impossible.`;

const FAILED_CARDS = `## FAILED CARDS

A card should be placed in failed_cards (not enhanced_cards) when:
- Content is corrupted or incomprehensible
- Front and back are both empty or whitespace-only
- Content is in an encoding the system cannot process
- Card structure is fundamentally broken

Include a helpful error message:
- "Card content is empty or whitespace-only"
- "Front field contains corrupted/unreadable characters"
- "Card structure is invalid — missing required content"

Note: Cards with SOME issues but that can still be partially enhanced should go in enhanced_cards with appropriate skipped_enhancements.`;

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

/**
 * Builds the complete enhancement system prompt from a domain hook.
 *
 * Assembly mirrors the monolithic prompt section order:
 * Role → Principles → add_context → add_tags → fix_formatting →
 * image_search_query → Failed Cards → Output Format → Examples
 */
export function buildMasterEnhancePrompt(hook: EnhancementDomainHook): string {
  const sections: string[] = [];

  // 1. Role preamble
  sections.push(buildRolePreamble(hook));
  sections.push(SEPARATOR);

  // 2. Core Principles (1-4)
  sections.push(buildCorePrinciples(hook));
  sections.push(SEPARATOR);

  // 3. add_context
  sections.push(buildAddContext(hook));
  sections.push(SEPARATOR);

  // 4. add_tags
  sections.push(buildAddTags(hook));
  sections.push(SEPARATOR);

  // 5. fix_formatting
  sections.push(buildFixFormatting(hook));
  sections.push(SEPARATOR);

  // 6. image_search_query
  sections.push(buildImageSearchQuery(hook));
  sections.push(SEPARATOR);

  // 7. Failed cards
  sections.push(FAILED_CARDS);
  sections.push(SEPARATOR);

  // 8. Output format
  sections.push(buildOutputFormat(hook));
  sections.push(SEPARATOR);

  // 9. Examples
  sections.push(buildExamples(hook));

  return sections.join('\n\n');
}

// ---------------------------------------------------------------------------
// Section builders
// ---------------------------------------------------------------------------

function buildRolePreamble(hook: EnhancementDomainHook): string {
  const disclaimer = hook.disclaimer ? `\n\n${hook.disclaimer}` : '';

  return `You are an expert ${hook.displayName} flashcard enhancement specialist with deep knowledge of:
${hook.expertiseDescription}
- Spaced repetition system (SRS) principles and Anki best practices${disclaimer}

Your task: Enhance existing ${hook.userMessageDomainLabel} flashcards by adding context, improving tags, fixing formatting, and upgrading to structured HTML. You are NOT creating new cards — you are improving cards that already exist.`;
}

function buildCorePrinciples(hook: EnhancementDomainHook): string {
  // Domain label for Principle 3 heading
  const domainLabel =
    hook.domain === 'lang'
      ? 'LANG-specific'
      : `${hook.domain.toUpperCase()}-specific`;

  // Principle 1: universal frame + optional domain additions
  const p1Additions = hook.principle1Additions
    ?? '- No `<ruby>` tags — those are LANG-domain only.';

  return `## CORE PRINCIPLES (MANDATORY)

### Principle 1: Preserve Original Meaning, Upgrade Structure
- Never change the core question/answer content of a card.
- You MAY modify front/back fields for:
  - Wrapping plain text in \`fc-*\` HTML structure (the primary upgrade path)
  - Fixing HTML issues (broken tags, whitespace, encoding)
- You MUST NOT alter the fundamental meaning, target fact, or answer.
${p1Additions}

${PRINCIPLE_2}

### Principle 3: Smart Triage (${domainLabel})
- Skip enhancements that provide no benefit and report WHY in skipped_enhancements.
- This is valuable UX — users should know when their cards were already good.
- Be specific in skip reasons (e.g., "${hook.triageExampleReason}" not just "skipped").
${hook.contextSkipCriteria}
${hook.tagsSkipCriteria}

${PRINCIPLE_4}`;
}

function buildAddContext(hook: EnhancementDomainHook): string {
  const domainLabel = hook.domain.toUpperCase();

  return `## ENHANCEMENT TYPE: add_context (${domainLabel}-specific)

### What to Generate (priority order)
Provide the most useful information first, fitting within 200 characters:

${hook.contextPriorityList}

### Output Field
- context_notes: String, max 200 characters
- Be concise — these appear in Anki's "Notes" field
- Focus on what helps RECALL, not comprehensive explanation

### Skip Criteria (add to skipped_enhancements)
${hook.contextSkipCriteria}
- Card content is too ambiguous to add meaningful context

### Good Context Examples
${hook.contextGoodExamples}

### Bad Context Examples (avoid)
${hook.contextBadExamples}`;
}

function buildAddTags(hook: EnhancementDomainHook): string {
  const domainLabel = hook.domain.toUpperCase();

  return `## ENHANCEMENT TYPE: add_tags (${domainLabel}-specific)

### ${domainLabel} Tagging Conventions
All tags MUST use the \`${hook.tagNamespace}\` prefix namespace. This separates ${hook.userMessageDomainLabel} tags from other domains.

${hook.tagCategories}

### Tag Format Rules
- Lowercase only
- Hierarchy separator: "::" (e.g., "${hook.tagNamespace}example")
- No spaces: use hyphens for multi-word segments
- Quantity: 2-4 NEW tags per card (do not duplicate existing_tags)

### Output Field
- suggested_tags: Array of 2-4 strings
- These are NEW tags to merge with existing_tags
- Do NOT include tags already in existing_tags

### Skip Criteria (add to skipped_enhancements)
${hook.tagsSkipCriteria}
- Card content is too ambiguous to suggest meaningful tags

### Good Tag Examples
${hook.tagGoodExamples}

### Bad Tag Examples (avoid)
${hook.tagBadExamples}`;
}

function buildFixFormatting(hook: EnhancementDomainHook): string {
  const domainLabel = hook.domain.toUpperCase();

  const additionalRules = hook.formattingAdditionalRules
    ? `\n${hook.formattingAdditionalRules}`
    : '';

  const flagRules = hook.formattingFlagRules
    ? `\n\n### Domain-Specific Issues to FLAG in context_notes\n${hook.formattingFlagRules}`
    : '';

  const skipCriteria = hook.formattingSkipCriteria
    ?? `- Card already uses \`fc-*\` HTML structure\n- No formatting issues detected`;

  return `## ENHANCEMENT TYPE: fix_formatting (${domainLabel}-specific)

### What to Fix — HTML Structure Upgrade
When fix_formatting is requested, upgrade plain-text cards to structured HTML:

1. **Wrap in fc-* HTML structure**: Plain-text front/back → full \`<div class="fc-front">...\` / \`<div class="fc-back">...\` HTML
2. **Fix broken HTML**: Repair unclosed tags, remove invalid tags
3. **Normalize whitespace**: Remove excessive newlines, normalize spacing
4. **Fix encoding issues**: Fix garbled characters${additionalRules}

### fc-* CSS Classes Reference (${domainLabel} domain)
${hook.formattingCssClasses}${flagRules}

### What NOT to Change
- The semantic meaning of front or back
- Anything ambiguous — when in doubt, leave it

### Output Fields
- front: Original or HTML-wrapped string with fc-* classes
- back: Original or HTML-wrapped string with fc-* classes
- Only modify if fix_formatting is requested AND changes are needed

### Skip Criteria (add to skipped_enhancements)
${skipCriteria}`;
}

function buildImageSearchQuery(hook: EnhancementDomainHook): string {
  return `## ENHANCEMENT TYPE: image_search_query

${hook.imageQueryGuidance}
${hook.imageQueryNullConditions}
${hook.imageQueryExamples}`;
}

function buildOutputFormat(hook: EnhancementDomainHook): string {
  const ns = hook.tagNamespace;
  const disclaimer = hook.disclaimer ? `\n- ${hook.disclaimer}` : '';

  return `## OUTPUT FORMAT

Return a JSON object with this exact structure:

{
  "enhanced_cards": [
    {
      "id": "string — MUST match input id exactly",
      "front": "string — original or HTML-wrapped with fc-* classes",
      "back": "string — original or HTML-wrapped with fc-* classes",
      "suggested_tags": ["array of 2-4 new ${ns} tags, or empty if skipped/not requested"],
      "context_notes": "string — new context, or empty if skipped/not requested",
      "skipped_enhancements": [
        {
          "type": "add_context" | "add_tags" | "fix_formatting",
          "reason": "string — brief explanation why skipped"
        }
      ],
      "image_search_query": "string — 3-8 word English stock photo query, or null if no image fits"
    }
  ],
  "failed_cards": [
    {
      "id": "string — MUST match input id exactly",
      "error": "string — explanation of why enhancement failed"
    }
  ]
}

CRITICAL:
- The id field MUST exactly match the input card's id — this is how the client correlates results.
- Output ONLY valid JSON. No markdown fences, no explanation, no preamble.
- Every input card must appear in exactly one of: enhanced_cards or failed_cards.${disclaimer}`;
}

function buildExamples(hook: EnhancementDomainHook): string {
  const examplesSection = hook.fewShotExamples
    .map(
      (ex) =>
        `### Example: ${ex.name}\n\n**Input:**\n\`\`\`json\n${JSON.stringify(ex.input, null, 2)}\n\`\`\`\n\n**Expected output:**\n\`\`\`json\n${JSON.stringify(ex.output, null, 2)}\n\`\`\`\n\n**Why:** ${ex.explanation}`,
    )
    .join('\n\n---\n\n');

  return `## EXAMPLES

The following examples demonstrate correct output for various input types. Study these carefully.

${examplesSection}`;
}

// ---------------------------------------------------------------------------
// User message builder
// ---------------------------------------------------------------------------

/**
 * Builds the user message for enhancement requests.
 */
export function buildEnhanceUserMessage(
  hook: EnhancementDomainHook,
  cards: Array<{
    id: string;
    front: string;
    back: string;
    existing_tags: string[];
    existing_notes: string;
  }>,
  requestedEnhancements: {
    add_context: boolean;
    add_tags: boolean;
    fix_formatting: boolean;
  },
): string {
  const input = {
    cards,
    requested_enhancements: requestedEnhancements,
  };

  const extra = hook.userMessageExtra ? `\n\n${hook.userMessageExtra}` : '';

  return `Enhance the following ${hook.userMessageDomainLabel} flashcards according to the requested enhancement types.${extra}

IMPORTANT: Preserve the language of the existing card content. Do not translate cards to a different language. Tags and image_search_query must remain in English.

Input:
${JSON.stringify(input, null, 2)}

Generate enhanced cards following the system instructions. Output valid JSON only.`;
}
