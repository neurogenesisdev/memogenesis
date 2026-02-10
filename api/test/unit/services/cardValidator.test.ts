import { describe, it, expect } from 'vitest';
import {
  validateLANGCard,
  filterAndValidateCards,
  validateGeneralCard,
  filterAndValidateGeneralCards,
  validateMedCard,
  filterAndValidateMedCards,
  isCJKDominant,
  checkAnswerLength,
} from '../../../src/services/cardValidator';
import type {
  LANGCard,
  LANGGenerateOutput,
  GeneralCard,
  GeneralGenerateOutput,
  MedCard,
  MedGenerateOutput,
} from '../../../src/lib/validation/cards';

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

// --- GENERAL domain helpers ---

function makeValidGeneralCard(overrides: Partial<GeneralCard> = {}): GeneralCard {
  return {
    front: 'What is photosynthesis?',
    back: 'The process by which plants convert sunlight, water, and carbon dioxide into glucose and oxygen',
    card_type: 'basic',
    tags: ['category::biology', 'difficulty::basic', 'type::definition'],
    notes: 'Key equation: 6CO₂ + 6H₂O + light → C₆H₁₂O₆ + 6O₂',
    source_quote: 'Photosynthesis is the process by which plants convert sunlight, water, and carbon dioxide into glucose and oxygen.',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    general_metadata: {
      category: 'biology',
      difficulty_level: 'basic',
    },
    ...overrides,
  };
}

function makeValidGeneralClozeCard(overrides: Partial<GeneralCard> = {}): GeneralCard {
  return {
    front: 'The three branches of US government are executive, legislative, and {{c1::judicial}}',
    back: 'judicial',
    card_type: 'cloze',
    tags: ['category::civics', 'difficulty::basic', 'type::enumeration'],
    notes: '',
    source_quote: 'The three branches of US government are executive, legislative, and judicial.',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    general_metadata: {
      category: 'civics',
      difficulty_level: 'basic',
    },
    ...overrides,
  };
}

// --- GENERAL domain tests ---

describe('validateGeneralCard', () => {
  it('passes a valid basic card', () => {
    const result = validateGeneralCard(makeValidGeneralCard());
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('passes a valid cloze card', () => {
    const result = validateGeneralCard(makeValidGeneralClozeCard());
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('rejects card with atomicity below threshold', () => {
    const card = makeValidGeneralCard({
      confidence_scores: { atomicity: 0.5, self_contained: 1.0 },
    });
    const result = validateGeneralCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Atomicity score 0.5 is below 0.7 threshold');
  });

  it('rejects card with self_contained below threshold', () => {
    const card = makeValidGeneralCard({
      confidence_scores: { atomicity: 1.0, self_contained: 0.6 },
    });
    const result = validateGeneralCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Self-contained score 0.6 is below 0.7 threshold');
  });

  it('rejects card with missing source quote', () => {
    const card = makeValidGeneralCard({ source_quote: '' });
    const result = validateGeneralCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Source quote is missing or too short');
  });

  it('rejects card with answer exceeding 20 words', () => {
    const card = makeValidGeneralCard({
      back: 'This is a very long answer that has way too many words and exceeds the hard limit of twenty words that we set for concise answers in the system',
    });
    const result = validateGeneralCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('exceeding 20-word hard limit'))).toBe(true);
  });

  it('detects context leakage in front field', () => {
    const card = makeValidGeneralCard({
      front: 'What is this process called?',
    });
    const result = validateGeneralCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Question may not be self-contained (contains "this", "that", etc.)');
  });

  it('rejects cloze card without {{c1::}} syntax', () => {
    const card = makeValidGeneralClozeCard({ front: 'The three branches are executive, legislative, and judicial' });
    const result = validateGeneralCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Cloze card missing valid cloze syntax {{c1::...}}');
  });

  it('accumulates multiple errors', () => {
    const card = makeValidGeneralCard({
      source_quote: '',
      confidence_scores: { atomicity: 0.3, self_contained: 0.4 },
      front: 'What is this?',
    });
    const result = validateGeneralCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(3);
  });
});

describe('filterAndValidateGeneralCards', () => {
  it('separates valid and rejected cards', () => {
    const output: GeneralGenerateOutput = {
      cards: [
        makeValidGeneralCard(),
        makeValidGeneralCard({ confidence_scores: { atomicity: 0.3, self_contained: 1.0 } }),
        makeValidGeneralCard(),
      ],
      unsuitable_content: [],
    };

    const result = filterAndValidateGeneralCards(output);
    expect(result.valid).toHaveLength(2);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0]!.errors).toContain('Atomicity score 0.3 is below 0.7 threshold');
  });

  it('passes through unsuitable content', () => {
    const output: GeneralGenerateOutput = {
      cards: [makeValidGeneralCard()],
      unsuitable_content: [
        {
          content: 'Complex systems thinking content',
          reason: 'systems_thinking',
          explanation: 'Requires concept mapping.',
        },
      ],
    };

    const result = filterAndValidateGeneralCards(output);
    expect(result.valid).toHaveLength(1);
    expect(result.unsuitable).toHaveLength(1);
    expect(result.unsuitable[0]!.reason).toBe('systems_thinking');
  });
});

