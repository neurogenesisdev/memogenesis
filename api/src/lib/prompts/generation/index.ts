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
  buildSystemPrompt: (options?: { isDirective?: boolean }) => string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  buildUserMessage: (content: string, options: any, languageInstruction?: string, directiveOptions?: { isDirective?: boolean }) => string;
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
  buildSystemPrompt: (opts) => buildMasterPrompt(GENERAL_DOMAIN_HOOK, undefined, buildGeneralOutputSchema(), opts),
  buildUserMessage: (content, options, langInst, dirOpts) => buildGeneralUserMessage(content, options, langInst, dirOpts),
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
  buildSystemPrompt: (opts) => buildMasterPrompt(MED_DOMAIN_HOOK, undefined, buildMedOutputSchema(), opts),
  buildUserMessage: (content, options, langInst, dirOpts) => buildMedUserMessage(content, options, langInst, dirOpts),
  promptVersion: '2.0.0',
  zodSchema: MedGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = MedGenerateOutputSchema.parse(output);
    return filterAndValidateMedCards(parsed);
  },
  hookMeta: { domainHook: MED_DOMAIN_HOOK, buildOutputSchema: buildMedOutputSchema },
});

registry.set('stem-m', {
  buildSystemPrompt: (opts) => buildMasterPrompt(STEM_M_DOMAIN_HOOK, undefined, buildStemMOutputSchema(), opts),
  buildUserMessage: (content, options, langInst, dirOpts) => buildStemMUserMessage(content, options, langInst, dirOpts),
  promptVersion: '2.0.0',
  zodSchema: StemMGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = StemMGenerateOutputSchema.parse(output);
    return filterAndValidateStemMCards(parsed);
  },
  hookMeta: { domainHook: STEM_M_DOMAIN_HOOK, buildOutputSchema: buildStemMOutputSchema },
});

registry.set('stem-cs', {
  buildSystemPrompt: (opts) => buildMasterPrompt(STEM_CS_DOMAIN_HOOK, undefined, buildStemCSOutputSchema(), opts),
  buildUserMessage: (content, options, langInst, dirOpts) => buildStemCSUserMessage(content, options, langInst, dirOpts),
  promptVersion: '2.0.0',
  zodSchema: StemCSGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = StemCSGenerateOutputSchema.parse(output);
    return filterAndValidateStemCSCards(parsed);
  },
  hookMeta: { domainHook: STEM_CS_DOMAIN_HOOK, buildOutputSchema: buildStemCSOutputSchema },
});

registry.set('fin', {
  buildSystemPrompt: (opts) => buildMasterPrompt(FIN_DOMAIN_HOOK, undefined, buildFinOutputSchema(), opts),
  buildUserMessage: (content, options, langInst, dirOpts) => buildFinUserMessage(content, options, langInst, dirOpts),
  promptVersion: '2.0.0',
  zodSchema: FinGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = FinGenerateOutputSchema.parse(output);
    return filterAndValidateFinCards(parsed);
  },
  hookMeta: { domainHook: FIN_DOMAIN_HOOK, buildOutputSchema: buildFinOutputSchema },
});

registry.set('law', {
  buildSystemPrompt: (opts) => buildMasterPrompt(LAW_DOMAIN_HOOK, undefined, buildLawOutputSchema(), opts),
  buildUserMessage: (content, options, langInst, dirOpts) => buildLawUserMessage(content, options, langInst, dirOpts),
  promptVersion: '2.0.0',
  zodSchema: LawGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = LawGenerateOutputSchema.parse(output);
    return filterAndValidateLawCards(parsed);
  },
  hookMeta: { domainHook: LAW_DOMAIN_HOOK, buildOutputSchema: buildLawOutputSchema },
});

registry.set('arts', {
  buildSystemPrompt: (opts) => buildMasterPrompt(ARTS_DOMAIN_HOOK, undefined, buildArtsOutputSchema(), opts),
  buildUserMessage: (content, options, langInst, dirOpts) => buildArtsUserMessage(content, options, langInst, dirOpts),
  promptVersion: '2.0.0',
  zodSchema: ArtsGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = ArtsGenerateOutputSchema.parse(output);
    return filterAndValidateArtsCards(parsed);
  },
  hookMeta: { domainHook: ARTS_DOMAIN_HOOK, buildOutputSchema: buildArtsOutputSchema },
});

registry.set('skill', {
  buildSystemPrompt: (opts) => buildMasterPrompt(SKILL_DOMAIN_HOOK, undefined, buildSkillOutputSchema(), opts),
  buildUserMessage: (content, options, langInst, dirOpts) => buildSkillUserMessage(content, options, langInst, dirOpts),
  promptVersion: '2.0.0',
  zodSchema: SkillGenerateOutputSchema,
  validateAndFilter: (output): FilterResult => {
    const parsed = SkillGenerateOutputSchema.parse(output);
    return filterAndValidateSkillCards(parsed);
  },
  hookMeta: { domainHook: SKILL_DOMAIN_HOOK, buildOutputSchema: buildSkillOutputSchema },
});

registry.set('mem', {
  buildSystemPrompt: (opts) => buildMasterPrompt(MEM_DOMAIN_HOOK, undefined, buildMemOutputSchema(), opts),
  buildUserMessage: (content, options, langInst, dirOpts) => buildMemUserMessage(content, options, langInst, dirOpts),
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
