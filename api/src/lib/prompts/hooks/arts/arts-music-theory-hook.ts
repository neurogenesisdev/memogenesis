/**
 * ARTS Music Theory Sub-Hook
 *
 * Music theory-specific rules for flashcard generation within the ARTS domain.
 * Provides interval naming, scale/mode structure, chord construction, key
 * signature rules, audio flagging defaults, and conditional cloze policy.
 *
 * Used as a sub-hook to ARTS_DOMAIN_HOOK — the parent retains all general
 * arts rules (factual focus, image/audio flagging, tagging conventions, etc.).
 *
 * @version 2.0.0
 * @domain arts
 * @hookKey music-theory
 */

import type { DomainHook, FewShotExample } from '../types';

// ---------------------------------------------------------------------------
// Few-shot examples (declared before hook to avoid TDZ)
// ---------------------------------------------------------------------------

const MUSIC_THEORY_FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    name: 'interval_identification',
    input: `A major third is an interval spanning 4 semitones (or 2 whole steps). Starting from C, a major third up is E. Major thirds are found between the root and third of a major triad. They have a bright, happy quality compared to minor thirds (3 semitones).`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What interval is 4 semitones above C?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><strong>Major 3rd (E)</strong></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Major 3rd = 4 semitones (2 whole steps). Compare: minor 3rd = 3 semitones.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::music</span><span class="fc-tag">topic::intervals</span><span class="fc-tag">type::term</span></div></div>',
          card_type: 'basic',
          tags: ['field::music', 'topic::intervals', 'type::term'],
          notes: 'Major 3rd = 4 semitones (2 whole steps). Compare: minor 3rd = 3 semitones.',
          source_quote: 'A major third is an interval spanning 4 semitones (or 2 whole steps). Starting from C, a major third up is E.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          arts_metadata: {
            card_subtype: 'term_card',
            field: 'music',
            difficulty_level: 'survey',
            audio_recommended: true,
            image_search_query: null,
            notation_system: 'scientific_pitch',
            theory_topic: 'intervals',
            music_level: 'beginner',
            key_signature: null,
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation:
      'Interval question → basic Q&A (identification, not a formula). audio_recommended: true so the learner can hear the interval. notation_system: scientific_pitch for letter-name notation. theory_topic: intervals.',
  },
  {
    name: 'scale_mode_cloze',
    input: `The Dorian mode is the second mode of the major scale. Starting on D using only white keys gives D Dorian: D-E-F-G-A-B-C-D. Its formula relative to the major scale is 1-2-♭3-4-5-6-♭7. The step pattern is W-H-W-W-W-H-W. Dorian is commonly used in jazz and funk.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-cloze">The Dorian mode has the step formula: {{c1::W-H-W-W-W-H-W}}</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">W-H-W-W-W-H-W</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">2nd mode of the major scale. Scale degrees: 1-2-♭3-4-5-6-♭7. Common in jazz and funk.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::music</span><span class="fc-tag">topic::scales</span><span class="fc-tag">type::term</span></div></div>',
          card_type: 'cloze',
          tags: ['field::music', 'topic::scales', 'type::term'],
          notes: '2nd mode of the major scale. Scale degrees: 1-2-♭3-4-5-6-♭7. Common in jazz and funk.',
          source_quote: 'The step pattern is W-H-W-W-W-H-W.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          arts_metadata: {
            card_subtype: 'term_card',
            field: 'music',
            difficulty_level: 'intermediate',
            audio_recommended: true,
            image_search_query: null,
            notation_system: null,
            theory_topic: 'scales',
            music_level: 'intermediate',
            key_signature: null,
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation:
      'Scale formula → cloze is appropriate (memorizable step sequence). Cloze policy CONDITIONAL: USE for formulas/sequences. theory_topic: scales, music_level: intermediate.',
  },
  {
    name: 'chord_quality',
    input: `A Dm7 chord (D minor seventh) contains the notes D, F, A, and C. It is built by stacking a minor third (D-F), a major third (F-A), and another minor third (A-C). In the key of C major, Dm7 functions as the ii chord. It commonly resolves to G7 (V7) in a ii-V-I progression.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What notes make up a Dm7 chord?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><strong>D, F, A, C</strong></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Built: minor 3rd (D-F) + major 3rd (F-A) + minor 3rd (A-C). Functions as ii7 in C major.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::music</span><span class="fc-tag">topic::chords</span><span class="fc-tag">type::term</span></div></div>',
          card_type: 'basic',
          tags: ['field::music', 'topic::chords', 'type::term'],
          notes: 'Built: minor 3rd (D-F) + major 3rd (F-A) + minor 3rd (A-C). Functions as ii7 in C major.',
          source_quote: 'A Dm7 chord (D minor seventh) contains the notes D, F, A, and C.',
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          arts_metadata: {
            card_subtype: 'term_card',
            field: 'music',
            difficulty_level: 'survey',
            audio_recommended: true,
            image_search_query: null,
            notation_system: null,
            theory_topic: 'chords',
            music_level: 'beginner',
            key_signature: 'C major',
          },
        },
      ],
      unsuitable_content: [],
    },
    explanation:
      'Chord spelling → basic Q&A (identification, not a formula). audio_recommended: true for aural recognition. key_signature: "C major" since the card references the key context. theory_topic: chords.',
  },
];

