/**
 * MED Anatomy Sub-Hook
 *
 * Anatomy-specific rules for flashcard generation within the MED domain.
 * Provides structure-focused cards with innervation, blood supply, spatial
 * relationships, and clinical relevance (injury patterns, surgical landmarks).
 *
 * Used as a sub-hook to MED_DOMAIN_HOOK — the parent retains all general
 * medical rules (precise terminology, distinguish confusables, disclaimer, etc.).
 *
 * @version 2.0.0
 * @domain med
 * @hookKey anatomy
 */

import type { DomainHook, FewShotExample } from '../types';

// ---------------------------------------------------------------------------
// Few-shot examples (declared before hook to avoid TDZ)
// ---------------------------------------------------------------------------

const ANATOMY_FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    name: 'anatomy_brachial_plexus',
    input: `The musculocutaneous nerve arises from the lateral cord of the brachial plexus (C5-C7). It innervates the biceps brachii, brachialis, and coracobrachialis muscles. It also provides sensory innervation to the lateral forearm as the lateral cutaneous nerve of the forearm. Injury results in weakness of elbow flexion and forearm supination.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What muscles does the musculocutaneous nerve innervate?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Biceps brachii, brachialis, coracobrachialis</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Arises from lateral cord (C5-C7). Sensory: lateral cutaneous nerve of forearm. Injury → weak elbow flexion + supination.</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::anatomy</span><span class="fc-tag">system::msk</span><span class="fc-tag">type::structure</span><span class="fc-tag">high-yield</span></div></div>',
          card_type: 'basic',
          tags: ['subdomain::anatomy', 'system::msk', 'type::structure', 'high-yield'],
          notes: 'Arises from lateral cord (C5-C7). Sensory: lateral cutaneous nerve of forearm. Injury → weak elbow flexion + supination.',
          source_quote: 'The musculocutaneous nerve arises from the lateral cord of the brachial plexus (C5-C7). It innervates the biceps brachii, brachialis, and coracobrachialis muscles.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          med_metadata: {
            sub_domain: 'anatomy',
            card_subtype: 'structure_card',
            innervation: 'Musculocutaneous nerve (C5-C7, lateral cord)',
            clinical_relevance: 'Injury causes weakness of elbow flexion and forearm supination',
            structure_type: 'nerve',
            board_relevance: 'high-yield',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'Nerve innervation card → basic Q&A (identification, not cloze). Populates innervation with nerve + root levels, clinical_relevance with injury pattern, structure_type as nerve. Board-relevant brachial plexus content tagged high-yield.',
  },
  {
    name: 'anatomy_heart_blood_supply',
    input: `The left anterior descending artery (LAD) is a branch of the left coronary artery. It supplies the anterior wall and apex of the left ventricle, the anterior two-thirds of the interventricular septum, and the bundle of His. The LAD is the most commonly occluded coronary artery in myocardial infarction. Watershed area is the distal LAD territory.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What structures does the left anterior descending artery (LAD) supply?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Anterior wall + apex of LV, anterior 2/3 of interventricular septum, bundle of His</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Most commonly occluded coronary artery in MI. Branch of left coronary artery.</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::anatomy</span><span class="fc-tag">system::cardiovascular</span><span class="fc-tag">type::structure</span><span class="fc-tag">high-yield</span></div></div>',
          card_type: 'basic',
          tags: ['subdomain::anatomy', 'system::cardiovascular', 'type::structure', 'high-yield'],
          notes: 'Most commonly occluded coronary artery in MI. Branch of left coronary artery.',
          source_quote: 'The left anterior descending artery (LAD) is a branch of the left coronary artery.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          med_metadata: {
            sub_domain: 'anatomy',
            card_subtype: 'structure_card',
            blood_supply: 'LAD (branch of left coronary artery)',
            clinical_relevance: 'Most commonly occluded coronary artery in MI',
            structure_type: 'artery',
            image_recommended: true,
            image_search_query: 'coronary artery anatomy heart diagram',
            board_relevance: 'high-yield',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'Blood supply card → basic Q&A. Populates blood_supply with artery + branch info, clinical_relevance with MI association. image_recommended: true for cardiac anatomy. Board-relevant LAD occlusion tagged high-yield.',
  },
  {
    name: 'anatomy_cranial_nerve_clinical',
    input: `The hypoglossal nerve (CN XII) provides motor innervation to all intrinsic and most extrinsic muscles of the tongue (except palatoglossus, which is innervated by CN X). Clinical test: Ask the patient to protrude the tongue. A unilateral lesion causes the tongue to deviate toward the side of the lesion due to unopposed contralateral genioglossus.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What happens when a patient with a unilateral CN XII lesion protrudes their tongue?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Tongue deviates toward the side of the lesion</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Due to unopposed contralateral genioglossus. CN XII innervates all intrinsic + extrinsic tongue muscles except palatoglossus (CN X).</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::anatomy</span><span class="fc-tag">system::neuro</span><span class="fc-tag">type::structure</span><span class="fc-tag">high-yield</span></div></div>',
          card_type: 'basic',
          tags: ['subdomain::anatomy', 'system::neuro', 'type::structure', 'high-yield'],
          notes: 'Due to unopposed contralateral genioglossus. CN XII innervates all intrinsic + extrinsic tongue muscles except palatoglossus (CN X).',
          source_quote: 'A unilateral lesion causes the tongue to deviate toward the side of the lesion due to unopposed contralateral genioglossus.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          med_metadata: {
            sub_domain: 'anatomy',
            card_subtype: 'structure_card',
            innervation: 'Hypoglossal nerve (CN XII)',
            clinical_relevance: 'Tongue deviation toward lesion side on protrusion — clinical test for CN XII',
            structure_type: 'nerve',
            board_relevance: 'high-yield',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation: 'Cranial nerve clinical test → basic Q&A (clinical reasoning, not cloze). Demonstrates structure_card with innervation and clinical_relevance for cranial nerve examination. Board-relevant CN XII content tagged high-yield.',
  },
];

// ---------------------------------------------------------------------------
// Sub-Hook
// ---------------------------------------------------------------------------

export const MED_ANATOMY_HOOK: DomainHook = {
  hookKey: 'anatomy',
  displayName: 'Anatomy',
  domain: 'med',

  specializedRules: `### Anatomy Sub-Hook Rules

#### Structure-Focused Cards
- For each anatomical structure, emphasize its **function**, **innervation**, **blood supply**, and **spatial relationships**.
- Front: "What is the function/innervation/blood supply of [structure]?"
- Back: Concise answer + clinical relevance in notes.
- Type: basic (identification, NOT cloze).
- Use \`card_subtype: 'structure_card'\`.

#### Innervation Format
- State the nerve name + root levels + clinical test when applicable.
- Format: "Nerve name (root levels, cord/trunk origin)"
- Example: "Musculocutaneous nerve (C5-C7, lateral cord)"
- Always populate \`innervation\` in med_metadata for nerve-related cards.

#### Blood Supply Format
- State the artery name + branch origin + watershed territory when applicable.
- Format: "Artery name (branch of parent artery)"
- Example: "LAD (branch of left coronary artery)"
- Always populate \`blood_supply\` in med_metadata for vascular cards.

#### Spatial Relationships
- Use precise anatomical terms: proximal/distal, medial/lateral, superficial/deep, anterior/posterior.
- Reference neighboring structures for orientation: "The ulnar nerve passes posterior to the medial epicondyle."
- Avoid vague spatial terms like "near" or "close to."

#### Clinical Relevance
- Link anatomy to injury patterns: "Fracture of surgical neck of humerus → axillary nerve injury."
- Include surgical landmarks when relevant: "McBurney's point = 1/3 distance from ASIS to umbilicus."
- Always populate \`clinical_relevance\` in med_metadata when clinical correlations exist.

#### Structure Type Classification
- Populate \`structure_type\` in med_metadata: nerve, artery, vein, muscle, bone, organ, ligament, joint, fascia, space.
- This aids filtering and review.

#### Anatomy Metadata Population
- \`structure_type\`: Type of anatomical structure (nerve, artery, vein, muscle, bone, organ, ligament, joint, fascia, space).
- \`innervation\`: Nerve supply with root levels for structure cards involving neural innervation.
- \`blood_supply\`: Arterial supply with branch origin for vascular anatomy cards.
- \`clinical_relevance\`: Injury pattern, surgical landmark, or clinical test associated with the structure.
- \`board_relevance\`: Set to "high-yield" for frequently tested structures, "low-yield" for rarely tested, "supplementary" for nice-to-know. Omit if unsure.

#### Anatomy Tagging
- Always include \`subdomain::anatomy\`.
- Include system tag: \`system::msk\`, \`system::cardiovascular\`, \`system::neuro\`, \`system::gi\`, etc.
- Include type tag: \`type::structure\`.
- Mark board-relevant content: \`high-yield\` tag for frequently tested structures.

#### Cloze Policy for Anatomy
- **DO NOT use cloze** for: anatomical identification, spatial relationships, clinical tests, or injury patterns.
- **Exception**: Numbered lists (e.g., "The rotator cuff muscles are {{c1::supraspinatus}}, {{c2::infraspinatus}}, {{c3::teres minor}}, {{c4::subscapularis}}") MAY use cloze when recall of all components is the learning objective.`,

  cardTypeRules: '',
  metadataRules: '',
  taggingRules: '',
  htmlTemplateOverrides: '',

  fewShotExamples: ANATOMY_FEW_SHOT_EXAMPLES,

  metadataSchemaExtensions: {
    structure_type: { type: ['string', 'null'], description: 'Type of anatomical structure (nerve, artery, vein, muscle, bone, organ, ligament, joint, fascia, space)' },
    innervation: { type: ['string', 'null'], description: 'Nerve supply with root levels (e.g., "Musculocutaneous nerve (C5-C7, lateral cord)")' },
    blood_supply: { type: ['string', 'null'], description: 'Arterial supply with branch origin (e.g., "LAD (branch of left coronary artery)")' },
    clinical_relevance: { type: ['string', 'null'], description: 'Injury pattern, surgical landmark, or clinical test' },
  },
};
