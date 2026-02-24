import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { composeWithSubHook } from '../../../src/routes/generate';
import type { GenerationPromptConfig } from '../../../src/lib/prompts/generation/index';
import type { DomainHook } from '../../../src/lib/prompts/hooks/types';
import { MED_DOMAIN_HOOK } from '../../../src/lib/prompts/hooks/med/med-domain-hook';
import { buildMedOutputSchema } from '../../../src/lib/prompts/hooks/med/med-domain-hook';

// --- Helpers ---

function makeMockSubHook(overrides: Partial<DomainHook> = {}): DomainHook {
  return {
    hookKey: 'test-sub',
    displayName: 'Test Sub-Hook',
    domain: 'med',
    specializedRules: '## Test Sub-Hook Rules\nThese are sub-hook-specific rules.',
    cardTypeRules: '',
    metadataRules: '',
    taggingRules: '',
    htmlTemplateOverrides: '',
    fewShotExamples: [],
    metadataSchemaExtensions: {},
    ...overrides,
  };
}

function makeParentConfig(hookMeta?: GenerationPromptConfig['hookMeta']): GenerationPromptConfig {
  const mockValidator = () => ({ valid: [], rejected: [], unsuitable: [] });
  return {
    buildSystemPrompt: () => 'original system prompt',
    buildUserMessage: (_content: string, _options: unknown) => 'original user message',
    promptVersion: '2.0.0',
    zodSchema: z.object({ cards: z.array(z.unknown()) }),
    validateAndFilter: mockValidator,
    hookMeta,
  };
}

// --- Tests ---

describe('composeWithSubHook', () => {
  it('overrides buildSystemPrompt to include sub-hook specializedRules', () => {
    const subHook = makeMockSubHook({
      specializedRules: '## Pharmacology Rules\nDrug interaction cards must list affected enzymes.',
    });
    const parentConfig = makeParentConfig({
      domainHook: MED_DOMAIN_HOOK,
      buildOutputSchema: buildMedOutputSchema,
    });

    const composed = composeWithSubHook(parentConfig, subHook);
    const prompt = composed.buildSystemPrompt();

    expect(prompt).toContain('Pharmacology Rules');
    expect(prompt).toContain('Drug interaction cards must list affected enzymes');
    // Parent domain rules should also be present
    expect(prompt).toContain(MED_DOMAIN_HOOK.specializedRules.slice(0, 50));
  });

  it('preserves parent zodSchema', () => {
    const parentConfig = makeParentConfig({
      domainHook: MED_DOMAIN_HOOK,
      buildOutputSchema: buildMedOutputSchema,
    });
    const composed = composeWithSubHook(parentConfig, makeMockSubHook());

    expect(composed.zodSchema).toBe(parentConfig.zodSchema);
  });

  it('preserves parent validateAndFilter', () => {
    const parentConfig = makeParentConfig({
      domainHook: MED_DOMAIN_HOOK,
      buildOutputSchema: buildMedOutputSchema,
    });
    const composed = composeWithSubHook(parentConfig, makeMockSubHook());

    expect(composed.validateAndFilter).toBe(parentConfig.validateAndFilter);
  });

  it('preserves parent buildUserMessage', () => {
    const parentConfig = makeParentConfig({
      domainHook: MED_DOMAIN_HOOK,
      buildOutputSchema: buildMedOutputSchema,
    });
    const composed = composeWithSubHook(parentConfig, makeMockSubHook());

    expect(composed.buildUserMessage).toBe(parentConfig.buildUserMessage);
  });

  it('preserves parent promptVersion', () => {
    const parentConfig = makeParentConfig({
      domainHook: MED_DOMAIN_HOOK,
      buildOutputSchema: buildMedOutputSchema,
    });
    const composed = composeWithSubHook(parentConfig, makeMockSubHook());

    expect(composed.promptVersion).toBe('2.0.0');
  });

  it('throws when hookMeta is missing', () => {
    const parentConfig = makeParentConfig(undefined);

    expect(() => composeWithSubHook(parentConfig, makeMockSubHook())).toThrow(
      'Domain does not support sub-hooks (missing hookMeta)',
    );
  });

  it('produces a different prompt than the parent alone', () => {
    const parentConfig = makeParentConfig({
      domainHook: MED_DOMAIN_HOOK,
      buildOutputSchema: buildMedOutputSchema,
    });
    const parentPrompt = parentConfig.buildSystemPrompt();

    const subHook = makeMockSubHook({
      specializedRules: '## Unique Pharmacology Content\nThis text appears only in sub-hook.',
    });
    const composed = composeWithSubHook(parentConfig, subHook);
    const composedPrompt = composed.buildSystemPrompt();

    expect(composedPrompt).not.toBe(parentPrompt);
    expect(composedPrompt).toContain('Unique Pharmacology Content');
    expect(parentPrompt).not.toContain('Unique Pharmacology Content');
  });
});
