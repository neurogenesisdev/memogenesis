/**
 * Deterministic hostname → domain mapping for auto-suggestion.
 * Anchored matching — never substring — to avoid `evilgithub.com` matching `github.com`.
 */

export type DomainHint =
  | "med"
  | "stem-cs"
  | "law"
  | "fin"
  | "lang"
  | "stem-m"
  | "arts";

interface HostnamePattern {
  pattern: string;
  domain: DomainHint;
}

const PATTERNS: readonly HostnamePattern[] = [
  { pattern: "pubmed.ncbi.nlm.nih.gov", domain: "med" },
  { pattern: "uptodate.com", domain: "med" },
  { pattern: "medscape.com", domain: "med" },
  { pattern: "nejm.org", domain: "med" },

  { pattern: "github.com", domain: "stem-cs" },
  { pattern: "stackoverflow.com", domain: "stem-cs" },
  { pattern: "developer.mozilla.org", domain: "stem-cs" },
  { pattern: "leetcode.com", domain: "stem-cs" },

  { pattern: "westlaw.com", domain: "law" },
  { pattern: "lexisnexis.com", domain: "law" },
  { pattern: "law.cornell.edu", domain: "law" },

  { pattern: "investopedia.com", domain: "fin" },
  { pattern: "sec.gov", domain: "fin" },
  { pattern: "bloomberg.com", domain: "fin" },

  { pattern: "jisho.org", domain: "lang" },
  { pattern: "wordreference.com", domain: "lang" },
  { pattern: "duolingo.com", domain: "lang" },
  { pattern: "tatoeba.org", domain: "lang" },

  { pattern: "mathworld.wolfram.com", domain: "stem-m" },
  { pattern: "math.stackexchange.com", domain: "stem-m" },

  { pattern: "metmuseum.org", domain: "arts" },
  { pattern: "imslp.org", domain: "arts" },
];

/**
 * Returns the domain hint for a hostname, or undefined when no pattern matches.
 * Match rule: exact equality OR hostname is a subdomain (`.pattern` suffix).
 */
export function detectDomain(hostname: string): DomainHint | undefined {
  const normalized = hostname.toLowerCase();
  for (const { pattern, domain } of PATTERNS) {
    if (normalized === pattern || normalized.endsWith(`.${pattern}`)) {
      return domain;
    }
  }
  return undefined;
}
