/**
 * Generation prompt registry.
 *
 * Maps each non-LANG domain to its prompt config (buildSystemPrompt, buildUserMessage,
 * promptVersion, zodSchema, validateAndFilter). LANG is excluded — it uses the hook system.
 */
import type { z } from 'zod';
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
  buildSystemPrompt as buildMedSystemPrompt,
  buildUserMessage as buildMedUserMessage,
  PROMPT_VERSION as MED_PROMPT_VERSION,
} from './med-v1.2.0';
import {
  buildSystemPrompt as buildStemMSystemPrompt,
  buildUserMessage as buildStemMUserMessage,
  PROMPT_VERSION as STEM_M_PROMPT_VERSION,
} from './stem-m-v1.2.0';
import {
  buildSystemPrompt as buildStemCSSystemPrompt,
  buildUserMessage as buildStemCSUserMessage,
  PROMPT_VERSION as STEM_CS_PROMPT_VERSION,
} from './stem-cs-v1.2.0';
import {
  buildSystemPrompt as buildFinSystemPrompt,
  buildUserMessage as buildFinUserMessage,
  PROMPT_VERSION as FIN_PROMPT_VERSION,
} from './fin-v1.2.0';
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
  buildUserMessage: (content: string, options: any) => string;
  promptVersion: string;
  zodSchema: z.ZodTypeAny;
  validateAndFilter: (output: unknown) => FilterResult;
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
});

registry.set('med', {
  buildSystemPrompt: buildMedSystemPrompt,
  buildUserMessage: buildMedUserMessage,
  promptVersion: MED_PROMPT_VERSION,
  zodSchema: MedGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = MedGenerateOutputSchema.parse(output);
    return filterAndValidateMedCards(parsed);
  },
});

registry.set('stem-m', {
  buildSystemPrompt: buildStemMSystemPrompt,
  buildUserMessage: buildStemMUserMessage,
  promptVersion: STEM_M_PROMPT_VERSION,
  zodSchema: StemMGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = StemMGenerateOutputSchema.parse(output);
    return filterAndValidateStemMCards(parsed);
  },
});

registry.set('stem-cs', {
  buildSystemPrompt: buildStemCSSystemPrompt,
  buildUserMessage: buildStemCSUserMessage,
  promptVersion: STEM_CS_PROMPT_VERSION,
  zodSchema: StemCSGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = StemCSGenerateOutputSchema.parse(output);
    return filterAndValidateStemCSCards(parsed);
  },
});

registry.set('fin', {
  buildSystemPrompt: buildFinSystemPrompt,
  buildUserMessage: buildFinUserMessage,
  promptVersion: FIN_PROMPT_VERSION,
  zodSchema: FinGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = FinGenerateOutputSchema.parse(output);
    return filterAndValidateFinCards(parsed);
  },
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
});

/**
 * Get generation config for a non-LANG domain.
 * Returns undefined for 'lang' — LANG uses the hook system.
 */
export function getGenerationConfig(domain: CardDomain): GenerationPromptConfig | undefined {
  return registry.get(domain);
}
