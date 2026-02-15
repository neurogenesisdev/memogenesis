/**
 * Enhancement prompt registry.
 *
 * Maps each domain to its enhancement prompt config (buildSystemPrompt,
 * buildUserMessage, promptVersion). Falls back to generic enhance prompt.
 */
import type { CardDomain } from '../../validation/cards';

import {
  buildEnhanceSystemPrompt,
  buildEnhanceUserMessage,
  ENHANCE_PROMPT_VERSION,
} from './enhance-v1.2.0';
import {
  buildEnhanceLangSystemPrompt,
  buildEnhanceLangUserMessage,
  ENHANCE_LANG_PROMPT_VERSION,
} from './enhance-lang-v1.2.0';
import {
  buildEnhanceGeneralSystemPrompt,
  buildEnhanceGeneralUserMessage,
  ENHANCE_GENERAL_PROMPT_VERSION,
} from './enhance-general-v1.2.0';
import {
  buildEnhanceMedSystemPrompt,
  buildEnhanceMedUserMessage,
  ENHANCE_MED_PROMPT_VERSION,
} from './enhance-med-v1.2.0';
import {
  buildEnhanceStemMSystemPrompt,
  buildEnhanceStemMUserMessage,
  ENHANCE_STEM_M_PROMPT_VERSION,
} from './enhance-stem-m-v1.2.0';
import {
  buildEnhanceStemCSSystemPrompt,
  buildEnhanceStemCSUserMessage,
  ENHANCE_STEM_CS_PROMPT_VERSION,
} from './enhance-stem-cs-v1.2.0';
import {
  buildEnhanceFinSystemPrompt,
  buildEnhanceFinUserMessage,
  ENHANCE_FIN_PROMPT_VERSION,
} from './enhance-fin-v1.2.0';
import {
  buildEnhanceLawSystemPrompt,
  buildEnhanceLawUserMessage,
  ENHANCE_LAW_PROMPT_VERSION,
} from './enhance-law-v1.2.0';
import {
  buildEnhanceArtsSystemPrompt,
  buildEnhanceArtsUserMessage,
  ENHANCE_ARTS_PROMPT_VERSION,
} from './enhance-arts-v1.2.0';
import {
  buildEnhanceSkillSystemPrompt,
  buildEnhanceSkillUserMessage,
  ENHANCE_SKILL_PROMPT_VERSION,
} from './enhance-skill-v1.2.0';
import {
  buildEnhanceMemSystemPrompt,
  buildEnhanceMemUserMessage,
  ENHANCE_MEM_PROMPT_VERSION,
} from './enhance-mem-v1.2.0';

export interface EnhancementPromptConfig {
  buildSystemPrompt: () => string;
  buildUserMessage: (
    cards: Array<{
      id: string;
      front: string;
      back: string;
      existing_tags: string[];
      existing_notes: string;
    }>,
    enhancements: {
      add_context: boolean;
      add_tags: boolean;
      fix_formatting: boolean;
    },
  ) => string;
  promptVersion: string;
}

const registry = new Map<CardDomain, EnhancementPromptConfig>();

registry.set('lang', {
  buildSystemPrompt: buildEnhanceLangSystemPrompt,
  buildUserMessage: buildEnhanceLangUserMessage,
  promptVersion: ENHANCE_LANG_PROMPT_VERSION,
});

registry.set('general', {
  buildSystemPrompt: buildEnhanceGeneralSystemPrompt,
  buildUserMessage: buildEnhanceGeneralUserMessage,
  promptVersion: ENHANCE_GENERAL_PROMPT_VERSION,
});

registry.set('med', {
  buildSystemPrompt: buildEnhanceMedSystemPrompt,
  buildUserMessage: buildEnhanceMedUserMessage,
  promptVersion: ENHANCE_MED_PROMPT_VERSION,
});

registry.set('stem-m', {
  buildSystemPrompt: buildEnhanceStemMSystemPrompt,
  buildUserMessage: buildEnhanceStemMUserMessage,
  promptVersion: ENHANCE_STEM_M_PROMPT_VERSION,
});

registry.set('stem-cs', {
  buildSystemPrompt: buildEnhanceStemCSSystemPrompt,
  buildUserMessage: buildEnhanceStemCSUserMessage,
  promptVersion: ENHANCE_STEM_CS_PROMPT_VERSION,
});

registry.set('fin', {
  buildSystemPrompt: buildEnhanceFinSystemPrompt,
  buildUserMessage: buildEnhanceFinUserMessage,
  promptVersion: ENHANCE_FIN_PROMPT_VERSION,
});

registry.set('law', {
  buildSystemPrompt: buildEnhanceLawSystemPrompt,
  buildUserMessage: buildEnhanceLawUserMessage,
  promptVersion: ENHANCE_LAW_PROMPT_VERSION,
});

registry.set('arts', {
  buildSystemPrompt: buildEnhanceArtsSystemPrompt,
  buildUserMessage: buildEnhanceArtsUserMessage,
  promptVersion: ENHANCE_ARTS_PROMPT_VERSION,
});

registry.set('skill', {
  buildSystemPrompt: buildEnhanceSkillSystemPrompt,
  buildUserMessage: buildEnhanceSkillUserMessage,
  promptVersion: ENHANCE_SKILL_PROMPT_VERSION,
});

registry.set('mem', {
  buildSystemPrompt: buildEnhanceMemSystemPrompt,
  buildUserMessage: buildEnhanceMemUserMessage,
  promptVersion: ENHANCE_MEM_PROMPT_VERSION,
});

const genericFallback: EnhancementPromptConfig = {
  buildSystemPrompt: buildEnhanceSystemPrompt,
  buildUserMessage: buildEnhanceUserMessage,
  promptVersion: ENHANCE_PROMPT_VERSION,
};

/**
 * Get enhancement config for a domain.
 * Falls back to generic enhance prompt for unknown domains.
 */
export function getEnhancementConfig(domain: CardDomain): EnhancementPromptConfig {
  return registry.get(domain) ?? genericFallback;
}
