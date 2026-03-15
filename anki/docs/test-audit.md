# Test Suite Audit

Companion to `addon-architecture-audit.md`. Focuses on test quality: dead tests, redundancy, weak assertions, mock fidelity, coverage gaps, and orphaned fixtures.

*Audited: 2026-02-16 — All 145 tests pass (1.35s)*

---

## Summary

| Metric | Count |
|--------|-------|
| Total tests | 145 (all pass) |
| Dead tests | 0 |
| Redundant tests | ~8 |
| Weak tests | ~7 |
| Orphaned fixtures | 1 |
| Mock fidelity issues | 3 |
| Coverage gaps (zero-coverage modules) | 12 |

---

## Per-File Findings

### `tests/test_api.py` (18 tests)

| # | Type | Finding | Location |
|---|------|---------|----------|
| 1 | Redundant | `test_logout_clears_tokens` overlaps ~90% with `test_clear_auth` — both assert same fields cleared | lines 280, 341 |
| 2 | Weak | `test_successful_post` — mocked response `{"cards": [], "usage": {}}` is minimal, doesn't match real backend shape | line 40 |
| 3 | Weak | `test_429_retry_succeeds` uses `retry_after=0` — doesn't verify sleep is called with correct delay | line 139 |
| 4 | Weak | `test_login_success` — `assert isinstance(result, AuthResult)` adds nothing beyond the field assertions below it | line 221 |
| 5 | Coupling | `test_refresh_converts_expires_in_to_epoch` calls private `client._try_refresh()` directly | line 291 |
| 6 | Missing | 429 retry exhaustion (3 consecutive 429s) — never tested | `client.py:126-136` |
| 7 | Missing | 401→refresh→retry still fails — never tested | `client.py:121-123` |
| 8 | Missing | `_try_refresh()` with empty refresh token — early return path | `client.py:148-149` |
| 9 | Missing | Non-JSON response fallback in `_do_request()` | `client.py:218-224` |
| 10 | Missing | `request()` with `authenticated=False` — only tested indirectly via `login()` | `client.py:88-89` |
| 11 | Missing | `Timeout` exception at client level — tested only in `test_enhance.py`, not here | `client.py:233` |

### `tests/test_generate.py` (14 tests)

| # | Type | Finding | Location |
|---|------|---------|----------|
| 1 | Redundant | `test_generate_cards_hook_key_sent` and `test_generate_cards_default_hook_key` — same code path, trivially different value | lines 220, 258 |
| 2 | Redundant | `test_generate_cards_product_source_injected` duplicates client-level test in `test_api.py` | line 175 |
| 3 | Weak | `test_generated_card_fields`, `test_usage_info_cards_remaining_none`, `test_generate_result_card_count` — all test Python dataclass construction, not application logic | lines 286-312 |
| 4 | Missing | Missing/malformed card fields — `str(raw.get("front", ""))` fallback never tested | `cards.py:91-97` |
| 5 | Missing | Missing `request_id` in response — `""` fallback never tested | `cards.py:114` |
| 6 | Missing | **`src/generate/processor.py` has ZERO test coverage** — `create_notes_in_anki()`, `create_notes_with_media()`, `_get_notetype()` all untested | entire file |

### `tests/test_enhance.py` (33 tests)

| # | Type | Finding | Location |
|---|------|---------|----------|
| 1 | Redundant | `test_enhance_cards_product_source_injected` — duplicates client-level test | line 149 |
| 2 | Redundant | `test_enhance_cards_unauthorized`, `_network_error`, `_usage_exceeded`, `_timeout` — all re-test client-level error handling that `enhance_cards()` just delegates | lines 221-285 |
| 3 | Weak | `test_enhance_result_card_count`, `test_enhance_usage_info` — test dataclass construction | lines 406, 417 |
| 4 | Weak | `test_enhanced_card_null_url_fields` — tests the test's own dict-parsing, not application parsing | line 436 |
| 5 | Weak | `test_processor_returns_failed_cards` — mock returns `"content"` for all fields; mostly tests a list copy | line 553 |
| 6 | Coupling | `test_image_attribution_html_escaped` imports private `_apply_image_to_field` | line 708 |
| 7 | Coupling | `test_context_notes_html_escaped` inspects `__setitem__.call_args_list` order | line 661 |
| 8 | Missing | `_apply_tts_to_field()` — ZERO test coverage (TTS download, dedup, field injection) | `processor.py:103-136` |
| 9 | Missing | `apply_enhancements()` core flow — front/back update, tag merge, context append, change detection, note-load failure, empty note_ids | `processor.py:200-300` |
| 10 | Missing | `build_cards_payload()` with note load failure | `processor.py:85-87` |
| 11 | Mock | `make_enhance_response()` omits `failed_cards` from default response | `helpers.py` |
| 12 | Mock | `"id"` field in mock — verify this matches actual backend key (`id` vs `original_card_id`) | `helpers.py` |

