import { describe, it, expect } from 'vitest';
import { buildDedupContext } from '../../../src/lib/prompts/dedup-context';

describe('buildDedupContext', () => {
  it('returns null for empty array', () => {
    expect(buildDedupContext([])).toBeNull();
  });

  it('formats fronts into a skip-list prompt section', () => {
    const result = buildDedupContext(['What is mitosis?', 'Define osmosis']);
    expect(result).not.toBeNull();
    expect(result!.text).toContain('What is mitosis?');
    expect(result!.text).toContain('Define osmosis');
    expect(result!.frontsInPrompt).toBe(2);
  });

  it('includes clear instructions to avoid duplicates', () => {
    const result = buildDedupContext(['What is mitosis?']);
    expect(result).not.toBeNull();
    // Should have imperative language telling Claude to avoid these
    expect(result!.text).toMatch(/DO NOT|SKIP|avoid|already ha/i);
  });

  it('deduplicates normalized fronts (case-insensitive, trimmed)', () => {
    const result = buildDedupContext([
      'What is mitosis?',
      '  what is mitosis?  ',
      'WHAT IS MITOSIS?',
      'Define osmosis',
    ]);
    expect(result).not.toBeNull();
    expect(result!.frontsInPrompt).toBe(2);
  });

  it('enforces 20,000 character cap on combined context', () => {
    // Create fronts that would exceed 20K chars
    const longFronts = Array.from({ length: 100 }, (_, i) =>
      `This is a fairly long card front number ${i} with enough text to accumulate ${'x'.repeat(200)}`
    );
    const result = buildDedupContext(longFronts);
    expect(result).not.toBeNull();
    expect(result!.text.length).toBeLessThanOrEqual(20_500); // some overhead for header text
    expect(result!.frontsInPrompt).toBeLessThan(100);
  });

  it('strips HTML tags from fronts before including', () => {
    const result = buildDedupContext([
      '<b>What is</b> mitosis?',
      '<div class="fc-word">osmosis</div>',
    ]);
    expect(result).not.toBeNull();
    expect(result!.text).not.toContain('<b>');
    expect(result!.text).not.toContain('<div');
    expect(result!.text).toContain('What is');
    expect(result!.text).toContain('mitosis?');
    expect(result!.text).toContain('osmosis');
  });

  it('returns correct frontsInPrompt count after truncation', () => {
    // Small fronts that all fit
    const result = buildDedupContext(['A', 'B', 'C']);
    expect(result).not.toBeNull();
    expect(result!.frontsInPrompt).toBe(3);
  });
});
