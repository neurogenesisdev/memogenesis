import { describe, it, expect } from 'vitest';

import { buildGeneralUserMessage } from '../../src/lib/prompts/hooks/general/general-domain-hook';
import { buildMedUserMessage } from '../../src/lib/prompts/hooks/med/med-domain-hook';
import { buildStemMUserMessage } from '../../src/lib/prompts/hooks/stem-m/stem-m-domain-hook';
import { buildStemCSUserMessage } from '../../src/lib/prompts/hooks/stem-cs/stem-cs-domain-hook';
import { buildFinUserMessage } from '../../src/lib/prompts/hooks/fin/fin-domain-hook';
import { buildLawUserMessage } from '../../src/lib/prompts/hooks/law/law-domain-hook';
import { buildArtsUserMessage } from '../../src/lib/prompts/hooks/arts/arts-domain-hook';
import { buildSkillUserMessage } from '../../src/lib/prompts/hooks/skill/skill-domain-hook';
import { buildMemUserMessage } from '../../src/lib/prompts/hooks/mem/mem-domain-hook';
import { buildLangUserMessage } from '../../src/lib/prompts/hooks/lang/lang-domain-hook';
import type { LangHook } from '../../src/lib/prompts/hooks/types';

const CONTENT = 'Test content for flashcard generation.';
const LANGUAGE_INSTRUCTION = 'Generate all card content (front, back, notes, examples) in ja. The source content may be in a different language — extract and present concepts in ja. Tags (namespace::value) and image_search_query MUST remain in English.';

// ---------------------------------------------------------------------------
// Non-LANG domains: languageInstruction third parameter
// ---------------------------------------------------------------------------

const nonLangBuilders: Array<{
  domain: string;
  build: (content: string, options: Record<string, unknown>, languageInstruction?: string) => string;
}> = [
  { domain: 'general', build: buildGeneralUserMessage },
  { domain: 'med', build: buildMedUserMessage },
  { domain: 'stem-m', build: buildStemMUserMessage },
  { domain: 'stem-cs', build: buildStemCSUserMessage },
  { domain: 'fin', build: buildFinUserMessage },
  { domain: 'law', build: buildLawUserMessage },
  { domain: 'arts', build: buildArtsUserMessage },
  { domain: 'skill', build: buildSkillUserMessage },
  { domain: 'mem', build: buildMemUserMessage },
];

describe('Non-LANG user message builders — languageInstruction parameter', () => {
  describe.each(nonLangBuilders)('$domain domain', ({ build }) => {
    it('includes language instruction when provided', () => {
      const msg = build(CONTENT, {}, LANGUAGE_INSTRUCTION);
      expect(msg).toContain(LANGUAGE_INSTRUCTION);
    });

    it('omits language instruction when not provided', () => {
      const msg = build(CONTENT, {});
      expect(msg).not.toContain('Generate all card content');
    });

    it('omits language instruction when undefined', () => {
      const msg = build(CONTENT, {}, undefined);
      expect(msg).not.toContain('Generate all card content');
    });
  });
});

// ---------------------------------------------------------------------------
// LANG domain: sourceLanguage parameter
// ---------------------------------------------------------------------------

const mockSubHook: LangHook = {
  hookKey: 'ja',
  displayName: 'Japanese',
  domain: 'lang',
  langCode: 'ja',
  specializedRules: '',
  cardTypeRules: '',
  metadataRules: '',
  taggingRules: '',
  htmlTemplateOverrides: '',
  fewShotExamples: [],
  metadataSchemaExtensions: {},
  targetScript: 'kanji',
  proficiencyLevels: ['N5', 'N4', 'N3', 'N2', 'N1'],
  isPhoneticScript: false,
  annotationSystem: 'furigana',
  annotationHtmlMethod: 'ruby',
};

describe('LANG user message — sourceLanguage parameter', () => {
  const options = {
    max_cards: 10,
    card_style: 'mixed',
    difficulty: 'intermediate',
    include_context: true,
  };

  it('includes source language line when provided', () => {
    const msg = buildLangUserMessage(CONTENT, mockSubHook, options, 'es');
    expect(msg).toContain('Source/explanation language: es');
    expect(msg).toContain('use this language for meanings, translations, notes');
  });

  it('defaults to English when sourceLanguage not provided', () => {
    const msg = buildLangUserMessage(CONTENT, mockSubHook, options);
    expect(msg).toContain('Source/explanation language: English (default)');
  });

  it('includes input content language note', () => {
    const msg = buildLangUserMessage(CONTENT, mockSubHook, options, 'fr');
    expect(msg).toContain('Input content may be in any language');
    expect(msg).toContain('(ja)');
  });
});