// --- MED domain helpers ---

function makeValidMedCard(overrides: Partial<MedCard> = {}): MedCard {
  return {
    front: 'What is the mechanism of action of metformin?',
    back: 'Decreases hepatic gluconeogenesis and increases insulin sensitivity',
    card_type: 'basic',
    tags: ['subdomain::pharmacology', 'system::endocrine', 'type::mechanism'],
    notes: '',
    source_quote: 'It works by decreasing hepatic gluconeogenesis and increasing insulin sensitivity.',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    med_metadata: {
      sub_domain: 'pharmacology',
      card_subtype: 'mechanism_card',
      drug_class: 'Biguanide',
    },
    ...overrides,
  };
}

function makeValidMedDrugSummaryCard(overrides: Partial<MedCard> = {}): MedCard {
  return {
    front: 'Metformin',
    back: '• Class: Biguanide\n• MOA: ↓ hepatic gluconeogenesis, ↑ insulin sensitivity\n• Use: First-line T2DM\n• Adverse: GI upset; rare lactic acidosis',
    card_type: 'basic',
    tags: ['subdomain::pharmacology', 'system::endocrine', 'type::drug-card', 'high-yield'],
    notes: 'Summary card. See atomic cards for individual facts.',
    source_quote: 'Metformin is a biguanide used as first-line treatment for type 2 diabetes.',
    confidence_scores: { atomicity: 0.7, self_contained: 1.0 },
    med_metadata: {
      sub_domain: 'pharmacology',
      card_subtype: 'drug_card',
      drug_class: 'Biguanide',
      red_flag: 'Contraindicated in eGFR <30 due to lactic acidosis risk',
    },
    ...overrides,
  };
}

function makeValidMedClozeCard(overrides: Partial<MedCard> = {}): MedCard {
  return {
    front: 'ACE inhibitors prevent the conversion of {{c1::angiotensin I}} to {{c2::angiotensin II}}',
    back: 'angiotensin I → angiotensin II',
    card_type: 'cloze',
    tags: ['subdomain::pharmacology', 'system::cardiovascular', 'type::mechanism'],
    notes: 'This is the RAAS pathway step blocked by ACE inhibitors',
    source_quote: 'prevents the conversion of angiotensin I to angiotensin II',
    confidence_scores: { atomicity: 0.9, self_contained: 1.0 },
    med_metadata: {
      sub_domain: 'pharmacology',
      card_subtype: 'mechanism_card',
      drug_class: 'ACE inhibitor',
    },
    ...overrides,
  };
}

// --- MED domain tests ---

