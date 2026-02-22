# Architecture

Living document describing the current add-on system state. Update as the system evolves.

*Last updated: 2026-02-22 (Session 24 — audit fix: dead code, main thread, temp file)*

---

## Overview

Anki add-on for AI-powered card generation and enhancement. Communicates with the Flashcard Tools Backend to generate cards from content, add context, tags, formatting fixes, TTS audio, and images.

## System Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                          Anki Desktop                            │
│                                                                  │
│  ┌──────────────┐    ┌─────────────────────────────────────┐    │
│  │  Card Browser │    │         Flashcard Add-on             │    │
│  │  (PyQt6 UI)  │───▶│                                     │    │
│  └──────────────┘    │  ┌─────────┐  ┌──────────────────┐  │    │
│                      │  │  Auth   │  │  Generation      │  │    │
│  ┌──────────────┐    │  │ Manager │  │  Processor       │  │    │
│  │   Reviewer   │    │  └────┬────┘  └────────┬─────────┘  │    │
│  │  (optional   │───▶│       │                │             │    │
│  │  auto-enhance)│   │  ┌────┼────────────────┼─────────┐  │    │
│  └──────────────┘    │  │    │   Enhancement  │         │  │    │
│                      │  │    │   Processor    │         │  │    │
│  ┌──────────────┐    │  │    └────────────────┘         │  │    │
│  │ Generate     │    │  │                               │  │    │
│  │ Dialog       │───▶│  │        API Client              │  │    │
│  │ (Tools menu) │    │  │  (requests + token refresh)    │  │    │
│  └──────────────┘    │  └────────────┬──────────────────┘  │    │
│                      └───────────────┼──────────────────────┘    │
│                                      │                           │
│  ┌──────────────┐                    │                           │
│  │ Anki Config  │◀── Token storage   │                           │
│  │ (SQLite)     │                    │                           │
│  └──────────────┘                    │                           │
│                                      │                           │
│  ┌──────────────┐                    │                           │
│  │ Media Folder │◀── TTS/images      │                           │
│  └──────────────┘                    │                           │
└──────────────────────────────────────┼───────────────────────────┘
                                       │ HTTPS
                                       ▼
                          ┌──────────────────────┐
                          │  Flashcard Tools     │
                          │  Backend API         │
                          │  (Cloudflare Workers)│
                          ├──────────────────────┤
                          │ /auth/login          │
                          │ /auth/refresh        │
                          │ /cards/generate      │
                          │ /cards/enhance       │
                          │ /assets/tts          │
                          │ /assets/image        │
                          │ /usage/current       │
                          └──────────────────────┘
