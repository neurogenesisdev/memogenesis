/**
 * MED Domain Enhancement Hook
 *
 * Domain-specific enhancement prompt fragments for medical education.
 * Assembled by master-enhance-base.ts into a complete prompt.
 *
 * Uses disclaimer field (educational purposes only) and formattingFlagRules
 * for brand name/abbreviation flagging.
 *
 * Extracted from enhance-med-v1.2.0.ts (monolithic reference).
 */

import type { EnhancementDomainHook, EnhanceFewShotExample } from '../types';
import { ENHANCE_MED_FEW_SHOT_EXAMPLES } from '../../enhancement/enhance-med-v1.2.0';

export const MED_ENHANCE_HOOK: EnhancementDomainHook = {
  domain: 'med',
  displayName: 'medical education',
  promptVersion: '2.0.0',

  expertiseDescription: `- USMLE Step 1/2 and COMLEX high-yield content
- AnKing deck organization and tagging conventions
- Pharmacology: drug classes, mechanisms, interactions, adverse effects
- Pathology: clinical presentations, pathophysiology, histological findings
- Anatomy: structures, innervation, blood supply, clinical correlations
- First Aid, Sketchy, Pathoma, and Boards & Beyond resource mappings`,

  disclaimer:
    '⚠️ DISCLAIMER: All enhancements are for educational purposes only. Not for clinical decision-making.',

  triageExampleReason:
    'existing notes contain clinical pearl about lactic acidosis risk and drug interaction with contrast',

  contextSkipCriteria: `- MED-specific skip criteria for add_context:
  - Skip when existing_notes already contains: a clinical pearl or mechanism note.
  - For pharmacology cards, also skip when drug interactions are already noted.
  - Skip when existing_notes already contain a red flag or safety warning.`,

  tagsSkipCriteria: `- Skip criteria for add_tags:
  - Skip when card already has a \`med::\` domain tag (e.g., \`med::pharmacology\`) AND an organ system tag (e.g., \`med::system::cardiovascular\`).
  - Skip when card already has 4+ relevant, well-structured \`med::\` namespaced tags.`,

  contextPriorityList: `1. **Clinical pearl**: High-yield fact for boards — e.g., "Metformin: hold 48h before/after iodinated contrast"
2. **Drug interactions**: Dangerous combinations — e.g., "ACEi + K-sparing diuretic → hyperkalemia risk"
3. **Red flags / safety warnings**: Critical safety information — e.g., "⚠️ Never give succinylcholine in hyperkalemia/burns"
4. **Differential diagnosis hint**: Key distinguishing feature — e.g., "Unlike Crohn's, UC does NOT have skip lesions"
5. **Mechanism clarification**: Brief pathway note — e.g., "ACEi → ↓ bradykinin degradation → cough"`,

  contextGoodExamples: `- "⚠️ Lactic acidosis risk in eGFR <30. Hold 48h before contrast. Monitor renal function."
- "Unlike Crohn's: continuous inflammation, no skip lesions, limited to colon"
- "ACEi cough: ↓ bradykinin degradation → accumulation in lungs. Switch to ARB."
- "Sketchy: Metformin = Met-for-min (running in sugar field)"`,

  contextBadExamples: `- "This is an important drug to know for boards" (generic, unhelpful)
- Full paragraph explanations exceeding 200 characters
- Context that restates the answer without adding recall value`,

  tagNamespace: 'med::',

  tagCategories: `- **Sub-domain**: \`med::pharmacology\`, \`med::pathology\`, \`med::anatomy\`
- **Organ system**: \`med::system::cardiovascular\`, \`med::system::respiratory\`, \`med::system::neuro\`, \`med::system::gi\`, \`med::system::renal\`, \`med::system::endocrine\`, \`med::system::heme-onc\`, \`med::system::msk\`, \`med::system::derm\`, \`med::system::infectious\`, \`med::system::repro\`
- **Resource**: \`med::first-aid\`, \`med::sketchy\`, \`med::pathoma\`, \`med::boards-and-beyond\`
- **Card type**: \`med::type::drug-card\`, \`med::type::vignette\`, \`med::type::mechanism\`, \`med::type::finding\`, \`med::type::structure\`
- **Sketchy topic**: \`med::sketchy::micro\`, \`med::sketchy::pharm\`, \`med::sketchy::path\`
- **First Aid page** (when identifiable): \`med::first-aid-p{page}\`
- **Yield**: \`med::high-yield\` (for frequently tested content)`,

  tagGoodExamples: `- ["med::pharmacology", "med::system::endocrine", "med::type::drug-card", "med::high-yield"] for a metformin card
- ["med::pathology", "med::system::cardiovascular", "med::type::vignette"] for an MI vignette card
- ["med::anatomy", "med::system::neuro", "med::type::structure"] for a brachial plexus card`,

  tagBadExamples: `- ["medicine", "pharmacology", "drugs"] (not namespaced)
- Tags without the \`med::\` prefix
- More than 4 tags
- Tags with spaces or uppercase`,

  formattingCssClasses: `- \`fc-front\`, \`fc-back\` — outermost wrappers
- \`fc-section\` — content block (combine with: fc-meaning, fc-notes, fc-source, fc-meta)
- \`fc-heading\`, \`fc-content\` — section label and body
- \`fc-tag\` — metadata chips
- Note: Use \`<br>\` for bullet points in drug summaries when listing multiple items`,

  formattingFlagRules: `- **Brand names that should be generic**: Flag "Glucophage" → note "Use generic: metformin" in context_notes. Do NOT rewrite the card.
- **Unexpanded abbreviations**: Flag "ACEi" without prior expansion → note "Abbreviation: ACEi = ACE inhibitor" in context_notes. Do NOT rewrite the card.
- **Inconsistent terminology**: Flag mixing "myocardial infarction" and "heart attack" → note inconsistency in context_notes.`,

  imageQueryGuidance: `- Generate a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture
- Must be English regardless of card language
- NEVER use single technical terms as queries (e.g., "tachycardia", "hepatomegaly")
- For procedures: describe someone PERFORMING the action
- For anatomy/pathology: describe the specimen or structure IN CONTEXT
- For abstract mechanisms: describe a REAL-WORLD SCENARIO, or return null`,

  imageQueryNullConditions:
    '- Return null for drug interactions, pharmacokinetics, or pure mechanism pathways',

  imageQueryExamples: `- Good: "doctor examining patient stethoscope", "red blood cells microscope slide"
- Bad: "tachycardia" (single term), "medical concept" (too generic)`,

  fewShotExamples:
    ENHANCE_MED_FEW_SHOT_EXAMPLES as unknown as EnhanceFewShotExample[],

  userMessageDomainLabel: 'medical',
  userMessageExtra:
    '⚠️ All enhancements are for educational purposes only. Not for clinical decision-making.',
};
