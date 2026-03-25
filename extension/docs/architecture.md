# Architecture — Memogenesis Browser Extension

> Living document. Updated as the codebase evolves.

## Overview

Thin capture shim (zero API calls) built with WXT + React. Captures web content via text selection, context menu, or keyboard shortcut and hands off to the web app via URL params.

```
Browser page → Content script (selection detection)
                   → Floating button (Shadow DOM)
                   → Message to background service worker
                   → browser.tabs.create(webAppUrl + params)
```

## Entrypoints

| Entrypoint | Type | Match | Purpose |
|------------|------|-------|---------|
| `content.ts` | Content script | `<all_urls>` | Selection detection, floating button, message listener |
| `background.ts` | Service worker | — | Context menu, keyboard shortcut, tab creation, icon state |
| `popup/` | Popup | — | Logo, "Open Memogenesis" button, shortcut reminder |

## Message Protocol

| Type | Direction | Payload | Response |
|------|-----------|---------|----------|
| `get-selection` | background → content | `{}` | `{ text, sourceUrl, sourceTitle }` |
| `open-handoff` | content → background | `{ url, wasTruncated }` | — |

## URL Handoff Format

```
{WEB_APP_URL}/app/generate?content={encoded}&source_url={encoded}&source_title={encoded}&domain={optional}
```

Content truncated to 2KB in Phase 1. `domain` omitted if no saved preference.

## Icon States

- Colored: capturable pages (any page with content scripts)
- Greyed: restricted pages (`chrome://`, `about:`, `edge://`, `chrome-extension://`)
- Managed by background via `tabs.onActivated` + `tabs.onUpdated`
