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
 * Extracts semantic content from fc-* HTML for TTS and image search.
 *
 * For fc-* cards, strips metadata sections (fc-tags, fc-reading, fc-notes,
 * fc-mnemonic, fc-source) before extracting text. This prevents metadata
 * like "jlpt::n5 pos::verb" from being sent to TTS or image search.
 *
 * Falls back to `stripHtmlTags()` for non-fc HTML (backwards compatible).
 */
export function extractTtsContent(html: string): string {
  if (!html.includes('class="fc-')) {
    return stripHtmlTags(html);
  }

  // Remove metadata div sections (with their content) before stripping tags
  const withoutMetadata = html
    .replace(/<div\s+class="fc-(?:tags|reading|notes|mnemonic|source)"[^>]*>[\s\S]*?<\/div>/gi, '');

  return stripHtmlTags(withoutMetadata);
}

/**
 * Checks whether a string contains fc-* CSS classes (structured flashcard HTML).
 */
export function isFcHtml(text: string): boolean {
  return text.includes('class="fc-');
}
