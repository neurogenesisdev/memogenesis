import { describe, it, expect } from 'vitest';
import { sanitizeClaudeJson } from '../../../src/lib/jsonRepair';

describe('sanitizeClaudeJson', () => {
  it('passes clean JSON through unchanged', () => {
    const input = '{"cards":[{"front":"hello","back":"world"}]}';
    expect(sanitizeClaudeJson(input)).toBe(input);
  });

  it('passes pretty-printed JSON through unchanged', () => {
    const input = '{\n  "cards": [\n    {\n      "front": "hello"\n    }\n  ]\n}';
    expect(sanitizeClaudeJson(input)).toBe(input);
  });

  it('strips markdown json fences', () => {
    const json = '{"cards":[]}';
    const input = '```json\n' + json + '\n```';
    expect(sanitizeClaudeJson(input)).toBe(json);
  });

  it('strips markdown fences without language tag', () => {
    const json = '{"cards":[]}';
    const input = '```\n' + json + '\n```';
    expect(sanitizeClaudeJson(input)).toBe(json);
  });

  it('repairs raw newlines inside JSON string values', () => {
    // Simulates Claude emitting a raw newline inside a code block string
    const broken = '{"front":"line1\nline2"}';
    const result = sanitizeClaudeJson(broken);
    expect(JSON.parse(result)).toEqual({ front: 'line1\nline2' });
  });

  it('repairs raw carriage returns inside JSON string values', () => {
    const broken = '{"front":"line1\rline2"}';
    const result = sanitizeClaudeJson(broken);
    expect(JSON.parse(result)).toEqual({ front: 'line1\rline2' });
  });

  it('repairs raw tabs inside JSON string values', () => {
    const broken = '{"front":"col1\tcol2"}';
    const result = sanitizeClaudeJson(broken);
    expect(JSON.parse(result)).toEqual({ front: 'col1\tcol2' });
  });

  it('does NOT double-escape already-escaped newlines', () => {
    const input = '{"front":"line1\\nline2"}';
    const result = sanitizeClaudeJson(input);
    expect(result).toBe(input);
    expect(JSON.parse(result)).toEqual({ front: 'line1\nline2' });
  });

  it('preserves structural newlines between keys', () => {
    const input = '{\n  "a": "1",\n  "b": "2"\n}';
    const result = sanitizeClaudeJson(input);
    expect(result).toBe(input);
  });

  it('handles escaped quotes inside strings without breaking', () => {
    const input = '{"front":"she said \\"hello\\""}';
    const result = sanitizeClaudeJson(input);
    expect(result).toBe(input);
    expect(JSON.parse(result)).toEqual({ front: 'she said "hello"' });
  });

  it('repairs raw newlines in nested code-block HTML strings', () => {
    // The exact pattern that breaks stem-cs: code inside HTML inside JSON string
    const broken = '{"front":"<pre><code>x = 1\ny = 2\nprint(x+y)</code></pre>"}';
    const result = sanitizeClaudeJson(broken);
    const parsed = JSON.parse(result);
    expect(parsed.front).toBe('<pre><code>x = 1\ny = 2\nprint(x+y)</code></pre>');
  });

  it('still throws on truly malformed JSON after repair', () => {
    const broken = '{"front": "hello", "back":}';
    const repaired = sanitizeClaudeJson(broken);
    expect(() => JSON.parse(repaired)).toThrow();
  });

  it('handles fenced JSON with raw newlines inside strings', () => {
    const broken = '```json\n{"front":"a\nb"}\n```';
    const result = sanitizeClaudeJson(broken);
    expect(JSON.parse(result)).toEqual({ front: 'a\nb' });
  });
});