### `tests/test_generate_with_assets.py` (14 tests)

| # | Type | Finding | Location |
|---|------|---------|----------|
| 1 | Redundant | `test_tts_language_passed_for_japanese` / `test_tts_language_defaults_to_en` — same assertion pattern, different value | lines ~270-290 |
| 2 | Weak | `test_empty_cards_skips_enhance` — only checks `call_count`, not result fields | line 237 |
| 3 | Missing | All 14 tests use single-card responses — `id_to_index` mapping with multiple cards untested | `generate_with_assets.py:144-146` |
| 4 | Missing | Unmatched enhanced card ID (`idx is None: continue`) — never tested | `generate_with_assets.py:151-153` |
| 5 | Missing | Image download failure — only TTS failure tested | `generate_with_assets.py:185-188` |
| 6 | Missing | Back TTS download failure path | `generate_with_assets.py:174-177` |
| 7 | Missing | Default `tts_language` parameter — no test omits the arg to verify `"en"` default | function signature |
| 8 | Missing | Generation warnings propagation when assets also requested | `generate_with_assets.py` |
| 9 | Mock | All enhance mocks omit `failed_cards` field | test file + `helpers.py` |

### `tests/test_media.py` (22 tests)

| # | Type | Finding | Location |
|---|------|---------|----------|
| 1 | Redundant | 4 tests for `generate_filename()` — a single f-string with zero branches | lines 159-175 |
| 2 | Missing | Generic `RequestException` catch-all branch in `download_tts` / `download_image` | `media.py:63-65, 96-98` |
| 3 | Missing | `download_tts` / `download_image` with `None` URL input | `media.py:36-37, 78-79` |
| 4 | Missing | `get_image_extension` with `"jpeg"`, `"gif"`, `"svg"` | `media.py:131` |
| 5 | Missing | `save_media_file` with empty bytes `b""` | `media.py:136-164` |
| 6 | Mock | No `Content-Type` headers on TTS/image mock responses | lines 36, 109 |
| 7 | Design | `download_tts` accesses `client._session` and `client._config` (private attrs) — source-level coupling issue | `media.py:40, 46` |

### `tests/test_settings.py` (21 tests)

| # | Type | Finding | Location |
|---|------|---------|----------|
| 1 | Weak | `test_set_default_enhancements` only asserts 3 of 5 keys (`add_tags`, `fix_formatting` unchecked) | line 75 |
| 2 | Weak | `test_get_defaults_has_all_keys` uses `issubset` — passes even with extra garbage keys; misses 2 keys (`styled_note_types`, `auto_prompt_styles`) | line 157 |
| 3 | Missing | Empty string `api_base_url` — would persist `""` and break all API calls | `config.py:199` |
| 4 | Missing | `set_enhance_batch_size` clamped low (0 → 1) — only clamped high tested | `config.py:241` |
| 5 | Missing | `get_default_enhancements()` with non-dict stored value — fallback path | `config.py:175-177` |
| 6 | Missing | **`SettingsDialog` class (333 lines) — ZERO test coverage** | `settings.py:32-332` |

### `tests/test_styles.py` (22 tests)

| # | Type | Finding | Location |
|---|------|---------|----------|
| 1 | Redundant | `test_inject_remove_roundtrip` and `test_remove_then_reinject` — second is logically implied by first + idempotency test | lines 112, 118 |
| 2 | Weak | `test_stylesheet_not_empty` — passes for any non-empty string | line 28 |
| 3 | Weak | `test_get_stylesheet_version` — tests that a constant equals itself | line 61 |
| 4 | Bug | `test_stylesheet_has_all_core_classes` docstring says "18 selectors", list has 17 | line 38 |
| 5 | Missing | **`inject_into_notetype()`** — modifies Anki note types, zero tests | `stylesheet.py:186-201` |
| 6 | Missing | **`remove_from_notetype()`** — modifies Anki note types, zero tests | `stylesheet.py:204-219` |
| 7 | Missing | **`get_styled_notetypes()`** — queries collection, zero tests | `stylesheet.py:222-227` |
| 8 | Missing | **`StylesDialog` (160 lines) — ZERO test coverage** | `styles.py:32-191` |

### Shared: `tests/conftest.py` and `tests/helpers.py`

| # | Type | Finding | Location |
|---|------|---------|----------|
| 1 | Orphaned | `api_client` fixture — no test references it (all use `api_client_authed`) | `conftest.py:34-37` |
| 2 | Mock | `make_enhance_response()` omits `failed_cards` from default payload | `helpers.py` |

