# Flashcard Tools — Anki Flashcard Add-on
Python-based Anki add-on for AI-powered card generation and enhancement: create cards from content, add context, tags, formatting fixes, TTS, and images.

## Current Status
- **Phase**: Feature-complete + audit hardened (Session 26)
- **Backend**: https://flashcard-backend-staging.luiswgordon.workers.dev (Phases 1-7b complete)
- **Audit**: 11 findings implemented in Session 26 (F1, F3, F6, F7, F8, F10, F13, F14, F16, F17, F18, F19). See `docs/session-log.md` Session 26 for details.
- **Start of session**: Read the last 1-2 entries in `docs/session-log.md` for recent context. Also check PRD.md status line for cross-project progress.

## Next Session Tasks
1. **Manual smoke test** — Profile close → reopen → verify add-on re-initializes
2. **Manual smoke test** — Enhance 10+ cards → verify progress bar and cancel behavior
3. **Manual smoke test** — Generate with TTS → verify TTS preview temp files cleaned up

## CRITICAL Constraints
- **NEVER** store passwords — only JWT tokens
- **NEVER** modify cards without user confirmation
- **NEVER** make API calls during Anki sync
- **NEVER** block the main thread during API calls
- **NEVER** use `git clean` — it permanently deletes untracked files (audit docs, plans, configs). Use `git checkout -- .` to revert tracked file changes only.
- **NEVER** make code changes during a `/review` — reviews are read-only; report findings and stop.
- **ALWAYS** include `product_source: 'anki_addon'` in all API requests
- **ALWAYS** preserve original card content (enhancements are additive)
- **ALWAYS** support undo via Anki's checkpoint system

