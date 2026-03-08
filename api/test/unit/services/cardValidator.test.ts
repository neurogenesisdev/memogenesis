import { describe, it, expect } from 'vitest';
import {
  validateGeneralCard,
  filterAndValidateGeneralCards,
  validateMedCard,
  filterAndValidateMedCards,
  validateStemMCard,
  validateStemCSCard,
  validateFinCard,
  validateLawCard,
  validateArtsCard,
  validateSkillCard,
  validateMemCard,
  validateLANGv2Card,
  filterAndValidateLANGv2Cards,
  isCJKDominant,
  checkAnswerLength,
} from '../../../src/services/cardValidator';
import type {
  GeneralCard,
  GeneralGenerateOutput,
  MedCard,
  MedGenerateOutput,
  StemMCard,
  StemCSCard,
  FinCard,
  LawCard,
  ArtsCard,
  SkillCard,
  MemCard,
  LANGv2Card,
  LANGv2GenerateOutput,
} from '../../../src/lib/validation/cards';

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

// --- Domain helpers for STEM-M, STEM-CS, FIN, LAW, ARTS, SKILL, MEM ---

function makeValidStemMCard(overrides: Partial<StemMCard> = {}): StemMCard {
  return {
    front: 'What is the quadratic formula?',
    back: '\\( x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a} \\)',
    card_type: 'basic',
    tags: ['field::algebra', 'type::formula'],
    notes: 'Used to solve ax² + bx + c = 0',
    source_quote: 'The quadratic formula is x = (-b ± √(b²-4ac)) / 2a.',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    stem_m_metadata: {
      card_subtype: 'formula_card',
      field: 'algebra',
      difficulty_level: 'precalculus',
    },
    ...overrides,
  };
}

function makeValidStemCSCard(overrides: Partial<StemCSCard> = {}): StemCSCard {
  return {
    front: 'What is the time complexity of binary search?',
    back: 'O(log n)',
    card_type: 'basic',
    tags: ['field::algorithms', 'type::complexity'],
    notes: 'Requires sorted array',
    source_quote: 'Binary search runs in O(log n) time.',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    stem_cs_metadata: {
      card_subtype: 'complexity_card',
      field: 'algorithms',
      difficulty_level: 'beginner',
      runnable: false,
      time_complexity: 'O(log n)',
      space_complexity: 'O(1)',
    },
    ...overrides,
  };
}

function makeValidFinCard(overrides: Partial<FinCard> = {}): FinCard {
  return {
    front: 'What is the current ratio formula?',
    back: 'Current Ratio = Current Assets / Current Liabilities',
    card_type: 'basic',
    tags: ['field::accounting', 'type::ratio'],
    notes: 'Measures short-term liquidity',
    source_quote: 'The current ratio is calculated as current assets divided by current liabilities.',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    fin_metadata: {
      card_subtype: 'ratio_card',
      field: 'accounting',
      difficulty_level: 'foundational',
    },
    ...overrides,
  };
}

function makeValidLawCard(overrides: Partial<LawCard> = {}): LawCard {
  return {
    front: 'What are the elements of negligence?',
    back: 'Duty, Breach, Causation, Damages',
    card_type: 'basic',
    tags: ['field::torts', 'type::elements'],
    notes: 'Mnemonic: DBCD',
    source_quote: 'Negligence requires duty, breach, causation, and damages.',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    law_metadata: {
      card_subtype: 'rule_elements',
      field: 'torts',
      difficulty_level: '1L',
      jurisdiction: 'federal',
    },
    ...overrides,
  };
}

function makeValidArtsCard(overrides: Partial<ArtsCard> = {}): ArtsCard {
  return {
    front: 'Who painted Starry Night?',
    back: 'Vincent van Gogh (1889)',
    card_type: 'basic',
    tags: ['field::visual-arts', 'movement::post-impressionism'],
    notes: 'Painted during his stay at Saint-Rémy asylum',
    source_quote: 'Starry Night was painted by Vincent van Gogh in June 1889.',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    arts_metadata: {
      card_subtype: 'work_card',
      field: 'visual_arts',
      difficulty_level: 'survey',
      movement: 'post_impressionism',
    },
    ...overrides,
  };
}

