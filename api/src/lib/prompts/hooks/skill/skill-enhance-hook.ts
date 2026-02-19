/**
 * SKILL Domain Enhancement Hook
 *
 * Domain-specific enhancement prompt fragments for practical skills.
 * Assembled by master-enhance-base.ts into a complete prompt.
 *
 * Uses formattingFlagRules for inconsistent measurements, unnumbered steps,
 * inconsistent terminology. No formattingAdditionalRules or custom
 * formattingSkipCriteria (uses defaults).
 *
 * Extracted from enhance-skill-v1.2.0.ts (monolithic reference).
 */

import type { EnhancementDomainHook, EnhanceFewShotExample } from '../types';
import { ENHANCE_SKILL_FEW_SHOT_EXAMPLES } from '../../enhancement/enhance-skill-v1.2.0';

export const SKILL_ENHANCE_HOOK: EnhancementDomainHook = {
  domain: 'skill',
  displayName: 'practical skills',
  promptVersion: '2.0.0',

  expertiseDescription: `- Cooking: techniques, food safety, equipment, knife skills, baking science
- Sports: form, training principles, injury prevention, rules
- Crafts: woodworking, knitting, sewing, pottery, metalwork
- Music performance: instrument technique, practice methods, scales, theory
- Gardening: plant care, soil science, seasonal planning, pest management
- DIY/Home improvement: tools, safety, building codes, materials
- Photography: exposure triangle, composition, editing, equipment`,

  triageExampleReason:
    'existing notes contain safety warning and practice tip for knife grip',

  contextSkipCriteria: `- SKILL-specific skip criteria for add_context:
  - Skip when existing_notes already contains: a safety note (if applicable) AND a practice tip or common mistake note.
  - Skip when existing_notes already contain equipment requirements and related technique.`,

  tagsSkipCriteria: `- Skip criteria for add_tags:
  - Skip when card already has a skill category tag (e.g., \`skill::cooking\`) AND a difficulty tag (e.g., \`skill::difficulty::beginner\`).
  - Skip when card already has 4+ relevant, well-structured \`skill::\` namespaced tags.`,

  contextPriorityList: `1. **Safety warnings**: Critical safety info — e.g., "Safety: always cut away from body. Keep fingers curled (claw grip)."
2. **Equipment needs**: Required tools — e.g., "Requires: sharp chef's knife (8"), cutting board, damp towel underneath."
3. **Common mistakes**: Frequent errors — e.g., "Common mistake: overcrowding the pan — reduces heat, causes steaming instead of searing."
4. **Practice tips**: How to improve — e.g., "Practice: start with soft vegetables (mushrooms). Work up to hard ones (carrots)."
5. **Related techniques**: Connected skills — e.g., "Related: julienne (matchstick), brunoise (fine dice), chiffonade (ribbon cut)."`,

  contextGoodExamples: `- "Safety: claw grip, cut away from body. Common mistake: dull knife (more dangerous). Keep blade sharp."
- "Equipment: 8" chef's knife, stable cutting board. Practice: start with potatoes, work up to onions."
- "Common mistake: not preheating pan. Related: searing, deglazing, fond (browned bits)."
- "Safety: wear eye protection. Wood dust is a carcinogen with prolonged exposure. Use dust collection."`,

  contextBadExamples: `- "This is an important technique" (generic, unhelpful)
- Full paragraph explanations exceeding 200 characters
- Context that restates the technique description without adding recall value`,

  tagNamespace: 'skill::',

  tagCategories: `- **Category**: \`skill::cooking\`, \`skill::woodworking\`, \`skill::sports\`, \`skill::music\`, \`skill::gardening\`, \`skill::photography\`, \`skill::diy\`, \`skill::crafts\`, \`skill::fitness\`
- **Difficulty**: \`skill::difficulty::beginner\`, \`skill::difficulty::intermediate\`, \`skill::difficulty::advanced\`
- **Equipment**: \`skill::equipment::knife\`, \`skill::equipment::saw\`, \`skill::equipment::camera\`, etc.
- **Card type**: \`skill::type::technique\`, \`skill::type::safety\`, \`skill::type::setup\`, \`skill::type::theory\`, \`skill::type::recipe\``,

  tagGoodExamples: `- ["skill::cooking", "skill::type::technique", "skill::difficulty::beginner", "skill::equipment::knife"] for a knife skills card
- ["skill::woodworking", "skill::type::safety", "skill::difficulty::intermediate"] for a table saw safety card
- ["skill::photography", "skill::type::theory", "skill::difficulty::beginner"] for an exposure triangle card`,

  tagBadExamples: `- ["cooking", "skill", "technique"] (not namespaced)
- Tags without the \`skill::\` prefix
- More than 4 tags
- Tags with spaces or uppercase`,

  formattingCssClasses: `- \`fc-front\`, \`fc-back\` — outermost wrappers
- \`fc-section\` — content block (combine with: fc-meaning, fc-notes, fc-meta)
- \`fc-heading\`, \`fc-content\` — section label and body
- \`fc-tag\` — metadata chips`,

  formattingFlagRules: `- **Inconsistent measurements**: Flag mixed systems — e.g., note "Measurement inconsistency: mixes '350F' and '180C' — use one system or show both" in context_notes.
- **Unnumbered steps**: Flag unordered procedures — e.g., note "Steps should be numbered for clarity: (1), (2), (3)" in context_notes.
- **Inconsistent terminology**: Flag mixed terms — e.g., note "Terminology: mixing 'sauteing' and 'pan-frying' — these are different techniques" in context_notes.`,

  imageQueryGuidance: `- Generate a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture
- Must be English regardless of card language
- NEVER use single technical terms as queries (e.g., "castling", "mise en place")
- For techniques: describe someone PERFORMING the action
- For equipment: describe the tool or gear IN USE`,

  imageQueryNullConditions:
    '- Return null for rules, strategies, or abstract concepts',

  imageQueryExamples: `- Good: "chef cutting vegetables kitchen", "chess player studying board"
- Bad: "castling" (single term), "cooking technique" (too generic)`,

  fewShotExamples:
    ENHANCE_SKILL_FEW_SHOT_EXAMPLES as unknown as EnhanceFewShotExample[],

  userMessageDomainLabel: 'practical skills',
};
