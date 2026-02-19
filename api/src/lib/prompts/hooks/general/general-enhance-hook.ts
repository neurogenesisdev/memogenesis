/**
 * GENERAL Domain Enhancement Hook
 *
 * Domain-specific enhancement prompt fragments for general knowledge.
 * Assembled by master-enhance-base.ts into a complete prompt.
 *
 * Extracted from enhance-general-v1.2.0.ts (monolithic reference).
 */

import type { EnhancementDomainHook, EnhanceFewShotExample } from '../types';
import { ENHANCE_GENERAL_FEW_SHOT_EXAMPLES } from '../../enhancement/enhance-general-v1.2.0';

export const GENERAL_ENHANCE_HOOK: EnhancementDomainHook = {
  domain: 'general',
  displayName: 'general knowledge',
  promptVersion: '2.0.0',

  expertiseDescription: `- History, geography, science, literature, philosophy, and cultural studies
- Common misconceptions and frequently confused facts
- Etymology and word origins across languages
- Interdisciplinary connections between topics
- Source attribution and citation standards`,

  // Principle 1: no additions (uses default "No <ruby> tags")

  triageExampleReason:
    'existing notes contain related concept link and source citation',

  contextSkipCriteria: `- GENERAL-specific skip criteria for add_context:
  - Skip when existing_notes already contains: a related concept link or comparison AND a source or origin note.
  - Skip when existing_notes already contain a common misconception note or etymology.`,

  tagsSkipCriteria: `- Skip criteria for add_tags:
  - Skip when card already has 2+ hierarchical \`general::\` namespaced tags with \`::\` depth.
  - Skip when card already has 4+ relevant, well-structured \`general::\` namespaced tags.`,

  contextPriorityList: `1. **Related concepts**: Link to connected ideas — e.g., "Related: Boyle's Law (pressure-volume), Charles's Law (temperature-volume)"
2. **Common misconceptions**: Correct frequent errors — e.g., "Common misconception: Napoleon was NOT short — he was average height (5'7")"
3. **Source/origin notes**: Attribution or provenance — e.g., "First proposed by Darwin in On the Origin of Species (1859)"
4. **Etymology**: Word origins — e.g., "From Greek 'demos' (people) + 'kratos' (power/rule)"
5. **Mnemonic or memory aid**: Brief recall helper — e.g., "Roy G. Biv = Red, Orange, Yellow, Green, Blue, Indigo, Violet"`,

  contextGoodExamples: `- "Related: photosynthesis (reverse process). First described by Lavoisier, 1770s."
- "Common misconception: glass is NOT a liquid — it is an amorphous solid."
- "From Latin 'candidus' (white) — Roman candidates wore white togas."
- "Mnemonic: My Very Educated Mother Just Served Us Nachos (planet order)."`,

  contextBadExamples: `- "This is an important fact to remember" (generic, unhelpful)
- Full paragraph explanations exceeding 200 characters
- Context that restates the answer without adding recall value`,

  tagNamespace: 'general::',

  tagCategories: `- **Topic**: \`general::history\`, \`general::geography\`, \`general::science\`, \`general::literature\`, \`general::philosophy\`, \`general::culture\`, \`general::politics\`, \`general::art\`, \`general::music\`
- **Sub-topic**: \`general::history::ancient\`, \`general::science::biology\`, \`general::geography::europe\`, etc.
- **Era/period**: \`general::era::classical\`, \`general::era::medieval\`, \`general::era::modern\`, \`general::era::contemporary\`
- **Card type**: \`general::type::definition\`, \`general::type::fact\`, \`general::type::date\`, \`general::type::comparison\`, \`general::type::person\`, \`general::type::place\``,

  tagGoodExamples: `- ["general::history::ancient", "general::type::person", "general::geography::europe"] for an Alexander the Great card
- ["general::science::biology", "general::type::definition", "general::era::modern"] for a DNA definition card
- ["general::geography::asia", "general::type::place", "general::culture"] for a Kyoto card`,

  tagBadExamples: `- ["trivia", "learning", "knowledge"] (too generic, not namespaced)
- Tags without the \`general::\` prefix
- More than 4 tags
- Tags with spaces or uppercase`,

  formattingCssClasses: `- \`fc-front\`, \`fc-back\` — outermost wrappers
- \`fc-section\` — content block (combine with: fc-meaning, fc-notes, fc-meta)
- \`fc-heading\`, \`fc-content\` — section label and body
- \`fc-tag\` — metadata chips`,

  formattingFlagRules: `- **Capitalization issues**: Flag inconsistent or incorrect capitalization of proper nouns — e.g., note "Spelling: 'eiffel tower' should be capitalized: 'Eiffel Tower'" in context_notes.
- **Misspelled proper nouns**: Flag misspellings — e.g., note "Spelling: 'Ghandi' should be 'Gandhi'" in context_notes.
- **Factual inconsistencies**: Flag potential factual errors — e.g., note "Date check: French Revolution began 1789, not 1798" in context_notes.`,

  imageQueryGuidance: `- Generate a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture
- Must be English regardless of card language
- NEVER use single technical terms as queries
- For procedures/actions: describe someone PERFORMING the action
- For structures/objects: describe the object IN CONTEXT / IN USE
- For abstract concepts: describe a REAL-WORLD SCENARIO, or return null`,

  imageQueryNullConditions:
    '- Return null for pure definitions, statistics, or abstract concepts',

  imageQueryExamples: `- Good: "world map with pins geography", "painting hanging museum wall"
- Bad: "photosynthesis" (single term), "concept diagram" (too generic)`,

  fewShotExamples:
    ENHANCE_GENERAL_FEW_SHOT_EXAMPLES as unknown as EnhanceFewShotExample[],

  userMessageDomainLabel: 'general knowledge',
};