function makeValidSkillCard(overrides: Partial<SkillCard> = {}): SkillCard {
  return {
    front: 'In chess, what is the best first response to 1.e4?',
    back: '1...e5 (King\'s Pawn) or 1...c5 (Sicilian Defense)',
    card_type: 'basic',
    tags: ['category::board-games', 'skill::chess-openings'],
    notes: 'Sicilian Defense is statistically highest-scoring for Black',
    source_quote: 'The most popular responses to 1.e4 are 1...e5 and 1...c5.',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    skill_metadata: {
      card_subtype: 'situation_response',
      category: 'board_games',
      specific_skill: 'chess openings',
      difficulty_level: 'beginner',
    },
    ...overrides,
  };
}

function makeValidMemCard(overrides: Partial<MemCard> = {}): MemCard {
  return {
    front: 'What is the Method of Loci?',
    back: 'A memory technique that places items along a familiar route',
    card_type: 'basic',
    tags: ['technique::method-of-loci', 'type::definition'],
    notes: 'Also called the Memory Palace technique',
    source_quote: 'The method of loci involves associating items with locations along a route.',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    mem_metadata: {
      card_subtype: 'technique_definition',
      technique: 'method_of_loci',
      difficulty_level: 'beginner',
      requires_personal_imagery: true,
    },
    ...overrides,
  };
}

// --- HTML validation tests for all 9 non-LANG domains ---

describe('HTML validation — GENERAL domain', () => {
  it('accepts HTML card with fc-* classes', () => {
    const card = makeValidGeneralCard({
      front: '<div class="fc-front"><div class="fc-word">What is photosynthesis?</div></div>',
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Plants convert sunlight to glucose and oxygen</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::biology</span></div></div>',
    });
    const result = validateGeneralCard(card);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('accepts plain text card (backward compat)', () => {
    const card = makeValidGeneralCard();
    const result = validateGeneralCard(card);
    expect(result.valid).toBe(true);
  });

  it('strips HTML before context leak detection', () => {
    const card = makeValidGeneralCard({
      front: '<div class="fc-front"><div class="fc-word">What is this process called?</div></div>',
    });
    const result = validateGeneralCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Question may not be self-contained (contains "this", "that", etc.)');
  });

  it('strips HTML before answer length check', () => {
    const card = makeValidGeneralCard({
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">This is a very long answer that has way too many words and exceeds the hard limit of twenty words that we set for concise answers in the system</div></div></div>',
    });
    const result = validateGeneralCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('exceeding 20-word hard limit'))).toBe(true);
  });
});

describe('HTML validation — MED domain', () => {
  it('accepts HTML card with fc-* classes', () => {
    const card = makeValidMedCard({
      front: '<div class="fc-front"><div class="fc-word">What is the mechanism of action of metformin?</div></div>',
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Decreases hepatic gluconeogenesis and increases insulin sensitivity</div></div><div class="fc-section fc-meta"><span class="fc-tag">subdomain::pharmacology</span></div></div>',
    });
    const result = validateMedCard(card);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('strips HTML before context leak detection', () => {
    const card = makeValidMedCard({
      front: '<div class="fc-front"><div class="fc-word">What is the mechanism of this patient drug?</div></div>',
    });
    const result = validateMedCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Question may not be self-contained');
  });

  it('strips HTML before answer length check', () => {
    const card = makeValidMedCard({
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">This is a very long answer that has way too many words and exceeds the hard limit of twenty words that we set for concise answers in the medical flashcard system</div></div></div>',
    });
    const result = validateMedCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('exceeding 20-word hard limit'))).toBe(true);
  });
});

describe('HTML validation — STEM-M domain', () => {
  it('accepts HTML card with fc-* classes', () => {
    const card = makeValidStemMCard({
      front: '<div class="fc-front"><div class="fc-word">What is the quadratic formula?</div></div>',
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Formula</div><div class="fc-content">\\( x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a} \\)</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::algebra</span></div></div>',
    });
    const result = validateStemMCard(card);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('accepts plain text card (backward compat)', () => {
    const card = makeValidStemMCard();
    const result = validateStemMCard(card);
    expect(result.valid).toBe(true);
  });

  it('strips HTML before context leak detection', () => {
    const card = makeValidStemMCard({
      front: '<div class="fc-front"><div class="fc-word">What is this equation?</div></div>',
    });
    const result = validateStemMCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('self-contained'))).toBe(true);
  });
});

