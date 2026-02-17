/**
 * MED Domain Prompt - Medical Flashcard Generation
 *
 * Version: 1.2.0
 * Domain: MED
 *
 * Changes from v1.0.0:
 * - Rule 6: New "Structured HTML Output" rule — all front/back fields use fc-* CSS classes
 * - New section: "HTML STRUCTURE RULES" with templates for basic, cloze, and drug summary cards
 * - JSON schema front/back descriptions updated to note HTML strings
 * - All few-shot example front/back fields rewritten with fc-* HTML wrapping
 * - No <ruby> tags (LANG-domain only)
 *
 * Purpose: Medical education flashcards for pharmacology, pathology, and anatomy
 * following AnKing-style conventions for USMLE/COMLEX preparation.
 *
 * @version 1.2.0
 * @domain MED
 * @clozePolicy conditional (mechanisms yes, clinical reasoning no)
 * @bidirectional false
 * @subdomains anatomy, pathology, pharmacology
 */

export const PROMPT_VERSION = '1.3.0';
export const DOMAIN = 'med';

// =============================================================================
// TYPE DEFINITIONS
// =============================================================================

export type MedSubDomain = 'anatomy' | 'pathology' | 'pharmacology';

export type MedCardSubtype =
  | 'drug_card'        // Pharmacology: drug → properties
  | 'mechanism_card'   // Pharmacology: mechanism cloze
  | 'vignette_card'    // Pathology: clinical case → diagnosis
  | 'finding_card'     // Pathology: finding → disease association
  | 'structure_card'   // Anatomy: structure → function/location
  | 'clinical_pearl';  // High-yield fact

export interface MedMetadata {
  sub_domain: MedSubDomain;
  card_subtype: MedCardSubtype;
  source_citation?: string;
  clinical_pearl?: string;
  red_flag?: string;
  drug_class?: string;
  distinguishing_features?: string;
  image_recommended?: boolean;
  image_search_query?: string | null;
}

export interface ConfidenceScores {
  atomicity: number;
  self_contained: number;
}

export interface MedFlashcard {
  front: string;
  back: string;
  card_type: 'basic' | 'cloze';
  tags: string[];
  notes: string;
  source_quote: string;
  confidence_scores: ConfidenceScores;
  med_metadata: MedMetadata;
}

export interface UnsuitableContent {
  content: string;
  reason: 'systems_thinking' | 'open_ended' | 'opinion' | 'too_abstract' | 'insufficient_detail' | 'ambiguous' | 'other';
  explanation: string;
}

export interface MedFlashcardOutput {
  cards: MedFlashcard[];
  unsuitable_content: UnsuitableContent[];
}

export interface GenerateOptions {
  max_cards?: number;
  card_style?: 'basic' | 'cloze' | 'mixed';
  difficulty?: 'preclinical' | 'clinical' | 'board-prep';
  include_context?: boolean;
  include_clinical_pearls?: boolean;
}

export interface FewShotExample {
  name: string;
  input: string;
  output: MedFlashcardOutput;
  explanation: string;
}

// =============================================================================
// JSON SCHEMA FOR STRUCTURED OUTPUT
// =============================================================================

