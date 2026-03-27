/**
 * Static map of BCP-47 codes to English display names.
 * Deterministic — no runtime Intl dependency.
 * Unknown codes fall back to the raw code itself.
 */
const LANGUAGE_NAMES: Record<string, string> = {
  ja: 'Japanese',
  zh: 'Chinese',
  ko: 'Korean',
  ar: 'Arabic',
  ru: 'Russian',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  nl: 'Dutch',
  pl: 'Polish',
  tr: 'Turkish',
  hi: 'Hindi',
  vi: 'Vietnamese',
  th: 'Thai',
  id: 'Indonesian',
  sv: 'Swedish',
  cs: 'Czech',
  el: 'Greek',
};

export function getLanguageDisplayName(code: string): string {
  return LANGUAGE_NAMES[code] ?? code;
}
