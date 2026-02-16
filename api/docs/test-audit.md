# Test Audit

Comprehensive quality audit of all test files, fixtures, and scripts. No code changes — findings only.

*Audited: 2026-02-16 (Session 25)*

---

## Summary

| Metric | Count |
|--------|-------|
| Total tests | 334 (all pass) |
| Test files | 15 (10 unit + 5 integration) |
| Dead tests | 0 |
| Redundant tests | 0 significant |
| Weak areas | 3 |
| Orphaned fixtures | 4 files |
| Missing coverage | 4 middleware, 2 registries, validation schemas, supabase client |

---

## Test File Inventory

### Unit Tests (10 files, 260 tests)

| File | Tests | Source Under Test |
|------|-------|-------------------|
| `test/unit/services/cardValidator.test.ts` | 74 | `src/services/cardValidator.ts` |
| `test/unit/prompts/hooks.test.ts` | 41 | `src/lib/prompts/hooks/*` |
| `test/unit/lib/htmlUtils.test.ts` | 40 | `src/lib/htmlUtils.ts` |
| `test/unit/services/enhancementProcessor.test.ts` | 31 | `src/services/enhancementProcessor.ts` |
| `test/unit/services/imageQueryExtractor.test.ts` | 21 | `src/services/imageQueryExtractor.ts` |
| `test/unit/services/tts.test.ts` | 14 | `src/services/tts.ts` |
| `test/unit/services/usage.test.ts` | 13 | `src/services/usage.ts` |
| `test/unit/services/unsplash.test.ts` | 10 | `src/services/unsplash.ts` |
| `test/unit/services/claude.test.ts` | 9 | `src/services/claude.ts` |
| `test/unit/middleware/rateLimit.test.ts` | 7 | `src/middleware/rateLimit.ts` |

### Integration Tests (5 files, 74 tests)

| File | Tests | Routes Covered |
|------|-------|---------------|
| `test/integration/auth.test.ts` | 21 | `/auth/signup`, `/auth/login`, `/auth/refresh`, `/auth/me` |
| `test/integration/cards.test.ts` | 19 | `/cards/generate` |
| `test/integration/assets.test.ts` | 15 | `/assets/tts`, `/assets/tts/:key`, `/assets/image` |
| `test/integration/enhance.test.ts` | 14 | `/cards/enhance` |
| `test/integration/health.test.ts` | 5 | `/health`, `/health/ready`, 404 handler, request ID |

---

## Dead Tests: None

All 15 test files import from currently-existing source modules. The LANG v1 cleanup (Session 24) removed `LANGMetadataSchema`, `LANGCardSchema`, `LANGGenerateOutputSchema` and 5 dead types — no test file ever imported any of them. Zero dead tests remain.

---

## Orphaned Fixtures

`test/fixtures/` contains 4 files with **zero imports** from any test:

| File | Size | Content |
|------|------|---------|
| `japanese-vocabulary.txt` | 4.1 KB | JLPT N5-N3 vocabulary |
| `general-knowledge.txt` | 4.7 KB | Biology, physics, history facts |
| `medical-content.txt` | 6.8 KB | Pharmacology, pathology content |
| `README.md` | 1.7 KB | Fixture documentation |

All tests use inline factory functions (e.g., `makeValidGeneralCard()`) instead of reading these files. The fixtures may have been created for manual script use or future integration tests, but no automated test references them.

**Recommendation**: Keep for now — useful as manual test inputs and reference material. Mark as "manual-only" in fixture README.

---

## Weak Tests

### W1. Integration tests mock Supabase — auth middleware branching untested in protected routes

`cards.test.ts`, `enhance.test.ts`, and `assets.test.ts` all mock `validateSupabaseToken` to always return a valid user. Only `auth.test.ts` exercises the full auth middleware path (missing header, non-Bearer scheme, invalid token, valid token).

The auth middleware in protected routes (`/cards/*`, `/assets/*`) is never truly tested with invalid tokens — the mock always succeeds. If the middleware were accidentally removed from a route group, no test would catch it.

**Risk**: Low — `auth.test.ts` covers the middleware itself well, but a route misconfiguration could slip through.

**Recommendation**: Add one 401 smoke test per integration suite that does NOT mock auth (or mocks it to reject) to verify the middleware is actually applied to those routes.

### W2. No dedicated unit tests for 4 of 5 middleware

| Middleware | Dedicated Unit Test? | Coverage Source |
|------------|---------------------|----------------|
| `rateLimit.ts` | Yes — 7 tests | `rateLimit.test.ts` |
| `contentSize.ts` | No | Indirect via integration tests only |
| `requestId.ts` | No | `health.test.ts` covers generation + response header |
| `errorHandler.ts` | No | Indirect via all integration suites |
| `auth.ts` | No | `auth.test.ts` covers 5 paths well |

**Notable gap**: `contentSize.ts` has complex branching (method check, Content-Length requirement, PDF vs text size limits) with zero dedicated tests. It's only exercised indirectly — and integration tests don't specifically test the size limits.

**Recommendation**: Add unit tests for `contentSize.ts` (priority) and `errorHandler.ts` (medium). `requestId.ts` and `auth.ts` are adequately covered through integration.

### W3. No unit tests for prompt registries