```

## Implemented Components

### Phase 1: Project Setup & Auth (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| Add-on skeleton | ✅ Done | `__init__.py`, `manifest.json`, `config.json`, `config.md` |
| Configuration management | ✅ Done | `src/utils/config.py` — `AddonConfig` with test factory |
| API client | ✅ Done | `src/api/client.py` — 401→refresh→retry, 429 retry, error mapping, timeout vs connection logging |
| Auth module | ✅ Done | `src/api/auth.py` — `login()`, `logout()`, `verify_auth()` |
| API worker | ✅ Done | `src/api/worker.py` — `ApiWorker(QThread)` with signals |
| Login dialog | ✅ Done | `src/ui/dialogs/login.py` — modal, worker detach on accept/reject |
| Token storage | ✅ Done | Plain-text in Anki config (no encryption) |
| Token refresh | ✅ Done | Transparent 401 → `try_refresh()` → retry; converts `expires_in` → epoch |
| Menu integration | ✅ Done | `src/hooks.py` — disabled until `profile_did_open` |
| Entry point | ✅ Done | `__init__.py` — duplicate-profile guard, controller on `mw._flashcard` |
| Tests | ✅ Done | Run `pytest tests/test_api.py -v` for current count |
| Packaging | ✅ Done | `tools/package.py` → `flashcard-tools.ankiaddon` |

### Phase 2: Card Generation UI (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| Generate dialog | ✅ Done | `src/ui/dialogs/generate.py` — text input, domain/style/difficulty combos, max cards spinner, worker detach on accept/reject |
| Domain selector | ✅ Done | All 10 domains (lang, general, med, stem-m, stem-cs, fin, law, arts, skill, mem) |
| Card review list | ✅ Done | `src/ui/dialogs/review.py` — edit front/back/tags, select/deselect, deck selector |
| Generation API | ✅ Done | `src/api/cards.py` — `generate_cards()`, GeneratedCard/UsageInfo/GenerateResult dataclasses |
| API communication | ✅ Done | `POST /cards/generate` with ApiWorker, error handling (401, 402, 429, 500, timeout, network) |
| Usage counter | ✅ Done | Free remaining display in review dialog header |
| Menu wiring | ✅ Done | `src/hooks.py` — "Generate Cards..." action, auth guard, GenerateDialog→ReviewDialog flow |
| Tests | ✅ Done | Run `pytest tests/test_generate.py -v` for current count |

### Phase 3: Card Creation in Anki (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| Deck selector | ✅ Done | `src/ui/dialogs/review.py` — populated from `mw.col.decks.all_names_and_ids()` |
| Note type mapping | ✅ Done | Basic → Front/Back, Cloze → Text/Back Extra |
| Note creator | ✅ Done | `src/generate/processor.py` — `create_notes_in_anki()` |
| Tag application | ✅ Done | Tags applied from generated cards |
| Undo support | ✅ Done | `mw.checkpoint("Generate Cards")` before creation |
| Tests | ✅ Done | Covered via API tests; processor tested via Anki integration |

### Phase 4: Browser Integration & Enhancement (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| Context menu | ✅ Done | `src/hooks.py` — `browser_will_show_context_menu` hook, "Enhance with AI" |
| Enhancement dialog | ✅ Done | `src/ui/dialogs/enhance.py` — domain selector, checkboxes for context, tags, formatting, TTS, images; ApiWorker pattern |
| Enhancement API | ✅ Done | `src/api/enhance.py` — `enhance_cards()` with `domain` param, `skipped_enhancements` parsing; EnhancedCard/EnhanceUsageInfo/EnhanceResult dataclasses |
| Enhancement processor | ✅ Done | `src/enhance/processor.py` — `apply_enhancements()` with change-detection, `build_cards_payload()`, field helpers |
| Card selection | ✅ Done | `browser.selected_notes()` → note IDs passed to dialog |
| Keyboard shortcut | ✅ Done | `src/hooks.py` — `browser_menus_did_init` hook, Ctrl+Shift+E in Edit menu |
| Field updates | ✅ Done | Front/back replacement, tag merge (deduplicated, sorted), context notes appended in `<i>` |
| Undo support | ✅ Done | `mw.checkpoint("Enhance Cards")` before modifications |
| Tests | ✅ Done | Run `pytest tests/test_enhance.py -v` for current count |

### Phase 5: TTS & Image Handling (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| Media module | ✅ Done | `src/enhance/media.py` — `download_tts()`, `download_image()`, `save_media_file()`, `generate_filename()`, `get_image_extension()`, `DownloadedEnhanceMedia` dataclass, `download_enhance_media()` orchestrator |
| TTS download | ✅ Done | Authenticated GET via client session to `/assets/tts/{cacheKey}`, returns raw MP3 bytes |
| TTS integration | ✅ Done | `_apply_tts_at_end()` + `_apply_tts_after_section()` in processor — inserts `<audio controls>` per-section (front, answer after fc-meaning, example after fc-example); accepts pre-downloaded bytes |
| Image download | ✅ Done | Direct GET to Unsplash URL (no auth), returns raw image bytes |
| Image integration | ✅ Done | `_apply_image_to_field()` in processor — appends `<img>` + attribution to back field; accepts pre-downloaded bytes |
| Media conflict handling | ✅ Done | `col.media.have()` check — skips save if file exists |
| Dedup in fields | ✅ Done | `src="filename"` / `<img src="filename">` presence check before save |
| Error resilience | ✅ Done | All download failures return None, logged as warnings, card still gets text enhancements |
| Thread safety | ✅ Done | Downloads on background thread (`enhance_and_download()`), only `save_media_file()` + `col.update_note()` on main thread |
| Tests | ✅ Done | Run `pytest tests/test_media.py -v` for current count |

### Phase 6: Settings & Polish (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| Settings dialog | ✅ Done | `src/ui/dialogs/settings.py` — generation defaults, enhancement defaults, API URL, auth status |
| Config setters | ✅ Done | `src/utils/config.py` — validated setters for all defaults, `get_defaults()` for restore |
| Settings menu item | ✅ Done | `src/hooks.py` — "Settings..." action, accessible without login |
| Security hardening | ✅ Done | `html.escape()` for context notes and image attribution in processor |
| Batch size guard | ✅ Done | `MAX_BATCH_SIZE = 50` in processor, truncates with warning |
| Packaging | ✅ Done | `tools/package.py` → `dist/flashcard-tools.ankiaddon` (27 files, 33KB) |
| Tests | ✅ Done | Run `pytest tests/test_settings.py tests/test_enhance.py -v` for current count |

### Phase 7c: CSS Stylesheet Injection (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| Stylesheet module | ✅ Done | `src/styles/stylesheet.py` — `FC_STYLESHEET` constant with all `fc-*` classes, CSS custom properties, night mode |
| Injection functions | ✅ Done | `inject_stylesheet()`, `remove_stylesheet()` — idempotent, marker-based detection |
| Collection helpers | ✅ Done | `inject_into_notetype()`, `remove_from_notetype()`, `get_styled_notetypes()` |
| Styles dialog | ✅ Done | `src/ui/dialogs/styles.py` — note type checkboxes, preview CSS, apply/cancel |
| Menu integration | ✅ Done | `src/hooks.py` — "Install Card Styles..." action, accessible without login |
| Auto-prompt (generate) | ✅ Done | After card creation, prompts to add styles to used note types |
| Auto-prompt (enhance) | ✅ Done | After enhancement, prompts to add styles to enhanced note types |
| Config additions | ✅ Done | `styled_note_types`, `auto_prompt_styles` in config |
| Tests | ✅ Done | Run `pytest tests/test_styles.py -v` for current count |

### Language Hook Selector (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| Config | ✅ Done | `default_lang_hook` in `_DEFAULTS`, getter/setter with `{"ja", "default"}` validation |
| API | ✅ Done | `hook_key` param in `generate_cards()`, conditionally included at top level of request body |
| Generate dialog | ✅ Done | Language combo visible when domain="lang", hook_key passed to ApiWorker |
| Settings dialog | ✅ Done | Language combo in Generation Defaults, load/save/restore |
| Tests | ✅ Done | Run `pytest tests/ -v` for current count |

### Generation with Assets Pipeline (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| Config | ✅ Done | `generate_add_tts`, `generate_add_images` in `_DEFAULTS` with getter/setter pairs |
| Orchestration | ✅ Done | `src/api/generate_with_assets.py` — `generate_with_assets()` chains generate → enhance (asset-only) → download → filter TTS by direction tags |
| Dataclasses | ✅ Done | `CardMedia` (per-card bytes), `GenerateWithAssetsResult` (cards + media + warnings) |
| Generate dialog | ✅ Done | TTS/Images checkboxes, state persisted, "Generating & enriching..." button text |
| Review dialog | ✅ Done | `_TtsPlayButton` (QMediaPlayer, try/except import, Front/Back labels), image thumbnails (QPixmap), asset warnings banner, diagnostic logging |
| Processor | ✅ Done | `create_notes_with_media()` — content-hash filenames, TTS `<audio controls>` per-section, image `<img>` + escaped attribution |
| Enhance type | ✅ Done | `enhancements` param widened to `Dict[str, Any]` for `tts_language` support |
| TTS side filter | ✅ Done | `_filter_tts_by_direction()` — checks `direction::recognition`/`direction::production` tags; discards non-target-language TTS for lang domain |
| Tests | ✅ Done | Run `pytest tests/test_generate_with_assets.py tests/test_settings.py -v` for current count |

### Structural Refactor (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| Shared constants | ✅ Done | `src/ui/constants.py` — DOMAINS, CARD_STYLES, DIFFICULTIES, LANG_HOOKS + validation sets |
| Dialog helpers | ✅ Done | `src/ui/dialogs/helpers.py` — `set_combo_by_data()`, `detach_worker()`, `format_api_error()` |
| Config validation | ✅ Done | `src/utils/config.py` — setters use `DOMAIN_VALUES` etc. from shared constants |
| Documentation | ✅ Done | CLAUDE.md project structure updated to match reality |

## Data Flow: Card Generation

```
1. User opens Tools → "Generate Cards"
   │
