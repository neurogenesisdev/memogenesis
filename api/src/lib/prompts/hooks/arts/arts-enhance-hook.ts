/**
 * ARTS Domain Enhancement Hook
 *
 * Domain-specific enhancement prompt fragments for arts & humanities.
 * Assembled by master-enhance-base.ts into a complete prompt.
 *
 * Uses formattingFlagRules for non-italicized artwork titles, inconsistent
 * date formats, misspelled artist names. No formattingAdditionalRules or
 * custom formattingSkipCriteria (uses defaults).
 *
 * Extracted from enhance-arts-v1.2.0.ts (monolithic reference).
 */

import type { EnhancementDomainHook, EnhanceFewShotExample } from '../types';
import { ENHANCE_ARTS_FEW_SHOT_EXAMPLES } from '../../enhancement/enhance-arts-v1.2.0';

export const ARTS_ENHANCE_HOOK: EnhancementDomainHook = {
  domain: 'arts',
  displayName: 'arts and humanities',
  promptVersion: '2.0.0',

  expertiseDescription: `- Visual arts: painting, sculpture, architecture, photography, printmaking
- Art history: movements (Renaissance, Baroque, Impressionism, Modernism, etc.)
- Music: theory, composition, genres, instruments, notable composers and performers
- Literature: periods, genres, literary devices, major works and authors
- Film: directors, movements (French New Wave, Italian Neorealism), techniques
- Museum collections and artwork locations worldwide
- Artistic techniques, media, and materials`,

  triageExampleReason:
    'existing notes contain period/movement context and artist biographical note',

  contextSkipCriteria: `- ARTS-specific skip criteria for add_context:
  - Skip when existing_notes already contains: a period/movement note AND an artist biographical note or medium/technique detail.
  - Skip when existing_notes already contain a museum/collection location.`,

  tagsSkipCriteria: `- Skip criteria for add_tags:
  - Skip when card already has an arts subdomain tag (e.g., \`arts::visual\`) AND a movement/period tag (e.g., \`arts::movement::impressionism\`).
  - Skip when card already has 4+ relevant, well-structured \`arts::\` namespaced tags.`,

  contextPriorityList: `1. **Period/movement context**: Place in art history — e.g., "Post-Impressionism (1886-1905). Rejected Impressionist focus on light in favor of structure."
2. **Artist biographical notes**: Key facts — e.g., "Van Gogh (1853-1890). Dutch. Sold only one painting in his lifetime."
3. **Medium/technique details**: Materials and methods — e.g., "Oil on canvas, 73.7 x 92.1 cm. Impasto technique (thick paint application)."
4. **Museum/collection location**: Where to see it — e.g., "Collection: MoMA, New York. Acquired 1941."
5. **Influence/connections**: Artistic relationships — e.g., "Influenced by: Japanese woodblock prints. Influenced: Fauvism, German Expressionism."`,

  contextGoodExamples: `- "Post-Impressionism. Van Gogh (1853-1890, Dutch). Oil on canvas. Collection: MoMA, New York."
- "Baroque period (1600-1750). Chiaroscuro technique (dramatic light/dark contrast)."
- "Romantic era composer. Symphony No. 9 premiered 1824. Beethoven was deaf by this point."
- "French New Wave (1958-1968). Jump cuts, handheld camera. Influenced by Italian Neorealism."`,

  contextBadExamples: `- "This is a famous painting" (generic, unhelpful)
- Full paragraph explanations exceeding 200 characters
- Context that restates the title without adding recall value`,

  tagNamespace: 'arts::',

  tagCategories: `- **Sub-domain**: \`arts::visual\`, \`arts::music\`, \`arts::literature\`, \`arts::film\`, \`arts::architecture\`
- **Movement**: \`arts::movement::renaissance\`, \`arts::movement::baroque\`, \`arts::movement::impressionism\`, \`arts::movement::modernism\`, \`arts::movement::romanticism\`, \`arts::movement::surrealism\`
- **Period**: \`arts::period::ancient\`, \`arts::period::medieval\`, \`arts::period::19th-century\`, \`arts::period::20th-century\`, \`arts::period::contemporary\`
- **Artist**: \`arts::artist::van-gogh\`, \`arts::artist::beethoven\`, \`arts::artist::shakespeare\`, etc.
- **Medium**: \`arts::medium::oil\`, \`arts::medium::watercolor\`, \`arts::medium::sculpture\`, \`arts::medium::photography\`, \`arts::medium::fresco\``,

  tagGoodExamples: `- ["arts::visual", "arts::movement::post-impressionism", "arts::artist::van-gogh", "arts::medium::oil"] for a Starry Night card
- ["arts::music", "arts::period::romantic", "arts::artist::beethoven"] for a Symphony No. 9 card
- ["arts::literature", "arts::period::16th-century", "arts::artist::shakespeare"] for a Hamlet card`,

  tagBadExamples: `- ["art", "painting", "famous"] (not namespaced)
- Tags without the \`arts::\` prefix
- More than 4 tags
- Tags with spaces or uppercase`,

  formattingCssClasses: `- \`fc-front\`, \`fc-back\` — outermost wrappers
- \`fc-section\` — content block (combine with: fc-meaning, fc-notes, fc-meta)
- \`fc-heading\`, \`fc-content\` — section label and body
- \`fc-tag\` — metadata chips`,

  formattingFlagRules: `- **Non-italicized artwork titles**: Flag titles that should be italicized — e.g., note "Title format: 'Starry Night' should be italicized: *Starry Night*" in context_notes.
- **Inconsistent date formats**: Flag mixing formats — e.g., note "Date format: mixing '1889' and 'c. 1890' — clarify if approximate" in context_notes.
- **Misspelled artist names**: Flag misspellings — e.g., note "Spelling: 'Michaelangelo' should be 'Michelangelo'" in context_notes.`,

  imageQueryGuidance: `- Generate a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture
- Must be English regardless of card language
- NEVER use single technical terms as queries (e.g., "impressionism", "sonata")
- For artworks: describe the visual appearance or subject matter
- For architecture: describe the building or space
- For music: describe the performance or instrument scene`,

  imageQueryNullConditions:
    '- Return null for philosophical concepts or literary analysis',

  imageQueryExamples: `- Good: "oil painting on canvas easel", "orchestra performing concert hall"
- Bad: "impressionism" (single term), "art concept" (too generic)`,

  fewShotExamples:
    ENHANCE_ARTS_FEW_SHOT_EXAMPLES as unknown as EnhanceFewShotExample[],

  userMessageDomainLabel: 'arts and humanities',
};
