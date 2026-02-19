/**
 * MEM Domain Enhancement Hook
 *
 * Domain-specific enhancement prompt fragments for memory techniques.
 * Assembled by master-enhance-base.ts into a complete prompt.
 *
 * Uses formattingFlagRules for inconsistent mnemonic notation, mismatched
 * number/letter associations, ambiguous encoding. No formattingAdditionalRules
 * or custom formattingSkipCriteria (uses defaults).
 *
 * Extracted from enhance-mem-v1.2.0.ts (monolithic reference).
 */

import type { EnhancementDomainHook, EnhanceFewShotExample } from '../types';
import { ENHANCE_MEM_FEW_SHOT_EXAMPLES } from '../../enhancement/enhance-mem-v1.2.0';

export const MEM_ENHANCE_HOOK: EnhancementDomainHook = {
  domain: 'mem',
  displayName: 'memory techniques',
  promptVersion: '2.0.0',

  expertiseDescription: `- Method of Loci (memory palace): journey construction, station placement, vivid imagery
- Major System: number-to-consonant mapping (0=S/Z, 1=T/D, 2=N, 3=M, 4=R, 5=L, 6=J/SH/CH, 7=K/G, 8=F/V, 9=P/B)
- PAO System (Person-Action-Object): image creation, chunking strategies
- Peg System: rhyming pegs, shape pegs, number-shape associations
- Linking/Story Method: narrative chains, exaggerated imagery
- Memory competition events: numbers, cards, names, words, binary
- Encoding principles: vividness, action, emotion, humor, spatial placement`,

  triageExampleReason:
    'existing notes contain encoding strategy suggestion and personal imagery prompt',

  contextSkipCriteria: `- MEM-specific skip criteria for add_context:
  - Skip when existing_notes already contains: an encoding strategy suggestion OR a personal imagery prompt.
  - Skip when existing_notes already contain technique variation or competition tip.`,

  tagsSkipCriteria: `- Skip criteria for add_tags:
  - Skip when card already has a memory technique tag (e.g., \`mem::method-of-loci\` or \`mem::major-system\`).
  - Skip when card already has 4+ relevant, well-structured \`mem::\` namespaced tags.`,

  contextPriorityList: `1. **Encoding strategy suggestions**: How to memorize — e.g., "Encode: visualize a TIGER (T=1, G=7) eating at a TABLE (T=1, B=9, L=5) → 17195"
2. **Personal imagery prompts**: Vivid scene ideas — e.g., "Imagery: make it vivid — the tiger is neon orange, the table is on fire, smell of burning wood"
3. **Technique variations**: Alternative approaches — e.g., "Alt: use PAO instead — Person: Einstein, Action: riding, Object: bicycle → chunk of 6 digits"
4. **Competition tips**: Speed/accuracy — e.g., "Competition: review images within 10s of encoding. Speed comes after accuracy is consistent."
5. **System cross-references**: Links between systems — e.g., "Major System: 7=K,G. Peg: 7 = heaven (rhyming peg). Combine for stronger encoding."`,

  contextGoodExamples: `- "Major: 42 = RN → RaiN. Visualize heavy rain drenching you. Make it personal — your front door."
- "PAO chunk: 3 pairs of digits per image. Speed: 1-2s per image in competition. Practice: 15min/day."
- "Loci tip: use familiar routes (home→work). 5-7 stations per room. Walk the route physically first."
- "Alt: if Major System is hard, try Dominic System (uses initials instead of consonant sounds)."`,

  contextBadExamples: `- "This is a useful memory technique" (generic, unhelpful)
- Full paragraph explanations exceeding 200 characters
- Context that restates the association without adding encoding value`,

  tagNamespace: 'mem::',

  tagCategories: `- **Technique**: \`mem::method-of-loci\`, \`mem::peg-system\`, \`mem::major-system\`, \`mem::pao\`, \`mem::linking\`, \`mem::dominic-system\`
- **Competition**: \`mem::competition\`, \`mem::speed-event\`
- **Practice**: \`mem::practice\`, \`mem::drill\`
- **Data type**: \`mem::type::number\`, \`mem::type::name\`, \`mem::type::card\`, \`mem::type::word\`, \`mem::type::binary\`, \`mem::type::date\``,

  tagGoodExamples: `- ["mem::major-system", "mem::type::number", "mem::practice"] for a Major System number-image card
- ["mem::pao", "mem::competition", "mem::type::card"] for a PAO card deck card
- ["mem::method-of-loci", "mem::practice"] for a memory palace card`,

  tagBadExamples: `- ["memory", "technique", "numbers"] (not namespaced)
- Tags without the \`mem::\` prefix
- More than 4 tags
- Tags with spaces or uppercase`,

  formattingCssClasses: `- \`fc-front\`, \`fc-back\` — outermost wrappers
- \`fc-section\` — content block (combine with: fc-meaning, fc-notes, fc-meta)
- \`fc-heading\`, \`fc-content\` — section label and body
- \`fc-tag\` — metadata chips`,

  formattingFlagRules: `- **Inconsistent mnemonic notation**: Flag mixed notation systems — e.g., note "Notation issue: Major System mapping '7=K' conflicts with standard '7=K,G' — clarify intended mapping" in context_notes.
- **Mismatched number/letter associations**: Flag incorrect mappings — e.g., note "Major System error: '5=S' is incorrect — standard mapping is '5=L'" in context_notes.
- **Ambiguous encoding**: Flag unclear imagery — e.g., note "Encoding unclear: 'big animal' is too vague — specify species for vivid recall" in context_notes.`,

  imageQueryGuidance: `- Generate a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture
- Must be English regardless of card language
- NEVER use single technical terms as queries (e.g., "mnemonics", "encoding")
- For visualization techniques: describe the physical scene or setting
- For encoding examples: describe the vivid mental picture concretely`,

  imageQueryNullConditions:
    '- Return null for abstract principles, definitions, or step sequences',

  imageQueryExamples: `- Good: "person walking through doorway memory palace", "mental map visualization"
- Bad: "mnemonics" (single term), "memory concept" (too generic)`,

  fewShotExamples:
    ENHANCE_MEM_FEW_SHOT_EXAMPLES as unknown as EnhanceFewShotExample[],

  userMessageDomainLabel: 'memory technique',
};
