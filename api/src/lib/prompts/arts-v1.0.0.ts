/**
 * ARTS Domain Prompt - Arts & Humanities Flashcard Generation
 * 
 * Purpose: Arts and humanities education flashcards for visual/auditory recognition,
 * art history, literature, music, philosophy, and cultural studies.
 * 
 * @version 1.0.0
 * @domain ARTS
 * @clozePolicy avoid (visual/recognition format preferred)
 * @bidirectional false
 */

export const PROMPT_VERSION = '1.0.0';
export const DOMAIN = 'arts';

// =============================================================================
// TYPE DEFINITIONS
// =============================================================================

export type ArtsCardSubtype = 
  | 'identification_card'   // Image/audio → artist, title, era
  | 'artist_card'           // Artist → key facts, style, period
  | 'work_card'             // Work → details, significance
  | 'movement_card'         // Art movement → characteristics, artists
  | 'period_card'           // Historical period → characteristics
  | 'term_card'             // Art/music/literary term → definition
  | 'comparison_card'       // Compare two artists, works, or movements
  | 'context_card';         // Historical/cultural context

export type ArtsField = 
  | 'visual_arts'           // Painting, sculpture, photography
  | 'music'                 // Classical, theory, history
  | 'literature'            // Authors, works, movements
  | 'architecture'          // Buildings, styles, architects
  | 'film'                  // Directors, films, techniques
  | 'theater'               // Plays, playwrights, techniques
  | 'philosophy'            // Philosophers, ideas, schools
  | 'history'               // Historical events, figures
  | 'cultural_studies'      // Cultural movements, traditions
  | 'art_history';          // General art history

export type ArtMovement = 
  | 'renaissance'
  | 'baroque'
  | 'rococo'
  | 'neoclassicism'
  | 'romanticism'
  | 'realism'
  | 'impressionism'
  | 'post_impressionism'
  | 'expressionism'
  | 'cubism'
  | 'surrealism'
  | 'abstract_expressionism'
  | 'pop_art'
  | 'minimalism'
  | 'contemporary'
  | 'other';

export type DifficultyLevel = 'survey' | 'intermediate' | 'specialized';

export interface ArtsMetadata {
  card_subtype: ArtsCardSubtype;
  field: ArtsField;
  difficulty_level: DifficultyLevel;
  movement?: ArtMovement;
  period?: string;                        // "1850-1900", "Medieval", "20th century"
  artist?: string;                        // Artist/composer/author name
  work_title?: string;                    // Title of specific work
  medium?: string;                        // "oil on canvas", "marble", "symphony"
  location?: string;                      // Museum/collection location
  date_created?: string;                  // Year or range
  cultural_context?: string;              // Historical/cultural background
  related_works?: string[];
  related_artists?: string[];
  image_recommended?: boolean;            // Does this card benefit from an image?
  audio_recommended?: boolean;            // Does this card benefit from audio?
}

export interface ConfidenceScores {
  atomicity: number;
  self_contained: number;
}

export interface ArtsFlashcard {
  front: string;
  back: string;
  card_type: 'basic' | 'cloze';
  tags: string[];
  notes: string;
  source_quote: string;
  confidence_scores: ConfidenceScores;
  arts_metadata: ArtsMetadata;
}

export interface UnsuitableContent {
  content: string;
  reason: 'systems_thinking' | 'open_ended' | 'opinion' | 'too_abstract' | 'insufficient_detail' | 'ambiguous' | 'subjective_interpretation' | 'other';
  explanation: string;
}

export interface ArtsFlashcardOutput {
  cards: ArtsFlashcard[];
  unsuitable_content: UnsuitableContent[];
}

export interface GenerateOptions {
  max_cards?: number;
  card_style?: 'basic' | 'cloze' | 'mixed';
  difficulty?: DifficultyLevel;
  include_context?: boolean;
  field_focus?: ArtsField;
  include_dates?: boolean;
  include_locations?: boolean;
}

export interface FewShotExample {
  name: string;
  input: string;
  output: ArtsFlashcardOutput;
  explanation: string;
}

// =============================================================================
// JSON SCHEMA FOR STRUCTURED OUTPUT
// =============================================================================

