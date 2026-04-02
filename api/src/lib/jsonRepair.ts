/**
 * Sanitize Claude's JSON output before parsing.
 *
 * 1. Trim whitespace
 * 2. Strip outer markdown code fences
 * 3. Repair raw control characters (newline, carriage return, tab) inside
 *    JSON string values using a character-level state machine.
 *
 * Valid JSON passes through unchanged. Already-escaped sequences are preserved.
 */
export function sanitizeClaudeJson(raw: string): string {
  let text = raw.trim();

  // Strip outer markdown fences: ```json ... ``` or ``` ... ```
  const fenceMatch = text.match(/^\s*```(?:json)?\s*\n([\s\S]*?)\n\s*```\s*$/);
  if (fenceMatch) {
    text = fenceMatch[1]!;
  }

  // State-machine pass: repair raw control chars inside JSON string values
  let result = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;

    if (escaped) {
      // Previous char was backslash inside a string — emit as-is, clear flag
      result += ch;
      escaped = false;
      continue;
    }

    if (inString) {
      if (ch === '\\') {
        result += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        result += ch;
        inString = false;
        continue;
      }
      // Repair raw control characters
      if (ch === '\n') { result += '\\n'; continue; }
      if (ch === '\r') { result += '\\r'; continue; }
      if (ch === '\t') { result += '\\t'; continue; }
      result += ch;
    } else {
      if (ch === '"') {
        result += ch;
        inString = true;
        continue;
      }
      result += ch;
    }
  }

  return result;
}
