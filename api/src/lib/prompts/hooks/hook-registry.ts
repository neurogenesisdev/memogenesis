/**
 * Hook Registry
 *
 * Central registry for all domain hooks and language sub-hooks.
 * Keyed by "domain:hookKey" for O(1) lookup.
 */

import type { DomainHook, MismatchWarning } from './types';
import { detectAllLanguages } from './detection';
import { JA_HOOK } from './lang/ja';
import { ZH_HOOK } from './lang/zh';
import { KO_HOOK } from './lang/ko';
import { RU_HOOK } from './lang/ru';
import { AR_HOOK } from './lang/ar';
import { DEFAULT_LANG_HOOK } from './lang/default';
import { GENERAL_DOMAIN_HOOK } from './general/general-domain-hook';
import { MEM_DOMAIN_HOOK } from './mem/mem-domain-hook';
import { SKILL_DOMAIN_HOOK } from './skill/skill-domain-hook';
import { ARTS_DOMAIN_HOOK } from './arts/arts-domain-hook';
import { ARTS_MUSIC_THEORY_HOOK } from './arts/arts-music-theory-hook';
import { LAW_DOMAIN_HOOK } from './law/law-domain-hook';
import { MED_DOMAIN_HOOK } from './med/med-domain-hook';
import { MED_PHARMACOLOGY_HOOK } from './med/med-pharmacology-hook';
import { MED_PATHOLOGY_HOOK } from './med/med-pathology-hook';
import { MED_ANATOMY_HOOK } from './med/med-anatomy-hook';
import { FIN_DOMAIN_HOOK } from './fin/fin-domain-hook';
import { FIN_EXAM_PREP_HOOK } from './fin/fin-exam-prep-hook';
import { STEM_CS_DOMAIN_HOOK } from './stem-cs/stem-cs-domain-hook';
import { STEM_M_DOMAIN_HOOK } from './stem-m/stem-m-domain-hook';
import { STEM_M_STATISTICS_HOOK } from './stem-m/stem-m-statistics-hook';
import { STEM_M_PROOFS_HOOK } from './stem-m/stem-m-proofs-hook';

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

const registry = new Map<string, DomainHook>();

function registerHook(hook: DomainHook): void {
  const key = `${hook.domain}:${hook.hookKey}`;
  registry.set(key, hook);
}

// Register all hooks
registerHook(JA_HOOK);
registerHook(ZH_HOOK);
registerHook(KO_HOOK);
registerHook(RU_HOOK);
registerHook(AR_HOOK);
registerHook(DEFAULT_LANG_HOOK);
registerHook(GENERAL_DOMAIN_HOOK);
registerHook(MEM_DOMAIN_HOOK);
registerHook(SKILL_DOMAIN_HOOK);
registerHook(ARTS_DOMAIN_HOOK);
registerHook(ARTS_MUSIC_THEORY_HOOK);
registerHook(LAW_DOMAIN_HOOK);
registerHook(MED_DOMAIN_HOOK);
registerHook(MED_PHARMACOLOGY_HOOK);
registerHook(MED_PATHOLOGY_HOOK);
registerHook(MED_ANATOMY_HOOK);
registerHook(FIN_DOMAIN_HOOK);
registerHook(FIN_EXAM_PREP_HOOK);
registerHook(STEM_CS_DOMAIN_HOOK);
registerHook(STEM_M_DOMAIN_HOOK);
registerHook(STEM_M_STATISTICS_HOOK);
registerHook(STEM_M_PROOFS_HOOK);

// ---------------------------------------------------------------------------
// Lookup
// ---------------------------------------------------------------------------

/**
 * Look up a hook by domain and key.
 * Throws if not found — invalid hook_key is a bad request.
 */
export function getHook(domain: string, hookKey: string): DomainHook {
  const key = `${domain}:${hookKey}`;
  const hook = registry.get(key);
  if (!hook) {
    const available = getHookOptionsForUI(domain).map((h) => h.key);
    throw new Error(
      `Hook not found: '${hookKey}' for domain '${domain}'. Available: ${available.join(', ')}`,
    );
  }
  return hook;
}

/**
 * Get available hook options for a domain, sorted by key for stable UI ordering.
 */
export function getHookOptionsForUI(domain: string): Array<{ key: string; displayName: string }> {
  const prefix = `${domain}:`;
  const options: Array<{ key: string; displayName: string }> = [];

  for (const [registryKey, hook] of registry) {
    if (registryKey.startsWith(prefix)) {
      options.push({ key: hook.hookKey, displayName: hook.displayName });
    }
  }

  return options.sort((a, b) => a.key.localeCompare(b.key));
}

// ---------------------------------------------------------------------------
// Content detection mismatch
// ---------------------------------------------------------------------------

/**
 * Detect if content suggests a different hook than the one selected.
 * Returns a MismatchWarning if the top detected language differs from
 * the selected hook with confidence above threshold, or null otherwise.
 */
export function detectHookMismatch(
  domain: string,
  selectedKey: string,
  content: string,
  threshold = 0.8,
): MismatchWarning | null {
  if (domain !== 'lang') return null; // Only LANG hooks have content detectors

  const detections = detectAllLanguages(content, 0.3);
  if (detections.length === 0) return null;

  const topDetection = detections[0]!;

  // Find if the selected hook's content detector agrees
  const selectedHook = registry.get(`${domain}:${selectedKey}`);
  if (!selectedHook?.contentDetector) return null;

  const selectedConfidence = selectedHook.contentDetector(content);

  // If the top detection is a different language with high confidence,
  // AND the selected hook's confidence is low, warn
  if (
    topDetection.langCode !== selectedKey &&
    topDetection.confidence > threshold &&
    selectedConfidence < threshold
  ) {
    return {
      selectedKey,
      suggestedKey: topDetection.langCode,
      confidence: topDetection.confidence,
      message: `Content appears to be ${topDetection.langCode} (confidence: ${topDetection.confidence.toFixed(2)}) but hook '${selectedKey}' was selected.`,
    };
  }

  return null;
}
