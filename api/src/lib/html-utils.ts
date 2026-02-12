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
 * Checks whether a string contains fc-* CSS classes (structured flashcard HTML).
 */
export function isFcHtml(text: string): boolean {
  return text.includes('class="fc-');
}