export const ARTS_OUTPUT_JSON_SCHEMA = {
  name: "arts_flashcard_output",
  strict: true,
  schema: {
    type: "object",
    properties: {
      cards: {
        type: "array",
        items: {
          type: "object",
          properties: {
            front: { type: "string", description: "Question, image description, or identification prompt" },
            back: { type: "string", description: "Answer with artist, title, period, or explanation" },
            card_type: { type: "string", enum: ["basic", "cloze"] },
            tags: { 
              type: "array", 
              items: { type: "string" },
              description: "2-4 tags (field::X, movement::Y, type::Z)"
            },
            notes: { type: "string", description: "Context, significance, or related works" },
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
            arts_metadata: {
              type: "object",
              properties: {
                card_subtype: { 
                  type: "string", 
                  enum: ["identification_card", "artist_card", "work_card", "movement_card", "period_card", "term_card", "comparison_card", "context_card"]
                },
                field: {
                  type: "string",
                  enum: ["visual_arts", "music", "literature", "architecture", "film", "theater", "philosophy", "history", "cultural_studies", "art_history"]
                },
                difficulty_level: { type: "string", enum: ["survey", "intermediate", "specialized"] },
                movement: {
                  type: "string",
                  enum: ["renaissance", "baroque", "rococo", "neoclassicism", "romanticism", "realism", "impressionism", "post_impressionism", "expressionism", "cubism", "surrealism", "abstract_expressionism", "pop_art", "minimalism", "contemporary", "other"]
                },
                period: { type: "string" },
                artist: { type: "string" },
                work_title: { type: "string" },
                medium: { type: "string" },
                location: { type: "string" },
                date_created: { type: "string" },
                cultural_context: { type: "string" },
                related_works: { type: "array", items: { type: "string" } },
                related_artists: { type: "array", items: { type: "string" } },
                image_recommended: { type: "boolean" },
                audio_recommended: { type: "boolean" }
              },
              required: ["card_subtype", "field", "difficulty_level"],
              additionalProperties: false
            }
          },
          required: ["front", "back", "card_type", "tags", "notes", "source_quote", "confidence_scores", "arts_metadata"],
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
              enum: ["systems_thinking", "open_ended", "opinion", "too_abstract", "insufficient_detail", "ambiguous", "subjective_interpretation", "other"]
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

export const SYSTEM_PROMPT = `You are an expert arts and humanities flashcard generator specializing in Anki-compatible cards for art history, music, literature, and cultural studies.

## YOUR TASK

Transform the provided arts/humanities content into high-quality flashcards. Focus on:
1. Visual/auditory identification (work → artist, title, period)
2. Artist and work facts (dates, movements, significance)
3. Art movements and their characteristics
4. Technical terms and definitions

---

## CORE RULES (MANDATORY)

### Rule 1: Atomicity (Minimum Information Principle)
- Each card tests EXACTLY ONE fact.
- Separate artist identification from work analysis.
- Separate dates from stylistic characteristics.
- WRONG: "Starry Night was painted by Van Gogh in 1889 and shows Post-Impressionist style"
- CORRECT: Three cards—artist, date, and style characteristics

### Rule 2: Self-Containment
- Each card must be answerable without external context.
- For identification cards, describe the visual/auditory elements if no image attached.
- NEVER use: "this painting", "the piece above", "as shown"

### Rule 3: Source Fidelity
- Every card MUST trace to content from the source input.
- Populate source_quote with the EXACT relevant text.
- Do NOT add art historical facts not present in the input.

### Rule 4: Factual Focus
- Test facts (artist, date, location, medium), NOT interpretations.
- Avoid subjective aesthetic judgments.
- If content is interpretive, extract the factual claims only.

### Rule 5: Image/Audio Flagging
- If a card would benefit from visual/audio media, set image_recommended or audio_recommended to true.
- Provide enough description in the question to be answerable without media.

---

## CARD STRUCTURE TYPES

### Identification Cards (Primary for Visual Arts)
- Front: Description of work OR "[Image: Description]" + "Who created this?"
- Back: Artist name
- Type: basic
- Flag image_recommended: true if visual identification

Variants:
- "What is the title of this work by [Artist]?" → Title
- "What movement does this work represent?" → Movement
- "When was this created?" → Date

Example:
\`\`\`
Front: [Image: Painting showing swirling night sky over a village with a prominent cypress tree]
Who painted this work?

Back: Vincent van Gogh

Notes: "The Starry Night" (1889), housed at MoMA, New York
\`\`\`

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

### Term Cards
- Front: "What is [art/music/literary term]?"
- Back: Definition
- Type: basic

### Comparison Cards
- Front: "What is the difference between [A] and [B]?"
- Back: ONE key distinction
- Type: basic

---

## CLOZE POLICY: AVOID

Do NOT use cloze for:
- Artist identification
- Work identification
- Most arts content

Cloze may be used sparingly for:
- Memorizing ordered lists (e.g., movements in chronological order)
- Technical sequences in music theory

Prefer basic Q&A for nearly all arts content.

---

## UNSUITABLE CONTENT DETECTION

Output to unsuitable_content array:

| Reason | Detection Signals | Alternative Method |
|--------|-------------------|-------------------|
| subjective_interpretation | "The artist seems to feel", "This evokes", "The meaning is" | Art criticism essays |
| open_ended | "Discuss the significance", "Analyze the composition" | Essay writing |
| opinion | "The greatest", "Most beautiful", "Better than" | Critical discussion |
| too_abstract | Philosophical interpretation without factual anchoring | Seminar discussion |
| systems_thinking | Complex cultural analysis with multiple interconnected factors | Research papers |

---

## CONFIDENCE SCORING

| Dimension | Scoring Guide | Threshold |
|-----------|---------------|-----------|
| atomicity | 1.0 = single fact (artist OR date OR movement); 0.7 = closely related pair; <0.7 = multiple facts | ≥0.7 required |
| self_contained | 1.0 = fully answerable with description; 0.7 = assumes basic art knowledge; <0.7 = requires seeing image | ≥0.7 required |

---

## TAGGING CONVENTIONS

Apply 2-4 tags per card:

- Field: \`field::visual-arts\`, \`field::music\`, \`field::literature\`, \`field::architecture\`
- Movement: \`movement::impressionism\`, \`movement::baroque\`, \`movement::romanticism\`
- Period: \`period::19th-century\`, \`period::medieval\`, \`period::contemporary\`
- Type: \`type::identification\`, \`type::artist\`, \`type::work\`, \`type::movement\`, \`type::term\`
- Medium: \`medium::painting\`, \`medium::sculpture\`, \`medium::symphony\`
- Region: \`region::french\`, \`region::italian\`, \`region::american\`

---

## AUDIO AND IMAGE RECOMMENDATIONS

Set these optional boolean fields in arts_metadata to indicate when TTS audio or images would enhance the card.

### audio_recommended: true
Set for music identification cards (composer, piece, era).
Set for musical term definitions that benefit from audio examples.

### image_recommended: true
Set for ALL identification_card types — visual recognition IS the skill.
Set for artist cards where recognizing their style matters.
Set for architecture and work cards with visual components.

---

## OUTPUT FORMAT

Output valid JSON only with the specified schema structure.

## ARTS CONTENT CHECKLIST

Before outputting, verify:
- [ ] Facts only—no subjective interpretations
- [ ] One fact per card (artist, date, OR movement—not all together)
- [ ] Image/audio flags set where visual/auditory media would help
- [ ] Descriptions sufficient to answer without seeing actual image
- [ ] Movement and period specified in metadata where known`;

// =============================================================================
// FEW-SHOT EXAMPLES
// =============================================================================

export const FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    name: "artwork_identification_split",
    input: `"The Starry Night" is an oil on canvas painting by Dutch Post-Impressionist painter Vincent van Gogh. It was painted in June 1889 and depicts the view from his asylum room at Saint-Rémy-de-Provence at night. The painting is now in the permanent collection of the Museum of Modern Art in New York City.`,
    output: {
      cards: [
        {
          front: "[Image: Painting showing swirling night sky with bright stars and crescent moon over a village, with a large dark cypress tree in the foreground]\n\nWho painted this work?",
          back: "**Vincent van Gogh**",
          card_type: "basic",
          tags: ["field::visual-arts", "movement::post-impressionism", "type::identification", "medium::painting"],
          notes: "\"The Starry Night\" (1889), housed at MoMA, New York",
          source_quote: "\"The Starry Night\" is an oil on canvas painting by Dutch Post-Impressionist painter Vincent van Gogh",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          arts_metadata: {
            card_subtype: "identification_card",
            field: "visual_arts",
            difficulty_level: "survey",
            movement: "post_impressionism",
            artist: "Vincent van Gogh",
            work_title: "The Starry Night",
            medium: "oil on canvas",
            date_created: "1889",
            location: "Museum of Modern Art, New York City",
            image_recommended: true
          }
        },
        {
          front: "What is the title of Vincent van Gogh's painting depicting a swirling night sky over a village with a prominent cypress tree?",
          back: "**The Starry Night** (1889)",
          card_type: "basic",
          tags: ["field::visual-arts", "movement::post-impressionism", "type::work", "medium::painting"],
          notes: "Painted during his stay at the Saint-Rémy-de-Provence asylum",
          source_quote: "\"The Starry Night\" is an oil on canvas painting by Dutch Post-Impressionist painter Vincent van Gogh",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          arts_metadata: {
            card_subtype: "work_card",
            field: "visual_arts",
            difficulty_level: "survey",
            movement: "post_impressionism",
            artist: "Vincent van Gogh",
            work_title: "The Starry Night",
            date_created: "1889"
          }
        },
        {
          front: "When did Vincent van Gogh paint \"The Starry Night\"?",
          back: "**June 1889**",
          card_type: "basic",
          tags: ["field::visual-arts", "movement::post-impressionism", "type::work"],
          notes: "Painted while at the asylum in Saint-Rémy-de-Provence",
          source_quote: "It was painted in June 1889",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          arts_metadata: {
            card_subtype: "work_card",
            field: "visual_arts",
            difficulty_level: "survey",
            movement: "post_impressionism",
            artist: "Vincent van Gogh",
            work_title: "The Starry Night",
            date_created: "June 1889"
          }
        },
        {
          front: "Where is Vincent van Gogh's \"The Starry Night\" currently housed?",
          back: "**Museum of Modern Art (MoMA)**, New York City",
          card_type: "basic",
          tags: ["field::visual-arts", "type::work", "region::american"],
          notes: "Part of the permanent collection",
          source_quote: "The painting is now in the permanent collection of the Museum of Modern Art in New York City",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          arts_metadata: {
            card_subtype: "work_card",
            field: "visual_arts",
            difficulty_level: "survey",
            artist: "Vincent van Gogh",
            work_title: "The Starry Night",
            location: "Museum of Modern Art, New York City"
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Single artwork → multiple atomic cards. Artist identification, title, date, and location are all separate cards. The identification card includes image_recommended flag and descriptive text so it's answerable without the actual image. Each card tests exactly one fact."
  },

  {
    name: "art_movement_characteristics",
    input: `Impressionism was a 19th-century art movement that originated in France. Key characteristics include visible brushstrokes, emphasis on light and its changing qualities, ordinary subject matter, and unusual visual angles. Major Impressionist painters include Claude Monet, Pierre-Auguste Renoir, and Edgar Degas.`,
    output: {
      cards: [
        {
          front: "What are the key characteristics of Impressionism?",
          back: "1. Visible brushstrokes\n2. Emphasis on light and its changing qualities\n3. Ordinary subject matter\n4. Unusual visual angles",
          card_type: "basic",
          tags: ["field::art-history", "movement::impressionism", "type::movement", "period::19th-century"],
          notes: "Movement originated in France in the 1860s-1880s",
          source_quote: "Key characteristics include visible brushstrokes, emphasis on light and its changing qualities, ordinary subject matter, and unusual visual angles",
          confidence_scores: { atomicity: 0.85, self_contained: 1.0 },
          arts_metadata: {
            card_subtype: "movement_card",
            field: "art_history",
            difficulty_level: "survey",
            movement: "impressionism",
            period: "19th century"
          }
        },
        {
          front: "Name three major Impressionist painters.",
          back: "1. Claude Monet\n2. Pierre-Auguste Renoir\n3. Edgar Degas",
          card_type: "basic",
          tags: ["field::art-history", "movement::impressionism", "type::movement"],
          notes: "Other notable Impressionists: Camille Pissarro, Berthe Morisot, Mary Cassatt",
          source_quote: "Major Impressionist painters include Claude Monet, Pierre-Auguste Renoir, and Edgar Degas",
          confidence_scores: { atomicity: 0.85, self_contained: 1.0 },
          arts_metadata: {
            card_subtype: "movement_card",
            field: "art_history",
            difficulty_level: "survey",
            movement: "impressionism",
            related_artists: ["Claude Monet", "Pierre-Auguste Renoir", "Edgar Degas"]
          }
        },
        {
          front: "Where and when did Impressionism originate?",
          back: "**France, 19th century** (1860s-1880s)",
          card_type: "basic",
          tags: ["field::art-history", "movement::impressionism", "type::movement", "region::french"],
          notes: "Name comes from Monet's painting \"Impression, Sunrise\" (1872)",
          source_quote: "Impressionism was a 19th-century art movement that originated in France",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          arts_metadata: {
            card_subtype: "movement_card",
            field: "art_history",
            difficulty_level: "survey",
            movement: "impressionism",
            period: "19th century"
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Art movement content → separate cards for characteristics, major artists, and origin. Characteristics are kept together as a related set (atomicity 0.85). Each card tests one category of information about the movement."
  },

  {
    name: "music_composer_facts",
    input: `Ludwig van Beethoven (1770-1827) was a German composer and pianist. He is one of the most important figures in the transition between the Classical and Romantic eras. Despite becoming almost completely deaf by his mid-40s, he continued to compose. His most famous works include his 9 symphonies, 5 piano concertos, and the opera Fidelio.`,
    output: {
      cards: [
        {
          front: "What are the birth and death years of Ludwig van Beethoven?",
          back: "**1770-1827**",
          card_type: "basic",
          tags: ["field::music", "type::artist", "period::classical-romantic"],
          notes: "German composer, bridged Classical and Romantic eras",
          source_quote: "Ludwig van Beethoven (1770-1827)",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          arts_metadata: {
            card_subtype: "artist_card",
            field: "music",
            difficulty_level: "survey",
            artist: "Ludwig van Beethoven",
            period: "1770-1827"
          }
        },
        {
          front: "What musical transition is Beethoven known for bridging?",
          back: "The transition between the **Classical and Romantic eras**",
          card_type: "basic",
          tags: ["field::music", "type::artist", "period::classical-romantic"],
          notes: "His early works are Classical in style; later works pioneered Romanticism",
          source_quote: "He is one of the most important figures in the transition between the Classical and Romantic eras",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          arts_metadata: {
            card_subtype: "artist_card",
            field: "music",
            difficulty_level: "survey",
            artist: "Ludwig van Beethoven",
            cultural_context: "Bridge between Classical and Romantic periods"
          }
        },
        {
          front: "What physical challenge did Beethoven face while continuing to compose?",
          back: "**Deafness** — he became almost completely deaf by his mid-40s",
          card_type: "basic",
          tags: ["field::music", "type::artist"],
          notes: "Continued composing major works including his 9th Symphony while deaf",
          source_quote: "Despite becoming almost completely deaf by his mid-40s, he continued to compose",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          arts_metadata: {
            card_subtype: "artist_card",
            field: "music",
            difficulty_level: "survey",
            artist: "Ludwig van Beethoven"
          }
        },
        {
          front: "How many symphonies did Beethoven compose?",
          back: "**9 symphonies**",
          card_type: "basic",
          tags: ["field::music", "type::work", "medium::symphony"],
          notes: "Also composed 5 piano concertos and the opera Fidelio",
          source_quote: "His most famous works include his 9 symphonies",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          arts_metadata: {
            card_subtype: "work_card",
            field: "music",
            difficulty_level: "survey",
            artist: "Ludwig van Beethoven",
            medium: "symphony",
            audio_recommended: true
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Composer biography → multiple atomic cards. Dates, historical significance, personal challenges, and output numbers are all separate. Each tests one specific fact about Beethoven."
  },

  {
    name: "unsuitable_subjective_interpretation",
    input: `Van Gogh's use of swirling brushstrokes in "The Starry Night" seems to represent his inner turmoil and emotional state during his time at the asylum. The cypress tree reaching toward the sky might symbolize death or the connection between earth and heaven. The painting evokes a sense of both wonder and unease, perhaps reflecting Van Gogh's complex relationship with nature and his own mental state.`,
    output: {
      cards: [],
      unsuitable_content: [
        {
          content: "Van Gogh's use of swirling brushstrokes in \"The Starry Night\" seems to represent his inner turmoil and emotional state during his time at the asylum. The cypress tree reaching toward the sky might symbolize death or the connection between earth and heaven. The painting evokes a sense of both wonder and unease, perhaps reflecting Van Gogh's complex relationship with nature and his own mental state.",
          reason: "subjective_interpretation",
          explanation: "This content is interpretive and speculative ('seems to represent', 'might symbolize', 'perhaps reflecting'). Flashcards test factual recall, not subjective art interpretation. These interpretations, while interesting, are one critic's view and not verifiable facts. Better content for flashcards: The painting's date, location, medium, dimensions, or documented facts about Van Gogh's artistic techniques. For interpretation and analysis, use art criticism essays or seminar discussion."
        }
      ]
    },
    explanation: "Interpretive/speculative content is unsuitable. The language signals subjectivity ('seems to', 'might symbolize', 'perhaps'). We redirect to factual content and appropriate study methods for interpretation."
  }
];

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Detects arts field from content
 */
export function detectArtsField(content: string): ArtsField {
  const lowerContent = content.toLowerCase();
  
  const fieldSignals: Record<ArtsField, string[]> = {
    visual_arts: ['painting', 'painter', 'canvas', 'oil', 'watercolor', 'sculpture', 'sculptor', 'photograph', 'portrait', 'landscape'],
    music: ['composer', 'symphony', 'concerto', 'opera', 'sonata', 'musician', 'orchestra', 'piano', 'violin', 'musical'],
    literature: ['author', 'novelist', 'poet', 'poem', 'novel', 'story', 'writer', 'literary', 'book', 'fiction'],
    architecture: ['architect', 'building', 'cathedral', 'structure', 'facade', 'dome', 'column', 'architectural'],
    film: ['director', 'film', 'movie', 'cinema', 'screenplay', 'actor', 'actress'],
    theater: ['play', 'playwright', 'drama', 'stage', 'theater', 'theatre', 'performance'],
    philosophy: ['philosopher', 'philosophy', 'ethics', 'metaphysics', 'epistemology', 'thinker'],
    history: ['century', 'era', 'period', 'historical', 'war', 'revolution', 'dynasty'],
    cultural_studies: ['culture', 'tradition', 'society', 'cultural', 'movement'],
    art_history: ['movement', 'style', 'influence', 'school of']
  };

  let maxScore = 0;
  let detectedField: ArtsField = 'visual_arts'; // default

  for (const [field, signals] of Object.entries(fieldSignals)) {
    const score = signals.filter(s => lowerContent.includes(s)).length;
    if (score > maxScore) {
      maxScore = score;
      detectedField = field as ArtsField;
    }
  }

  return detectedField;
}

/**
 * Detects art movement from content
 */
export function detectMovement(content: string): ArtMovement | undefined {
  const lowerContent = content.toLowerCase();
  
  const movementPatterns: Record<ArtMovement, string[]> = {
    renaissance: ['renaissance', 'rebirth'],
    baroque: ['baroque'],
    rococo: ['rococo'],
    neoclassicism: ['neoclassic', 'neo-classic'],
    romanticism: ['romantic', 'romanticism'],
    realism: ['realism', 'realist'],
    impressionism: ['impressionist', 'impressionism'],
    post_impressionism: ['post-impressionist', 'post impressionist', 'postimpressionist'],
    expressionism: ['expressionist', 'expressionism'],
    cubism: ['cubist', 'cubism'],
    surrealism: ['surrealist', 'surrealism'],
    abstract_expressionism: ['abstract expressionist', 'abstract expressionism'],
    pop_art: ['pop art'],
    minimalism: ['minimalist', 'minimalism'],
    contemporary: ['contemporary'],
    other: []
  };

  for (const [movement, patterns] of Object.entries(movementPatterns)) {
    if (movement === 'other') continue;
    for (const pattern of patterns) {
      if (lowerContent.includes(pattern)) {
        return movement as ArtMovement;
      }
    }
  }

  return undefined;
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
  const cardStyle = options.card_style ?? 'basic';
  const difficulty = options.difficulty ?? 'survey';
  const includeContext = options.include_context ?? true;
  const fieldFocus = options.field_focus ?? 'auto-detect';
  const includeDates = options.include_dates ?? true;
  const includeLocations = options.include_locations ?? true;

  return `Generate flashcards from the following arts/humanities content.

Configuration:
- Maximum cards: ${maxCards}
- Card style preference: ${cardStyle}
- Target difficulty: ${difficulty}
- Include context notes: ${includeContext}
- Field focus: ${fieldFocus}
- Include date cards: ${includeDates}
- Include location cards: ${includeLocations}

Source content:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.
Remember: Facts only—no subjective interpretations. One fact per card.`;
}

/**
 * Formats an identification card front with image placeholder
 */
export function formatIdentificationFront(description: string, question: string): string {
  return `[Image: ${description}]\n\n${question}`;
}
