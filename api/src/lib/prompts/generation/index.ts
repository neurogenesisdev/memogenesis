/**
 * Generation prompt registry.
 *
 * Maps each non-LANG domain to its prompt config (buildSystemPrompt, buildUserMessage,
 * promptVersion, zodSchema, validateAndFilter). LANG is excluded — it uses the hook system.
 */
import type { z } from 'zod';
import type { DomainHook } from '../hooks/types';
import type { CardDomain } from '../../validation/cards';
import {
  GeneralGenerateOutputSchema,
  MedGenerateOutputSchema,
  StemMGenerateOutputSchema,
  StemCSGenerateOutputSchema,
  FinGenerateOutputSchema,
  LawGenerateOutputSchema,
  ArtsGenerateOutputSchema,
  SkillGenerateOutputSchema,
  MemGenerateOutputSchema,
} from '../../validation/cards';
import {
  filterAndValidateGeneralCards,
  filterAndValidateMedCards,
  filterAndValidateStemMCards,
  filterAndValidateStemCSCards,
  filterAndValidateFinCards,
  filterAndValidateLawCards,
  filterAndValidateArtsCards,
  filterAndValidateSkillCards,
  filterAndValidateMemCards,
} from '../../../services/cardValidator';

import { buildMasterPrompt } from '../hooks/master-base';
import {
  GENERAL_DOMAIN_HOOK,
  buildGeneralOutputSchema,
  buildGeneralUserMessage,
} from '../hooks/general/general-domain-hook';
import {
  MED_DOMAIN_HOOK,
  buildMedOutputSchema,
  buildMedUserMessage,
} from '../hooks/med/med-domain-hook';
import {
  STEM_M_DOMAIN_HOOK,
  buildStemMOutputSchema,
  buildStemMUserMessage,
} from '../hooks/stem-m/stem-m-domain-hook';
import {
  STEM_CS_DOMAIN_HOOK,
  buildStemCSOutputSchema,
  buildStemCSUserMessage,
} from '../hooks/stem-cs/stem-cs-domain-hook';
import {
  FIN_DOMAIN_HOOK,
  buildFinOutputSchema,
  buildFinUserMessage,
} from '../hooks/fin/fin-domain-hook';
import {
  LAW_DOMAIN_HOOK,
  buildLawOutputSchema,
  buildLawUserMessage,
} from '../hooks/law/law-domain-hook';
import {
  ARTS_DOMAIN_HOOK,
  buildArtsOutputSchema,
  buildArtsUserMessage,
} from '../hooks/arts/arts-domain-hook';
import {
  SKILL_DOMAIN_HOOK,
  buildSkillOutputSchema,
  buildSkillUserMessage,
} from '../hooks/skill/skill-domain-hook';
import {
  MEM_DOMAIN_HOOK,
  buildMemOutputSchema,
  buildMemUserMessage,
} from '../hooks/mem/mem-domain-hook';

export interface FilterResult {
  valid: unknown[];
  rejected: Array<{ card: unknown; errors: string[] }>;
  unsuitable: unknown[];
  warnings?: string[];
}

export interface GenerationPromptConfig {
  buildSystemPrompt: () => string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  buildUserMessage: (content: string, options: any, languageInstruction?: string) => string;
  promptVersion: string;
  zodSchema: z.ZodTypeAny;
  validateAndFilter: (output: unknown) => FilterResult;
  /** Hook metadata for sub-hook composition. Present on all hook-based domains. */
  hookMeta?: {
    domainHook: DomainHook;
    buildOutputSchema: (subHook?: DomainHook) => Record<string, unknown>;
  };
}

const registry = new Map<CardDomain, GenerationPromptConfig>();

registry.set('general', {
  buildSystemPrompt: () => buildMasterPrompt(GENERAL_DOMAIN_HOOK, undefined, buildGeneralOutputSchema()),
  buildUserMessage: buildGeneralUserMessage,
  promptVersion: '2.0.0',
  zodSchema: GeneralGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = GeneralGenerateOutputSchema.parse(output);
    const result = filterAndValidateGeneralCards(parsed);
    return { ...result, warnings: [] };
  },
  hookMeta: { domainHook: GENERAL_DOMAIN_HOOK, buildOutputSchema: buildGeneralOutputSchema },
});