describe('HTML validation — STEM-CS domain', () => {
  it('accepts HTML card with fc-* classes and <pre><code>', () => {
    const card = makeValidStemCSCard({
      front: '<div class="fc-front"><div class="fc-word">What is the time complexity of binary search?</div></div>',
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">O(log n)</div></div><div class="fc-section fc-code"><div class="fc-heading">Code</div><div class="fc-content"><pre><code class="language-python">def binary_search(arr, target):\n    lo, hi = 0, len(arr) - 1</code></pre></div></div><div class="fc-section fc-meta"><span class="fc-tag">field::algorithms</span></div></div>',
    });
    const result = validateStemCSCard(card);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('accepts plain text card (backward compat)', () => {
    const card = makeValidStemCSCard();
    const result = validateStemCSCard(card);
    expect(result.valid).toBe(true);
  });

  it('strips HTML before context leak detection', () => {
    const card = makeValidStemCSCard({
      front: '<div class="fc-front"><div class="fc-word">What does this variable store?</div></div>',
    });
    const result = validateStemCSCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('self-contained'))).toBe(true);
  });
});

describe('HTML validation — FIN domain', () => {
  it('accepts HTML card with fc-* classes', () => {
    const card = makeValidFinCard({
      front: '<div class="fc-front"><div class="fc-word">What is the current ratio formula?</div></div>',
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">Current Ratio = Current Assets / Current Liabilities</div></div><div class="fc-section fc-formula"><div class="fc-heading">Formula</div><div class="fc-content">\\( CR = \\frac{CA}{CL} \\)</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::accounting</span></div></div>',
    });
    const result = validateFinCard(card);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('accepts plain text card (backward compat)', () => {
    const card = makeValidFinCard();
    const result = validateFinCard(card);
    expect(result.valid).toBe(true);
  });

  it('strips HTML before context leak detection', () => {
    const card = makeValidFinCard({
      front: '<div class="fc-front"><div class="fc-word">What is this ratio used for?</div></div>',
    });
    const result = validateFinCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('self-contained'))).toBe(true);
  });
});

describe('HTML validation — LAW domain', () => {
  it('accepts HTML card with fc-* classes and fc-source', () => {
    const card = makeValidLawCard({
      front: '<div class="fc-front"><div class="fc-word">What are the elements of negligence?</div></div>',
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">Duty, Breach, Causation, Damages</div></div><div class="fc-section fc-source"><div class="fc-heading">Citation</div><div class="fc-content"><em>Palsgraf v. Long Island R.R. Co.</em>, 248 N.Y. 339 (1928)</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::torts</span></div></div>',
    });
    const result = validateLawCard(card);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('accepts plain text card (backward compat)', () => {
    const card = makeValidLawCard();
    const result = validateLawCard(card);
    expect(result.valid).toBe(true);
  });

  it('strips HTML before context leak detection', () => {
    const card = makeValidLawCard({
      front: '<div class="fc-front"><div class="fc-word">What is the holding of this case?</div></div>',
    });
    const result = validateLawCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('self-contained'))).toBe(true);
  });
});

describe('HTML validation — ARTS domain', () => {
  it('accepts HTML card with fc-* classes', () => {
    const card = makeValidArtsCard({
      front: '<div class="fc-front"><div class="fc-word">Who painted Starry Night?</div></div>',
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">Vincent van Gogh (1889)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Painted at Saint-Rémy asylum</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::visual-arts</span></div></div>',
    });
    const result = validateArtsCard(card);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('accepts plain text card (backward compat)', () => {
    const card = makeValidArtsCard();
    const result = validateArtsCard(card);
    expect(result.valid).toBe(true);
  });

  it('strips HTML before context leak detection', () => {
    const card = makeValidArtsCard({
      front: '<div class="fc-front"><div class="fc-word">Who painted this work?</div></div>',
    });
    const result = validateArtsCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('self-contained'))).toBe(true);
  });
});

