/** Web app URL — update per environment */
export const WEB_APP_URL =
  "https://memogenesis-web-staging.luiswgordon.workers.dev";

/** Maximum bytes for content in URL params (Phase 1 truncation) */
export const MAX_URL_CONTENT_BYTES = 2048;

/** Minimum characters for a valid selection */
export const MIN_SELECTION_CHARS = 10;

/** Restricted page URL prefixes (content scripts don't inject here) */
export const RESTRICTED_PREFIXES = [
  "chrome://",
  "chrome-extension://",
  "about:",
  "edge://",
  "moz-extension://",
];
