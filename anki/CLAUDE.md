# Flashcard Tools — Anki Add-on
Python-based Anki add-on for AI-powered card generation and enhancement: create cards from content, add context, tags, formatting fixes, TTS, and images.

## Current Status
- **Phase**: Feature parity with web app (Session 28) + review findings (Session 29). All 6 client discrepancy gaps implemented. Review findings: content type persistence, BCP-47 validation feedback, audit backlog.
- **Backend**: https://flashcard-backend-staging.luiswgordon.workers.dev
- **Start of session**: Read the last 1-2 entries in `docs/session-log.md` for recent context

## Next Session Tasks
1. Manual smoke test in Anki — all 6 new features (directive mode, lang hooks, languages, usage, 402 upgrade, rejected/unsuitable)
2. Manual smoke test — Profile close/reopen, enhance 10+ cards, generate with TTS temp file cleanup

## CRITICAL Constraints
- **NEVER** store passwords — only JWT tokens
- **NEVER** modify cards without user confirmation
- **NEVER** make API calls during Anki sync
- **NEVER** block the main thread during API calls
- **ALWAYS** include `product_source: 'anki_addon'` in all API requests
- **ALWAYS** preserve original card content (enhancements are additive)
- **ALWAYS** support undo via `mw.checkpoint()` before card modifications

## Commands
```bash
pytest tests/ -v               # Run all tests
pytest tests/ --cov=src        # Tests with coverage
flake8 src/                    # Lint
mypy src/                      # Type check
python tools/package.py        # Build .ankiaddon
```

## Backend API
**Base URL**: `https://flashcard-backend-staging.luiswgordon.workers.dev`

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/auth/login` | POST | Authentication |
| `/auth/refresh` | POST | Token renewal |
| `/cards/generate` | POST | Generate cards from content |
| `/cards/enhance` | POST | Enhance existing cards |
| `/assets/tts` | POST | TTS generation |
| `/assets/image` | POST | Image search |

| Error Code | HTTP | Add-on Behavior |
|------------|------|-----------------|
| `UNAUTHORIZED` | 401 | Clear token → login dialog |
| `USAGE_EXCEEDED` | 402 | Show upgrade message |
| `RATE_LIMITED` | 429 | Auto-retry after `retry_after` (max 2, cap 60s) |
| `INTERNAL_ERROR` | 500 | Show "Something went wrong" + `request_id` |

## Session Completion
1. `flake8 src/` — no warnings
2. `mypy src/` — no errors
3. `pytest tests/` — all tests pass
4. Append to `docs/session-log.md`
5. Update `docs/architecture.md` if structure changed
6. Update "Current Status" above
7. **Commit and push** — work is not complete until pushed

## Documentation
| Document | Purpose |
|----------|---------|
| `../../PRD.md` | Source of truth for requirements (PRD 2) |
| `docs/architecture.md` | Living system state |
| `docs/session-log.md` | Append-only session notes |

**Rule**: If PRD.md and CLAUDE.md conflict, PRD.md wins.
