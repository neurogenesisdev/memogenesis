import { describe, it, expect } from 'vitest';
import {
  validateEnhancedCard,
  mergeEnhancements,
  processEnhancementOutput,
} from '../../../src/services/enhancementProcessor';
import type {
  EnhancedCardOutput,
  InputCard,
  EnhanceClaudeOutput,
} from '../../../src/lib/validation/enhance';

// --- Test helpers ---

function makeValidEnhancedCardOutput(overrides: Partial<EnhancedCardOutput> = {}): EnhancedCardOutput {
  return {
    id: 'card-1',
    front: 'What is the capital of France?',
    back: 'Paris',
    suggested_tags: ['geography', 'capital-city'],
    context_notes: 'Known as the City of Light.',
    skipped_enhancements: [],
    image_search_query: 'Paris France Eiffel Tower',
    ...overrides,
  };
}

function makeInputCard(overrides: Partial<InputCard> = {}): InputCard {
  return {
    id: 'card-1',
    front: 'What is the capital of France?',
    back: 'Paris',
    card_type: 'basic',
    existing_tags: [],
    existing_notes: '',
    ...overrides,
  };
}

// --- validateEnhancedCard tests ---

describe('validateEnhancedCard', () => {
  it('passes for valid card with proper tags and short context', () => {
    const card = makeValidEnhancedCardOutput();
    const result = validateEnhancedCard(card);

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('passes for empty suggested_tags and empty context_notes', () => {
    const card = makeValidEnhancedCardOutput({
      suggested_tags: [],
      context_notes: '',
    });
    const result = validateEnhancedCard(card);

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('fails when context_notes exceeds 200 characters', () => {
    const card = makeValidEnhancedCardOutput({
      context_notes: 'A'.repeat(201),
    });
    const result = validateEnhancedCard(card);

    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain('exceeds 200 character limit');
    expect(result.errors[0]).toContain('got 201');
  });

  it('passes when context_notes is exactly 200 characters', () => {
    const card = makeValidEnhancedCardOutput({
      context_notes: 'A'.repeat(200),
    });
    const result = validateEnhancedCard(card);

    expect(result.valid).toBe(true);
  });

  it('fails when tag contains uppercase characters', () => {
    const card = makeValidEnhancedCardOutput({
      suggested_tags: ['Geography', 'capital-city'],
    });
    const result = validateEnhancedCard(card);

    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(expect.stringContaining('uppercase characters'));
  });

  it('fails when tag contains spaces', () => {
    const card = makeValidEnhancedCardOutput({
      suggested_tags: ['capital city'],
    });
    const result = validateEnhancedCard(card);

    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(expect.stringContaining('contains spaces'));
  });

  it('fails when tag has invalid format', () => {
    const card = makeValidEnhancedCardOutput({
      suggested_tags: ['::invalid', 'also::'],
    });
    const result = validateEnhancedCard(card);

    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(1);
    expect(result.errors).toContainEqual(expect.stringContaining('invalid format'));
  });

  it('passes for valid hierarchical tags', () => {
    const card = makeValidEnhancedCardOutput({
      suggested_tags: ['science::physics', 'jlpt::n5', 'language::japanese::vocab'],
    });
    const result = validateEnhancedCard(card);

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('passes for hyphenated multi-word tags', () => {
    const card = makeValidEnhancedCardOutput({
      suggested_tags: ['capital-city', 'organic-chemistry', 'world-war-2'],
    });
    const result = validateEnhancedCard(card);

    expect(result.valid).toBe(true);
  });

  it('fails for empty tag', () => {
    const card = makeValidEnhancedCardOutput({
      suggested_tags: ['valid', ''],
    });
    const result = validateEnhancedCard(card);

    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual('Empty tag detected');
  });

  it('collects multiple errors', () => {
    const card = makeValidEnhancedCardOutput({
      context_notes: 'A'.repeat(250),
      suggested_tags: ['Invalid Tag', 'another bad'],
    });
    const result = validateEnhancedCard(card);

    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(3);
  });
});

// --- mergeEnhancements tests ---

describe('mergeEnhancements', () => {
  it('merges suggested_tags with existing_tags and deduplicates', () => {
    const claudeOutput = makeValidEnhancedCardOutput({
      suggested_tags: ['geography', 'capital-city', 'europe'],
    });
    const originalCard = makeInputCard({
      existing_tags: ['geography', 'test-tag'],
    });

    const result = mergeEnhancements(claudeOutput, originalCard);

    expect(result.tags).toEqual(['geography', 'test-tag', 'capital-city', 'europe']);
  });

  it('appends context_notes to existing_notes with separator', () => {
    const claudeOutput = makeValidEnhancedCardOutput({
      context_notes: 'New context here.',
    });
    const originalCard = makeInputCard({
      existing_notes: 'Existing notes here.',
    });

    const result = mergeEnhancements(claudeOutput, originalCard);

    expect(result.notes).toBe('Existing notes here.\n\n---\nNew context here.');
  });

  it('sets context_notes directly when existing_notes is empty', () => {
    const claudeOutput = makeValidEnhancedCardOutput({
      context_notes: 'New context here.',
    });
    const originalCard = makeInputCard({
      existing_notes: '',
    });

    const result = mergeEnhancements(claudeOutput, originalCard);

    expect(result.notes).toBe('New context here.');
  });

  it('keeps existing_notes when context_notes is empty', () => {
    const claudeOutput = makeValidEnhancedCardOutput({
      context_notes: '',
    });
    const originalCard = makeInputCard({
      existing_notes: 'Existing notes.',
    });

    const result = mergeEnhancements(claudeOutput, originalCard);

    expect(result.notes).toBe('Existing notes.');
  });

  it('sets all media URLs to null (Phase 4 placeholder)', () => {
    const claudeOutput = makeValidEnhancedCardOutput();
    const originalCard = makeInputCard();

    const result = mergeEnhancements(claudeOutput, originalCard);

    expect(result.tts_front_url).toBeNull();
    expect(result.tts_back_url).toBeNull();
    expect(result.tts_answer_url).toBeNull();
    expect(result.tts_example_url).toBeNull();
    expect(result.image_url).toBeNull();
    expect(result.image_attribution).toBeNull();
  });

  it('preserves front and back from Claude output', () => {
    const claudeOutput = makeValidEnhancedCardOutput({
      front: '<b>Reformatted Question</b>',
      back: 'Paris (formatted)',
    });
    const originalCard = makeInputCard();

    const result = mergeEnhancements(claudeOutput, originalCard);

    expect(result.front).toBe('<b>Reformatted Question</b>');
    expect(result.back).toBe('Paris (formatted)');
  });

  it('passes through image_search_query string from Claude output', () => {
    const claudeOutput = makeValidEnhancedCardOutput({
      image_search_query: 'Paris France Eiffel Tower cityscape',
    });
    const originalCard = makeInputCard();

    const result = mergeEnhancements(claudeOutput, originalCard);

    expect(result.image_search_query).toBe('Paris France Eiffel Tower cityscape');
  });

  it('passes through null image_search_query from Claude output', () => {
    const claudeOutput = makeValidEnhancedCardOutput({
      image_search_query: null,
    });
    const originalCard = makeInputCard();

    const result = mergeEnhancements(claudeOutput, originalCard);

    expect(result.image_search_query).toBeNull();
  });

  it('merges enhancements for HTML cards correctly', () => {
    const claudeOutput = makeValidEnhancedCardOutput({
      id: 'lang-html-1',
      front: '<div class="fc-front"><div class="fc-word"><ruby>食<rt>た</rt></ruby>べる</div></div>',
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">to eat</div></div></div>',
      suggested_tags: ['lang::jlpt-n5', 'lang::pos::verb'],
      context_notes: '食べる[0] (heiban)',
    });
    const originalCard = makeInputCard({
      id: 'lang-html-1',
      front: '食べる',
      back: 'to eat',
      existing_tags: ['japanese'],
      existing_notes: '',
    });

    const result = mergeEnhancements(claudeOutput, originalCard);

    expect(result.front).toBe('<div class="fc-front"><div class="fc-word"><ruby>食<rt>た</rt></ruby>べる</div></div>');
    expect(result.back).toBe('<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">to eat</div></div></div>');
    expect(result.tags).toEqual(['japanese', 'lang::jlpt-n5', 'lang::pos::verb']);
    expect(result.notes).toBe('食べる[0] (heiban)');
  });

  it('passes through HTML-wrapped front/back from Claude output', () => {
    const claudeOutput = makeValidEnhancedCardOutput({
      id: 'gen-html-1',
      front: '<div class="fc-front"><div class="fc-question">What is the powerhouse of the cell?</div></div>',
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Mitochondria</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Produces ATP via oxidative phosphorylation</div></div></div>',
      suggested_tags: ['general::biology'],
      context_notes: 'Often called the powerhouse of the cell.',
    });
    const originalCard = makeInputCard({
      id: 'gen-html-1',
      front: 'What is the powerhouse of the cell?',
      back: 'Mitochondria',
      existing_tags: [],
      existing_notes: '',
    });

    const result = mergeEnhancements(claudeOutput, originalCard);

    expect(result.front).toBe('<div class="fc-front"><div class="fc-question">What is the powerhouse of the cell?</div></div>');
    expect(result.back).toBe('<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Mitochondria</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Produces ATP via oxidative phosphorylation</div></div></div>');
    expect(result.tags).toEqual(['general::biology']);
    expect(result.notes).toBe('Often called the powerhouse of the cell.');
  });

  it('preserves existing fc-* HTML when Claude returns it unchanged', () => {
    const htmlFront = '<div class="fc-front"><div class="fc-question">Define entropy</div></div>';
    const htmlBack = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">A measure of disorder</div></div><div class="fc-section fc-formula"><div class="fc-content">\\(S = k_B \\ln \\Omega\\)</div></div></div>';
    const claudeOutput = makeValidEnhancedCardOutput({
      id: 'keep-html-1',
      front: htmlFront,
      back: htmlBack,
      suggested_tags: ['stem-m::thermodynamics'],
      context_notes: 'Second law of thermodynamics.',
    });
    const originalCard = makeInputCard({
      id: 'keep-html-1',
      front: htmlFront,
      back: htmlBack,
      existing_tags: ['physics'],
      existing_notes: '',
    });

    const result = mergeEnhancements(claudeOutput, originalCard);

    expect(result.front).toBe(htmlFront);
    expect(result.back).toBe(htmlBack);
    expect(result.tags).toEqual(['physics', 'stem-m::thermodynamics']);
  });

  it('does not nest HTML when merging notes with HTML back field', () => {
    const claudeOutput = makeValidEnhancedCardOutput({
      id: 'notes-html-1',
      front: '<div class="fc-front"><div class="fc-question">Capital of Japan?</div></div>',
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">Tokyo</div></div></div>',
      context_notes: 'Largest metropolitan area in the world.',
    });
    const originalCard = makeInputCard({
      id: 'notes-html-1',
      front: 'Capital of Japan?',
      back: 'Tokyo',
      existing_notes: 'User personal note here.',
    });

    const result = mergeEnhancements(claudeOutput, originalCard);

    // notes should be plain text concatenation, not nested in HTML
    expect(result.notes).toBe('User personal note here.\n\n---\nLargest metropolitan area in the world.');
    // back should be the HTML from Claude, separate from notes
    expect(result.back).toBe('<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">Tokyo</div></div></div>');
    // Verify notes do NOT contain HTML
    expect(result.notes).not.toContain('<div');
    expect(result.notes).not.toContain('fc-');
  });

  it('preserves skipped_enhancements from Claude output', () => {
    const claudeOutput = makeValidEnhancedCardOutput({
      skipped_enhancements: [
        { type: 'fix_formatting', reason: 'formatting already clean' },
      ],
    });
    const originalCard = makeInputCard();

    const result = mergeEnhancements(claudeOutput, originalCard);

    expect(result.skipped_enhancements).toEqual([
      { type: 'fix_formatting', reason: 'formatting already clean' },
    ]);
  });
});

// --- processEnhancementOutput tests ---

describe('processEnhancementOutput', () => {
  it('processes valid cards and returns them in enhanced array', () => {
    const claudeOutput: EnhanceClaudeOutput = {
      enhanced_cards: [makeValidEnhancedCardOutput()],
      failed_cards: [],
    };
    const inputCards = [makeInputCard()];

    const result = processEnhancementOutput(claudeOutput, inputCards);

    expect(result.enhanced).toHaveLength(1);
    expect(result.failed).toHaveLength(0);
    expect(result.enhanced[0]?.id).toBe('card-1');
  });

  it('moves cards with validation errors to failed array', () => {
    const claudeOutput: EnhanceClaudeOutput = {
      enhanced_cards: [
        makeValidEnhancedCardOutput({
          id: 'card-1',
          context_notes: 'A'.repeat(300), // Too long
        }),
      ],
      failed_cards: [],
    };
    const inputCards = [makeInputCard({ id: 'card-1' })];

    const result = processEnhancementOutput(claudeOutput, inputCards);

    expect(result.enhanced).toHaveLength(0);
    expect(result.failed).toHaveLength(1);
    expect(result.failed[0]?.id).toBe('card-1');
    expect(result.failed[0]?.error).toContain('Validation failed');
  });

  it('includes Claude failed_cards in result', () => {
    const claudeOutput: EnhanceClaudeOutput = {
      enhanced_cards: [makeValidEnhancedCardOutput({ id: 'card-1' })],
      failed_cards: [{ id: 'card-2', error: 'Content is empty' }],
    };
    const inputCards = [
      makeInputCard({ id: 'card-1' }),
      makeInputCard({ id: 'card-2' }),
    ];

    const result = processEnhancementOutput(claudeOutput, inputCards);

    expect(result.enhanced).toHaveLength(1);
    expect(result.failed).toHaveLength(1);
    expect(result.failed[0]?.id).toBe('card-2');
    expect(result.failed[0]?.error).toBe('Content is empty');
  });

  it('handles missing card ID mismatch', () => {
    const claudeOutput: EnhanceClaudeOutput = {
      enhanced_cards: [
        makeValidEnhancedCardOutput({ id: 'unknown-id' }),
      ],
      failed_cards: [],
    };
    const inputCards = [makeInputCard({ id: 'card-1' })];

    const result = processEnhancementOutput(claudeOutput, inputCards);

    expect(result.enhanced).toHaveLength(0);
    // 2 failures: unknown-id (mismatch) + card-1 (silently dropped)
    expect(result.failed).toHaveLength(2);
    expect(result.failed[0]?.id).toBe('unknown-id');
    expect(result.failed[0]?.error).toContain('not found in original request');
    expect(result.failed[1]?.id).toBe('card-1');
    expect(result.failed[1]?.error).toContain('silently dropped');
  });

  it('processes batch with mixed valid and invalid cards', () => {
    const claudeOutput: EnhanceClaudeOutput = {
      enhanced_cards: [
        makeValidEnhancedCardOutput({ id: 'card-1' }),
        makeValidEnhancedCardOutput({
          id: 'card-2',
          suggested_tags: ['Invalid Tag'], // Uppercase
        }),
        makeValidEnhancedCardOutput({ id: 'card-3' }),
      ],
      failed_cards: [{ id: 'card-4', error: 'Empty content' }],
    };
    const inputCards = [
      makeInputCard({ id: 'card-1' }),
      makeInputCard({ id: 'card-2' }),
      makeInputCard({ id: 'card-3' }),
      makeInputCard({ id: 'card-4' }),
    ];

    const result = processEnhancementOutput(claudeOutput, inputCards);

    expect(result.enhanced).toHaveLength(2);
    expect(result.enhanced.map((c) => c.id)).toEqual(['card-1', 'card-3']);
    expect(result.failed).toHaveLength(2);
    expect(result.failed.map((c) => c.id).sort()).toEqual(['card-2', 'card-4'].sort());
  });

  it('correctly merges tags for valid cards', () => {
    const claudeOutput: EnhanceClaudeOutput = {
      enhanced_cards: [
        makeValidEnhancedCardOutput({
          id: 'card-1',
          suggested_tags: ['new-tag'],
        }),
      ],
      failed_cards: [],
    };
    const inputCards = [
      makeInputCard({
        id: 'card-1',
        existing_tags: ['existing-tag'],
      }),
    ];

    const result = processEnhancementOutput(claudeOutput, inputCards);

    expect(result.enhanced[0]?.tags).toEqual(['existing-tag', 'new-tag']);
  });

  it('correctly appends notes for valid cards', () => {
    const claudeOutput: EnhanceClaudeOutput = {
      enhanced_cards: [
        makeValidEnhancedCardOutput({
          id: 'card-1',
          context_notes: 'AI context',
        }),
      ],
      failed_cards: [],
    };
    const inputCards = [
      makeInputCard({
        id: 'card-1',
        existing_notes: 'User notes',
      }),
    ];

    const result = processEnhancementOutput(claudeOutput, inputCards);

    expect(result.enhanced[0]?.notes).toBe('User notes\n\n---\nAI context');
  });
});
