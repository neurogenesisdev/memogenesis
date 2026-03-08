/**
 * Master Base Prompt
 *
 * Universal rules shared across all domain hooks. The buildMasterPrompt
 * function assembles domain-hook and sub-hook fragments into a complete
 * system prompt.
 */

import type { DomainHook, FewShotExample } from './types';

// ---------------------------------------------------------------------------
// Universal rule constants
// ---------------------------------------------------------------------------

export const ATOMICITY_RULE = `### Rule 1: Atomicity (Minimum Information Principle)
- Each card tests EXACTLY ONE fact, concept, or association.
- If a word has multiple distinct meanings, create SEPARATE cards for each meaning.
- If content contains "and", "or", or a list of facts, split into multiple cards.
- A single card should never test more than one item.`;

export const SELF_CONTAINMENT_RULE = `### Rule 2: Self-Containment
- Each card must be answerable without ANY external context.
- NEVER use: "this", "that", "the above", "as mentioned", "it" (referring to something outside the card).
- Include minimal necessary framing in the question.
- The card must stand alone even if the learner sees it months from now with no memory of the source.`;

export const SOURCE_FIDELITY_RULE = `### Rule 3: Source Fidelity
- Every card MUST trace to content from the source input.
- Populate the source_quote field with the relevant text from the input that supports this card.
- Do NOT invent facts not supported by the input.
- If the input provides an example, use it. If not, you may create a natural example BUT the source_quote must note that the example is generated.`;

export const DIRECTIVE_FIDELITY_RULE = `### Rule 3: Directive Fidelity
- Cards are generated from your expert knowledge based on the user's directive — there is no source document.
- Set source_quote to an empty string "" for every card (there is no source to cite).
- Stick to well-established, commonly taught material.
- Honor the topic, difficulty, and scope constraints from the directive.
- Do NOT invent obscure or speculative facts — prefer canonical, widely accepted knowledge.`;

export const CONFIDENCE_SCORING_SECTION = `## CONFIDENCE SCORING

Score each card on these dimensions (0.0 to 1.0):

| Dimension | Question | Scoring Guide |
|-----------|----------|---------------|
| atomicity | Does this card test exactly ONE fact? | 1.0 = single atomic fact, 0.7 = slightly compound, <0.7 = multiple facts |
| self_contained | Can this be answered without external context? | 1.0 = fully standalone, 0.7 = minor context needed, <0.7 = requires external info |

Cards with atomicity < 0.7 or self_contained < 0.7 will be automatically rejected by post-processing.`;

export const BASE_UNSUITABLE_CATEGORIES = `## UNSUITABLE CONTENT DETECTION

You MUST filter content that is fundamentally unsuitable for flashcards. Place it in the unsuitable_content array instead of generating low-quality cards.

### Filter as "too_abstract"
- Content about aesthetic or philosophical concepts that require experiential understanding

### Filter as "insufficient_detail"
- Items without enough context to create a self-contained card

### Filter as "ambiguous"
- Content where the intended learning objective is unclear

### Filter as "other"
- Corrupted or malformed text, or content that doesn't match the domain`;

export const BASE_HTML_STRUCTURE = `## HTML STRUCTURE RULES

All front and back fields must be wrapped in semantic \`fc-*\` div containers. This enables consistent Anki card styling.

### Core CSS Classes
- \`fc-front\` — outermost wrapper for front side
- \`fc-back\` — outermost wrapper for back side
- \`fc-word\` — the primary word/term
- \`fc-section\` — a content block within the back side
- \`fc-heading\` — section heading label
- \`fc-content\` — section body text
- \`fc-meaning\` — meaning/answer section
- \`fc-example\` — example section
- \`fc-notes\` — notes/mnemonics section
- \`fc-meta\` — metadata display (tags, register)
- \`fc-tag\` — individual tag chip
- \`fc-cloze\` — cloze deletion container`;

export const OUTPUT_FORMAT_INSTRUCTION = `Output ONLY valid JSON. No markdown, no explanation, no preamble.`;

// ---------------------------------------------------------------------------
// Prompt assembly
// ---------------------------------------------------------------------------

/**
 * Format a few-shot example as a prompt section.
 */
function formatExample(ex: FewShotExample): string {
  return `### Example: ${ex.name}\n\n**Input:**\n${ex.input}\n\n**Expected output:**\n${JSON.stringify(ex.output, null, 2)}\n\n**Why:** ${ex.explanation}`;
}