registry.set('med', {
  buildSystemPrompt: () => buildMasterPrompt(MED_DOMAIN_HOOK, undefined, buildMedOutputSchema()),
  buildUserMessage: buildMedUserMessage,
  promptVersion: '2.0.0',
  zodSchema: MedGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = MedGenerateOutputSchema.parse(output);
    return filterAndValidateMedCards(parsed);
  },
  hookMeta: { domainHook: MED_DOMAIN_HOOK, buildOutputSchema: buildMedOutputSchema },
});

registry.set('stem-m', {
  buildSystemPrompt: () => buildMasterPrompt(STEM_M_DOMAIN_HOOK, undefined, buildStemMOutputSchema()),
  buildUserMessage: buildStemMUserMessage,
  promptVersion: '2.0.0',
  zodSchema: StemMGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = StemMGenerateOutputSchema.parse(output);
    return filterAndValidateStemMCards(parsed);
  },
  hookMeta: { domainHook: STEM_M_DOMAIN_HOOK, buildOutputSchema: buildStemMOutputSchema },
});

registry.set('stem-cs', {
  buildSystemPrompt: () => buildMasterPrompt(STEM_CS_DOMAIN_HOOK, undefined, buildStemCSOutputSchema()),
  buildUserMessage: buildStemCSUserMessage,
  promptVersion: '2.0.0',
  zodSchema: StemCSGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = StemCSGenerateOutputSchema.parse(output);
    return filterAndValidateStemCSCards(parsed);
  },
  hookMeta: { domainHook: STEM_CS_DOMAIN_HOOK, buildOutputSchema: buildStemCSOutputSchema },
});

registry.set('fin', {
  buildSystemPrompt: () => buildMasterPrompt(FIN_DOMAIN_HOOK, undefined, buildFinOutputSchema()),
  buildUserMessage: buildFinUserMessage,
  promptVersion: '2.0.0',
  zodSchema: FinGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = FinGenerateOutputSchema.parse(output);
    return filterAndValidateFinCards(parsed);
  },
  hookMeta: { domainHook: FIN_DOMAIN_HOOK, buildOutputSchema: buildFinOutputSchema },
});

registry.set('law', {
  buildSystemPrompt: () => buildMasterPrompt(LAW_DOMAIN_HOOK, undefined, buildLawOutputSchema()),
  buildUserMessage: buildLawUserMessage,
  promptVersion: '2.0.0',
  zodSchema: LawGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = LawGenerateOutputSchema.parse(output);
    return filterAndValidateLawCards(parsed);
  },
  hookMeta: { domainHook: LAW_DOMAIN_HOOK, buildOutputSchema: buildLawOutputSchema },
});

registry.set('arts', {
  buildSystemPrompt: () => buildMasterPrompt(ARTS_DOMAIN_HOOK, undefined, buildArtsOutputSchema()),
  buildUserMessage: buildArtsUserMessage,
  promptVersion: '2.0.0',
  zodSchema: ArtsGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = ArtsGenerateOutputSchema.parse(output);
    return filterAndValidateArtsCards(parsed);
  },
  hookMeta: { domainHook: ARTS_DOMAIN_HOOK, buildOutputSchema: buildArtsOutputSchema },
});

registry.set('skill', {
  buildSystemPrompt: () => buildMasterPrompt(SKILL_DOMAIN_HOOK, undefined, buildSkillOutputSchema()),
  buildUserMessage: buildSkillUserMessage,
  promptVersion: '2.0.0',
  zodSchema: SkillGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = SkillGenerateOutputSchema.parse(output);
    return filterAndValidateSkillCards(parsed);
  },
  hookMeta: { domainHook: SKILL_DOMAIN_HOOK, buildOutputSchema: buildSkillOutputSchema },
});

registry.set('mem', {
  buildSystemPrompt: () => buildMasterPrompt(MEM_DOMAIN_HOOK, undefined, buildMemOutputSchema()),
  buildUserMessage: buildMemUserMessage,
  promptVersion: '2.0.0',
  zodSchema: MemGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = MemGenerateOutputSchema.parse(output);
    return filterAndValidateMemCards(parsed);
  },
  hookMeta: { domainHook: MEM_DOMAIN_HOOK, buildOutputSchema: buildMemOutputSchema },
});

/**
 * Get generation config for a non-LANG domain.
 * Returns undefined for 'lang' — LANG uses the hook system.
 */
export function getGenerationConfig(domain: CardDomain): GenerationPromptConfig | undefined {
  return registry.get(domain);
}
