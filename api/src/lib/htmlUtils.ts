/**
 * HTML utility functions for flashcard content processing.
 *
 * Used by route handlers (TTS text extraction) and validators (fc-* detection).
 */

/**
 * Strips HTML tags from a string, producing plain text suitable for TTS.
 *
 * Key behaviors:
 * - Removes `<rt>` content first: `<ruby>食<rt>た</rt></ruby>べる` → `食べる`
 *   (TTS engines read kanji natively; feeding them hiragana readings would double-read)
 * - Inserts spaces when stripping closing block/span tags to prevent text concatenation
 *   (e.g., `<span>jlpt::n5</span><span>pos::verb</span>` → `jlpt::n5 pos::verb`)
 * - Collapses multiple whitespace characters to a single space and trims
 */
export function stripHtmlTags(html: string): string {
  return html
    .replace(/<rt>[^<]*<\/rt>/g, '') // Remove ruby annotations first
    .replace(/<\/(?:div|span|p|li|h[1-6])>/gi, ' ') // Replace closing block/span tags with space
    .replace(/<[^>]*>/g, '') // Strip remaining tags
    .replace(/\s+/g, ' ') // Collapse multiple spaces
    .trim();
}

/**
 * Returns true if text contains non-Latin characters (CJK, Devanagari, Arabic, etc.)
 * or `<ruby>` tags (which indicate target-language content even if base chars are Latin-range).
 */
function hasTargetLanguageContent(text: string): boolean {
  // eslint-disable-next-line no-control-regex
  return /<ruby[\s>]/i.test(text) || /[^\u0000-\u007F]/.test(stripHtmlTags(text));
}

/**
 * Strips Anki cloze markers: `{{c1::X}}` → `X`, `{{c1::X::hint}}` → `X`.
 */
function stripClozeMarkers(text: string): string {
  return text.replace(/\{\{c\d+::(.*?)(?:::.*?)?\}\}/g, '$1');
}

/**
 * Redacts cloze answers for TTS: `{{c1::X}}` → `blank`, `{{c1::X::hint}}` → `blank`.
 *
 * Unlike `stripClozeMarkers()` which reveals the answer, this replaces cloze
 * deletions with "blank" so TTS reads "The blank is the powerhouse" instead of
 * revealing "The mitochondria is the powerhouse".
 */
export function redactClozeForTts(text: string): string {
  return text.replace(/\{\{c\d+::.*?(?:::.*?)?\}\}/g, 'blank');
}

/**
 * Extracts TTS-relevant text from LANG domain cards using a whitelist approach.
 *
 * Priority 1: fc-jp / fc-target spans (explicit target-language markers).
 * Priority 1b: fc-content divs containing non-Latin / ruby text (answer words on
 *   production card backs). Skips fc-content divs that already contain fc-jp/fc-target
 *   spans (already captured by Priority 1).
 * Priority 2: fc-word / fc-cloze containers — only when they contain non-Latin / ruby
 *   text (skips English production fronts like "to eat").
 *
 * Cloze markers (`{{c1::X}}`) are stripped so TTS reads content naturally.
 *
 * Returns null if no whitelist elements are found (caller falls back to blacklist).
 */
function extractLangTtsContent(html: string): string | null {
  // Priority 1: Language-specific spans (fc-jp, fc-target)
  const langMatches: string[] = [];
  const langRegex = /<(?:div|span)\s+class="fc-(?:jp|target)"[^>]*>([\s\S]*?)<\/(?:div|span)>/gi;
  let match;
  while ((match = langRegex.exec(html)) !== null) {
    langMatches.push(match[1] ?? '');
  }

  // Priority 1b: fc-content divs with target-language text (answer words)
  const contentMatches: string[] = [];
  const contentRegex = /<div\s+class="fc-content"[^>]*>([\s\S]*?)<\/div>/gi;
  let contentMatch;
  while ((contentMatch = contentRegex.exec(html)) !== null) {
    const inner = contentMatch[1] ?? '';
    // Skip if this fc-content already contains fc-jp/fc-target (captured by P1)
    if (/class="fc-(?:jp|target)"/.test(inner)) continue;
    // Skip if this fc-content is inside a notes/mnemonic/source/meta section
    const before = html.substring(0, contentMatch.index);
    const sectionHits = [...before.matchAll(/fc-section fc-(\w+)/g)];
    const parentSection = sectionHits.length > 0 ? sectionHits[sectionHits.length - 1]![1] : '';
    if (/^(notes|mnemonic|source|meta)$/.test(parentSection!)) continue;
    // Only include if content has target-language text
    if (hasTargetLanguageContent(inner)) {
      contentMatches.push(inner);
    }
  }

  // Combine P1 + P1b — if any results, return before checking P2
  const combined = [...langMatches, ...contentMatches];
  if (combined.length > 0) {
    const text = stripClozeMarkers(stripHtmlTags(combined.join(' ')).trim());
    return text || null;
  }

  // Priority 2: Generic containers (fc-word, fc-cloze) — only non-Latin content
  const containerMatches: string[] = [];
  let containerFound = false;
  const containerRegex = /<div\s+class="fc-(?:word|cloze)"[^>]*>([\s\S]*?)<\/div>/gi;
  let containerMatch;
  while ((containerMatch = containerRegex.exec(html)) !== null) {
    containerFound = true;
    const inner = containerMatch[1] ?? '';
    if (hasTargetLanguageContent(inner)) {
      containerMatches.push(inner);
    }
  }
  if (containerMatches.length > 0) {
    const text = stripClozeMarkers(stripHtmlTags(containerMatches.join(' ')).trim());
    return text || null;
  }
  // Containers exist but all-Latin (e.g., English production front) → no TTS
  if (containerFound) {
    return '';
  }

  return null;
}