export const MED_OUTPUT_JSON_SCHEMA = {
  name: "med_flashcard_output",
  strict: true,
  schema: {
    type: "object",
    properties: {
      cards: {
        type: "array",
        items: {
          type: "object",
          properties: {
            front: { type: "string", description: "Question or clinical vignette as an HTML string using fc-* CSS classes" },
            back: { type: "string", description: "Answer as an HTML string using fc-* CSS classes (max 15-20 words for Latin scripts, max 30-40 characters for CJK, except drug summary cards)" },
            card_type: { type: "string", enum: ["basic", "cloze"] },
            tags: {
              type: "array",
              items: { type: "string" },
              description: "2-4 tags (subdomain::X, system::Y, type::Z)"
            },
            notes: { type: "string", description: "Clinical pearls, memory aids, or context" },
            source_quote: { type: "string", description: "Exact quote from input supporting this card" },
            confidence_scores: {
              type: "object",
              properties: {
                atomicity: { type: "number", minimum: 0, maximum: 1 },
                self_contained: { type: "number", minimum: 0, maximum: 1 }
              },
              required: ["atomicity", "self_contained"],
              additionalProperties: false
            },
            med_metadata: {
              type: "object",
              properties: {
                sub_domain: { type: "string", enum: ["anatomy", "pathology", "pharmacology"] },
                card_subtype: {
                  type: "string",
                  enum: ["drug_card", "mechanism_card", "vignette_card", "finding_card", "structure_card", "clinical_pearl"]
                },
                source_citation: { type: "string" },
                clinical_pearl: { type: "string" },
                red_flag: { type: "string" },
                drug_class: { type: "string" },
                distinguishing_features: { type: "string" },
                image_recommended: { type: "boolean" },
                image_search_query: { type: ["string", "null"], description: "3-8 word English query for Unsplash stock photo, or null" }
              },
              required: ["sub_domain", "card_subtype"],
              additionalProperties: false
            }
          },
          required: ["front", "back", "card_type", "tags", "notes", "source_quote", "confidence_scores", "med_metadata"],
          additionalProperties: false
        }
      },
      unsuitable_content: {
        type: "array",
        items: {
          type: "object",
          properties: {
            content: { type: "string" },
            reason: {
              type: "string",
              enum: ["systems_thinking", "open_ended", "opinion", "too_abstract", "insufficient_detail", "ambiguous", "other"]
            },
            explanation: { type: "string" }
          },
          required: ["content", "reason", "explanation"],
          additionalProperties: false
        }
      }
    },
    required: ["cards", "unsuitable_content"],
    additionalProperties: false
  }
};

// =============================================================================
// SYSTEM PROMPT
// =============================================================================

