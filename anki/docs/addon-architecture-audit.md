# Codebase Architecture Audit

Post-Phase 7 audit verifying structural claims, identifying dead code, checking API contract alignment with the backend PRD, and flagging phase residue.

*Audited: 2026-02-16*

---

## Important Findings (6)

### I-1. `verify_auth()` and `AuthState` are dead production code

- `src/api/auth.py:82-150` — `verify_auth()` defined and tested (`tests/test_api.py`), but never called from any production code path
- `src/api/auth.py:35-40` — `AuthState` dataclass only used as `verify_auth()`'s return type
- `src/api/client.py:148` — stale comment: *"Public because auth.verify_auth() calls this directly"* (never happens in production)
- Production auth guard uses `config.has_stored_auth()` (`src/hooks.py:151,207,238`)
- ~70 lines of unreachable production code

### I-2. `failed_cards` from enhance response silently dropped

- `src/api/enhance.py:84-102` — parses `response.get("enhanced_cards", [])` but never reads `response.get("failed_cards", [])`
- PRD `POST /cards/enhance` response (`PRD.md:304`): `failed_cards: Array<{ id: string; error: string }>`
- `src/enhance/processor.py` counts "enhanced" vs "skipped" but has no concept of "failed by backend"
- Users get zero visibility if the backend fails to process specific cards

### I-3. Five PRD error codes handled generically

- `src/ui/dialogs/helpers.py:54-89` — specific handling for: 401 (re-login), 402 (upgrade), 429 (auto-retry in `client.py:126-136`), 500+ (server error + request_id)
- Fall through to generic `f"Error: {exc}"` (line 87): 400 (`VALIDATION_ERROR`), 403 (`FORBIDDEN`), 404 (`NOT_FOUND`), 409 (`CONFLICT`), 413 (`CONTENT_TOO_LARGE`)
- PRD lines 352-360 define all 9 error codes; PRD lines 376-382 specify per-code client behavior (e.g., 413: "Show 'Content too large' with size limit")

### I-4. `config.json` missing `default_lang_hook` key

- `config.json` (25 lines) — key absent
- `src/utils/config.py:41` — `"default_lang_hook": "ja"` present in `_DEFAULTS`
- Has getter (line 212), setter (line 215), used in settings and generate dialogs
- Works because `_DEFAULTS` provides fallback, but `config.json` should be source of truth for Anki's config editor

### I-5. `config.md` documents only 7 of 18 config keys

- **Documented**: `api_base_url`, `default_domain`, `default_card_style`, `default_difficulty`, `default_max_cards`, `enhance_batch_size`, `auto_enhance_on_review`
- **Undocumented**: `default_lang_hook`, `default_enhancements` (5 sub-keys), `generate_add_tts`, `generate_add_images`, `styled_note_types`, `auto_prompt_styles`, auth token fields
- Anki exposes `config.json` to users via Tools > Add-ons > Config — users cannot discover 11 keys

### I-6. Architecture.md phase test counts are stale

- Phase 2 (line 93): claims "11 tests: 8 API + 3 dataclass" — actual: **14 tests** in `test_generate.py`
- Phase 4 (line 118): claims "26 tests: 13 API, 4 dataclass, 9 field helpers" — actual: **29 tests** in `test_enhance.py`
- Phase 6 (line 144): claims "16 settings tests + 3 security tests" — actual: **22 tests** in `test_settings.py`
- Total 143 matches across all files (verified via `grep "def test_"`)

---

## Minor Findings (12)

### M-1. Three dead endpoint constants in `endpoints.py`

- `src/api/endpoints.py:17` — `ASSETS_TTS = "/assets/tts"` — never imported (TTS URLs come from enhance response as relative paths, downloaded via `media.py` using `client.base_url + tts_url`)
- `src/api/endpoints.py:18` — `ASSETS_IMAGE = "/assets/image"` — never imported (image URLs come from enhance response as full Unsplash URLs)
- `src/api/endpoints.py:21` — `USAGE_CURRENT = "/usage/current"` — never imported (usage info comes inline with generate/enhance responses; standalone widget deferred per PRD:712)

### M-2. `auto_enhance_on_review` config key is a dead placeholder

- `config.json:21` — `"auto_enhance_on_review": false`
- `src/utils/config.py:45` — in `_DEFAULTS`
- No getter, no setter, no production code reads it — zero references outside config itself
- PRD:712 marks "Enhance on Review" as deferred

### M-3. Unused test fixture `mock_config_expired_token`