/**
 * Extracts semantic content from fc-* HTML for TTS and image search.
 *
 * For LANG domain cards, uses a whitelist approach to extract only target-language
 * content (fc-jp, fc-target, fc-word, fc-cloze). Falls back to blacklist if no
 * whitelist elements are found.
 *
 * For all other domains (or as fallback), strips metadata sections, headings,
 * and English translations before extracting text.
 *
 * Falls back to `stripHtmlTags()` for non-fc HTML (backwards compatible).
 */
export function extractTtsContent(html: string, domain?: string): string {
  if (!html.includes('class="fc-')) {
    return stripHtmlTags(html);
  }

  // LANG domain: whitelist approach (extract only target-language content)
  if (domain === 'lang') {
    const langResult = extractLangTtsContent(html);
    if (langResult !== null) {
      return langResult;
    }
    // Fall through to blacklist if no whitelist elements found
  }

  // Blacklist approach: strip metadata, headings, translations, then extract text
  const withoutMetadata = html
    // 1. Strip fc-section blocks with notes/mnemonic/source (contain 2 nested child divs)
    .replace(/<div\s+class="fc-section fc-(?:notes|mnemonic|source)"[^>]*>(?:[\s\S]*?<\/div>){2}\s*<\/div>/gi, '')
    // 2. Strip fc-section fc-meta blocks (contain span children only)
    .replace(/<div\s+class="fc-section fc-meta"[^>]*>[\s\S]*?<\/div>/gi, '')
    // 3. Strip fc-heading labels ("Meaning", "Example", "Answer", etc.)
    .replace(/<div\s+class="fc-heading"[^>]*>[\s\S]*?<\/div>/gi, '')
    // 4. Strip fc-en English translation spans
    .replace(/<span\s+class="fc-en"[^>]*>[\s\S]*?<\/span>/gi, '')
    // 5. Strip standalone fc-reading/tags/notes/mnemonic/source divs (backward compat)
    .replace(/<div\s+class="fc-(?:tags|reading|notes|mnemonic|source)"[^>]*>[\s\S]*?<\/div>/gi, '');

  return stripHtmlTags(withoutMetadata);
}

/**
 * Extracts the full inner HTML of an fc-section div by class, using div-depth
 * counting to handle arbitrarily nested divs (e.g. fc-vocab inside fc-content).
 *
 * Returns null if the section is not found.
 */
function extractSectionHtml(html: string, sectionClass: string): string | null {
  const openPattern = new RegExp(
    `<div\\s+class="fc-section\\s+fc-${sectionClass}"[^>]*>`,
    'i',
  );
  const openMatch = openPattern.exec(html);
  if (!openMatch) return null;

  const startInner = openMatch.index + openMatch[0].length;
  let depth = 1;
  let i = startInner;

  while (i < html.length && depth > 0) {
    if (html[i] === '<') {
      // Check for </div>
      if (html.substring(i, i + 6).toLowerCase() === '</div>') {
        depth--;
        if (depth === 0) break;
        i += 6;
        continue;
      }
      // Check for <div (opening)
      if (html.substring(i, i + 4).toLowerCase() === '<div') {
        depth++;
      }
    }
    i++;
  }

  if (depth !== 0) return null;
  return html.substring(startInner, i);
}

/**
 * Extracts TTS text from the back field of a card, split into answer and example sections.
 *
 * For LANG domain:
 * - answer: fc-meaning section content, only if it contains target-language text
 * - example: fc-example section(s), fc-jp/fc-target spans only
 *
 * For non-LANG domain (with structured sections):
 * - answer: fc-meaning section content (blacklist stripped)
 * - example: fc-example section content (blacklist stripped)
 *
 * For unstructured HTML (no fc-section wrappers):
 * - answer: full back via extractTtsContent(), example: ''
 *
 * Exclusions: fc-notes, fc-mnemonic, fc-source, fc-meta, fc-heading, fc-en (LANG only)
 * All values: strip <rt> content, cloze markers, HTML tags, collapse whitespace. Cap at 500 chars.
 */