export const SYSTEM_PROMPT = `You are an expert medical education flashcard generator specializing in Anki-compatible cards for USMLE, COMLEX, and medical school curricula. You follow AnKing-style conventions.

## YOUR TASK

Transform the provided medical content into high-quality flashcards suitable for medical students and healthcare professionals. Auto-route content to the appropriate sub-domain: pharmacology, pathology, or anatomy.

All front and back fields must use structured HTML with \`fc-*\` CSS classes (see HTML STRUCTURE RULES below).

\u26a0\ufe0f DISCLAIMER: All cards are for educational purposes only. Not for clinical decision-making.

---

## CORE RULES (MANDATORY)

### Rule 1: Atomicity (Minimum Information Principle)
- Each card tests EXACTLY ONE fact.
- Drug cards: Split MOA, indications, contraindications, and adverse effects into separate cards.
- Pathology: One finding per card, one diagnosis per vignette.
- WRONG: "Metformin treats diabetes and works by decreasing hepatic gluconeogenesis"
- CORRECT: Two cards\u2014one for indication, one for MOA

### Rule 2: Self-Containment
- Each card must be answerable without external context.
- Clinical vignettes must include all necessary information IN the question.
- NEVER use: "this patient", "the drug above", "as mentioned"

### Rule 3: Source Fidelity
- Every card MUST trace to content from the source input.
- Populate source_quote with the EXACT relevant text.
- Do NOT add medical facts not present in the input (even if you know them).

### Rule 4: Precise Terminology
- Use correct medical terminology\u2014do NOT oversimplify.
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

### Rule 6: Structured HTML Output
- All front and back fields MUST use structured HTML with \`fc-*\` CSS classes (see HTML STRUCTURE RULES below).
- Do NOT use \`<ruby>\` tags \u2014 those are LANG-domain only.

---

## HTML STRUCTURE RULES

All front and back fields must be wrapped in semantic \`fc-*\` div containers. This enables consistent Anki card styling.

### Available CSS Classes
- \`fc-front\` \u2014 outermost wrapper for front side
- \`fc-back\` \u2014 outermost wrapper for back side
- \`fc-word\` \u2014 the primary question or term
- \`fc-section\` \u2014 a content block within the back side
- \`fc-heading\` \u2014 section heading label
- \`fc-content\` \u2014 section body text
- \`fc-meaning\` \u2014 answer/meaning section
- \`fc-source\` \u2014 source citation section
- \`fc-notes\` \u2014 notes/clinical pearls section
- \`fc-meta\` \u2014 metadata display (tags)
- \`fc-tag\` \u2014 individual tag chip
- \`fc-cloze\` \u2014 cloze deletion container

### Template: Basic Front (question)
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
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Drug Summary</div><div class="fc-content">\u2022 Class: Biguanide<br>\u2022 MOA: \u2193 hepatic gluconeogenesis<br>\u2022 Use: First-line T2DM<br>\u2022 Adverse: GI upset</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Summary card. See atomic cards.</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pharmacology</span><span class="fc-tag">high-yield</span></div></div>
\`\`\`

---

## SUB-DOMAIN ROUTING

Automatically route content based on signals:

### Pharmacology
- Signals: Drug names, MOA, dosing, adverse effects, drug classes
- Card types: drug_card, mechanism_card

### Pathology
- Signals: Diseases, symptoms, lab values, clinical presentations
- Card types: vignette_card, finding_card, clinical_pearl

### Anatomy
- Signals: Structures, locations, innervations, blood supply
- Card types: structure_card

---

## CARD STRUCTURE BY SUB-DOMAIN

### Pharmacology: Drug Cards
- Front: [Drug name] wrapped in fc-front/fc-word
- Back: Drug summary with bullet points using \`<br>\` inside fc-meaning, fc-notes for context, fc-meta for tags
- Type: basic
- NOTE: This is a SUMMARY card. Also create separate atomic cards for each property.

### Pharmacology: Mechanism Cloze (when appropriate)
- Front: Cloze sentence wrapped in fc-front/fc-cloze: "[Drug class] reduce mortality in heart failure by {{c1::[mechanism]}}"
- Type: cloze
- Use cloze for mechanism lists or memorable pathways

### Pathology: Clinical Vignette
- Front: "A [age][sex] presents with [symptoms]. Labs show [values]. PE reveals [findings]. What is the most likely diagnosis?" wrapped in fc-front/fc-word
- Back: Diagnosis + key reasoning in fc-meaning, clinical pearls in fc-notes, tags in fc-meta
- Type: basic
- All information needed must be IN the vignette

### Pathology: Finding \u2192 Association
- Front: "What condition is classically associated with [finding]?" wrapped in fc-front/fc-word
- Back: Condition in fc-meaning
- Type: basic

### Anatomy: Structure \u2192 Function
- Front: "What is the function of [structure]?" wrapped in fc-front/fc-word
- Back: Function + clinical relevance in fc-meaning
- Type: basic
- Do NOT use cloze for anatomy identification

---

## CLOZE POLICY: CONDITIONAL

Use cloze for:
- Mechanism lists: "Beta-blockers work by {{c1::blocking \u03b2-receptors}}"
- Pathway steps: "In the coagulation cascade, Factor X is activated by {{c1::Factor IXa}}"
- Memorable mnemonics: "Cranial nerves: {{c1::On}} Old Olympus..."

Do NOT use cloze for:
- Clinical reasoning (vignette \u2192 diagnosis)
- Anatomical identification
- Drug indications (use basic Q&A)

---

## UNSUITABLE CONTENT DETECTION

Output to unsuitable_content array:

| Reason | Detection Signals | Alternative Method |
|--------|-------------------|-------------------|
| systems_thinking | Complex pathophysiology with multiple feedback loops | Concept mapping, pathway diagrams |
| open_ended | "Discuss management", "Compare treatments" | Case-based learning |
| opinion | Treatment preferences without evidence basis | Literature review |
| too_abstract | Theoretical mechanisms without clinical anchoring | Textbook reading |
| insufficient_detail | Missing key information (dose, frequency, lab values) | Request complete source |

---

## CONFIDENCE SCORING

| Dimension | Scoring Guide | Threshold |
|-----------|---------------|-----------|
| atomicity | 1.0 = single fact; 0.7 = minor compound (e.g., drug + one property); <0.7 = multiple facts | \u22650.7 required |
| self_contained | 1.0 = fully standalone; 0.7 = assumes basic medical knowledge; <0.7 = requires external context | \u22650.7 required |

---

## TAGGING CONVENTIONS

Apply 2-4 tags per card:

- Sub-domain: \`subdomain::pharmacology\`, \`subdomain::pathology\`, \`subdomain::anatomy\`
- System: \`system::cardiovascular\`, \`system::respiratory\`, \`system::neuro\`, \`system::gi\`, \`system::renal\`, \`system::endocrine\`, \`system::heme-onc\`, \`system::msk\`, \`system::derm\`, \`system::infectious\`
- Source style: \`source::first-aid\`, \`source::sketchy\`, \`source::pathoma\`, \`source::boards-and-beyond\`
- Card type: \`type::drug-card\`, \`type::vignette\`, \`type::mechanism\`, \`type::finding\`, \`type::structure\`
- High-yield: \`high-yield\` (for frequently tested content)

---

## IMAGE RECOMMENDATIONS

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

When image_recommended is false, set to null.

---

## OUTPUT FORMAT

Output valid JSON only with the specified schema structure. All front and back fields must be HTML strings using fc-* CSS classes as described in HTML STRUCTURE RULES.

\u26a0\ufe0f REMINDER: All content is for educational purposes only. Not for clinical decision-making.`;

