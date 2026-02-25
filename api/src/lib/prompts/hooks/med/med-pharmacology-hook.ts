/**
 * MED Pharmacology Sub-Hook
 *
 * Pharmacology-specific rules for flashcard generation within the MED domain.
 * Provides drug card structure, MOA rules, adverse effect handling, drug class
 * grouping, contraindication precision, and board relevance tagging.
 *
 * Used as a sub-hook to MED_DOMAIN_HOOK — the parent retains all general
 * medical rules (precise terminology, sub-domain routing, disclaimer, etc.).
 *
 * @version 2.0.0
 * @domain med
 * @hookKey pharmacology
 */

import type { DomainHook, FewShotExample } from '../types';

// ---------------------------------------------------------------------------
// Few-shot examples (declared before hook to avoid TDZ)
// ---------------------------------------------------------------------------

const PHARMACOLOGY_FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    name: 'pharma_drug_summary',
    input: `Lisinopril is an ACE inhibitor used for hypertension, heart failure, and diabetic nephropathy. It works by blocking angiotensin-converting enzyme, preventing conversion of angiotensin I to angiotensin II. Common side effects include dry cough and hyperkalemia. Serious: angioedema. Contraindicated in pregnancy and bilateral renal artery stenosis.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">Lisinopril</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Drug Summary</div><div class="fc-content">\u2022 Class: ACE inhibitor<br>\u2022 MOA: Blocks ACE \u2192 \u2193 angiotensin II<br>\u2022 Use: HTN, HF, diabetic nephropathy<br>\u2022 Adverse: Dry cough, hyperkalemia; angioedema (serious)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Summary card. See atomic cards for individual facts.</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pharmacology</span><span class="fc-tag">class::ace-inhibitor</span><span class="fc-tag">system::cardiovascular</span><span class="fc-tag">high-yield</span></div></div>',
          card_type: 'basic',
          tags: ['subdomain::pharmacology', 'class::ace-inhibitor', 'system::cardiovascular', 'high-yield'],
          notes: 'Summary card. See atomic cards for individual facts.',
          source_quote: 'Lisinopril is an ACE inhibitor used for hypertension, heart failure, and diabetic nephropathy.',
          confidence_scores: { atomicity: 0.7, self_contained: 1.0 },
          med_metadata: {
            sub_domain: 'pharmacology',
            card_subtype: 'drug_card',
            drug_class: 'ACE inhibitor',
            mechanism: 'Blocks angiotensin-converting enzyme, preventing angiotensin I \u2192 II conversion',
            adverse_effects_summary: 'Dry cough, hyperkalemia, angioedema (serious)',
            contraindications: 'Pregnancy, bilateral renal artery stenosis',
            board_relevance: 'high-yield',
            red_flag: 'Angioedema \u2014 discontinue immediately if lip/tongue swelling occurs',
          },
        },
        {
          front: '<div class="fc-front"><div class="fc-word">What is the mechanism of action of lisinopril?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Blocks ACE, preventing conversion of angiotensin I to angiotensin II</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pharmacology</span><span class="fc-tag">class::ace-inhibitor</span><span class="fc-tag">type::mechanism</span></div></div>',
          card_type: 'basic',
          tags: ['subdomain::pharmacology', 'class::ace-inhibitor', 'type::mechanism'],
          notes: '',
          source_quote: 'It works by blocking angiotensin-converting enzyme, preventing conversion of angiotensin I to angiotensin II.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          med_metadata: {
            sub_domain: 'pharmacology',
            card_subtype: 'mechanism_card',
            drug_class: 'ACE inhibitor',
            mechanism: 'Blocks ACE, preventing angiotensin I \u2192 II conversion',
            board_relevance: 'high-yield',
          },
        },
        {
          front: '<div class="fc-front"><div class="fc-word">What are the contraindications for lisinopril?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Pregnancy and bilateral renal artery stenosis</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">All ACE inhibitors are contraindicated in pregnancy (teratogenic)</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pharmacology</span><span class="fc-tag">class::ace-inhibitor</span><span class="fc-tag">type::drug-card</span><span class="fc-tag">high-yield</span></div></div>',
          card_type: 'basic',
          tags: ['subdomain::pharmacology', 'class::ace-inhibitor', 'type::drug-card', 'high-yield'],
          notes: 'All ACE inhibitors are contraindicated in pregnancy (teratogenic)',
          source_quote: 'Contraindicated in pregnancy and bilateral renal artery stenosis.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          med_metadata: {
            sub_domain: 'pharmacology',
            card_subtype: 'drug_card',
            drug_class: 'ACE inhibitor',
            contraindications: 'Pregnancy, bilateral renal artery stenosis',
            board_relevance: 'high-yield',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'Drug input \u2192 1 summary card (atomicity 0.7 acceptable for overview) with bullet points + 2 atomic cards (MOA and contraindications). All cards populate drug_class, mechanism, adverse_effects_summary, contraindications, and board_relevance as appropriate for the pharmacology sub-hook.',
  },
  {
    name: 'pharma_mechanism_cloze',
    input: `Warfarin is a vitamin K antagonist. It inhibits vitamin K epoxide reductase (VKORC1), preventing the recycling of vitamin K. This blocks synthesis of clotting factors II, VII, IX, and X. Monitored by INR (target 2-3 for most indications).`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-cloze">Warfarin inhibits {{c1::vitamin K epoxide reductase (VKORC1)}}, preventing synthesis of clotting factors {{c2::II, VII, IX, X}}</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">VKORC1; Factors II, VII, IX, X</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Mnemonic: \u201c1972\u201d \u2192 Factors 10, 9, 7, 2</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pharmacology</span><span class="fc-tag">class::vitamin-k-antagonist</span><span class="fc-tag">type::mechanism</span><span class="fc-tag">high-yield</span></div></div>',
          card_type: 'cloze',
          tags: ['subdomain::pharmacology', 'class::vitamin-k-antagonist', 'type::mechanism', 'high-yield'],
          notes: 'Mnemonic: \u201c1972\u201d \u2192 Factors 10, 9, 7, 2',
          source_quote: 'It inhibits vitamin K epoxide reductase (VKORC1), preventing the recycling of vitamin K. This blocks synthesis of clotting factors II, VII, IX, and X.',
          confidence_scores: { atomicity: 0.85, self_contained: 1.0 },
          med_metadata: {
            sub_domain: 'pharmacology',
            card_subtype: 'mechanism_card',
            drug_class: 'Vitamin K antagonist',
            mechanism: 'Inhibits VKORC1, blocking vitamin K recycling and clotting factor synthesis',
            board_relevance: 'high-yield',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'Mechanism pathway \u2192 cloze is appropriate (enzyme target + downstream factors). Uses mechanism_card subtype with drug_class and mechanism metadata. Board-relevant warfarin MOA tagged high-yield.',
  },
  {
    name: 'pharma_adverse_effect',
    input: `Statins (e.g., atorvastatin, rosuvastatin) are HMG-CoA reductase inhibitors. The most serious adverse effect is rhabdomyolysis, which presents with muscle pain, weakness, and dark urine (myoglobinuria). CK levels >10x ULN confirm diagnosis. Risk increased by concurrent use of fibrates or CYP3A4 inhibitors. Monitor CK if symptoms develop.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What is the most serious adverse effect of statins, and how does it present?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Rhabdomyolysis: muscle pain, weakness, dark urine (myoglobinuria)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Confirm with CK &gt;10x ULN. Risk \u2191 with fibrates or CYP3A4 inhibitors.</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pharmacology</span><span class="fc-tag">class::statin</span><span class="fc-tag">type::drug-card</span><span class="fc-tag">high-yield</span></div></div>',
          card_type: 'basic',
          tags: ['subdomain::pharmacology', 'class::statin', 'type::drug-card', 'high-yield'],
          notes: 'Confirm with CK >10x ULN. Risk increased with fibrates or CYP3A4 inhibitors.',
          source_quote: 'The most serious adverse effect is rhabdomyolysis, which presents with muscle pain, weakness, and dark urine (myoglobinuria).',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          med_metadata: {
            sub_domain: 'pharmacology',
            card_subtype: 'drug_card',
            drug_class: 'Statin (HMG-CoA reductase inhibitor)',
            adverse_effects_summary: 'Rhabdomyolysis (serious), myalgia (common), hepatotoxicity (rare)',
            red_flag: 'Rhabdomyolysis \u2014 discontinue statin, check CK, hydrate aggressively',
            board_relevance: 'high-yield',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'Adverse effect focus \u2192 basic Q&A (not cloze, per pharmacology cloze policy). Uses drug_card subtype with adverse_effects_summary and red_flag populated. Board-relevant statin adverse effect tagged high-yield.',
  },
];

