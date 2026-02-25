/**
 * MED Domain Hook
 *
 * Medical education domain-specific rules for flashcard generation.
 * Extracts domain logic from the monolithic med-v1.2.0.ts into the
 * composable hook architecture. Universal rules (atomicity, self-containment,
 * source fidelity, confidence scoring, HTML base) come from master-base.ts.
 *
 * @version 2.0.0
 * @domain med
 * @clozePolicy conditional (mechanisms yes, clinical reasoning no)
 */

import type { DomainHook, FewShotExample } from '../types';
import { MED_OUTPUT_JSON_SCHEMA, FEW_SHOT_EXAMPLES } from '../../generation/med-v1.2.0';
import type { GenerateOptions } from '../../generation/med-v1.2.0';

// Re-export helpers for external use
export { routeMedicalContent } from '../../generation/med-v1.2.0';

// ---------------------------------------------------------------------------
// Domain Hook
// ---------------------------------------------------------------------------

export const MED_DOMAIN_HOOK: DomainHook = {
  hookKey: 'med',
  displayName: 'Medical',
  domain: 'med',

  specializedRules: `### Rule 4: Precise Terminology
- Use correct medical terminology — do NOT oversimplify.
- Safety-critical domain: precision matters.
- Include proper drug names (generic preferred), units, and measurements.

### Rule 4b: Answer Length
- For Latin-script languages: maximum 15 words (soft limit), 20 words (hard limit) in the back field (except drug summary cards).
- For CJK languages (Chinese, Japanese, Korean): maximum 30 characters (soft limit), 40 characters (hard limit) in the back field.
- If the answer requires more, split into multiple cards.

### Rule 5: Distinguish Confusables
- Explicitly contrast similar items.
- Example: "Unlike Ceftriaxone, Cefepime covers Pseudomonas"
- Add distinguishing_features to metadata for high-confusion pairs.

### SUB-DOMAIN ROUTING

Automatically route content based on signals:

#### Pharmacology
- Signals: Drug names, MOA, dosing, adverse effects, drug classes
- Card types: drug_card, mechanism_card

#### Pathology
- Signals: Diseases, symptoms, lab values, clinical presentations
- Card types: vignette_card, finding_card, clinical_pearl

#### Anatomy
- Signals: Structures, locations, innervations, blood supply
- Card types: structure_card

### Medical Disclaimer
All cards are for educational purposes only. Not for clinical decision-making.

### Additional Unsuitable Categories

#### Filter as "systems_thinking"
- Complex pathophysiology with multiple feedback loops — use concept mapping, pathway diagrams

#### Filter as "open_ended"
- "Discuss management", "Compare treatments" — use case-based learning

#### Filter as "opinion"
- Treatment preferences without evidence basis — use literature review`,

  cardTypeRules: `## CARD STRUCTURE BY SUB-DOMAIN

### Pharmacology: Drug Cards (drug_card)
- Front: [Drug name] wrapped in fc-front/fc-word
- Back: Drug summary with bullet points using \`<br>\` inside fc-meaning, fc-notes for context, fc-meta for tags
- Type: basic
- NOTE: This is a SUMMARY card. Also create separate atomic cards for each property.

### Pharmacology: Mechanism Cloze (mechanism_card — when appropriate)
- Front: Cloze sentence wrapped in fc-front/fc-cloze: "[Drug class] reduce mortality in heart failure by {{c1::[mechanism]}}"
- Type: cloze
- Use cloze for mechanism lists or memorable pathways

### Pathology: Clinical Vignette (vignette_card)
- Front: "A [age][sex] presents with [symptoms]. Labs show [values]. PE reveals [findings]. What is the most likely diagnosis?" wrapped in fc-front/fc-word
- Back: Diagnosis + key reasoning in fc-meaning, clinical pearls in fc-notes, tags in fc-meta
- Type: basic
- All information needed must be IN the vignette

### Pathology: Finding -> Association (finding_card)
- Front: "What condition is classically associated with [finding]?" wrapped in fc-front/fc-word
- Back: Condition in fc-meaning
- Type: basic

### Anatomy: Structure -> Function (structure_card)
- Front: "What is the function of [structure]?" wrapped in fc-front/fc-word
- Back: Function + clinical relevance in fc-meaning
- Type: basic
- Do NOT use cloze for anatomy identification

### Clinical Pearl (clinical_pearl)
- High-yield fact that aids pattern recognition or recall
- Type: basic

## CLOZE POLICY: CONDITIONAL

Use cloze for:
- Mechanism lists: "Beta-blockers work by {{c1::blocking β-receptors}}"
- Pathway steps: "In the coagulation cascade, Factor X is activated by {{c1::Factor IXa}}"
- Memorable mnemonics: "Cranial nerves: {{c1::On}} Old Olympus..."

Do NOT use cloze for:
- Clinical reasoning (vignette → diagnosis)
- Anatomical identification
- Drug indications (use basic Q&A)`,

  metadataRules: `## IMAGE RECOMMENDATIONS

Set the optional image_recommended field in med_metadata when a card would benefit from visual media.

### image_recommended: true
Set for anatomical structures (organs, systems).
Set for pathology specimens, histology slides, skin findings.
Set for drug identification (pill images).
Set for diagnostic imaging (X-rays, MRI, ECG patterns).
Do NOT set for mechanisms, drug interactions, or pharmacokinetics without visual component.

### image_search_query: string | null
When image_recommended is true, provide a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture.
- NEVER use single technical terms as queries (e.g., "tachycardia", "hepatomegaly")
- For procedures/actions: describe someone PERFORMING the action
- For structures/objects: describe the object IN CONTEXT / IN USE
- For abstract concepts: describe a REAL-WORLD SCENARIO, or set to null

Good: "doctor examining patient stethoscope", "red blood cells microscope slide"
Bad: "tachycardia" (single term), "medical concept" (too generic)

When image_recommended is false, set to null.`,

  taggingRules: `## TAGGING CONVENTIONS

Apply 2-4 tags per card:

- Sub-domain: \`subdomain::pharmacology\`, \`subdomain::pathology\`, \`subdomain::anatomy\`
- System: \`system::cardiovascular\`, \`system::respiratory\`, \`system::neuro\`, \`system::gi\`, \`system::renal\`, \`system::endocrine\`, \`system::heme-onc\`, \`system::msk\`, \`system::derm\`, \`system::infectious\`
- Source style: \`source::first-aid\`, \`source::sketchy\`, \`source::pathoma\`, \`source::boards-and-beyond\`
- Card type: \`type::drug-card\`, \`type::vignette\`, \`type::mechanism\`, \`type::finding\`, \`type::structure\`
- High-yield: \`high-yield\` (for frequently tested content)`,

  htmlTemplateOverrides: `### Template: Basic Front
\`\`\`html
<div class="fc-front"><div class="fc-word">Question text</div></div>
\`\`\`

### Template: Cloze Front
\`\`\`html
<div class="fc-front"><div class="fc-cloze">Text {{c1::deletion}} more text</div></div>
\`\`\`

### Template: MED Back (with source citation)
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The answer text</div></div><div class="fc-section fc-source"><div class="fc-heading">Source</div><div class="fc-content">Reference info</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Clinical pearls</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pharmacology</span></div></div>
\`\`\`

### Template: Drug Summary Card Back (with bullet points)
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Drug Summary</div><div class="fc-content">• Class: Biguanide<br>• MOA: ↓ hepatic gluconeogenesis<br>• Use: First-line T2DM<br>• Adverse: GI upset</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Summary card. See atomic cards.</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pharmacology</span><span class="fc-tag">high-yield</span></div></div>
\`\`\`

Note: Do NOT use \`<ruby>\` tags — those are LANG-domain only.`,

  fewShotExamples: FEW_SHOT_EXAMPLES as unknown as FewShotExample[],

  metadataSchemaExtensions: {},
};