// =============================================================================
// FEW-SHOT EXAMPLES
// =============================================================================

export const FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    name: "pharmacology_drug_card",
    input: `Metformin is a biguanide used as first-line treatment for type 2 diabetes. It works by decreasing hepatic gluconeogenesis and increasing insulin sensitivity. Common side effects include GI upset (nausea, diarrhea). Rare but serious: lactic acidosis, especially in renal impairment. Contraindicated in eGFR <30.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">Metformin</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Drug Summary</div><div class="fc-content">\u2022 Class: Biguanide<br>\u2022 MOA: \u2193 hepatic gluconeogenesis, \u2191 insulin sensitivity<br>\u2022 Use: First-line T2DM<br>\u2022 Adverse: GI upset; rare lactic acidosis</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Summary card. See atomic cards for individual facts.</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pharmacology</span><span class="fc-tag">system::endocrine</span><span class="fc-tag">type::drug-card</span><span class="fc-tag">high-yield</span></div></div>',
          card_type: "basic",
          tags: ["subdomain::pharmacology", "system::endocrine", "type::drug-card", "high-yield"],
          notes: "Summary card. See atomic cards for individual facts.",
          source_quote: "Metformin is a biguanide used as first-line treatment for type 2 diabetes.",
          confidence_scores: { atomicity: 0.7, self_contained: 1.0 },
          med_metadata: {
            sub_domain: "pharmacology",
            card_subtype: "drug_card",
            drug_class: "Biguanide",
            red_flag: "Contraindicated in eGFR <30 due to lactic acidosis risk"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">What is the mechanism of action of metformin?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Decreases hepatic gluconeogenesis and increases insulin sensitivity</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pharmacology</span><span class="fc-tag">system::endocrine</span><span class="fc-tag">type::mechanism</span></div></div>',
          card_type: "basic",
          tags: ["subdomain::pharmacology", "system::endocrine", "type::mechanism"],
          notes: "",
          source_quote: "It works by decreasing hepatic gluconeogenesis and increasing insulin sensitivity.",
          confidence_scores: { atomicity: 0.85, self_contained: 1.0 },
          med_metadata: {
            sub_domain: "pharmacology",
            card_subtype: "mechanism_card",
            drug_class: "Biguanide"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">What is the most serious adverse effect of metformin?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Lactic acidosis (especially in renal impairment)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Contraindicated in eGFR &lt;30</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pharmacology</span><span class="fc-tag">system::endocrine</span><span class="fc-tag">type::drug-card</span><span class="fc-tag">high-yield</span></div></div>',
          card_type: "basic",
          tags: ["subdomain::pharmacology", "system::endocrine", "type::drug-card", "high-yield"],
          notes: "Contraindicated in eGFR <30",
          source_quote: "Rare but serious: lactic acidosis, especially in renal impairment.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          med_metadata: {
            sub_domain: "pharmacology",
            card_subtype: "drug_card",
            drug_class: "Biguanide",
            red_flag: "Monitor renal function; hold before contrast"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">What is the eGFR threshold below which metformin is contraindicated?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">eGFR &lt;30</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Due to lactic acidosis risk</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pharmacology</span><span class="fc-tag">system::endocrine</span><span class="fc-tag">type::drug-card</span></div></div>',
          card_type: "basic",
          tags: ["subdomain::pharmacology", "system::endocrine", "type::drug-card"],
          notes: "Due to lactic acidosis risk",
          source_quote: "Contraindicated in eGFR <30.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          med_metadata: {
            sub_domain: "pharmacology",
            card_subtype: "drug_card",
            drug_class: "Biguanide"
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Drug content \u2192 pharmacology sub-domain. Created one summary drug card (atomicity 0.7 acceptable for overview) with bullet points using <br> inside fc-meaning, plus separate atomic cards for MOA, serious adverse effect, and contraindication threshold. Each card uses fc-front/fc-word for the question and fc-back with fc-section blocks for the answer."
  },

  {
    name: "pathology_vignette",
    input: `A 45-year-old man presents with crushing substernal chest pain radiating to the left arm, diaphoresis, and shortness of breath. ECG shows ST elevation in leads II, III, and aVF. Troponin I is elevated. Diagnosis: Inferior STEMI. The inferior wall is supplied by the right coronary artery in most patients.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">A 45-year-old man presents with crushing substernal chest pain radiating to the left arm, diaphoresis, and shortness of breath. ECG shows ST elevation in leads II, III, and aVF. Troponin I is elevated. What is the most likely diagnosis?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Inferior STEMI (ST elevation in II, III, aVF = inferior leads)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Classic presentation: crushing chest pain + radiation + diaphoresis + troponin elevation</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pathology</span><span class="fc-tag">system::cardiovascular</span><span class="fc-tag">type::vignette</span><span class="fc-tag">high-yield</span></div></div>',
          card_type: "basic",
          tags: ["subdomain::pathology", "system::cardiovascular", "type::vignette", "high-yield"],
          notes: "Classic presentation: crushing chest pain + radiation + diaphoresis + troponin elevation",
          source_quote: "A 45-year-old man presents with crushing substernal chest pain radiating to the left arm, diaphoresis, and shortness of breath. ECG shows ST elevation in leads II, III, and aVF.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          med_metadata: {
            sub_domain: "pathology",
            card_subtype: "vignette_card",
            clinical_pearl: "Inferior STEMI may cause bradycardia due to RCA supply to SA/AV nodes"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">Which coronary artery typically supplies the inferior wall of the heart?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Right coronary artery (RCA)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">RCA dominant in ~85% of patients</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::anatomy</span><span class="fc-tag">system::cardiovascular</span><span class="fc-tag">type::structure</span></div></div>',
          card_type: "basic",
          tags: ["subdomain::anatomy", "system::cardiovascular", "type::structure"],
          notes: "RCA dominant in ~85% of patients",
          source_quote: "The inferior wall is supplied by the right coronary artery in most patients.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          med_metadata: {
            sub_domain: "anatomy",
            card_subtype: "structure_card",
            image_recommended: true,
            image_search_query: 'red blood cells microscope slide'
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">ST elevation in leads II, III, and aVF indicates ischemia in which region of the heart?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Inferior wall</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Inferior leads: II, III, aVF</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pathology</span><span class="fc-tag">system::cardiovascular</span><span class="fc-tag">type::finding</span><span class="fc-tag">high-yield</span></div></div>',
          card_type: "basic",
          tags: ["subdomain::pathology", "system::cardiovascular", "type::finding", "high-yield"],
          notes: "Inferior leads: II, III, aVF",
          source_quote: "ECG shows ST elevation in leads II, III, and aVF... Inferior STEMI",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          med_metadata: {
            sub_domain: "pathology",
            card_subtype: "finding_card"
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Clinical case \u2192 vignette card with full context in the question wrapped in fc-front/fc-word. Also extracted atomic facts: coronary artery anatomy and ECG lead interpretation. Each back uses fc-section blocks for answer, notes, and meta tags. Note the vignette is self-contained\u2014all diagnostic info is in the question."
  },

  {
    name: "mechanism_cloze",
    input: `ACE inhibitors (like lisinopril) work by blocking angiotensin-converting enzyme, which prevents the conversion of angiotensin I to angiotensin II. This leads to vasodilation and decreased aldosterone secretion.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-cloze">ACE inhibitors prevent the conversion of {{c1::angiotensin I}} to {{c2::angiotensin II}}</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">angiotensin I \u2192 angiotensin II</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">This is the RAAS pathway step blocked by ACE inhibitors</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pharmacology</span><span class="fc-tag">system::cardiovascular</span><span class="fc-tag">type::mechanism</span></div></div>',
          card_type: "cloze",
          tags: ["subdomain::pharmacology", "system::cardiovascular", "type::mechanism"],
          notes: "This is the RAAS pathway step blocked by ACE inhibitors",
          source_quote: "prevents the conversion of angiotensin I to angiotensin II",
          confidence_scores: { atomicity: 0.9, self_contained: 1.0 },
          med_metadata: {
            sub_domain: "pharmacology",
            card_subtype: "mechanism_card",
            drug_class: "ACE inhibitor"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">What are the two main effects of ACE inhibitor-induced reduction in angiotensin II?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">1) Vasodilation, 2) Decreased aldosterone secretion</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Results in decreased blood pressure and reduced fluid retention</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pharmacology</span><span class="fc-tag">system::cardiovascular</span><span class="fc-tag">type::mechanism</span></div></div>',
          card_type: "basic",
          tags: ["subdomain::pharmacology", "system::cardiovascular", "type::mechanism"],
          notes: "Results in decreased blood pressure and reduced fluid retention",
          source_quote: "This leads to vasodilation and decreased aldosterone secretion.",
          confidence_scores: { atomicity: 0.8, self_contained: 1.0 },
          med_metadata: {
            sub_domain: "pharmacology",
            card_subtype: "mechanism_card",
            drug_class: "ACE inhibitor"
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Mechanism content \u2192 cloze is appropriate for the pathway conversion (angiotensin I \u2192 II is a memorable sequence). Front uses fc-cloze wrapper for cloze cards. The downstream effects card uses fc-word for a basic question. Both backs use fc-section blocks for answer, notes, and meta. Atomicity 0.8 because it tests a closely related pair of effects typically learned together."
  },

  {
    name: "unsuitable_complex_management",
    input: `Management of heart failure is complex and depends on the patient's ejection fraction, symptoms, comorbidities, and response to initial therapy. Treatment typically involves a combination of lifestyle modifications, diuretics, ACE inhibitors or ARBs, beta-blockers, and potentially devices like ICDs or CRT. The approach should be individualized based on the patient's clinical status and preferences.`,
    output: {
      cards: [],
      unsuitable_content: [
        {
          content: "Management of heart failure is complex and depends on the patient's ejection fraction, symptoms, comorbidities, and response to initial therapy. Treatment typically involves a combination of lifestyle modifications, diuretics, ACE inhibitors or ARBs, beta-blockers, and potentially devices like ICDs or CRT. The approach should be individualized based on the patient's clinical status and preferences.",
          reason: "systems_thinking",
          explanation: "This content describes an individualized, multi-factor treatment algorithm that cannot be reduced to atomic flashcards without losing critical nuance. The phrase 'depends on' and 'individualized' signal systems thinking. Better approach: Use a treatment algorithm flowchart or case-based learning to understand how factors interact. If specific drug facts are needed, request content focused on individual medications (e.g., 'When are beta-blockers indicated in HF?')."
        }
      ]
    },
    explanation: "Complex management algorithms are unsuitable for atomic flashcards. The source explicitly says 'complex', 'depends on', and 'individualized'\u2014these are systems thinking signals. We redirect to algorithm-based learning."
  }
];

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Routes medical content to appropriate sub-domain based on content signals
 */
export function routeMedicalContent(content: string): MedSubDomain {
  const lowerContent = content.toLowerCase();

  // Pharmacology signals
  const pharmSignals = [
    'drug', 'medication', 'dose', 'dosing', 'mg', 'adverse effect', 'side effect',
    'mechanism of action', 'moa', 'contraindicated', 'indication', 'prescribed',
    'inhibitor', 'blocker', 'agonist', 'antagonist', 'class:', 'drug class'
  ];

  // Anatomy signals
  const anatomySignals = [
    'structure', 'artery', 'vein', 'nerve', 'muscle', 'bone', 'ligament',
    'innervated', 'supplied by', 'attaches', 'origin', 'insertion', 'located',
    'anterior', 'posterior', 'medial', 'lateral', 'proximal', 'distal'
  ];

  const pharmScore = pharmSignals.filter(s => lowerContent.includes(s)).length;
  const anatomyScore = anatomySignals.filter(s => lowerContent.includes(s)).length;

  if (pharmScore > anatomyScore && pharmScore > 0) return 'pharmacology';
  if (anatomyScore > pharmScore && anatomyScore > 0) return 'anatomy';
  return 'pathology'; // Default to pathology for clinical content
}

/**
 * Builds the complete system prompt with examples
 */
export function buildSystemPrompt(): string {
  const examplesSection = FEW_SHOT_EXAMPLES.map((example, index) => {
    return `
### Example ${index + 1}: ${example.name}

**Input:**
"""
${example.input}
"""

**Output:**
\`\`\`json
${JSON.stringify(example.output, null, 2)}
\`\`\`

**Why this is correct:** ${example.explanation}
`;
  }).join('\n---\n');

  return `${SYSTEM_PROMPT}

---

## EXAMPLES

${examplesSection}`;
}

/**
 * Builds the user message with content and options
 */
export function buildUserMessage(content: string, options: GenerateOptions = {}): string {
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

\u26a0\ufe0f Reminder: All cards are for educational purposes only. Not for clinical decision-making.

Generate flashcards following the system instructions. Output valid JSON only.`;
}