describe('validateMedCard', () => {
  it('passes a valid basic card', () => {
    const result = validateMedCard(makeValidMedCard());
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('passes a valid cloze card', () => {
    const result = validateMedCard(makeValidMedClozeCard());
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('passes drug summary card with long answer (bullet format)', () => {
    const result = validateMedCard(makeValidMedDrugSummaryCard());
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('rejects card with atomicity below threshold', () => {
    const card = makeValidMedCard({
      confidence_scores: { atomicity: 0.5, self_contained: 1.0 },
    });
    const result = validateMedCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Atomicity score 0.5 is below 0.7 threshold');
  });

  it('rejects card with self_contained below threshold', () => {
    const card = makeValidMedCard({
      confidence_scores: { atomicity: 1.0, self_contained: 0.6 },
    });
    const result = validateMedCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Self-contained score 0.6 is below 0.7 threshold');
  });

  it('rejects card with missing source quote', () => {
    const card = makeValidMedCard({ source_quote: 'short' });
    const result = validateMedCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Source quote is missing or too short');
  });

  it('rejects non-drug-summary card with answer exceeding 20 words', () => {
    const card = makeValidMedCard({
      back: 'This is a very long answer that has way too many words and exceeds the hard limit of twenty words that we set for concise answers in the medical flashcard system',
    });
    const result = validateMedCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('exceeding 20-word hard limit'))).toBe(true);
  });

  it('detects context leakage in front field', () => {
    const card = makeValidMedCard({
      front: 'What is the mechanism of this patient drug?',
    });
    const result = validateMedCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Question may not be self-contained');
  });

  it('rejects cloze card without {{c1::}} syntax', () => {
    const card = makeValidMedClozeCard({
      front: 'ACE inhibitors prevent the conversion of angiotensin I to angiotensin II',
    });
    const result = validateMedCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Cloze card missing valid cloze syntax {{c1::...}}');
  });

  it('warns when cloze used for clinical vignette', () => {
    const card = makeValidMedClozeCard({
      med_metadata: {
        sub_domain: 'pathology',
        card_subtype: 'vignette_card',
      },
    });
    const result = validateMedCard(card);
    expect(result.valid).toBe(true);
    expect(result.warnings).toContain('Cloze format used for clinical vignette—consider basic Q&A');
  });

  it('warns when drug card missing drug_class', () => {
    const card = makeValidMedCard({
      med_metadata: {
        sub_domain: 'pharmacology',
        card_subtype: 'drug_card',
        // drug_class intentionally omitted
      },
    });
    const result = validateMedCard(card);
    expect(result.valid).toBe(true);
    expect(result.warnings).toContain('Drug card missing drug_class in metadata');
  });

  it('warns when answer between 15-20 words (soft limit)', () => {
    const card = makeValidMedCard({
      back: 'This answer has exactly sixteen words which is between the soft limit of fifteen and hard limit of twenty',
    });
    const result = validateMedCard(card);
    expect(result.valid).toBe(true);
    expect(result.warnings.some((w) => w.includes('soft limit is 15'))).toBe(true);
  });
});

describe('filterAndValidateMedCards', () => {
  it('separates valid and rejected cards', () => {
    const output: MedGenerateOutput = {
      cards: [
        makeValidMedCard(),
        makeValidMedCard({ confidence_scores: { atomicity: 0.3, self_contained: 1.0 } }),
        makeValidMedCard(),
      ],
      unsuitable_content: [],
    };

    const result = filterAndValidateMedCards(output);
    expect(result.valid).toHaveLength(2);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0]!.errors).toContain('Atomicity score 0.3 is below 0.7 threshold');
  });

  it('passes through unsuitable content', () => {
    const output: MedGenerateOutput = {
      cards: [makeValidMedCard()],
      unsuitable_content: [
        {
          content: 'Complex management algorithm',
          reason: 'systems_thinking',
          explanation: 'Requires treatment flowchart.',
        },
      ],
    };

    const result = filterAndValidateMedCards(output);
    expect(result.valid).toHaveLength(1);
    expect(result.unsuitable).toHaveLength(1);
    expect(result.unsuitable[0]!.reason).toBe('systems_thinking');
  });

  it('aggregates warnings from all cards', () => {
    const output: MedGenerateOutput = {
      cards: [
        makeValidMedCard({
          med_metadata: {
            sub_domain: 'pharmacology',
            card_subtype: 'drug_card',
          },
        }),
        makeValidMedCard({
          med_metadata: {
            sub_domain: 'pharmacology',
            card_subtype: 'drug_card',
          },
        }),
      ],
      unsuitable_content: [],
    };

    const result = filterAndValidateMedCards(output);
    expect(result.valid).toHaveLength(2);
    expect(result.warnings.filter((w) => w.includes('drug_class'))).toHaveLength(2);
  });
});

// --- CJK script-aware word counting tests ---

describe('isCJKDominant', () => {
  it('returns true for Japanese text', () => {
    expect(isCJKDominant('光合成は植物が行う化学反応である')).toBe(true);
  });

  it('returns true for Chinese text', () => {
    expect(isCJKDominant('光合作用是植物进行的化学反应')).toBe(true);
  });

  it('returns false for English text', () => {
    expect(isCJKDominant('Photosynthesis is a chemical reaction')).toBe(false);
  });

  it('returns false for empty text', () => {
    expect(isCJKDominant('')).toBe(false);
  });

  it('returns true for mixed text with majority CJK', () => {
    expect(isCJKDominant('光合成はCO2とH2Oを使う反応です')).toBe(true);
  });

  it('returns false for text with minimal CJK', () => {
    expect(isCJKDominant('Photosynthesis uses 光 as energy')).toBe(false);
  });
});

describe('checkAnswerLength', () => {
  it('returns null for short English text', () => {
    expect(checkAnswerLength('Photosynthesis converts light to energy')).toBeNull();
  });

  it('returns error for English text exceeding 20 words', () => {
    const longText = 'This is a very long answer that has way too many words and exceeds the hard limit of twenty words that we set for concise answers';
    const result = checkAnswerLength(longText);
    expect(result).not.toBeNull();
    expect(result).toContain('exceeding 20-word hard limit');
  });

  it('returns null for short Japanese text', () => {
    expect(checkAnswerLength('光合成は植物が行う反応')).toBeNull();
  });

  it('returns null for Japanese text at exactly 40 CJK characters', () => {
    // Exactly 40 CJK characters
    const text = '光合成は植物が行う化学反応で太陽の光と水と二酸化炭素を使い糖と酸素を作る過程であ';
    expect(checkAnswerLength(text)).toBeNull();
  });

  it('returns error for Japanese text exceeding 40 CJK characters', () => {
    // 42 CJK characters
    const text = '光合成は植物が行う化学反応で太陽の光と水と二酸化炭素を使い糖と酸素を作る過程であると';
    const result = checkAnswerLength(text);
    expect(result).not.toBeNull();
    expect(result).toContain('exceeding 40-character hard limit');
  });
});

describe('validateGeneralCard — CJK answer length', () => {
  it('passes card with concise Japanese answer', () => {
    const card = makeValidGeneralCard({
      front: '光合成とは何ですか？',
      back: '植物が光エネルギーを化学エネルギーに変換する過程',
      source_quote: '光合成は植物が太陽光を使って二酸化炭素と水からグルコースを生成する過程である。',
    });
    const result = validateGeneralCard(card);
    expect(result.valid).toBe(true);
  });

  it('rejects card with excessively long Japanese answer', () => {
    const card = makeValidGeneralCard({
      front: '光合成とは何ですか？',
      back: '光合成は植物が太陽光水二酸化炭素からグルコースと酸素を生成する化学反応であり非常に重要な過程です地球上',
      source_quote: '光合成は植物が太陽光を使って二酸化炭素と水からグルコースを生成する過程である。',
    });
    const result = validateGeneralCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('CJK characters'))).toBe(true);
  });
});

