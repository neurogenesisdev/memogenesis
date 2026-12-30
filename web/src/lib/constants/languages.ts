export interface LanguageOption {
  label: string;
  code: string;
  hookKey: string;
  group: 'specialized' | 'popular';
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  // Specialized (have their own sub-hooks)
  { label: 'Japanese', code: 'ja', hookKey: 'ja', group: 'specialized' },
  { label: 'Chinese', code: 'zh', hookKey: 'zh', group: 'specialized' },
  { label: 'Korean', code: 'ko', hookKey: 'ko', group: 'specialized' },
  { label: 'Arabic', code: 'ar', hookKey: 'ar', group: 'specialized' },
  { label: 'Russian', code: 'ru', hookKey: 'ru', group: 'specialized' },
  // Popular (use the default/generic hook)
  { label: 'Spanish', code: 'es', hookKey: 'default', group: 'popular' },
  { label: 'French', code: 'fr', hookKey: 'default', group: 'popular' },
  { label: 'German', code: 'de', hookKey: 'default', group: 'popular' },
  { label: 'Italian', code: 'it', hookKey: 'default', group: 'popular' },
  { label: 'Portuguese', code: 'pt', hookKey: 'default', group: 'popular' },
  { label: 'Dutch', code: 'nl', hookKey: 'default', group: 'popular' },
  { label: 'Polish', code: 'pl', hookKey: 'default', group: 'popular' },
  { label: 'Turkish', code: 'tr', hookKey: 'default', group: 'popular' },
  { label: 'Hindi', code: 'hi', hookKey: 'default', group: 'popular' },
  { label: 'Vietnamese', code: 'vi', hookKey: 'default', group: 'popular' },
  { label: 'Thai', code: 'th', hookKey: 'default', group: 'popular' },
  { label: 'Indonesian', code: 'id', hookKey: 'default', group: 'popular' },
  { label: 'Swedish', code: 'sv', hookKey: 'default', group: 'popular' },
  { label: 'Czech', code: 'cs', hookKey: 'default', group: 'popular' },
  { label: 'Greek', code: 'el', hookKey: 'default', group: 'popular' },
];

export function getLanguageOption(code: string): LanguageOption | undefined {
  return LANGUAGE_OPTIONS.find((l) => l.code === code);
}

export function getHookKeyForCode(code: string): string {
  return getLanguageOption(code)?.hookKey ?? 'default';
}

/** BCP-47 validation regex (matches backend Bcp47Schema) */
export const BCP47_PATTERN = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/;
