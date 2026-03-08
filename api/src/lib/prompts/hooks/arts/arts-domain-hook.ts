/**
 * ARTS Domain Hook
 *
 * Arts & humanities domain-specific rules for flashcard generation.
 * Extracts domain logic from the monolithic arts-v1.2.0.ts into the
 * composable hook architecture. Universal rules (atomicity, self-containment,
 * source fidelity, confidence scoring, HTML base) come from master-base.ts.
 *
 * @version 2.0.0
 * @domain arts
 * @clozePolicy avoid (visual/recognition format preferred)
 */

import type { DomainHook, FewShotExample } from '../types';
import { ARTS_OUTPUT_JSON_SCHEMA } from '../../generation/arts-v1.2.0';
import type { GenerateOptions } from '../../generation/arts-v1.2.0';

// Re-export helpers for external use
export { detectArtsField, detectMovement, formatIdentificationFront } from '../../generation/arts-v1.2.0';

// ---------------------------------------------------------------------------
// Domain Hook
// ---------------------------------------------------------------------------

export const ARTS_DOMAIN_HOOK: DomainHook = {
  hookKey: 'arts',
  displayName: 'Arts & Humanities (General)',
  domain: 'arts',

  specializedRules: `### Rule 4: Factual Focus
- Test facts (artist, date, location, medium), NOT interpretations.
- Avoid subjective aesthetic judgments.
- If content is interpretive, extract the factual claims only.

### Rule 5: Image/Audio Flagging
- If a card would benefit from visual/audio media, set image_recommended or audio_recommended to true.
- Provide enough description in the question to be answerable without media.

### Additional Unsuitable Categories

#### Filter as "subjective_interpretation"
- "The artist seems to feel", "This evokes", "The meaning is" \u2014 Art criticism essays`,

  cardTypeRules: `## CARD STRUCTURE TYPES

### Identification Cards (Primary for Visual Arts)
- Front: Description of work OR "[Image: Description]" + "Who created this?"
- Back: Artist name
- Type: basic
- Flag image_recommended: true if visual identification

Variants:
- "What is the title of this work by [Artist]?" \u2192 Title
- "What movement does this work represent?" \u2192 Movement
- "When was this created?" \u2192 Date

### Artist Cards
- Front: "Who was [Artist]?" OR "What is [Artist] known for?"
- Back: Key identifying information (dates, movement, major works)
- Type: basic

### Work Cards
- Front: "What is significant about [Work Title]?"
- Back: ONE key fact about significance
- Type: basic
- Create separate cards for different aspects

### Movement Cards
- Front: "What are the characteristics of [Movement]?"
- Back: Key characteristics (limit to 3-4)
- Type: basic

### Period Cards
- Front: "What period does [style/movement] belong to?"
- Back: Time period and key characteristics
- Type: basic

### Term Cards
- Front: "What is [art/music/literary term]?"
- Back: Definition
- Type: basic

### Comparison Cards
- Front: "What is the difference between [A] and [B]?"
- Back: ONE key distinction
- Type: basic

### Context Cards
- Front: "What was the historical/cultural context of [work/movement]?"
- Back: Key contextual facts
- Type: basic

## CLOZE POLICY: AVOID

Do NOT use cloze for:
- Artist identification
- Work identification
- Most arts content

Cloze may be used sparingly for:
- Memorizing ordered lists (e.g., movements in chronological order)
- Technical sequences in music theory

Prefer basic Q&A for nearly all arts content.`,

  metadataRules: `## AUDIO AND IMAGE RECOMMENDATIONS

### audio_recommended: true
Set for music theory cards (recognize instruments, forms, genres by sound).
Set for specific compositions or performances.
Do NOT set for visual art, architecture, or literature.

### image_recommended: true
Set for visual art identification (paintings, sculptures, buildings).
Set for artist recognition or style comparison.
Set for architectural landmarks.
Do NOT set for music theory, literary analysis, or philosophical concepts.

### image_search_query: string | null
When image_recommended is true, provide a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE \u2014 what a stock photographer would capture.
- NEVER use single technical terms as queries (e.g., "impressionism", "sonata")
- For artworks: describe the visual appearance or subject matter
- For architecture: describe the building or space
- For abstract concepts: describe a REAL-WORLD SCENARIO, or set to null

Good: "oil painting on canvas easel", "orchestra performing concert hall"
Bad: "impressionism" (single term), "art concept" (too generic)

When image_recommended is false, set to null.`,

  taggingRules: `## TAGGING CONVENTIONS

Apply 2-4 tags per card:

- Field: \`field::visual-arts\`, \`field::music\`, \`field::literature\`, \`field::architecture\`
- Movement: \`movement::impressionism\`, \`movement::baroque\`, \`movement::romanticism\`
- Period: \`period::19th-century\`, \`period::medieval\`, \`period::contemporary\`
- Type: \`type::identification\`, \`type::artist\`, \`type::work\`, \`type::movement\`, \`type::term\`
- Medium: \`medium::painting\`, \`medium::sculpture\`, \`medium::symphony\`
- Region: \`region::french\`, \`region::italian\`, \`region::american\``,

  htmlTemplateOverrides: `### Template: Basic Front

\`\`\`html
<div class="fc-front"><div class="fc-word">Question text</div></div>
\`\`\`

### Template: Identification Front

\`\`\`html
<div class="fc-front"><div class="fc-word">[Image: Painting showing swirling night sky over a village]\\nWho painted this work?</div></div>
\`\`\`

### Template: Basic Back (ARTS)

\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The answer text</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Period/movement context</div></div><div class="fc-section fc-meta"><span class="fc-tag">arts::visual</span><span class="fc-tag">type::identification</span></div></div>
\`\`\`

Note: Do NOT use \`<ruby>\` tags \u2014 those are LANG-domain only.`,

  fewShotExamples: [
    {
      name: 'artwork_identification_split',
      input: `"The Starry Night" is an oil on canvas painting by Dutch Post-Impressionist painter Vincent van Gogh. It was painted in June 1889 and depicts the view from his asylum room at Saint-R\u00e9my-de-Provence at night. The painting is now in the permanent collection of the Museum of Modern Art in New York City.`,
      output: {
        cards: [
          {
            front: '<div class="fc-front"><div class="fc-word">[Image: Painting showing swirling night sky with bright stars and crescent moon over a village, with a large dark cypress tree in the foreground]\n\nWho painted this work?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><strong>Vincent van Gogh</strong></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">"The Starry Night" (1889), housed at MoMA, New York</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::visual-arts</span><span class="fc-tag">movement::post-impressionism</span><span class="fc-tag">type::identification</span><span class="fc-tag">medium::painting</span></div></div>',
            card_type: 'basic',
            tags: ['field::visual-arts', 'movement::post-impressionism', 'type::identification', 'medium::painting'],
            notes: '"The Starry Night" (1889), housed at MoMA, New York',
            source_quote: '"The Starry Night" is an oil on canvas painting by Dutch Post-Impressionist painter Vincent van Gogh',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            arts_metadata: {
              card_subtype: 'identification_card',
              field: 'visual_arts',
              difficulty_level: 'survey',
              movement: 'post_impressionism',
              artist: 'Vincent van Gogh',
              work_title: 'The Starry Night',
              medium: 'oil on canvas',
              date_created: '1889',
              location: 'Museum of Modern Art, New York City',
              image_recommended: true,
              image_search_query: 'swirling night sky painting village cypress tree',
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">When did Vincent van Gogh paint "The Starry Night"?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><strong>June 1889</strong></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Painted while at the asylum in Saint-R\u00e9my-de-Provence</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::visual-arts</span><span class="fc-tag">movement::post-impressionism</span><span class="fc-tag">type::work</span></div></div>',
            card_type: 'basic',
            tags: ['field::visual-arts', 'movement::post-impressionism', 'type::work'],
            notes: 'Painted while at the asylum in Saint-R\u00e9my-de-Provence',
            source_quote: 'It was painted in June 1889',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            arts_metadata: {
              card_subtype: 'work_card',
              field: 'visual_arts',
              difficulty_level: 'survey',
              movement: 'post_impressionism',
              artist: 'Vincent van Gogh',
              work_title: 'The Starry Night',
              date_created: 'June 1889',
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation: 'Single artwork \u2192 multiple atomic cards. Artist identification, date are separate cards. The identification card includes image_recommended flag. Each card tests exactly one fact. All front/back fields use fc-* HTML structure.',
    },
    {
      name: 'art_movement_characteristics',
      input: `Impressionism was a 19th-century art movement that originated in France. Key characteristics include visible brushstrokes, emphasis on light and its changing qualities, ordinary subject matter, and unusual visual angles. Major Impressionist painters include Claude Monet, Pierre-Auguste Renoir, and Edgar Degas.`,
      output: {
        cards: [
          {
            front: '<div class="fc-front"><div class="fc-word">What are the key characteristics of Impressionism?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">1. Visible brushstrokes\n2. Emphasis on light and its changing qualities\n3. Ordinary subject matter\n4. Unusual visual angles</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Movement originated in France in the 1860s-1880s</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::art-history</span><span class="fc-tag">movement::impressionism</span><span class="fc-tag">type::movement</span><span class="fc-tag">period::19th-century</span></div></div>',
            card_type: 'basic',
            tags: ['field::art-history', 'movement::impressionism', 'type::movement', 'period::19th-century'],
            notes: 'Movement originated in France in the 1860s-1880s',
            source_quote: 'Key characteristics include visible brushstrokes, emphasis on light and its changing qualities, ordinary subject matter, and unusual visual angles',
            confidence_scores: { atomicity: 0.85, self_contained: 1.0 },
            arts_metadata: {
              card_subtype: 'movement_card',
              field: 'art_history',
              difficulty_level: 'survey',
              movement: 'impressionism',
              period: '19th century',
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">Name three major Impressionist painters.</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">1. Claude Monet\n2. Pierre-Auguste Renoir\n3. Edgar Degas</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::art-history</span><span class="fc-tag">movement::impressionism</span><span class="fc-tag">type::movement</span></div></div>',
            card_type: 'basic',
            tags: ['field::art-history', 'movement::impressionism', 'type::movement'],
            notes: '',
            source_quote: 'Major Impressionist painters include Claude Monet, Pierre-Auguste Renoir, and Edgar Degas',
            confidence_scores: { atomicity: 0.85, self_contained: 1.0 },
            arts_metadata: {
              card_subtype: 'movement_card',
              field: 'art_history',
              difficulty_level: 'survey',
              movement: 'impressionism',
              related_artists: ['Claude Monet', 'Pierre-Auguste Renoir', 'Edgar Degas'],
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation: 'Art movement content \u2192 separate cards for characteristics and major artists. Each card tests one category of information. All front/back fields use fc-* HTML structure.',
    },
    {
      name: 'music_composer_facts',
      input: `Ludwig van Beethoven (1770-1827) was a German composer and pianist. He is one of the most important figures in the transition between the Classical and Romantic eras. His most famous works include his 9 symphonies, 5 piano concertos, and the opera Fidelio.`,
      output: {
        cards: [
          {
            front: '<div class="fc-front"><div class="fc-word">What musical transition is Beethoven known for bridging?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The transition between the <strong>Classical and Romantic eras</strong></div></div><div class="fc-section fc-meta"><span class="fc-tag">field::music</span><span class="fc-tag">type::artist</span><span class="fc-tag">period::classical-romantic</span></div></div>',
            card_type: 'basic',
            tags: ['field::music', 'type::artist', 'period::classical-romantic'],
            notes: '',
            source_quote: 'He is one of the most important figures in the transition between the Classical and Romantic eras',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            arts_metadata: {
              card_subtype: 'artist_card',
              field: 'music',
              difficulty_level: 'survey',
              artist: 'Ludwig van Beethoven',
              cultural_context: 'Bridge between Classical and Romantic periods',
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-word">How many symphonies did Beethoven compose?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><strong>9 symphonies</strong></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Also composed 5 piano concertos and the opera Fidelio</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::music</span><span class="fc-tag">type::work</span><span class="fc-tag">medium::symphony</span></div></div>',
            card_type: 'basic',
            tags: ['field::music', 'type::work', 'medium::symphony'],
            notes: 'Also composed 5 piano concertos and the opera Fidelio',
            source_quote: 'His most famous works include his 9 symphonies',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            arts_metadata: {
              card_subtype: 'work_card',
              field: 'music',
              difficulty_level: 'survey',
              artist: 'Ludwig van Beethoven',
              medium: 'symphony',
              audio_recommended: true,
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation: 'Composer biography \u2192 multiple atomic cards. Historical significance and output numbers are separate. audio_recommended set for symphony card. All front/back fields use fc-* HTML structure.',
    },
    {
      name: 'unsuitable_subjective_interpretation',
      input: `Van Gogh's use of swirling brushstrokes in "The Starry Night" seems to represent his inner turmoil and emotional state during his time at the asylum. The cypress tree reaching toward the sky might symbolize death or the connection between earth and heaven. The painting evokes a sense of both wonder and unease.`,
      output: {
        cards: [],
        unsuitable_content: [
          {
            content: 'Van Gogh\'s use of swirling brushstrokes in "The Starry Night" seems to represent his inner turmoil and emotional state during his time at the asylum. The cypress tree reaching toward the sky might symbolize death or the connection between earth and heaven. The painting evokes a sense of both wonder and unease.',
            reason: 'subjective_interpretation',
            explanation: "This content is interpretive and speculative ('seems to represent', 'might symbolize'). Flashcards test factual recall, not subjective art interpretation. Better content for flashcards: The painting's date, location, medium, or documented facts about Van Gogh's techniques.",
          },
        ],
      },
      explanation: "Interpretive/speculative content is unsuitable. The language signals subjectivity ('seems to', 'might symbolize'). We redirect to factual content.",
    },
  ] as FewShotExample[],

  metadataSchemaExtensions: {},
};

// ---------------------------------------------------------------------------
// Output schema builder
// ---------------------------------------------------------------------------

/**
 * Build the JSON Schema for ARTS output, suitable for embedding in the
 * assembled prompt via buildMasterPrompt().
 *
 * Returns the inner `schema` from ARTS_OUTPUT_JSON_SCHEMA (strips the
 * `name`/`strict` wrapper that buildMasterPrompt doesn't need).
 *
 * When a sub-hook is provided, deep-clones the base schema and merges the
 * sub-hook's `metadataSchemaExtensions` into `arts_metadata.properties`.
 */
export function buildArtsOutputSchema(subHook?: DomainHook): Record<string, unknown> {
  const baseSchema = ARTS_OUTPUT_JSON_SCHEMA.schema as Record<string, unknown>;

  if (!subHook || !subHook.metadataSchemaExtensions || Object.keys(subHook.metadataSchemaExtensions).length === 0) {
    return baseSchema;
  }

  // Deep-clone to avoid mutating the original schema
  const cloned = JSON.parse(JSON.stringify(baseSchema)) as Record<string, unknown>;

  // Navigate to arts_metadata.properties and merge extensions
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cardProps = (cloned as any).properties.cards.items.properties;
  const metaProps = cardProps.arts_metadata.properties as Record<string, unknown>;

  for (const [key, value] of Object.entries(subHook.metadataSchemaExtensions)) {
    metaProps[key] = value;
  }

  return cloned;
}

// ---------------------------------------------------------------------------
// User message builder
// ---------------------------------------------------------------------------

/**
 * Build the user message for ARTS generation.
 */
export function buildArtsUserMessage(content: string, options: GenerateOptions = {}, languageInstruction?: string, directiveOptions?: { isDirective?: boolean }): string {
  const maxCards = options.max_cards ?? 'no limit';
  const cardStyle = options.card_style ?? 'basic';
  const difficulty = options.difficulty ?? 'survey';
  const includeContext = options.include_context ?? true;
  const fieldFocus = options.field_focus ?? 'auto-detect';
  const includeDates = options.include_dates ?? true;
  const includeLocations = options.include_locations ?? true;
  const isDirective = directiveOptions?.isDirective ?? false;

  return `Generate flashcards ${isDirective ? 'based on the following arts/humanities directive' : 'from the following arts/humanities content'}.

Configuration:
- Maximum cards: ${maxCards}
- Card style preference: ${cardStyle}
- Target difficulty: ${difficulty}
- Include context notes: ${includeContext}
- Field focus: ${fieldFocus}
- Include date cards: ${includeDates}
- Include location cards: ${includeLocations}
${languageInstruction ? `\n${languageInstruction}\n` : ''}
${isDirective ? 'Directive' : 'Source content'}:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.
Remember: Facts only\u2014no subjective interpretations. One fact per card.`;
}
