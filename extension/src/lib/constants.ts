/**
 * Web app URL — sourced from `WXT_WEB_APP_URL` env var at build time.
 *
 * Set per-mode via dotenv files:
 *   - `.env`              (committed) — staging default
 *   - `.env.production`   (committed when known) — production URL
 *   - `.env.*.local`      (gitignored) — local overrides / secrets
 *
 * Referenced in: wxt.config.ts (host_permissions), content-bridge matches,
 * url-builder (handoff target).
 */
export const WEB_APP_URL: string =
  import.meta.env.WXT_WEB_APP_URL ??
  "https://memogenesis-web-staging.luiswgordon.workers.dev";

/** Maximum bytes for content in URL params (Phase 1 truncation) */
export const MAX_URL_CONTENT_BYTES = 2048;

/** Maximum bytes for content via storage handoff (Phase 2) — 100KB */
export const MAX_STORAGE_CONTENT_BYTES = 102_400;

/** TTL for stored capture payloads — alarm-based cleanup (MV3 SW-safe) */
export const CAPTURE_TTL_MS = 5 * 60 * 1000;

/** CustomEvent name: background → page for capture payload delivery */
export const CAPTURE_DATA_EVENT = "memogenesis-capture";

/** CustomEvent name: page → background ack after payload consumed */
export const CAPTURE_ACK_EVENT = "memogenesis-capture-ack";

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

/** Backend-supported domains — used by the popup domain picker. */
export const AVAILABLE_DOMAINS = [
  { value: "general", label: "General" },
  { value: "lang", label: "Language learning" },
  { value: "med", label: "Medical" },
  { value: "fin", label: "Finance" },
  { value: "law", label: "Law" },
  { value: "arts", label: "Arts" },
  { value: "stem-cs", label: "Computer science" },
  { value: "stem-m", label: "Mathematics" },
  { value: "skill", label: "Skills" },
  { value: "mem", label: "Memory techniques" },
] as const;