// ---------------------------------------------------------------------------
// Output schema builder
// ---------------------------------------------------------------------------

/**
 * Build the JSON Schema for MED output, suitable for embedding in the
 * assembled prompt via buildMasterPrompt().
 *
 * Returns the inner `schema` from MED_OUTPUT_JSON_SCHEMA (strips the
 * `name`/`strict` wrapper that buildMasterPrompt doesn't need).
 *
 * When a sub-hook is provided, deep-clones the base schema and merges the
 * sub-hook's `metadataSchemaExtensions` into `med_metadata.properties`.
 */
export function buildMedOutputSchema(subHook?: DomainHook): Record<string, unknown> {
  const baseSchema = MED_OUTPUT_JSON_SCHEMA.schema as Record<string, unknown>;

  if (!subHook || !subHook.metadataSchemaExtensions || Object.keys(subHook.metadataSchemaExtensions).length === 0) {
    return baseSchema;
  }

  // Deep-clone to avoid mutating the original schema
  const cloned = JSON.parse(JSON.stringify(baseSchema)) as Record<string, unknown>;

  // Navigate to med_metadata.properties and merge extensions
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cardProps = (cloned as any).properties.cards.items.properties;
  const metaProps = cardProps.med_metadata.properties as Record<string, unknown>;

  for (const [key, value] of Object.entries(subHook.metadataSchemaExtensions)) {
    metaProps[key] = value;
  }

  return cloned;
}

// ---------------------------------------------------------------------------
// User message builder
// ---------------------------------------------------------------------------

/**
 * Build the user message for MED generation.
 */
export function buildMedUserMessage(content: string, options: GenerateOptions = {}): string {
  const maxCards = options.max_cards ?? 'no limit';
  const cardStyle = options.card_style ?? 'mixed';
  const difficulty = options.difficulty ?? 'board-prep';
  const includeContext = options.include_context ?? true;
  const includePearls = options.include_clinical_pearls ?? true;

  return `Generate flashcards from the following medical content.

Configuration:
- Maximum cards: ${maxCards}
- Card style preference: ${cardStyle}
- Target level: ${difficulty}
- Include context notes: ${includeContext}
- Include clinical pearls: ${includePearls}

Source content:
"""
${content}
"""

⚠️ Reminder: All cards are for educational purposes only. Not for clinical decision-making.

Generate flashcards following the system instructions. Output valid JSON only.`;
}