describe('HTML validation — SKILL domain', () => {
  it('accepts HTML card with fc-* classes', () => {
    const card = makeValidSkillCard({
      front: '<div class="fc-front"><div class="fc-word">In chess, what is the best first response to 1.e4?</div></div>',
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">1...e5 (King\'s Pawn) or 1...c5 (Sicilian Defense)</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::board-games</span></div></div>',
    });
    const result = validateSkillCard(card);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('accepts plain text card (backward compat)', () => {
    const card = makeValidSkillCard();
    const result = validateSkillCard(card);
    expect(result.valid).toBe(true);
  });

  it('strips HTML before context leak detection', () => {
    const card = makeValidSkillCard({
      front: '<div class="fc-front"><div class="fc-word">What is the best move as shown on this board?</div></div>',
    });
    const result = validateSkillCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('self-contained'))).toBe(true);
  });
});

describe('HTML validation — MEM domain', () => {
  it('accepts HTML card with fc-* classes', () => {
    const card = makeValidMemCard({
      front: '<div class="fc-front"><div class="fc-word">What is the Method of Loci?</div></div>',
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">A memory technique that places items along a familiar route</div></div><div class="fc-section fc-meta"><span class="fc-tag">technique::method-of-loci</span></div></div>',
    });
    const result = validateMemCard(card);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('accepts plain text card (backward compat)', () => {
    const card = makeValidMemCard();
    const result = validateMemCard(card);
    expect(result.valid).toBe(true);
  });

  it('strips HTML before context leak detection', () => {
    const card = makeValidMemCard({
      front: '<div class="fc-front"><div class="fc-word">What does this technique improve?</div></div>',
    });
    const result = validateMemCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('self-contained'))).toBe(true);
  });
});

// --- Optional TTS/Image recommendation field tests ---