2. Generation dialog opens
   │  User pastes content, selects domain (+ language if lang), card style, difficulty, max cards
   │
3. User clicks "Generate"
   │
4. POST /cards/generate
   │   Body: { content, content_type: "text", domain, product_source: "anki_addon",
   │           hook_key: "ja"|"default" (lang domain only),
   │           options: { max_cards, card_style, difficulty } }
   │
5. Response: { cards: [{front, back, card_type, tags, notes}], usage: {...} }
   │
6. Cards displayed in review/edit list
   │  User can edit front/back/tags, delete individual cards
   │
7. User selects deck, clicks "Create"
   │
8. mw.checkpoint("Generate Cards")  ← Undo point
   │
9. For each card:
   │  ├── Map to note type (Basic or Cloze)
   │  ├── Set front/back fields
   │  └── Apply tags
   │
10. Show results summary
    │  "Created 8 cards in deck 'Biology'."
```

## Data Flow: Card Enhancement

```
1. User selects cards in Browser
   │
2. Right-click → "Enhance with AI" (or Ctrl+Shift+E)
   │
3. Enhancement dialog opens
   │  User selects: ☑ Context  ☑ Tags  ☑ TTS  ☐ Images  ☑ Formatting
   │
4. User clicks "Enhance"
   │
5. [Background thread] enhance_and_download():
   │
   ├─► POST /cards/enhance
   │   Body: { cards: [...], product_source: "anki_addon",
   │           enhancements: { add_context, add_tags, ... } }
   │
   ├─► Response: { enhanced_cards: [...], failed_cards: [...] }
   │
   ├─► download_enhance_media():
   │   ├── For each enhanced card with TTS URLs:
   │   │   GET /assets/tts/{cacheKey} → bytes (front, answer, example)
   │   └── For each enhanced card with image URL:
   │       GET image URL → bytes
   │
   └─► Returns (EnhanceResult, Dict[str, DownloadedEnhanceMedia])
   │
