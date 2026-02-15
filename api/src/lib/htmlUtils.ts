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
 * Extracts TTS-relevant text from LANG domain cards using a whitelist approach.
 *
 * Returns only target-language content (fc-jp, fc-target, fc-word, fc-cloze),
 * excluding English translations, headings, metadata, and notes.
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
  if (langMatches.length > 0) {
    return stripHtmlTags(langMatches.join(' ')).trim() || null;
  }

  // Priority 2: Generic containers (fc-word, fc-cloze)
  const containerMatches: string[] = [];
  const containerRegex = /<div\s+class="fc-(?:word|cloze)"[^>]*>([\s\S]*?)<\/div>/gi;
  let containerMatch;
  while ((containerMatch = containerRegex.exec(html)) !== null) {
    containerMatches.push(containerMatch[1] ?? '');
  }
  if (containerMatches.length > 0) {
    return stripHtmlTags(containerMatches.join(' ')).trim() || null;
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