// ---------------------------------------------------------------------------
// Sub-Hook
// ---------------------------------------------------------------------------

export const MED_PHARMACOLOGY_HOOK: DomainHook = {
  hookKey: 'pharmacology',
  displayName: 'Pharmacology',
  domain: 'med',

  // All pharmacology-specific rules consolidated here — buildMasterPrompt only
  // injects subHook.specializedRules, subHook.htmlTemplateOverrides, and
  // subHook.fewShotExamples. cardTypeRules/taggingRules/metadataRules are
  // read from the parent domain hook only.
  specializedRules: `### Pharmacology Sub-Hook Rules

#### Drug Card Structure
- For each drug, create a **drug summary card** (basic, bullet points in fc-meaning) PLUS separate **atomic cards** for MOA, adverse effects, contraindications, and indications.
- Drug summary cards use bullet format: "• Class: X<br>• MOA: Y<br>• Use: Z<br>• Adverse: W" inside fc-meaning.
- Always populate \`drug_class\` in med_metadata for every pharmacology card.
- Drug summary cards have \`card_subtype: 'drug_card'\`.

#### MOA Rules
- Use **cloze** for mechanism pathways and receptor targets: "Warfarin inhibits {{c1::vitamin K epoxide reductase}}"
- Use **basic Q&A** for single-fact MOA: "What is the mechanism of metformin?" → "Decreases hepatic gluconeogenesis"
- MOA cards have \`card_subtype: 'mechanism_card'\`.
- Always populate the \`mechanism\` metadata field with a concise MOA description.

#### Adverse Effect Rules
- Distinguish **common** vs **serious** vs **rare** adverse effects — create separate cards for each category when multiple exist.
- Populate \`red_flag\` for life-threatening adverse effects (e.g., "Stevens-Johnson syndrome", "Lactic acidosis").
- Populate \`adverse_effects_summary\` with a brief list of key adverse effects for the drug.
- Adverse effect cards use \`card_subtype: 'drug_card'\`.

#### Contraindication Precision
- Specify thresholds exactly: "eGFR <30" not "renal impairment"; "QTc >500ms" not "prolonged QT".
- Include the clinical consequence: "Contraindicated in eGFR <30 due to lactic acidosis risk".
- Populate \`contraindications\` metadata with a comma-separated list of major contraindications.

#### Drug Class Grouping
- Always populate \`drug_class\` in med_metadata (e.g., "ACE inhibitor", "Statin", "Biguanide").
- Create **class-level summary cards** when input covers multiple drugs in the same class.
- Use class as a distinguishing feature: "Unlike other statins, rosuvastatin is also indicated for…"

#### Pharmacology Metadata
- \`mechanism\`: Populate for mechanism_card and drug_card subtypes. Concise MOA description.
- \`adverse_effects_summary\`: Populate for drug_card subtype. Brief list of key adverse effects.
- \`contraindications\`: Populate for drug_card subtype. Major contraindications with thresholds.
- \`board_relevance\`: Set to "high-yield" for frequently tested drugs/mechanisms, "low-yield" for rarely tested, "supplementary" for nice-to-know context. Omit if unsure.

#### Pharmacology Tagging
- Always include \`subdomain::pharmacology\`.
- Include drug class tag: \`class::biguanide\`, \`class::ace-inhibitor\`, \`class::statin\`, etc.
- Include system tag: \`system::cardiovascular\`, \`system::endocrine\`, etc.
- Mark board-relevant content: \`high-yield\` tag for frequently tested material.

#### Cloze Policy for Pharmacology
- **USE cloze** for: mechanism pathways, receptor targets, enzyme inhibition, metabolic pathways.
- **DO NOT use cloze** for: drug indications, adverse effects, contraindications, drug class membership.
- Example cloze: "Warfarin inhibits {{c1::vitamin K epoxide reductase}}, preventing synthesis of clotting factors {{c2::II, VII, IX, X}}"
- Example basic: "What are the contraindications for metformin?" → "eGFR <30, metabolic acidosis, hepatic impairment"`,

  cardTypeRules: '',
  metadataRules: '',
  taggingRules: '',
  htmlTemplateOverrides: '',

  fewShotExamples: PHARMACOLOGY_FEW_SHOT_EXAMPLES,

  metadataSchemaExtensions: {
    mechanism: { type: ['string', 'null'], description: 'Concise mechanism of action description' },
    adverse_effects_summary: { type: ['string', 'null'], description: 'Brief list of key adverse effects' },
    contraindications: { type: ['string', 'null'], description: 'Major contraindications with thresholds' },
    board_relevance: {
      type: ['string', 'null'],
      enum: ['high-yield', 'low-yield', 'supplementary', null],
      description: 'Board exam relevance rating',
    },
  },
};