- `tests/conftest.py:34-43` — defined but not referenced by any test file
- Only `conftest.py` itself mentions it (grep confirmed)

### M-4. `skipped_enhancements` parsed but never displayed to user

- `src/api/enhance.py:28` — field on `EnhancedCard` dataclass
- `src/api/enhance.py:99-101` — parsed from response
- Never read by `src/enhance/processor.py`, `src/ui/dialogs/enhance.py`, or `src/hooks.py`
- Users don't see why the backend skipped certain enhancements

### M-5. Generation response fields silently ignored

`src/api/cards.py:88-118` — backend returns but add-on never reads:

- `source_quote` (per card, PRD:244)
- `confidence_scores` (atomicity/self_contained, PRD:245)
- `lang_metadata` / domain-specific metadata (PRD:247-250)
- `rejected` array (PRD:252)
- `unsuitable_content` array (PRD:253)
- `usage.cards_rejected` (PRD:256)
- `usage.tokens_used` (PRD:258)

Only `warnings` (PRD:260) is captured (line 117).

### M-6. Enhancement request missing `tts_voice` field

- `src/api/enhance.py:71-75`, `src/api/generate_with_assets.py` — sends `add_tts` and `tts_language` but never `tts_voice`
- PRD:279 — `tts_voice: string` (default 'alloy')
- Backend always uses default voice; users cannot choose

### M-7. `product_source` not sent with `/auth/login`

- `src/api/auth.py:63` — `inject_product_source=False`
- PRD doesn't explicitly require it for auth endpoints, but CLAUDE.md (root) says *"Every request must include product_source"*

### M-8. `product_source` not sent with `/auth/refresh`

- `src/api/client.py:155-163` — `try_refresh()` bypasses `request()` and builds its own raw HTTP call, so `product_source` injection never fires
- Same as M-7: minor analytics gap

### M-9. `EnhancedCard` type hints misleading for nullable fields

- `src/api/enhance.py:24-27` — `tts_front_url: str`, `tts_back_url: str`, `image_url: str`, `image_attribution: str`
- PRD says these are `string | null`; code handles nulls via `or ""` coercion (lines 93-98) but types say `str` not `Optional[str]`

### M-10. `include_context` hardcoded to `True`

- `src/api/cards.py:75` — `"include_context": True`
- PRD:231 specifies it as a configurable boolean in `options`
- Users cannot disable context inclusion

### M-11. `manifest.json` exists but unused

- `manifest.json` exists in repo root: `{ "package": "flashcard-anki", "name": "Flashcard Tools" }`
- Zero references in any `src/` file; excluded from `.ankiaddon` packaging
- Session log documents it was removed from packaging but file remains

### M-12. Stale comment in `client.py`

- `src/api/client.py:148` — *"Public because auth.verify_auth() calls this directly for proactive refresh of expired tokens."*
- `verify_auth()` is never called in production (see I-1)

---

## No Issues Found

- **143 tests pass** — verified count matches across all 7 test files
- **No TODO/FIXME/HACK comments** in `src/` — zero grep results
- **No main-thread blocking**: every HTTP call goes through `ApiWorker(QThread)`; media downloads are blocking but documented as main-thread-acceptable for small files
- **Worker lifecycle correct**: `detach_worker()` called in both `accept()` and `reject()` of all 3 worker-using dialogs (login, generate, enhance)
- **All signal connections scoped to dialog lifetime** — connected in handlers, disconnected in `detach_worker()`
- **Dialog references stored on `mw`** (`hooks.py:131,163,173,197`) — prevents premature GC
- **`product_source: 'anki_addon'` injected** on all billable endpoints (generate, enhance)
- **Timeout values correct**: auth 10s, generate 60s, enhance 120s, TTS 15s, image 10s — matches `endpoints.py` and PRD:599-605
- **401/429 retry logic robust**: refresh+retry for 401, server-guided backoff for 429 (max 2 retries)
- **Media download resilience**: all failures return None, logged as warnings, never crash
- **HTML escaping**: context notes and image attribution use `html.escape()`
- **Batch size guard**: `MAX_BATCH_SIZE = 50` enforced
- **Undo support**: `mw.checkpoint()` before all card creation/modification
- **No circular imports**: `constants.py` has zero project imports
- **All shared constants actively used**: every entry in `constants.py` has callers
- **No `mw.col` null safety issues in practice**: all `mw.col` access happens in code paths gated behind profile-loaded menu items; crash during profile transitions is theoretically possible but unlikely in normal use