describe('validateMedCard — CJK answer length', () => {
  it('passes card with concise Japanese answer', () => {
    const card = makeValidMedCard({
      front: 'メトホルミンの作用機序は？',
      back: '肝臓での糖新生を抑制しインスリン感受性を高める',
      source_quote: 'メトホルミンは肝臓での糖新生を抑制し、インスリン感受性を高める。',
    });
    const result = validateMedCard(card);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('rejects non-drug-summary card with excessively long Japanese answer', () => {
    const card = makeValidMedCard({
      front: 'メトホルミンの作用機序は？',
      back: 'メトホルミンは肝臓での糖新生を抑制しインスリン感受性を高めるビグアナイド系薬剤であり腎機能低下時は禁忌である乳酸アシドーシスの危険がある',
      source_quote: 'メトホルミンは肝臓での糖新生を抑制し、インスリン感受性を高める。',
    });
    const result = validateMedCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('CJK characters'))).toBe(true);
  });

  it('warns for Japanese answer between 30-40 CJK characters', () => {
    const card = makeValidMedCard({
      front: 'メトホルミンの作用機序は？',
      // 31-40 CJK chars
      back: '肝臓での糖新生を抑制しインスリン感受性を高めるビグアナイド系の薬剤',
      source_quote: 'メトホルミンは肝臓での糖新生を抑制し、インスリン感受性を高める。',
    });
    const result = validateMedCard(card);
    expect(result.valid).toBe(true);
    expect(result.warnings.some((w) => w.includes('soft limit is 30'))).toBe(true);
  });
});