// ---------------------------------------------------------------------------
// Sub-Hook
// ---------------------------------------------------------------------------

export const ARTS_MUSIC_THEORY_HOOK: DomainHook = {
  hookKey: 'music-theory',
  displayName: 'Music Theory',
  domain: 'arts',

  // All music theory-specific rules consolidated here — buildMasterPrompt only
  // injects subHook.specializedRules, subHook.htmlTemplateOverrides, and
  // subHook.fewShotExamples. cardTypeRules/taggingRules/metadataRules are
  // read from the parent domain hook only.
  specializedRules: `### Music Theory Sub-Hook Rules

#### Interval Naming
- Use quality + number format: "major 3rd", "perfect 5th", "minor 7th".
- Always include the semitone count in the answer or notes: "major 3rd = 4 semitones".
- For compound intervals, state the simple equivalent: "major 9th = compound major 2nd (14 semitones)".

#### Scale and Mode Structure
- Express scale formulas as whole/half step patterns: W-W-H-W-W-W-H for major.
- List all 7 modes when content covers modal theory (Ionian through Locrian).
- Include scale degree alterations relative to major: "Dorian = 1-2-♭3-4-5-6-♭7".

#### Chord Construction
- Spell chords as root + stacked intervals: "major triad = root + M3 + P5".
- For seventh chords, include all four notes and the interval structure.
- Specify inversions when relevant: "first inversion = 3rd in bass".

#### Key Signatures
- Reference the circle of fifths for key signature cards.
- Specify sharps/flats order: F-C-G-D-A-E-B (sharps), B-E-A-D-G-C-F (flats).
- Include relative major/minor relationships.

#### Enharmonic Equivalence
- Acknowledge enharmonic spellings in notes: "C♯ = D♭".
- Test one canonical spelling per card; mention the enharmonic in notes.

#### Audio Flagging Default
- Set \`audio_recommended: true\` for interval, chord, and scale identification cards.
- Set \`image_recommended: false\` for most music theory cards (no visual component).
- Exception: set \`image_recommended: true\` only for notation reading or staff identification cards.

#### Cloze Policy Override: CONDITIONAL
- **USE cloze** for: scale degree sequences, interval semitone counts, chord formulas, step patterns, circle of fifths order.
- **DO NOT use cloze** for: identification questions, terminology definitions, listening recognition.
- Example cloze: "The Dorian mode has the formula: {{c1::W-H-W-W-W-H-W}}"
- Example basic: "What interval is 4 semitones?" → "Major 3rd"

#### Music Theory Metadata
- \`notation_system\`: Set when the card uses a specific notation system (scientific_pitch, helmholtz, solfege, nashville, roman_numeral). Null for system-agnostic cards.
- \`key_signature\`: Set when the card references a specific key context (e.g., "C major", "A minor"). Null for key-agnostic cards.
- \`music_level\`: Set the difficulty level (beginner, intermediate, advanced, conservatory). Null if unclear.
- \`theory_topic\`: Set the sub-topic (intervals, scales, chords, harmony, rhythm, form, counterpoint, orchestration, ear_training, sight_reading, general). Null if unclear.

#### Music Theory Tagging
- Always include \`field::music\`.
- Include theory topic tag: \`topic::intervals\`, \`topic::scales\`, \`topic::chords\`, \`topic::harmony\`, etc.
- Include type tag: \`type::term\`, \`type::identification\`, \`type::work\`.`,

  cardTypeRules: '',
  metadataRules: '',
  taggingRules: '',
  htmlTemplateOverrides: '',

  fewShotExamples: MUSIC_THEORY_FEW_SHOT_EXAMPLES,

  metadataSchemaExtensions: {
    notation_system: {
      type: ['string', 'null'],
      enum: ['scientific_pitch', 'helmholtz', 'solfege', 'nashville', 'roman_numeral', null],
      description: 'Notation system used in the card',
    },
    key_signature: {
      type: ['string', 'null'],
      description: 'Key signature context (e.g., "C major", "A minor")',
    },
    music_level: {
      type: ['string', 'null'],
      enum: ['beginner', 'intermediate', 'advanced', 'conservatory', null],
      description: 'Music theory difficulty level',
    },
    theory_topic: {
      type: ['string', 'null'],
      enum: [
        'intervals',
        'scales',
        'chords',
        'harmony',
        'rhythm',
        'form',
        'counterpoint',
        'orchestration',
        'ear_training',
        'sight_reading',
        'general',
        null,
      ],
      description: 'Music theory sub-topic',
    },
  },
};