---

## Coverage Gaps — Source Modules with Zero Test Coverage

| Module | Lines | Testable? | Priority |
|--------|-------|-----------|----------|
| `src/ui/dialogs/helpers.py` — `format_api_error()` | ~40 | **Trivially** (pure function, 7 branches) | **P0** |
| `src/api/worker.py` — `ApiWorker` | ~15 | Yes (pytest-qt) | **P0** |
| `src/generate/processor.py` | ~160 | Yes (mock `mw.col`) | **P1** |
| `src/enhance/processor.py` — `_apply_tts_to_field()`, `apply_enhancements()` core flow | ~100 | Yes (mock `mw.col`, `client`) | **P1** |
| `src/ui/dialogs/helpers.py` — `set_combo_by_data()` | ~10 | Yes (pytest-qt) | P2 |
| `src/styles/stylesheet.py` — `inject_into_notetype()`, `remove_from_notetype()`, `get_styled_notetypes()` | ~40 | Yes (mock `col.models`) | P2 |
| `src/hooks.py` | ~160 | Partially (pure logic extractable) | P3 |
| `src/ui/dialogs/generate.py` | ~200 | Partially (input validation extractable) | P3 |
| `src/ui/dialogs/review.py` | ~250 | Partially (pytest-qt for widgets) | P3 |
| `src/ui/dialogs/enhance.py` | ~180 | Partially (pytest-qt) | P3 |
| `src/ui/dialogs/login.py` | ~200 | Partially (error handling extractable) | P3 |
| `src/ui/dialogs/settings.py` | ~330 | Yes (pytest-qt, no Anki runtime) | P3 |
| `src/ui/dialogs/styles.py` | ~160 | Partially (mock `mw.col.models`) | P3 |
| `src/ui/constants.py` | ~30 | Trivially, but low value | P4 |
| `__init__.py` | ~30 | No (requires Anki runtime) | Skip |
| `src/api/endpoints.py` | ~15 | No (pure constants) | Skip |

---

## Recommended Actions

### Delete (3 items)

1. Remove orphaned `api_client` fixture from `conftest.py`
2. Remove `test_stylesheet_not_empty` (asserts nothing meaningful)
3. Remove `test_get_stylesheet_version` (tests constant == constant)

### Fix (4 items)

4. `test_set_default_enhancements` — assert all 5 keys, not just 3
5. `test_get_defaults_has_all_keys` — use exact set equality, include `styled_note_types` and `auto_prompt_styles`
6. `make_enhance_response()` — add `"failed_cards": []` to default payload
7. Fix docstring in `test_stylesheet_has_all_core_classes` — "18" → "17"

### Add — P0: ~10 new tests, minimal effort

8. `test_helpers.py` (new) — `format_api_error()`: AuthenticationError, NetworkError (timeout vs generic), ApiError (400, 402, 413, 500+, other), generic Exception → **7 tests**
9. `test_api.py` — 429 retry exhaustion (3 consecutive 429s) → **1 test**
10. `test_api.py` — 401→refresh→retry still fails → **1 test**
11. `test_api.py` — `_try_refresh()` with empty refresh token → **1 test**

### Add — P1: ~15 new tests, moderate effort

12. `test_generate.py` or new `test_generate_processor.py` — `create_notes_in_anki()`: basic+cloze mapping, empty list, null notetype skip, checkpoint called → **5 tests**
13. `test_generate.py` — `create_notes_with_media()`: TTS attachment, image + escaped attribution, content-hash filenames, media save failure → **4 tests**
14. `test_enhance.py` — `_apply_tts_to_field()`: success, None URL, already-present sound tag, download failure, save failure → **4 tests**
15. `test_enhance.py` — `apply_enhancements()` core: front/back update, tag merge, context append, note-load failure → **4 tests**

### Add — P2: ~8 new tests

16. `test_generate_with_assets.py` — multi-card response, unmatched card ID, image download failure → **3 tests**
17. `test_styles.py` — `inject_into_notetype()`, `remove_from_notetype()`, `get_styled_notetypes()` with mock `col.models` → **3 tests**
18. `test_helpers.py` — `set_combo_by_data()`: match found, no match, empty combo → **2 tests**

### Estimated Totals

| Action | Count |
|--------|-------|
| Delete | 3 tests |
| Fix | 4 tests |
| Add (P0) | ~10 tests |
| Add (P1) | ~15 tests |
| Add (P2) | ~8 tests |
| **Projected final count** | **~175 tests** |

---

*Update this document when test suite changes materially.*
