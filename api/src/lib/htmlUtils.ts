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
 * Checks whether a string contains fc-* CSS classes (structured flashcard HTML).
 */
export function isFcHtml(text: string): boolean {
  return text.includes('class="fc-');
}
