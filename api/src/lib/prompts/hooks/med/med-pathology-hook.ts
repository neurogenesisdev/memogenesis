/**
 * MED Pathology Sub-Hook
 *
 * Pathology-specific rules for flashcard generation within the MED domain.
 * Provides vignette card construction, finding-association patterns, clinical
 * pearl extraction, lab value interpretation, organ system tagging, buzzword
 * associations, and board relevance.
 *
 * Used as a sub-hook to MED_DOMAIN_HOOK — the parent retains all general
 * medical rules (precise terminology, distinguish confusables, disclaimer, etc.).
 *
 * @version 2.0.0
 * @domain med
 * @hookKey pathology
 */

import type { DomainHook, FewShotExample } from '../types';

// ---------------------------------------------------------------------------
// Few-shot examples (declared before hook to avoid TDZ)
// ---------------------------------------------------------------------------

const PATHOLOGY_FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    name: 'pathology_clinical_vignette',
    input: `A 25-year-old woman presents with a malar rash that spares the nasolabial folds, joint pain, fatigue, and oral ulcers. Labs show ANA positive, anti-dsDNA positive, low C3/C4 complement levels, and pancytopenia. Urinalysis shows proteinuria.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">A 25-year-old woman presents with malar rash sparing nasolabial folds, joint pain, fatigue, and oral ulcers. Labs: ANA+, anti-dsDNA+, low C3/C4, pancytopenia. UA: proteinuria. What is the most likely diagnosis?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Systemic Lupus Erythematosus (SLE)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Key reasoning: Malar rash + anti-dsDNA + low complement + renal involvement (proteinuria) = classic SLE. Anti-dsDNA is highly specific for SLE and correlates with disease activity.</div></div><div class="fc-section fc-source"><div class="fc-heading">Source</div><div class="fc-content">ACR/EULAR SLE classification criteria</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pathology</span><span class="fc-tag">system::rheumatology</span><span class="fc-tag">type::vignette</span><span class="fc-tag">high-yield</span></div></div>',
          card_type: 'basic',
          tags: ['subdomain::pathology', 'system::rheumatology', 'type::vignette', 'high-yield'],
          notes: 'Key reasoning: Malar rash + anti-dsDNA + low complement + renal involvement = classic SLE.',
          source_quote: 'A 25-year-old woman presents with a malar rash that spares the nasolabial folds, joint pain, fatigue, and oral ulcers.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          med_metadata: {
            sub_domain: 'pathology',
            card_subtype: 'vignette_card',
            system: 'rheumatology',
            buzzword: 'malar rash sparing nasolabial folds',
            classic_presentation: 'Young woman with malar rash, joint pain, renal involvement, and positive ANA/anti-dsDNA',
            board_relevance: 'high-yield',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'Clinical case → 1 vignette card. All diagnostic clues are IN the vignette front. Back provides diagnosis + key reasoning. Populates system, buzzword, classic_presentation, and board_relevance metadata for pathology sub-hook.',
  },
  {
    name: 'pathology_finding_association',
    input: `Reed-Sternberg cells are large binucleated cells with prominent eosinophilic nucleoli giving an "owl-eye" appearance. They are the hallmark histological finding in Hodgkin lymphoma.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What condition is classically associated with Reed-Sternberg cells ("owl-eye" binucleated cells)?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Hodgkin lymphoma</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Reed-Sternberg cells are large binucleated cells with prominent eosinophilic nucleoli ("owl-eye" appearance). They are pathognomonic for Hodgkin lymphoma.</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pathology</span><span class="fc-tag">system::heme-onc</span><span class="fc-tag">type::finding</span><span class="fc-tag">high-yield</span></div></div>',
          card_type: 'basic',
          tags: ['subdomain::pathology', 'system::heme-onc', 'type::finding', 'high-yield'],
          notes: 'Reed-Sternberg cells are pathognomonic for Hodgkin lymphoma.',
          source_quote: 'They are the hallmark histological finding in Hodgkin lymphoma.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          med_metadata: {
            sub_domain: 'pathology',
            card_subtype: 'finding_card',
            system: 'heme-onc',
            buzzword: 'owl-eye cells',
            classic_presentation: 'Young adult with painless cervical lymphadenopathy, B symptoms',
            board_relevance: 'high-yield',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'Pathology finding → 1 finding association card. Front asks "What condition is classically associated with..." pattern. Demonstrates buzzword association (owl-eye cells) and finding_card subtype.',
  },
  {
    name: 'pathology_clinical_pearl',
    input: `Virchow's triad describes the three broad categories of factors contributing to venous thrombosis: (1) endothelial injury, (2) venous stasis, and (3) hypercoagulability. This triad is fundamental to understanding deep vein thrombosis (DVT) and pulmonary embolism (PE).`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What are the three components of Virchow\'s triad?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">1. Endothelial injury<br>2. Venous stasis<br>3. Hypercoagulability</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Fundamental to understanding DVT and PE pathogenesis.</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pathology</span><span class="fc-tag">system::cardiovascular</span><span class="fc-tag">high-yield</span></div></div>',
          card_type: 'basic',
          tags: ['subdomain::pathology', 'system::cardiovascular', 'high-yield'],
          notes: 'Fundamental to understanding DVT and PE pathogenesis.',
          source_quote: "Virchow's triad describes the three broad categories of factors contributing to venous thrombosis.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          med_metadata: {
            sub_domain: 'pathology',
            card_subtype: 'clinical_pearl',
            system: 'cardiovascular',
            board_relevance: 'high-yield',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: "Clinical pearl → 1 atomic fact card. Uses clinical_pearl subtype with system and board_relevance. Virchow's triad is a high-yield board topic in cardiovascular pathology.",
  },
];