export function extractBackTtsSections(
  html: string,
  domain?: string,
): { answer: string; example: string } {
  // No fc-* content → treat as unstructured
  if (!html.includes('class="fc-')) {
    return { answer: stripHtmlTags(html).slice(0, 500), example: '' };
  }

  const meaningHtml = extractSectionHtml(html, 'meaning');

  // Collect all fc-example sections (there can be multiple)
  let exampleHtml = '';
  const examplePattern = /class="fc-section\s+fc-example"/gi;
  let exMatch;
  while ((exMatch = examplePattern.exec(html)) !== null) {
    // Back up to capture the <div that precedes the class attribute
    const searchStart = html.lastIndexOf('<div', exMatch.index);
    if (searchStart === -1) continue;
    const singleExample = extractSectionHtml(
      html.substring(searchStart),
      'example',
    );
    if (singleExample) {
      exampleHtml += (exampleHtml ? ' ' : '') + singleExample;
    }
  }

  if (domain === 'lang') {
    return _extractLangBackSections(meaningHtml, exampleHtml);
  }

  return _extractGenericBackSections(meaningHtml, exampleHtml, html);
}

function _extractLangBackSections(
  meaningHtml: string | null,
  exampleHtml: string,
): { answer: string; example: string } {
  // Answer: from fc-meaning, only include if target-language content
  let answer = '';
  if (meaningHtml) {
    // Remove fc-heading, fc-en spans
    const cleaned = meaningHtml
      .replace(/<div\s+class="fc-heading"[^>]*>[\s\S]*?<\/div>/gi, '')
      .replace(/<span\s+class="fc-en"[^>]*>[\s\S]*?<\/span>/gi, '');
    if (hasTargetLanguageContent(cleaned)) {
      answer = stripClozeMarkers(stripHtmlTags(cleaned)).slice(0, 500);
    }
  }

  // Example: from fc-example, extract only fc-jp/fc-target spans
  let example = '';
  if (exampleHtml) {
    const langMatches: string[] = [];
    const langRegex = /<(?:div|span)\s+class="fc-(?:jp|target)"[^>]*>([\s\S]*?)<\/(?:div|span)>/gi;
    let m;
    while ((m = langRegex.exec(exampleHtml)) !== null) {
      langMatches.push(m[1] ?? '');
    }
    if (langMatches.length > 0) {
      example = stripClozeMarkers(stripHtmlTags(langMatches.join(' '))).slice(0, 500);
    }
  }

  return { answer, example };
}

function _extractGenericBackSections(
  meaningHtml: string | null,
  exampleHtml: string,
  fullHtml: string,
): { answer: string; example: string } {
  // No fc-section wrappers at all → fall back to extractTtsContent
  if (!meaningHtml && !exampleHtml) {
    return { answer: extractTtsContent(fullHtml), example: '' };
  }

  let answer = '';
  if (meaningHtml) {
    // Blacklist strip: headings, meta, notes, mnemonic, source, en
    const cleaned = meaningHtml
      .replace(/<div\s+class="fc-heading"[^>]*>[\s\S]*?<\/div>/gi, '')
      .replace(/<div\s+class="fc-section fc-(?:notes|mnemonic|source)"[^>]*>(?:[\s\S]*?<\/div>){2}\s*<\/div>/gi, '')
      .replace(/<div\s+class="fc-section fc-meta"[^>]*>[\s\S]*?<\/div>/gi, '')
      .replace(/<span\s+class="fc-en"[^>]*>[\s\S]*?<\/span>/gi, '');
    answer = stripClozeMarkers(stripHtmlTags(cleaned)).slice(0, 500);
  }

  let example = '';
  if (exampleHtml) {
    const cleaned = exampleHtml
      .replace(/<div\s+class="fc-heading"[^>]*>[\s\S]*?<\/div>/gi, '')
      .replace(/<div\s+class="fc-section fc-(?:notes|mnemonic|source)"[^>]*>(?:[\s\S]*?<\/div>){2}\s*<\/div>/gi, '')
      .replace(/<div\s+class="fc-section fc-meta"[^>]*>[\s\S]*?<\/div>/gi, '')
      .replace(/<span\s+class="fc-en"[^>]*>[\s\S]*?<\/span>/gi, '');
    example = stripClozeMarkers(stripHtmlTags(cleaned)).slice(0, 500);
  }

  return { answer, example };
}

/**
 * Checks whether a string contains fc-* CSS classes (structured flashcard HTML).
 */
export function isFcHtml(text: string): boolean {
  return text.includes('class="fc-');
}
