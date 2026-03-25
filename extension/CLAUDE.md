# Flashcard Tools — Browser Extension
Thin capture shim for the **Memogenesis** ecosystem: captures web content and hands off to the web app via URL params. Makes **zero API calls**.

## Current Status
- **Phase**: Phase 1 (Core Capture) — text selection, floating button, context menu, keyboard shortcut
- **Web App Target**: https://memogenesis-web-staging.luiswgordon.workers.dev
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
│   ├── content.ts              # Selection detection + floating button (Shadow DOM)
│   ├── background.ts           # Service worker: context menu, shortcuts, messaging
│   └── popup/
│       ├── index.html
│       ├── App.tsx             # Popup UI (React)
│       └── main.tsx
├── components/
├── lib/
│   ├── constants.ts            # WEB_APP_URL, limits
│   └── url-builder.ts          # Web app URL construction + encoding
├── assets/                     # Icons (16, 32, 48, 128px)
├── public/                     # Static assets served by extension
└── styles/
tests/unit/                     # url-builder, constants tests
docs/architecture.md
```

## Architecture
```
User selects text → Content script detects selection (≥10 chars)
    → Floating button appears (Shadow DOM, 150ms fade-in)
    → Click sends message to background
    → Background builds URL via url-builder.ts
    → browser.tabs.create({ url }) opens web app
```

Three capture paths, all delegating to background:
1. **Floating button**: Content script → `{ type: 'open-handoff' }` → background
2. **Context menu**: `browser.contextMenus.onClicked` → background builds URL
3. **Keyboard shortcut**: `browser.commands.onCommand` → background asks content script for selection → builds URL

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