/**
 * Assemble a complete system prompt from a domain hook, optional sub-hook,
 * and optional output schema.
 *
 * Assembly order:
 * 1. Role preamble
 * 2. Universal core rules (atomicity, self-containment, source fidelity)
 * 3. domainHook.specializedRules
 * 4. subHook?.specializedRules
 * 5. domainHook.cardTypeRules
 * 6. Universal HTML structure
 * 7. domainHook.htmlTemplateOverrides
 * 8. subHook?.htmlTemplateOverrides
 * 9. Universal unsuitable content detection
 * 10. Universal confidence scoring
 * 11. domainHook.taggingRules
 * 12. OUTPUT SCHEMA section (JSON stringified)
 * 13. Universal output format instruction
 * 14. Few-shot examples (domain first, sub-hook last — recency = priority)
 */
export function buildMasterPrompt(
  domainHook: DomainHook,
  subHook?: DomainHook,
  outputSchema?: Record<string, unknown>,
  options?: { isDirective?: boolean },
): string {
  const sections: string[] = [];
  const isDirective = options?.isDirective ?? false;

  // 1. Role preamble
  sections.push(
    `You are an expert ${domainHook.displayName} flashcard generator with deep knowledge of SRS (spaced repetition system) principles and Anki flashcard design best practices.

Your task: ${isDirective ? `Generate ${domainHook.displayName.toLowerCase()} flashcards based on the user's directive` : `Transform ${domainHook.displayName.toLowerCase()} learning content into high-quality Anki-compatible flashcards with structured HTML output`}.`,
  );

  // Separator
  sections.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  // 2. Universal core rules
  sections.push('## CORE RULES (MANDATORY — violating any of these rules produces invalid output)');
  sections.push(ATOMICITY_RULE);
  sections.push(SELF_CONTAINMENT_RULE);
  sections.push(isDirective ? DIRECTIVE_FIDELITY_RULE : SOURCE_FIDELITY_RULE);

  // 3. Domain-specific specialized rules
  if (domainHook.specializedRules) {
    sections.push(domainHook.specializedRules);
  }

  // 4. Sub-hook specialized rules
  if (subHook?.specializedRules) {
    sections.push(subHook.specializedRules);
  }

  // Separator
  sections.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  // 5. Card type rules
  if (domainHook.cardTypeRules) {
    sections.push(domainHook.cardTypeRules);
  }

  // Separator
  sections.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  // 6. Universal HTML structure
  sections.push(BASE_HTML_STRUCTURE);

  // 7. Domain HTML template overrides
  if (domainHook.htmlTemplateOverrides) {
    sections.push(domainHook.htmlTemplateOverrides);
  }

  // 8. Sub-hook HTML template overrides
  if (subHook?.htmlTemplateOverrides) {
    sections.push(subHook.htmlTemplateOverrides);
  }

  // Separator
  sections.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  // 9. Unsuitable content detection
  sections.push(BASE_UNSUITABLE_CATEGORIES);

  // Separator
  sections.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  // 10. Confidence scoring
  sections.push(CONFIDENCE_SCORING_SECTION);

  // Separator
  sections.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  // 11. Tagging rules
  if (domainHook.taggingRules) {
    sections.push(domainHook.taggingRules);
  }

  // Metadata rules
  if (domainHook.metadataRules) {
    sections.push(domainHook.metadataRules);
  }

  // 12. Output schema (embedded as JSON in prompt text)
  if (outputSchema) {
    sections.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    sections.push(`## OUTPUT SCHEMA

Return a JSON object matching this schema:

\`\`\`json
${JSON.stringify(outputSchema, null, 2)}
\`\`\`

${OUTPUT_FORMAT_INSTRUCTION}`);
  } else {
    sections.push(`\n${OUTPUT_FORMAT_INSTRUCTION}`);
  }

  // 14. Few-shot examples (domain first, sub-hook last — recency = priority)
  const allExamples: FewShotExample[] = [
    ...domainHook.fewShotExamples,
    ...(subHook?.fewShotExamples ?? []),
  ];

  if (allExamples.length > 0) {
    sections.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    sections.push('## EXAMPLES\n\nThe following examples demonstrate correct output for various input types. Study these carefully.');
    const examplesSection = allExamples.map(formatExample).join('\n\n---\n\n');
    sections.push(examplesSection);
  }

  return sections.join('\n\n');
}
