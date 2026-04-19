# Architecture — Memogenesis Browser Extension

> Living document. Updated as the codebase evolves.

## Overview

Thin capture shim (zero API calls) built with WXT + React. Captures web content via text selection, context menu, or keyboard shortcut and hands off to the web app in one of two ways:

- **URL-param handoff** for content ≤ 2 KB (Phase 1, still primary path)
- **Storage handoff** (`?capture_key=<uuid>`) for content > 2 KB, up to 100 KB (Phase 2)

```
Browser page → Content script (selection detection)
                 → Floating button (Shadow DOM)
                 → Message to background service worker
                 ├── small payload: browser.tabs.create(webAppUrl + encoded params)
                 └── large payload: browser.storage.session.set({ key → payload })
                                    → browser.tabs.create(webAppUrl + ?capture_key)
                                    → browser.alarms.create(TTL cleanup)
                                    → content-bridge on web-app page reads payload
                                    → dispatches CustomEvent to web app
                                    → web app acks → content-bridge clears storage
```

## Entrypoints

| Entrypoint | Type | Match | Purpose |
|------------|------|-------|---------|
| `content.ts` | Content script | `<all_urls>` | Selection detection, floating button, `get-selection` handler, `capture-large` dispatch |
| `content-bridge.content.ts` | Content script | `${WEB_APP_URL}/*` | Reads `?capture_key` → fetches payload from background → dispatches CustomEvent to the web app → acks + retry dispatch loop |
| `background.ts` | Service worker | — | Context menu, keyboard shortcut, tab creation, icon state, storage-handoff orchestration, `browser.alarms` TTL cleanup, `@webext-core/messaging` handlers |
| `popup/` | Popup | — | Logo, "Open Memogenesis" button, shortcut reminder, domain picker, floating-button toggle |

## Lib Modules

| Module | Purpose |
|--------|---------|
| `lib/constants.ts` | `WEB_APP_URL` (from `WXT_WEB_APP_URL`), byte limits, event names, `AVAILABLE_DOMAINS` |
| `lib/url-builder.ts` | Small-payload URL assembly (`?content=…&mode=…&language_hint=…`) |
| `lib/domain-hints.ts` | 22 hostname → domain patterns, anchored matching |
| `lib/selection.ts` | `extractSelection()` — text / code mode detection + language hint |
| `lib/storage.ts` | `storeCapturePayload` / `getCapturePayload` / `deleteCapturePayload` (session), `getSettings` / `saveSettings` (sync), `initSessionStorageAccess` |
| `lib/messaging.ts` | `@webext-core/messaging` typed protocol for content-bridge ↔ background |

## Message Protocol

### Raw `browser.runtime` messages (Phase 1 + Phase 2 small path)

| Type | Direction | Payload | Response |
|------|-----------|---------|----------|
| `get-selection` | background → content | `{}` | `{ text, mode, languageHint, sourceUrl, sourceTitle, domain }` |
| `open-handoff` | content → background | `{ url, wasTruncated }` | — |
| `capture-large` | content → background | `{ content, sourceUrl, sourceTitle, domain, mode, languageHint, ttlMs }` | — |

### Typed `@webext-core/messaging` protocol (Phase 2 large path)

| Key | Direction | Payload | Response |
|-----|-----------|---------|----------|
| `get-capture` | content-bridge → background | `{ captureKey }` | `CapturePayload \| null` |
| `ack-capture` | content-bridge → background | `{ captureKey }` | — |

### DOM CustomEvents (content-bridge ↔ web app)

| Event | Dispatched by | Listened by | Detail |
|-------|---------------|-------------|--------|
| `memogenesis-capture` | content-bridge (retries every 200 ms for up to 5 s) | web app `GenerateForm` | `{ captureKey, payload }` |
| `memogenesis-capture-ack` | web app | content-bridge | `{ captureKey }` |

## URL Handoff Formats

### Small payload (≤ 2 KB)

```
{WEB_APP_URL}/app/generate
  ?content={encoded}
  &source_url={encoded}
  &source_title={encoded}
  &domain={optional}
  &mode=code             (optional — code-block selections only)
  &language_hint={lang}  (optional — when mode=code)
```

### Large payload (> 2 KB, capped at 100 KB)

```
{WEB_APP_URL}/app/generate?capture_key={uuid}
```

Payload retrieved separately via content-bridge → background messaging.

## Storage

- `browser.storage.session` — capture payloads keyed `memogenesis-capture:<uuid>`. Survive service-worker restarts within a single browser session. TTL enforced via `browser.alarms` (5 min default). `setAccessLevel("TRUSTED_AND_UNTRUSTED_CONTEXTS")` granted so content-bridge can participate.
- `browser.storage.sync` — user settings keyed `memogenesis-settings` (`defaultDomain`, `floatingButtonEnabled`).

## Settings

| Setting | Type | Default | Effect |
|---------|------|---------|--------|
| `defaultDomain` | string? | undefined | Used when hostname auto-detection misses |
| `floatingButtonEnabled` | boolean | `true` | Disables the selection floating button; keyboard shortcut still works |

Content script reacts to setting changes via `browser.storage.onChanged`.

## Auto-Domain Detection

`detectDomain(hostname)` in `lib/domain-hints.ts`. Anchored matching — `hostname === pattern || hostname.endsWith('.' + pattern)` — rejects substring false positives (`evilgithub.com` does not match `github.com`). Covers 22 hostnames across med / stem-cs / law / fin / lang / stem-m / arts. When auto-detect matches, it wins over the stored `defaultDomain`.

## Icon States

- Colored: capturable pages (any page with content scripts)
- Greyed: restricted pages (`chrome://`, `about:`, `edge://`, `chrome-extension://`, `moz-extension://`)
- Managed by background via `tabs.onActivated` + `tabs.onUpdated`

## Environment Configuration

`WEB_APP_URL` is derived from the `WXT_WEB_APP_URL` environment variable at build time via dotenv files:

- `.env` — staging (committed)
- `.env.production` — production override (committed when the production URL is decided)
- `.env.*.local` — local overrides (gitignored)

Accessed inside the function-form manifest in `wxt.config.ts` (`import.meta.env.WXT_WEB_APP_URL`) and at runtime via `WEB_APP_URL` re-exported from `src/lib/constants.ts`.