// --- Optional TTS/Image recommendation field tests ---

describe('optional audio_recommended and image_recommended fields', () => {
  describe('LANG domain', () => {
    it('passes card with audio_recommended: true', () => {
      const card = makeValidCard({
        lang_metadata: {
          reading: 'たべる',
          example_sentence: '毎朝パンを食べます。',
          example_translation: 'I eat bread every morning.',
          register: 'neutral',
          jlpt_level: 'N5',
          word_type: 'vocab',
          audio_recommended: true,
        },
      });
      const result = validateLANGCard(card);
      expect(result.valid).toBe(true);
    });

    it('passes card with image_recommended: true', () => {
      const card = makeValidCard({
        lang_metadata: {
          reading: 'たべる',
          example_sentence: '毎朝パンを食べます。',
          example_translation: 'I eat bread every morning.',
          register: 'neutral',
          jlpt_level: 'N5',
          word_type: 'vocab',
          image_recommended: true,
        },
      });
      const result = validateLANGCard(card);
      expect(result.valid).toBe(true);
    });

    it('passes card with both audio_recommended and image_recommended', () => {
      const card = makeValidCard({
        lang_metadata: {
          reading: 'たべる',
          example_sentence: '毎朝パンを食べます。',
          example_translation: 'I eat bread every morning.',
          register: 'neutral',
          jlpt_level: 'N5',
          word_type: 'vocab',
          audio_recommended: true,
          image_recommended: true,
        },
      });
      const result = validateLANGCard(card);
      expect(result.valid).toBe(true);
    });

    it('passes card without audio_recommended or image_recommended (fields are optional)', () => {
      const card = makeValidCard();
      expect(card.lang_metadata.audio_recommended).toBeUndefined();
      expect(card.lang_metadata.image_recommended).toBeUndefined();
      const result = validateLANGCard(card);
      expect(result.valid).toBe(true);
    });
  });

  describe('GENERAL domain', () => {
    it('passes card with image_recommended: true', () => {
      const card = makeValidGeneralCard({
        general_metadata: {
          category: 'biology',
          difficulty_level: 'basic',
          image_recommended: true,
        },
      });
      const result = validateGeneralCard(card);
      expect(result.valid).toBe(true);
    });

    it('passes card without image_recommended (field is optional)', () => {
      const card = makeValidGeneralCard();
      expect(card.general_metadata.image_recommended).toBeUndefined();
      const result = validateGeneralCard(card);
      expect(result.valid).toBe(true);
    });
  });

  describe('MED domain', () => {
    it('passes card with image_recommended: true', () => {
      const card = makeValidMedCard({
        med_metadata: {
          sub_domain: 'anatomy',
          card_subtype: 'structure_card',
          image_recommended: true,
        },
      });
      const result = validateMedCard(card);
      expect(result.valid).toBe(true);
    });

    it('passes card without image_recommended (field is optional)', () => {
      const card = makeValidMedCard();
      expect(card.med_metadata.image_recommended).toBeUndefined();
      const result = validateMedCard(card);
      expect(result.valid).toBe(true);
    });
  });
});