| Component | Tests |
|-----------|-------|
| `src/lib/prompts/generation/index.ts` (`getGenerationConfig`) | None |
| `src/lib/prompts/enhancement/index.ts` (`getEnhancementConfig`) | None |
| 9 generation prompt files (`buildSystemPrompt`, `buildUserMessage`) | None |
| 11 enhancement prompt files | None |
| Hook system (`hooks/`) | 41 tests — well covered |

The registries are thin map lookups, so the risk is low. However, a typo in a domain key or a missing registry entry would only be caught at runtime or through integration tests that happen to use that domain.

**Recommendation**: Add a simple registry test that verifies all 9 generation domains and all 10+1 enhancement domains resolve to valid configs (not `undefined`). One test per registry, ~5 lines each.

---

## Missing Coverage Gaps

| Source File | Unit Test? | Integration Test? | Risk | Notes |
|-------------|-----------|-------------------|------|-------|
| `src/middleware/contentSize.ts` | No | Indirect | **Medium** | Complex branching untested |
| `src/middleware/requestId.ts` | No | `health.test.ts` | Low | Simple UUID generation |
| `src/middleware/errorHandler.ts` | No | Indirect via all | Medium | Error mapping logic untested in isolation |
| `src/middleware/auth.ts` | No | `auth.test.ts` | Low | 5 branches well covered |
| `src/lib/supabase.ts` | No | Mocked everywhere | Low | Thin wrappers around Supabase SDK |
| `src/lib/prompts/generation/index.ts` | No | No | Low | Map lookup |
| `src/lib/prompts/enhancement/index.ts` | No | No | Low | Map lookup |
| `src/lib/validation/auth.ts` | No | `auth.test.ts` | Low | Zod schemas exercised via integration |
| `src/lib/validation/cards.ts` | No dedicated | `cardValidator.test.ts` | Low | Schemas tested implicitly |
| `src/lib/validation/enhance.ts` | No dedicated | `enhance.test.ts` | Low | Schemas tested implicitly |
| `src/lib/validation/assets.ts` | No dedicated | `assets.test.ts` | Low | Schemas tested implicitly |

---

## Scripts Assessment

| Script | Status | Recommendation |
|--------|--------|----------------|
| `scripts/smoke-test.ts` | Working, parameterized (`BASE_URL`) | **Keep** — primary deployment QA tool |
| `scripts/test-domains.ts` | Working, parameterized (`BASE_URL`) | **Keep** — useful manual dev/demo tool for 2 domains |
| `scripts/test-lang.ts` | Hardcoded staging URL, single-purpose | **Delete** — redundant with `cards.test.ts`, not parameterized |
| `scripts/test-med-short.ts` | Hardcoded staging URL, subset of `test-domains` | **Delete** — fully redundant |
| `scripts/spot-check-enhance.ts` | **Broken** — imports deleted v1.0.0 prompt files | **Delete** — cannot run since Session 20 refactor |
| `scripts/spot-check-live.ts` | **Broken** — imports deleted v1.0.0 prompt files | **Delete** — cannot run since Session 20 refactor |

---

## Test-Implementation Coupling

Minimal. One notable pattern: `rateLimit.test.ts` imports `_resetBuckets` — a test-only export for clearing in-memory state between tests. This is a standard test hook pattern and not problematic.

---

## Consistency Assessment

- All test files use `describe`/`it` blocks consistently
- All use factory functions with override parameters (`makeValidGeneralCard({...overrides})`)
- File naming maps 1:1 to source files (e.g., `claude.test.ts` tests `claude.ts`)
- Integration tests follow a shared pattern: `createTestApp()` + `setupDefaultMocks()` + request helpers
- No deviation from these patterns across any of the 15 test files

---

## Redundancy Assessment

Some overlap exists between integration tests for error codes (e.g., 401 tested in `auth.test.ts`, `cards.test.ts`, `enhance.test.ts`, `assets.test.ts`) but this is intentional — each suite validates its own auth requirements. No significant redundancy to eliminate.

---

## Positive Findings

- **74 cardValidator tests** — most thoroughly tested service, covers all 10 domains
- **41 hook tests** — comprehensive coverage of the complex hook system
- **40 htmlUtils tests** — excellent coverage of TTS content extraction edge cases
- **Factory function pattern** used consistently across all test files — easy to maintain
- **Error path coverage**: All external services (Claude, TTS, Unsplash) test timeout, 4xx, and 5xx paths
- **Zero stale references** — no tests import deleted code despite major refactors (v1.0.0 deletion, LANG v1 removal, route split)
- **Cold-start timeouts resolved** — all 334 tests pass consistently (previously 2 intermittent timeouts)

---

## Prioritized Recommendations

### High Priority
1. **Delete 4 broken/redundant scripts**: `test-lang.ts`, `test-med-short.ts`, `spot-check-enhance.ts`, `spot-check-live.ts`

### Medium Priority
2. **Add `contentSize.ts` unit tests**: Cover method check, Content-Length requirement, text vs PDF limits, missing Content-Length edge case
3. **Add `errorHandler.ts` unit tests**: Cover HTTPException mapping, ZodError handling, unknown error fallback
4. **Add prompt registry tests**: Verify all domain keys resolve to valid configs (one test per registry)

### Low Priority
5. **Add auth-applied smoke tests**: One 401 test per protected route suite without mocking auth, to catch route misconfiguration
6. **Update fixture README**: Mark `test/fixtures/` as manual-only test data
7. **Consider `contentSize` integration tests**: Explicitly test 413 responses for oversized payloads

---

*This is a findings-only document. No code was changed.*