6. [Main thread] apply_enhancements():
   │
   ├─► mw.checkpoint("Enhance Cards")  ← Undo point
   │
   ├─► For each enhanced card:
   │   ├── Update notes field (append context)
   │   ├── Merge tags (existing + suggested)
   │   ├── Update front/back (if formatting fixed)
   │   │
   │   ├── If pre-downloaded TTS bytes present:
   │   │   ├── save_media_file() to Anki media folder
   │   │   └── Insert <audio controls> (front: end, answer: after fc-meaning, example: after fc-example)
   │   │
   │   └── If pre-downloaded image bytes present:
   │       ├── save_media_file() to Anki media folder
   │       └── Add <img> HTML to field
   │
7. Show results summary
   │  "Enhanced 18/20 cards. 2 skipped (already well-formed)."
   │
8. Record usage via POST /cards/enhance response
```

## Local Storage

All persistent state stored via Anki's config system:

```python
# Accessed via mw.addonManager.getConfig(__name__)
{
    "api_base_url": "https://flashcard-backend-staging.luiswgordon.workers.dev",
    "auth_token": "eyJ...",          # JWT access token
    "refresh_token": "...",          # Refresh token
    "token_expires_at": 1738800000, # Unix timestamp
    "default_enhancements": {
        "add_context": true,
        "add_tags": true,
        "fix_formatting": true,
        "add_tts": false,
        "add_images": false
    },
    "default_domain": "general",
    "default_lang_hook": "ja",          # "ja" or "default" (CEFR)
    "generate_add_tts": false,      # Persist TTS checkbox in generate dialog
    "generate_add_images": false,    # Persist images checkbox in generate dialog
    "auto_enhance_on_review": false,
    "enhance_batch_size": 10,
    "styled_note_types": [],        # Note types with FC styles injected
    "auto_prompt_styles": true       # Prompt to add styles after generate/enhance
}
```

## Dependencies

| Dependency | Source | Notes |
|------------|--------|-------|
| `requests` | Bundled with Anki | HTTP client |
| PyQt6 | Bundled with Anki | UI framework |
| `aqt` | Anki runtime | Add-on API |
| `anki` | Anki runtime | Collection API |

No external Python packages required — everything is bundled with Anki 2.1.50+.

## Development Setup

A Windows junction links the Anki addons folder to the source tree for live development:

```
%APPDATA%\Anki2\addons21\flashcard-anki  →  C:\Users\luisw\projects\flashcard-tools\flashcard-anki
```

Code changes take effect on Anki restart — no need to run `tools/package.py` or manually install `.ankiaddon` files during development.

To recreate if missing:
```powershell
New-Item -ItemType Junction -Path "$env:APPDATA\Anki2\addons21\flashcard-anki" -Target "C:\Users\luisw\projects\flashcard-tools\flashcard-anki"
```

---

*Update this document when system structure changes.*
