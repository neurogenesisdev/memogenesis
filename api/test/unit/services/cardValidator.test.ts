import { describe, it, expect } from 'vitest';
import { validateLANGCard, filterAndValidateCards } from '../../../src/services/cardValidator';
import type { LANGCard, LANGGenerateOutput } from '../../../src/lib/validation/cards';

// --- Helpers ---

function makeValidCard(overrides: Partial<LANGCard> = {}): LANGCard {
  return {
    front: '食べる',
    back: 'to eat',
    card_type: 'basic',
    tags: ['jlpt::n5', 'pos::verb'],
    notes: 'Ichidan verb.',
    source_quote: '食べる (たべる) - to eat',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    lang_metadata: {
      reading: 'たべる',
      example_sentence: '毎朝パンを食べます。',
      example_translation: 'I eat bread every morning.',
      register: 'neutral',
      jlpt_level: 'N5',
      word_type: 'vocab',
    },
    ...overrides,
  };
}

function makeValidClozeCard(overrides: Partial<LANGCard> = {}): LANGCard {
  return {
    front: '図書館{{c1::で}}勉強します。',
    back: 'The particle で marks the location where an action takes place.',
    card_type: 'cloze',
    tags: ['jlpt::n5', 'grammar::particle'],
    notes: 'で = action location, に = existence location.',
    source_quote: 'で particle - location of action',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    lang_metadata: {
      reading: 'で',
      example_sentence: '図書館で勉強します。',
      example_translation: 'I study at the library.',
      register: 'neutral',
      jlpt_level: 'N5',
      word_type: 'grammar',
    },
    ...overrides,
  };
}

// --- Tests ---

describe('validateLANGCard', () => {
  it('passes a valid vocabulary card', () => {
    const result = validateLANGCard(makeValidCard());
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('passes a valid cloze grammar card', () => {
    const result = validateLANGCard(makeValidClozeCard());
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('rejects card with atomicity below threshold', () => {
    const card = makeValidCard({
      confidence_scores: { atomicity: 0.5, self_contained: 1.0 },
    });
    const result = validateLANGCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Atomicity score below 0.7 threshold');
  });

  it('rejects card with self_contained below threshold', () => {
    const card = makeValidCard({
      confidence_scores: { atomicity: 1.0, self_contained: 0.6 },
    });
    const result = validateLANGCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Self-containment score below 0.7 threshold');
  });

  it('rejects card with missing source quote', () => {
    const card = makeValidCard({ source_quote: '' });
    const result = validateLANGCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Missing or insufficient source quote');
  });

  it('rejects card with short source quote', () => {
    const card = makeValidCard({ source_quote: 'short' });
    const result = validateLANGCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Missing or insufficient source quote');
  });

  it('rejects card with missing reading', () => {
    const card = makeValidCard();
    card.lang_metadata.reading = '';
    const result = validateLANGCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Missing reading field');
  });

  it('rejects vocab card without example sentence', () => {
    const card = makeValidCard();
    card.lang_metadata.example_sentence = '';
    card.lang_metadata.word_type = 'vocab';
    const result = validateLANGCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Vocabulary/expression card missing example sentence');
  });

  it('allows grammar card without example sentence', () => {
    const card = makeValidClozeCard();
    card.lang_metadata.example_sentence = '';
    const result = validateLANGCard(card);
    expect(result.valid).toBe(true);
  });

  it('detects inline reading with half-width parentheses in front', () => {
    const card = makeValidCard({ front: '食べる(たべる)' });
    const result = validateLANGCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      'Inline reading detected in front field — use lang_metadata.reading instead',
    );
  });

  it('detects inline reading with full-width parentheses in back', () => {
    const card = makeValidCard({ back: '食べる（たべる）' });
    const result = validateLANGCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      'Inline reading detected in back field — use lang_metadata.reading instead',
    );
  });

  it('rejects cloze card without {{c1::}} syntax', () => {
    const card = makeValidClozeCard({ front: '図書館で勉強します。' });
    const result = validateLANGCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Cloze card missing {{c1::...}} deletion in front field');
  });

  it('accumulates multiple errors', () => {
    const card = makeValidCard({
      source_quote: '',
      confidence_scores: { atomicity: 0.3, self_contained: 0.4 },
    });
    card.lang_metadata.reading = '';
    const result = validateLANGCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(3);
  });
});

describe('filterAndValidateCards', () => {
  it('separates valid and rejected cards', () => {
    const output: LANGGenerateOutput = {
      cards: [
        makeValidCard(),
        makeValidCard({ confidence_scores: { atomicity: 0.3, self_contained: 1.0 } }),
        makeValidCard(),
      ],
      unsuitable_content: [],
    };

    const result = filterAndValidateCards(output);
    expect(result.valid).toHaveLength(2);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0]!.errors).toContain('Atomicity score below 0.7 threshold');
  });

  it('passes through unsuitable content', () => {
    const output: LANGGenerateOutput = {
      cards: [makeValidCard()],
      unsuitable_content: [
        {
          content: 'Abstract concept',
          reason: 'too_abstract',
          explanation: 'Cannot be reduced to atomic facts.',
        },
      ],
    };

    const result = filterAndValidateCards(output);
    expect(result.valid).toHaveLength(1);
    expect(result.unsuitable).toHaveLength(1);
    expect(result.unsuitable[0]!.reason).toBe('too_abstract');
  });

  it('handles empty cards array', () => {
    const output: LANGGenerateOutput = {
      cards: [],
      unsuitable_content: [
        {
          content: 'All content filtered',
          reason: 'insufficient_detail',
          explanation: 'No example sentences.',
        },
      ],
    };

    const result = filterAndValidateCards(output);
    expect(result.valid).toHaveLength(0);
    expect(result.rejected).toHaveLength(0);
    expect(result.unsuitable).toHaveLength(1);
  });
});
