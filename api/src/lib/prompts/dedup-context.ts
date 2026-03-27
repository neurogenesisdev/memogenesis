/**
 * Build a dedup context section for injection into the user message.
 *
 * Takes an array of existing card fronts, normalizes/deduplicates them,
 * and formats them into a skip-list that instructs Claude to avoid
 * generating cards covering the same concepts.
 *
 * Hard cap: 20,000 characters on the combined context string (~5K tokens).
 */

const CHAR_CAP = 20_000;

/**
 * Strip HTML tags from a string.
 */
function stripHtml(text: string): string {
  return text.replace(/<[^>]*>/g, '');
}

/**
 * Normalize a front for deduplication: strip HTML, trim, lowercase.
 */
function normalize(front: string): string {
  return stripHtml(front).trim().toLowerCase();
}

export interface DedupContextResult {
  /** Formatted text to append to the user message. */
  text: string;
  /** Number of unique fronts included in the prompt. */
  frontsInPrompt: number;
}

/**
 * Build dedup context from an array of existing card fronts.
 *
 * Returns null if no fronts are provided (or all are empty/duplicate).
 */
export function buildDedupContext(fronts: string[]): DedupContextResult | null {
  if (fronts.length === 0) return null;

  // Deduplicate by normalized text, keeping first occurrence
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const front of fronts) {
    const norm = normalize(front);
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      unique.push(stripHtml(front).trim());
    }
  }

  if (unique.length === 0) return null;

  // Build the list, truncating to stay within CHAR_CAP
  const header =
    '--- EXISTING CARDS (DO NOT DUPLICATE) ---\n' +
    'The user already has the following cards. DO NOT create cards covering the same concepts, topics, or questions. ' +
    'Skip any card idea that overlaps with these existing cards:\n\n';

  let totalChars = header.length;
  const included: string[] = [];

  for (const front of unique) {
    const line = `- ${front}\n`;
    if (totalChars + line.length > CHAR_CAP) break;
    included.push(line);
    totalChars += line.length;
  }

  if (included.length === 0) return null;

  const text = header + included.join('');

  return {
    text,
    frontsInPrompt: included.length,
  };
}