describe('optional audio_recommended and image_recommended fields', () => {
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

// ---------------------------------------------------------------------------
// Directive mode — source_quote bypass
// ---------------------------------------------------------------------------

describe('directive mode — accepts empty source_quote', () => {
  const directiveOpts = { isDirective: true };

  it('GENERAL: accepts empty source_quote in directive mode', () => {
    const card = makeValidGeneralCard({ source_quote: '' });
    const result = validateGeneralCard(card, directiveOpts);
    expect(result.valid).toBe(true);
    expect(result.errors).not.toContain('Source quote is missing or too short');
  });

  it('GENERAL: still rejects empty source_quote without directive flag', () => {
    const card = makeValidGeneralCard({ source_quote: '' });
    const result = validateGeneralCard(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Source quote is missing or too short');
  });

  it('MED: accepts empty source_quote in directive mode', () => {
    const card = makeValidMedCard({ source_quote: '' });
    const result = validateMedCard(card, directiveOpts);
    expect(result.valid).toBe(true);
  });

  it('STEM-M: accepts empty source_quote in directive mode', () => {
    const card = makeValidStemMCard({ source_quote: '' });
    const result = validateStemMCard(card, directiveOpts);
    expect(result.valid).toBe(true);
  });

  it('STEM-CS: accepts empty source_quote in directive mode', () => {
    const card = makeValidStemCSCard({ source_quote: '' });
    const result = validateStemCSCard(card, directiveOpts);
    expect(result.valid).toBe(true);
  });

  it('FIN: accepts empty source_quote in directive mode', () => {
    const card = makeValidFinCard({ source_quote: '' });
    const result = validateFinCard(card, directiveOpts);
    expect(result.valid).toBe(true);
  });

  it('LAW: accepts empty source_quote in directive mode', () => {
    const card = makeValidLawCard({ source_quote: '' });
    const result = validateLawCard(card, directiveOpts);
    expect(result.valid).toBe(true);
  });

  it('ARTS: accepts empty source_quote in directive mode', () => {
    const card = makeValidArtsCard({ source_quote: '' });
    const result = validateArtsCard(card, directiveOpts);
    expect(result.valid).toBe(true);
  });

  it('SKILL: accepts empty source_quote in directive mode', () => {
    const card = makeValidSkillCard({ source_quote: '' });
    const result = validateSkillCard(card, directiveOpts);
    expect(result.valid).toBe(true);
  });

  it('MEM: accepts empty source_quote in directive mode', () => {
    const card = makeValidMemCard({ source_quote: '' });
    const result = validateMemCard(card, directiveOpts);
    expect(result.valid).toBe(true);
  });

  it('GENERAL filterAndValidate: directive mode passes cards with empty source_quote', () => {
    const output: GeneralGenerateOutput = {
      cards: [makeValidGeneralCard({ source_quote: '' })],
      unsuitable_content: [],
    };
    const result = filterAndValidateGeneralCards(output, directiveOpts);
    expect(result.valid).toHaveLength(1);
    expect(result.rejected).toHaveLength(0);
  });

  it('MED filterAndValidate: directive mode passes cards with empty source_quote', () => {
    const output: MedGenerateOutput = {
      cards: [makeValidMedCard({ source_quote: '' })],
      unsuitable_content: [],
    };
    const result = filterAndValidateMedCards(output, directiveOpts);
    expect(result.valid).toHaveLength(1);
    expect(result.rejected).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// LANG directive mode — validator + pair-sync regression
// ---------------------------------------------------------------------------

function makeValidLangCard(overrides: Partial<LANGv2Card> = {}): LANGv2Card {
  return {
    front: '<div class="fc-front"><div class="fc-word">食べる</div></div>',
    back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-content">to eat</div></div></div>',
    card_type: 'basic',
    tags: ['pos::verb', 'direction::recognition'],
    notes: '',
    source_quote: 'Valid source quote for testing',
    confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
    lang_metadata: {
      reading: 'たべる',
      example_sentence: '毎朝パンを食べます。',
      example_translation: 'I eat bread every morning.',
      register: 'neutral',
      target_language: 'ja',
      proficiency_level: 'N5',
      word_type: 'vocab',
    },
    ...overrides,
  };
}

describe('LANG directive mode — validator + pair-sync', () => {
  it('LANG: accepts empty source_quote in directive mode', () => {
    const card = makeValidLangCard({ source_quote: '' });
    const result = validateLANGv2Card(card, undefined, { isDirective: true });
    expect(result.valid).toBe(true);
    expect(result.errors).not.toContain('Missing or insufficient source quote');
  });

  it('LANG: still rejects empty source_quote without directive flag', () => {
    const card = makeValidLangCard({ source_quote: '' });
    const result = validateLANGv2Card(card);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Missing or insufficient source quote');
  });

  it('filterAndValidateLANGv2Cards in directive mode returns valid cards with empty source_quote', () => {
    const output: LANGv2GenerateOutput = {
      cards: [
        makeValidLangCard({ source_quote: '' }),
        makeValidLangCard({
          source_quote: '',
          tags: ['pos::verb', 'direction::production'],
          lang_metadata: {
            reading: 'たべる',
            example_sentence: '毎朝パンを食べます。',
            example_translation: 'I eat bread every morning.',
            register: 'neutral',
            target_language: 'ja',
            proficiency_level: 'N5',
            word_type: 'vocab',
          },
        }),
      ],
      unsuitable_content: [],
    };
    const result = filterAndValidateLANGv2Cards(output, undefined, { isDirective: true });
    expect(result.valid).toHaveLength(2);
    expect(result.rejected).toHaveLength(0);
  });

  it('syncImageFieldsAcrossPairs is skipped in directive mode (no false pair grouping)', () => {
    // Two unrelated cards with source_quote: "" — if pair-sync ran, they'd be grouped together
    const card1 = makeValidLangCard({
      source_quote: '',
      tags: ['pos::verb', 'direction::recognition'],
      lang_metadata: {
        reading: 'たべる',
        example_sentence: '食べます',
        example_translation: 'eat',
        register: 'neutral',
        target_language: 'ja',
        proficiency_level: 'N5',
        word_type: 'vocab',
        image_search_query: 'person eating food',
        image_recommended: true,
      },
    });
    const card2 = makeValidLangCard({
      source_quote: '',
      tags: ['pos::noun', 'direction::production'],
      lang_metadata: {
        reading: 'たべる',
        example_sentence: '飲みます',
        example_translation: 'drink',
        register: 'neutral',
        target_language: 'ja',
        proficiency_level: 'N5',
        word_type: 'vocab',
      },
    });

    const output: LANGv2GenerateOutput = {
      cards: [card1, card2],
      unsuitable_content: [],
    };

    const result = filterAndValidateLANGv2Cards(output, undefined, { isDirective: true });
    expect(result.valid).toHaveLength(2);
    // Card2 should NOT have image fields from card1 (pair-sync was skipped)
    const validCard2 = result.valid[1] as LANGv2Card;
    expect(validCard2.lang_metadata.image_search_query).toBeUndefined();
    expect(validCard2.lang_metadata.image_recommended).toBeUndefined();
  });
});
