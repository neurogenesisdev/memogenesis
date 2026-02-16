# Architecture Audit

Comprehensive audit of documentation-reality drift, dead code, and architectural inconsistencies.

*Audited: 2026-02-16*

---

## Critical (2) — blocks correctness or causes confusion

### C1. `generation_requests` schema in architecture.md diverges from actual migration

**Files:** `docs/architecture.md:220-232` vs `supabase/migrations/20260127000002_create_usage_tables.sql:16-29`

| Issue | architecture.md says | Migration has |
|-------|---------------------|---------------|
| Column name | `source_content TEXT` | `source_content_hash TEXT NOT NULL` |
| Missing column | *(omitted entirely)* | `domain TEXT NOT NULL` |
| Phantom CHECK value | `content_type IN ('text', 'url', 'pdf', 'transcript')` | `content_type IN ('text', 'url', 'pdf')` |
| NOT NULL constraints | `card_count`, `tokens_used`, `cost_cents` nullable | All three are `NOT NULL` in migration |

**Impact:** Anyone implementing against the documented schema will write incorrect queries. The `'transcript'` content type doesn't exist anywhere in the codebase.

### C2. LANG v1 schemas are dead code — zero importers

**File:** `src/lib/validation/cards.ts:92-141`

Dead definitions (~50 lines):
- `LANGMetadataSchema`
- `LANGCardSchema`
- `LANGGenerateOutputSchema`
- 3 derived types (`LANGMetadata`, `LANGCard`, `LANGGenerateOutput`)

Zero imports from `src/` or `test/`. LANG v1 was fully replaced by the LANGv2 hook system. These schemas are orphaned.

---

## Important (7) — should fix for maintainability

### I1. 5 dead types in `src/types/index.ts` — zero importers

| Type | Line | Notes |
|------|------|-------|
| `ContentType` | 76 | Also includes phantom `'transcript'` |
| `GenerationStatus` | 79 | |
| `GeneratedCard` | 82-88 | |
| `EnhancementOptions` | 91-97 | |
| `UsageInfo` | 100-106 | |

Zod schemas are the single source of truth for request/response shapes. These hand-maintained type aliases duplicate and silently drift from the Zod definitions.

### I2. `ProductSource` missing `'web_app'`

**PRD lines 152, 225, 275** list `'web_app'` as a valid product source.

Omitted from:
- `src/types/index.ts:61-65`
- `src/lib/validation/cards.ts:32-37`
- `supabase/migrations/20260127000002_create_usage_tables.sql:6`

Will block web app integration when that client is built. Requires Zod schema + type + DB migration change.

### I3. architecture.md middleware diagram is misleading

**Documented chain:** `requestId → contentSize → auth → rateLimit → usage`

**Actual chain in `src/index.ts:16-25`:**
- **Global middleware:** `logger → cors → requestId → contentSize → errorHandler`
- **`auth`** is route-specific (applied per-route group, lines 32-36)
- **`rateLimit`** is per-handler (inside individual route handlers)
- **`usage`** is a service call, not middleware at all

### I4. Stale "5a/5b" phase labels in architecture.md

| Location | Says | Should be |
|----------|------|-----------|
| Line ~250: `/export/cards` | Phase 5a | Phase 6 (Export) |
| Lines ~251-252: billing endpoints | Phase 5b | Phase 7 (Billing) |
| Lines ~264-265: env variables table | Phase 5b | Phase 7 |

Per PRD, correct numbering is Phase 6 (Export) and Phase 7 (Billing).

### I5. 5 of 6 scripts undocumented

Contents of `scripts/`:

| Script | Documented? |
|--------|-------------|
| `smoke-test.ts` | Yes (architecture.md) |
| `test-domains.ts` | No |
| `test-lang.ts` | No |
| `test-med-short.ts` | No |
| `spot-check-enhance.ts` | No |
| `spot-check-live.ts` | No |

### I6. `CONFLICT` error code in PRD but not implemented

PRD line 357 lists `CONFLICT` (HTTP 409). Not present in:
- `ErrorCode` type (`src/types/index.ts:50-58`)
- `errorHandler.ts` status-to-code mapping

Auth conflicts (e.g., duplicate signup) are handled directly by Supabase responses, so this may be intentionally omitted — but the PRD/code mismatch should be reconciled.

### I7. Test count stale across all docs

| Source | Count |
|--------|-------|
| `docs/architecture.md` | 332 |
| `MEMORY.md` | 325 |
| Actual (`it(`/`test(` grep) | ~334 |

Drifts every session. Consider removing hard-coded counts or automating.

---

## Minor (4) — cleanup when convenient

### M1. Stale comments in `src/types/index.ts`

| Line | Comment | Issue |
|------|---------|-------|
| 13-14 | `// KV namespace for rate limiting (Phase 2)` | KV was never used; rate limiting is in-memory |
| 19 | `// Claude API (Phase 2)` | Stale phase reference |
| 28 | `// Stripe (Phase 5b)` | Should say Phase 7 |

### M2. FK references and `ON DELETE CASCADE` missing from docs

| Schema | architecture.md | Migration |
|--------|----------------|-----------|
| `usage_records.user_id` | `REFERENCES public.users(id)` | `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `generation_requests.user_id` | `REFERENCES public.users(id)` | `REFERENCES auth.users(id) ON DELETE CASCADE` |

Both `ON DELETE CASCADE` and the `auth.users` (vs `public.users`) reference are omitted.

### M3. `users` table docs omit NOT NULL constraints

architecture.md shows columns with `DEFAULT 0` / `DEFAULT NOW()` but without `NOT NULL`. The actual migration has `NOT NULL DEFAULT 0` and `NOT NULL DEFAULT NOW()` on `free_cards_used`, `free_cards_reset_at`, `created_at`, `updated_at`.

### M4. `logger()` and `cors()` middleware not mentioned in architecture.md

`src/index.ts:17-18` applies both globally before `requestId` and `contentSize`, but the middleware section of architecture.md doesn't list them.

---

## Positive Findings (no action needed)

These areas passed audit with zero issues:

- All 9 generation prompts exist, versioned at v1.2.0, registered in `generation/index.ts`
- All 11 enhancement prompts exist, versioned at v1.2.0, registered in `enhancement/index.ts`
- Complete hook system (7 files) matches documentation exactly
- All 7 services, 5 middleware, 6 routes exist as documented
- Zero circular dependencies detected
- All `package.json` deps actively used; dead spike deps (`jszip`, `sql.js`) confirmed removed
- All 8 `ErrorCode` values correctly mapped to HTTP statuses in `errorHandler.ts`
- Type-only imports used consistently across all source files
- File naming conventions consistent within each directory
