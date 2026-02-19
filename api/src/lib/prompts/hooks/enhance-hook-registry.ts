/**
 * Enhancement Hook Registry
 *
 * Central registry for all enhancement domain hooks.
 * Keyed by domain string for O(1) lookup.
 * Separate from generation hook registry (different interface, no sub-hooks).
 */

import type { EnhancementDomainHook } from './types';
import { GENERAL_ENHANCE_HOOK } from './general/general-enhance-hook';
import { LANG_ENHANCE_HOOK } from './lang/lang-enhance-hook';
import { MED_ENHANCE_HOOK } from './med/med-enhance-hook';
import { FIN_ENHANCE_HOOK } from './fin/fin-enhance-hook';
import { STEM_CS_ENHANCE_HOOK } from './stem-cs/stem-cs-enhance-hook';
import { STEM_M_ENHANCE_HOOK } from './stem-m/stem-m-enhance-hook';
import { LAW_ENHANCE_HOOK } from './law/law-enhance-hook';
import { ARTS_ENHANCE_HOOK } from './arts/arts-enhance-hook';
import { SKILL_ENHANCE_HOOK } from './skill/skill-enhance-hook';
import { MEM_ENHANCE_HOOK } from './mem/mem-enhance-hook';

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

const registry = new Map<string, EnhancementDomainHook>();

function registerEnhanceHook(hook: EnhancementDomainHook): void {
  registry.set(hook.domain, hook);
}

// Register all enhancement hooks
registerEnhanceHook(GENERAL_ENHANCE_HOOK);
registerEnhanceHook(LANG_ENHANCE_HOOK);
registerEnhanceHook(MED_ENHANCE_HOOK);
registerEnhanceHook(FIN_ENHANCE_HOOK);
registerEnhanceHook(STEM_CS_ENHANCE_HOOK);
registerEnhanceHook(STEM_M_ENHANCE_HOOK);
registerEnhanceHook(LAW_ENHANCE_HOOK);
registerEnhanceHook(ARTS_ENHANCE_HOOK);
registerEnhanceHook(SKILL_ENHANCE_HOOK);
registerEnhanceHook(MEM_ENHANCE_HOOK);

// ---------------------------------------------------------------------------
// Lookup
// ---------------------------------------------------------------------------

/**
 * Look up an enhancement hook by domain.
 * Returns undefined if not found (caller falls back to generic prompt).
 */
export function getEnhanceHook(domain: string): EnhancementDomainHook | undefined {
  return registry.get(domain);
}