// ---------------------------------------------------------------------------
// Sub-Hook
// ---------------------------------------------------------------------------

export const MED_PATHOLOGY_HOOK: DomainHook = {
  hookKey: 'pathology',
  displayName: 'Pathology',
  domain: 'med',

  // All pathology-specific rules consolidated here — buildMasterPrompt only
  // injects subHook.specializedRules, subHook.htmlTemplateOverrides, and
  // subHook.fewShotExamples. cardTypeRules/taggingRules/metadataRules are
  // read from the parent domain hook only.
  specializedRules: `### Pathology Sub-Hook Rules

#### Vignette Card Construction
- Front: Clinical scenario with age/sex/symptoms/labs/findings + "What is the most likely diagnosis?"
- Back: Diagnosis + key reasoning steps.
- All diagnostic information must be IN the vignette front — never hide clues in notes.
- Type: basic (clinical reasoning requires free recall, not cloze).
- Use \`card_subtype: 'vignette_card'\`.

#### Finding → Association Rules
- Front: "What condition is classically associated with [finding]?"
- Back: The condition, with brief explanatory context in notes.
- Focus on classic buzzword associations (e.g., "owl-eye cells" → Hodgkin lymphoma).
- Type: basic.
- Use \`card_subtype: 'finding_card'\`.

#### Clinical Pearl Extraction
- Extract high-yield facts for pattern recognition and rapid recall.
- One atomic observation per card — do NOT bundle multiple facts.
- Use \`card_subtype: 'clinical_pearl'\`.

#### Lab Value Interpretation
- Always include reference ranges with units.
- Specify what is abnormal and in which direction (elevated/decreased).
- Contrast normal vs abnormal significance when clinically relevant.

#### Pathology Metadata Population
- \`system\`: Organ system — cardiovascular, respiratory, neuro, gi, renal, endocrine, heme-onc, msk, derm, infectious, rheumatology.
- \`buzzword\`: High-yield association keyword (e.g., "café-au-lait spots", "cherry-red spot", "owl-eye cells").
- \`classic_presentation\`: Typical patient presentation pattern for recognition (e.g., "Young woman with malar rash and renal involvement").
- \`board_relevance\`: Set to "high-yield" for frequently tested diseases/findings, "low-yield" for rarely tested, "supplementary" for nice-to-know context. Omit if unsure.

#### Pathology Tagging
- Always include \`subdomain::pathology\`.
- Include system tag: \`system::cardiovascular\`, \`system::heme-onc\`, \`system::neuro\`, etc.
- Include card type tag: \`type::vignette\`, \`type::finding\`.
- Mark board-relevant content: \`high-yield\` tag for frequently tested material.

#### Cloze Policy for Pathology
- **DO NOT use cloze** for: clinical vignettes (diagnosis requires reasoning) or finding associations (Q&A pattern).
- **Exception**: Pathophysiology pathway steps MAY use cloze when recall of sequential steps is the learning objective.
- Example exception: "In the complement pathway, C3 convertase cleaves C3 into {{c1::C3a}} and {{c1::C3b}}"`,

  cardTypeRules: '',
  metadataRules: '',
  taggingRules: '',
  htmlTemplateOverrides: '',

  fewShotExamples: PATHOLOGY_FEW_SHOT_EXAMPLES,

  metadataSchemaExtensions: {
    system: { type: ['string', 'null'], description: 'Organ system (cardiovascular, respiratory, neuro, gi, renal, endocrine, heme-onc, msk, derm, infectious)' },
    buzzword: { type: ['string', 'null'], description: 'High-yield association keyword (e.g., "café-au-lait spots", "cherry-red spot")' },
    classic_presentation: { type: ['string', 'null'], description: 'Typical patient presentation pattern for recognition' },
    board_relevance: {
      type: ['string', 'null'],
      enum: ['high-yield', 'low-yield', 'supplementary', null],
      description: 'Board exam relevance rating',
    },
  },
};