## Tech Stack
- Language: Python 3.9+ (Anki's bundled version)
- Anki Version: 2.1.50+ (PyQt6, updated add-on APIs)
- UI Framework: PyQt6 (Anki's native)
- HTTP Client: `requests` (bundled with Anki)
- Storage: Anki's built-in config system (`addon_manager.getConfig`)
- Testing: pytest + pytest-qt + requests-mock

## Backend API
The add-on consumes the Flashcard Tools Backend (see PRD.md for full contracts).

**Base URL**: `https://flashcard-backend-staging.luiswgordon.workers.dev`

### Endpoints Used
| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/auth/login` | POST | Initial authentication |
| `/auth/refresh` | POST | Token renewal |
| `/auth/me` | GET | Verify auth status |
| `/cards/generate` | POST | Generate new cards from content |
| `/cards/enhance` | POST | Enhance existing cards |
| `/assets/tts` | POST | Individual TTS generation |
| `/assets/tts/:cacheKey` | GET | Stream cached TTS audio |
| `/assets/image` | POST | Image search |

### Error Handling Contract
| Code | HTTP | Add-on Behavior |
|------|------|-----------------|
| `UNAUTHORIZED` | 401 | Clear stored token, show login dialog |
| `USAGE_EXCEEDED` | 402 | Show upgrade message, block action |
| `RATE_LIMITED` | 429 | Show toast, auto-retry after `retry_after` seconds (max 2 retries) |
| `INTERNAL_ERROR` | 500 | Show "Something went wrong" with `request_id` for support |

## Session Workflow
1. **Start**: Read @../../PRD.md (PRD 2) → identify current phase and acceptance criteria
2. **During**: Follow conventions below → implement against PRD requirements
3. **End**: Run Session Completion checklist below

## Commands
```bash
# Development setup
python -m venv venv
source venv/bin/activate        # Linux/Mac
venv\Scripts\activate           # Windows

# Install dev dependencies
pip install pytest pytest-qt requests-mock flake8 mypy

# Run tests
pytest tests/ -v

# Run tests with coverage
pytest tests/ --cov=src --cov-report=html

# Lint
flake8 src/
mypy src/

# Package for distribution
python tools/package.py         # Creates .ankiaddon file

# Install for development (symlink to Anki addons folder)
# Windows: mklink /J "%APPDATA%\Anki2\addons21\flashcard-anki" "C:\Users\luisw\projects\flashcard-tools\flashcard-anki"
# Linux/Mac: ln -s $(pwd) ~/Library/Application\ Support/Anki2/addons21/flashcard-anki
```

## Documentation
| Document | Purpose | Update Frequency |
|----------|---------|------------------|
| @../../PRD.md | Source of truth (full ecosystem, PRD 2 = this add-on) | When scope changes |
| @docs/architecture.md | Living system state for add-on | When structure changes |
| docs/session-log.md | Append-only session notes | Every session |
| README.md | Setup, commands, getting started | When setup/commands change |

**Rule**: If PRD.md and CLAUDE.md conflict, PRD.md wins. PRD lives at repo root: `../../PRD.md`

## Project Structure
```
flashcard-anki/
├── __init__.py              # Anki add-on entry point
├── config.json              # Default configuration
├── config.md                # Configuration documentation
├── pyproject.toml           # Python project config (linting, mypy settings)
├── conftest.py              # Root pytest config (path setup)
├── src/
│   ├── api/
│   │   ├── client.py        # HTTP client wrapper
│   │   ├── auth.py          # Authentication handling
│   │   ├── cards.py         # Card generation API
│   │   ├── endpoints.py     # Endpoint definitions
│   │   ├── enhance.py       # Card enhancement API
│   │   ├── generate_with_assets.py  # Generate + TTS/image orchestration
│   │   └── worker.py        # QThread background worker
│   ├── ui/
│   │   ├── constants.py     # Shared option lists (domains, styles, etc.)
│   │   └── dialogs/
│   │       ├── helpers.py   # Shared dialog utilities
│   │       ├── login.py     # Login dialog
│   │       ├── generate.py  # Card generation dialog
│   │       ├── review.py    # Card review/edit dialog
│   │       ├── enhance.py   # Enhancement options dialog
│   │       ├── settings.py  # Settings dialog
│   │       └── styles.py    # Card styles dialog
│   ├── generate/
│   │   └── processor.py     # Generation orchestration & note creation
│   ├── enhance/
│   │   ├── processor.py     # Enhancement orchestration
│   │   └── media.py         # Media file handling (TTS/images)
│   ├── styles/
│   │   └── stylesheet.py    # CSS stylesheet injection
│   ├── hooks.py             # Anki hook registrations
│   └── utils/
│       ├── config.py        # Configuration management (thread-safe)
│       ├── html_sections.py # Shared fc-section boundary finder
│       ├── logging.py       # Logging utilities
│       ├── sanitize.py      # HTML sanitizer for backend content
│       └── sync_guard.py    # Sync-in-progress flag (prevents API during sync)
├── tests/
│   ├── conftest.py
│   ├── helpers.py           # Test factories
│   ├── test_api.py
│   ├── test_enhance.py
│   ├── test_generate.py
│   ├── test_generate_processor.py
│   ├── test_generate_with_assets.py
│   ├── test_helpers.py
│   ├── test_media.py
│   ├── test_sanitize.py
│   ├── test_settings.py
│   └── test_styles.py
├── tools/
│   └── package.py           # Build script for .ankiaddon
├── docs/
│   ├── architecture.md
│   └── session-log.md
├── CLAUDE.md
└── README.md
```

## Code Conventions

### Python
- Python 3.9+ syntax (no walrus operator reliance, keep compatible with Anki's bundled Python)
- Type hints on all function signatures
- Use `TypedDict` for structured data, `dataclass` for internal models
- No `Any` except Anki runtime types (`mw`, `Note`, `Collection`, `Editor`) which lack type stubs. Use `# type: ignore[...]` comments on these lines.

### Naming
- Files: `snake_case.py`
- Classes: `PascalCase`
- Functions/variables: `snake_case`
- Constants: `UPPER_SNAKE_CASE`

### API Client
- All requests go through `src/api/client.py` (JSON via `request()`, binary via `download()`)
- Include `product_source: 'anki_addon'` in every request body
- Handle token refresh transparently (401 → refresh → retry)
- Proactive token refresh when within 30s of expiry (avoids guaranteed-failure round trip)
- `retry_after` capped at 60s (`_MAX_RETRY_AFTER`) — prevents server-controlled indefinite sleep
- Timeouts: 10s for auth, 60s for generate, 120s for enhance, 15s for TTS, 10s for images

### Anki Patterns
- Use `mw` (main window) sparingly — pass dependencies explicitly
- Use `QThread` or `create_task` for async API calls — never block main thread
- Register hooks in `hooks.py` — keep `__init__.py` minimal
- Use `mw.checkpoint("Generate Cards")` / `mw.checkpoint("Enhance Cards")` before modifications for undo support
- Access config via `mw.addonManager.getConfig(__name__)`
- Sync guard: `ApiWorker` checks `sync_guard.is_sync_in_progress()` before API calls — prevents conflicts with Anki sync
- Media downloads on background thread, `save_media_file()` + `col.update_note()` on main thread (see `enhance_and_download()` and `generate_with_assets()`)
- Temp file cleanup: use `destroyed` signal for QObject cleanup (e.g., `_TtsPlayButton._cleanup_temp()`)

### HTML & CSS Output
The add-on generates and processes structured HTML with semantic CSS classes. Both the backend prompts and the add-on's stylesheet must stay aligned.

- **Class prefix**: All classes use `fc-` prefix to avoid Anki style conflicts
- **Core structure**: `fc-front`, `fc-back` wrappers → `fc-section` blocks → `fc-heading` + `fc-content` children
- **Section types by domain**: `fc-meaning`, `fc-example`, `fc-notes`, `fc-meta`, `fc-formula`, `fc-code`, `fc-source`
- **Meta elements**: `fc-tag` (styled badges), `fc-register` (formality marking)
- **LANG-specific**: `fc-word` (primary term), `fc-reading` (furigana), `fc-jp` / `fc-en` (bilingual pairs)

### Furigana
- Use `<ruby>kanji<rt>reading</rt></ruby>` — native in Anki's WebView
- Annotate each kanji individually in compounds: `<ruby>食<rt>た</rt></ruby>べる`
- Only kanji get furigana — never hiragana, katakana, or romaji
- English side of cards never gets furigana

### Anki WebView CSS Constraints
- Anki renders cards in QtWebEngine (Chromium-based) on desktop, system WebView on mobile
- **ALWAYS** use CSS custom properties (`var(--fc-*)`) for colors/sizes — enables user theming
- **ALWAYS** support night mode via `.night_mode` parent selector
- **NEVER** use CSS features unsupported by AnkiDroid's older WebView (check caniuse for Android WebView 80+)
- **NEVER** use `@import` in injected stylesheets — Anki strips them
- Stylesheet injection is idempotent — uses marker comments for detection (`/* FC_STYLES_START */` / `/* FC_STYLES_END */`)
- The `FC_STYLESHEET` in `src/styles/stylesheet.py` is the single source of truth for all `fc-*` styles

### Stylesheet Injection
- `inject_stylesheet()` adds CSS to a note type's `css` field (not individual cards)
- `remove_stylesheet()` removes it cleanly between markers
- Always uses `mw.col.models.save()` after modification — this is an "ask first" operation
- `get_styled_notetypes()` queries which note types currently have styles injected

### Error Handling
- Network errors → show retry dialog with request details
- Auth errors → clear token, show login dialog
- API errors → show user-friendly message with `request_id`
- Never expose raw exception details to user

## Boundaries

### ⚠️ Ask First
- Modifying note types (templates)
- Adding new fields to existing note types
- Batch operations on > 100 cards
- Adding new Python dependencies (must be bundled)

### 🚫 Never
- Store passwords (only tokens)
- Commit API keys or tokens
- Modify cards without user confirmation
- Make API calls during Anki sync
- Block the main thread during API calls

## Session Completion
1. `flake8 src/` — no warnings
2. `mypy src/` — no errors
3. `pytest tests/` — all tests pass
4. Append to `docs/session-log.md`
5. Update `docs/architecture.md` if structure changed
6. Update `README.md` if setup or commands changed
7. Update "Current Status" above
8. **Commit and push** — work is not complete until pushed

## Non-Goals (This Phase)
- Deck sharing/export with enhancements
- Custom AI prompts (use backend defaults)
- Multi-language UI (English only)
