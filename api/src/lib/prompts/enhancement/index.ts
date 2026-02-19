/**
 * Enhancement prompt registry.
 *
 * All 10 domains are now migrated to the hook system.
 * Hook-migrated domains use buildMasterEnhancePrompt().
 * Falls back to generic enhance prompt for unknown domains.
 */
import type { CardDomain } from '../../validation/cards';

import {
  buildEnhanceSystemPrompt,
  buildEnhanceUserMessage as buildGenericEnhanceUserMessage,
  ENHANCE_PROMPT_VERSION,
} from './enhance-v1.2.0';
// All 10 domains migrated to hook system:
// GENERAL: general-enhance-hook.ts
// LANG: lang-enhance-hook.ts
// MED: med-enhance-hook.ts
// FIN: fin-enhance-hook.ts
// STEM-CS: stem-cs-enhance-hook.ts
// STEM-M: stem-m-enhance-hook.ts
// LAW: law-enhance-hook.ts
// ARTS: arts-enhance-hook.ts
// SKILL: skill-enhance-hook.ts
// MEM: mem-enhance-hook.ts
import { getEnhanceHook } from '../hooks/enhance-hook-registry';
import {
  buildMasterEnhancePrompt,
  buildEnhanceUserMessage as buildHookEnhanceUserMessage,
} from '../hooks/master-enhance-base';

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

const genericFallback: EnhancementPromptConfig = {
  buildSystemPrompt: buildEnhanceSystemPrompt,
  buildUserMessage: buildGenericEnhanceUserMessage,
  promptVersion: ENHANCE_PROMPT_VERSION,
};

/**
 * Get enhancement config for a domain.
 * All 10 domains use hook-based assembly. Falls back to generic enhance
 * prompt for unknown domains.
 */
export function getEnhancementConfig(domain: CardDomain): EnhancementPromptConfig {
  // Check hook system (all 10 domains registered)
  const hook = getEnhanceHook(domain);
  if (hook) {
    return {
      buildSystemPrompt: () => buildMasterEnhancePrompt(hook),
      buildUserMessage: (cards, enhancements) =>
        buildHookEnhanceUserMessage(hook, cards, enhancements),
      promptVersion: hook.promptVersion,
    };
  }

  // Generic fallback for unknown domains
  return genericFallback;
}
