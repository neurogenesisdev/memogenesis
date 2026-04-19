# Flashcard Tools — Browser Extension
Thin capture shim for the **Memogenesis** ecosystem: captures web content and hands off to the web app via URL params. Makes **zero API calls**.

## Current Status
- **Phase**: Phase 2 (Enhanced Capture) — storage handoff, code-block detection, auto-domain hints, popup settings
- **Web App Target**: driven by `WXT_WEB_APP_URL` env var (`.env` default: staging); `host_permissions` derived from same constant
- **Start of session**: Read `memogenesis-vault/sessions/_index.md` for recent context

## CRITICAL Constraints
- **NEVER** make API calls to the backend — extension is a capture shim only
- **NEVER** store user credentials or auth tokens
- **NEVER** track browsing behavior or collect telemetry
- **ALWAYS** delegate tab creation to background script (content scripts never open tabs directly)
- **ALWAYS** validate selection ≥ 10 characters before showing floating button

## Commands
```bash
npm run dev                    # WXT dev server (Chrome)
npm run dev:firefox            # WXT dev server (Firefox MV3)
npm run build                  # Production build (Chrome MV3)
npm run build:firefox          # Production build (Firefox MV3)
npm run test                   # Vitest unit tests
npm run typecheck              # tsc --noEmit
npm run lint:fix               # eslint src/ --fix
```

## Tech Stack
- Framework: WXT v0.20.x (Manifest V3)
- UI: React 19 via `@wxt-dev/module-react`
- Styling: Tailwind CSS v4
- Build: Vite (via WXT)
- Testing: Vitest
- Shadow DOM: WXT `createShadowRootUi`

## Project Structure
```
src/
├── entrypoints/
│   ├── content.ts              # Selection detection + floating button (Shadow DOM) + capture-large dispatch
│   ├── content-bridge.content.ts  # Runs on {WEB_APP_URL}/*; reads ?capture_key, dispatches CustomEvent to web app
│   ├── background.ts           # Service worker: context menu, shortcuts, messaging, storage+alarm TTL
│   └── popup/
│       ├── index.html
│       ├── App.tsx             # Popup UI (React): domain picker + floating-button toggle
│       └── main.tsx
├── components/
├── lib/
│   ├── constants.ts            # WEB_APP_URL, byte limits, event names, AVAILABLE_DOMAINS
│   ├── url-builder.ts          # Small-payload URL construction + encoding
│   ├── domain-hints.ts         # Hostname → domain (22 anchored patterns)
│   ├── selection.ts            # extractSelection() — text/code mode + language hint
│   ├── storage.ts              # Session (capture payloads) + sync (settings) wrappers
│   └── messaging.ts            # @webext-core/messaging typed protocol
├── assets/                     # Icons (16, 32, 48, 128px)
├── public/                     # Static assets served by extension
└── styles/
tests/unit/                     # constants, url-builder, domain-hints, selection, storage
docs/architecture.md
.env                            # WXT_WEB_APP_URL — staging default (committed)
.env.*.local                    # local overrides (gitignored)
```

## Architecture
```
User selects text → Content script detects selection (≥10 chars)
    → Floating button appears (Shadow DOM, 150ms fade-in)
    → Click sends message to background
    → Background builds URL via url-builder.ts
    → browser.tabs.create({ url }) opens web app
```

Three capture paths, all delegating to background; each branches on payload size:
1. **Floating button**: Content script → `{ type: 'open-handoff' }` (small) OR `{ type: 'capture-large' }` (> 2 KB) → background
2. **Context menu**: `browser.contextMenus.onClicked` → background branches in place (always `mode: "text"`, no code detection on this path)
3. **Keyboard shortcut**: `browser.commands.onCommand` → background asks content script for selection → background branches in place

Large-payload handoff path:
- Background generates UUID, stores payload in `browser.storage.session` under `memogenesis-capture:<uuid>`, opens `?capture_key=<uuid>`, and schedules a `browser.alarms` cleanup after `CAPTURE_TTL_MS`.
- `content-bridge.ts` (web-app-only content script) reads `?capture_key`, fetches the payload via `@webext-core/messaging`, and dispatches `memogenesis-capture` (CustomEvent) every 200 ms up to 5 s until the web app acks with `memogenesis-capture-ack`.

## Boundaries

### Ask First
- Adding new permissions to manifest
- Changing WEB_APP_URL for production

### Never
- Store credentials or auth tokens
- Make API calls to backend
- Track browsing behavior
- Use `window.open()` from content scripts (delegate to background)

## Session Completion
1. `npm run typecheck` — must pass
2. `npm run lint:fix` — no warnings
3. `npm run test` — all tests pass
4. `npx wxt build` — successful build
5. Create vault session note via `/session-end`
6. Update `docs/architecture.md` if structure changed
7. **Commit and push**
