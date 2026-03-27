import { describe, it, expect } from 'vitest';
import { buildLangUserMessage } from '../../../src/lib/prompts/hooks/lang/lang-domain-hook';
import type { LangHook } from '../../../src/lib/prompts/hooks/types';

const defaultHook: LangHook = {
  hookKey: 'default',
  displayName: 'Language (Generic CEFR) (other)',
  domain: 'lang',
  langCode: 'other',
  targetScript: 'varies',
  proficiencyLevels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  isPhoneticScript: false,
  annotationSystem: null,
  annotationHtmlMethod: null,
  specializedRules: '',
  cardTypeRules: '',
  metadataRules: '',
  taggingRules: '',
  htmlTemplateOverrides: '',
  fewShotExamples: [],
  metadataSchemaExtensions: {},
};

const jaHook: LangHook = {
  ...defaultHook,
  hookKey: 'ja',
  displayName: 'Japanese-English',
  langCode: 'ja',
  proficiencyLevels: ['N5', 'N4', 'N3', 'N2', 'N1'],
};

const options = {
  max_cards: 10,
  card_style: 'concise',
  difficulty: 'B1',
  include_context: true,
};

describe('buildLangUserMessage — target_language override', () => {
  it('uses French display name when default hook + targetLanguage "fr"', () => {
    const prompt = buildLangUserMessage(
      'French vocabulary: bonjour, merci',
      defaultHook,
      options,
      undefined,
      undefined,
      'fr',
    );

    expect(prompt).toContain('French (fr)');
    expect(prompt).not.toContain('Language (Generic CEFR)');
  });

  it('uses subHook displayName when default hook + no targetLanguage', () => {
    const prompt = buildLangUserMessage(
      'Generic language content to study',
      defaultHook,
      options,
    );

    expect(prompt).toContain(defaultHook.displayName);
  });

  it('ignores targetLanguage override for specialized hooks (ja)', () => {
    const prompt = buildLangUserMessage(
      'Japanese vocabulary: 食べる',
      jaHook,
      options,
      undefined,
      undefined,
      'fr',
    );

    expect(prompt).toContain('Japanese-English (ja)');
    expect(prompt).not.toContain('French');
  });
});
