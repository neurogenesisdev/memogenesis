# Architecture

Living document describing the current system state. Update as the system evolves.

*Last updated: 2026-03-04 (Session 54 — codebase audit implementation)*

---

## Overview

Serverless API powering the **Memogenesis** ecosystem: AI flashcard generation, enhancement, TTS/images, and billing. Deployed on Cloudflare Workers.

## System Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                              Clients                                     │
│  ┌──────────────┐  ┌──────────────────┐  ┌────────────────┐            │
│  │ Anki Add-on  │  │ Browser Extension │  │  Android App   │            │
│  └──────┬───────┘  └────────┬─────────┘  └───────┬────────┘            │
└─────────┼───────────────────┼────────────────────┼──────────────────────┘
          │                   │                    │
          └───────────────────┼────────────────────┘
                              │ HTTPS
                              ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                     Cloudflare Workers (Hono)                            │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │ Global: logger → cors → requestId → contentSize → errorHandler    │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│  ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐   │
│  │  auth  │ │ cards  │ │ assets │ │ export │ │billing │ │ health │   │
│  └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
          │                   │                    │
          ▼                   ▼                    ▼
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   Supabase   │     │  Claude API  │     │    Stripe    │
│ (PostgreSQL) │     │              │     │              │
└──────────────┘     └──────────────┘     └──────────────┘
          │                   
          ▼                   
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│ Supabase Auth│     │ OpenAI TTS   │     │   Unsplash   │
│              │     │              │     │              │
└──────────────┘     └──────────────┘     └──────────────┘
                              │
                              ▼
                     ┌──────────────┐
                     │ Cloudflare R2│
                     │ (TTS Cache)  │
                     └──────────────┘
```

### Middleware Detail

- **Global middleware** (applied to all routes in `src/index.ts`): `logger → cors(origin-validated) → requestId(validated) → contentSize → errorHandler`
- **`cors`**: Origin-validated via `ALLOWED_ORIGINS` env var (comma-separated). Returns exact origin or null. `credentials: true`, explicit allow/expose headers, `maxAge: 86400`.
- **`requestId`**: Validates client-supplied `X-Request-ID` (1-128 chars, `/^[a-zA-Z0-9._-]+$/`). Invalid IDs silently replaced with `crypto.randomUUID()`.
- **`contentSize`**: Validates `Content-Length` when present. Missing `Content-Length` passes through (Cloudflare enforces at edge). Only `application/pdf` gets 10MB limit; all others 100KB.
- **`auth`** is route-specific — applied per route group (e.g., `/cards/*`, `/assets/*`)
- **`rateLimit`** is per-handler — fixed-window counter backed by Cloudflare KV (production) or in-memory Map (local dev). Keyed by `ratelimit:{userId}:{handler}:{windowId}`.
- **`tieredRateLimit`** is per-handler — tier-based hourly generation caps and daily operation caps. Tier lookup cached in KV (5min TTL) → in-memory → Supabase.
- **`usage`** is a service call (`src/services/usage.ts`), not middleware. Generate route uses atomic `check_and_reserve_usage` Supabase RPC (SELECT ... FOR UPDATE) to eliminate TOCTOU race.

## Implemented Components

### Phase 1: Project Setup & Auth (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| Project structure | ✅ Created | Hono + TypeScript + Vitest |
| wrangler.toml | ✅ Created | Staging + Production envs |
| Request ID middleware | ✅ Created | UUID per request |
| Content size middleware | ✅ Created | 100KB text, 10MB PDF limits |
| Error handler | ✅ Created | `app.onError()` — consistent error format with request_id |
| Health routes | ✅ Created | /health, /health/ready (real Supabase check) |
| Auth routes | ✅ Created | signup, login, refresh, me — Supabase Auth integration |
| Auth validation | ✅ Created | Zod schemas (signup, login, refresh) |
| Supabase client | ✅ Created | Client + admin helpers + token validation |
| Auth middleware | ✅ Created | JWT validation, sets userId/userEmail on context |
| Tests | ✅ Created | Unit/integration tests + 14 smoke tests |
| Supabase project | ✅ Configured | Email provider enabled, smoke tests passing |
| Smoke tests | ✅ Created | `scripts/smoke-test.ts` — 14 tests against live Supabase |
| Deployment | ✅ Staging | https://flashcard-backend-staging.luiswgordon.workers.dev |
| Observability | ⏳ Pending | Error alerting, analytics dashboard |

### .apkg Generation Spike (Complete)

Server-side .apkg generation is **not viable** in Cloudflare Workers. See [docs/spikes/apkg-generation.md](../docs/spikes/apkg-generation.md).

- `sql.js` WASM build fails (uses `fs.readFileSync`)
- `sql.js` asm.js build fails (unprefixed `require()` breaks esbuild)
- JSZip works fine in Workers
- SQLite schema + generator logic validated (12 tests pass)

**Decision**: Backend provides `/export/cards` (JSON). Each client generates `.apkg` locally:
- Browser extension: `sql.js` WASM + JSZip
- Android app: `sql.js` or native SQLite
- Anki add-on: Python built-in `sqlite3`

Spike code preserved at `docs/spikes/apkg-code/` for reference when building browser extension. Temporary routes (`src/routes/spike.ts`) and tests (`test/integration/apkg-spike.test.ts`) were deleted.

### Phase 2: Card Generation (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| Card validation schemas | ✅ Created | `src/lib/validation/cards.ts` — All 10 domain schemas |
| Claude API service | ✅ Created | `src/services/claude.ts` — 60s timeout, retry on 5xx (2s backoff on 529), observability logging |
| Rate limit middleware | ✅ Created | `src/middleware/rateLimit.ts` — KV-backed fixed-window counter, X-RateLimit headers, per-handler separation |
| Tiered rate limits | ✅ Created | `src/middleware/tieredRateLimit.ts` — tier-based hourly/daily caps (free/plus/pro) |
| Usage service | ✅ Created | `src/services/usage.ts` — free tier (50/month), paid user bypass, recordUsage |
| Usage tables migration | ✅ Created | `supabase/migrations/20260127000002_create_usage_tables.sql` |
| Domain prompts (v1.0.0) | 🗑️ Deleted | Superseded by v1.2.0; removed in structural refactor (Session 20) |
| Domain prompts (v1.3.0) | ✅ Created | Structured HTML output with `fc-*` CSS classes — 9 domains in `generation/` (LANG uses hooks); `image_search_query` in all |
| TTS/Image hints | ✅ Added | `audio_recommended`, `image_recommended`, `image_search_query` optional fields in all domain metadata |
| Card validators | ✅ Created | `src/services/cardValidator.ts` — Validators for all 10 domains |
| `/cards/generate` endpoint | ✅ Created | `src/routes/generate.ts` — registry dispatch via `getGenerationConfig()`, LANG uses hook system |
| Test fixtures | ✅ Created | Japanese vocabulary, general knowledge, medical content |
| Unit tests | ✅ Created | Card validator, Claude, usage, rate limit tests |
| URL content extraction | ⏳ Deferred | Client-side extraction sufficient for MVP |

**Domain Metadata Fields**:
- All domains include optional `audio_recommended?: boolean`, `image_recommended?: boolean`, and `image_search_query?: string | null` hints
- `image_search_query`: 3-8 word English query describing a concrete photographable scene for Unsplash search
- LANG: pronunciation-focused content benefits from TTS; bidirectional pairs share `image_search_query`
- ARTS: visual identification cards and music content flagged appropriately
- MED/GENERAL/STEM-M: diagrams, anatomy, graphs flagged for images
- FIN/LAW/STEM-CS: all now include `image_recommended` and `image_search_query` support

### Phase 3: Card Enhancement (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| Enhancement validation schemas | ✅ Created | `src/lib/validation/enhance.ts` — input/output schemas |
| Enhancement prompt template | ✅ Created | `src/lib/prompts/enhancement/enhance-v1.2.0.ts` — domain-agnostic fallback |
| Domain-specific enhance prompts | ✅ Migrated | All 10 domains now hook-based (`promptVersion: '2.0.0'`); monolithic v1.2.0 files kept as reference |
| Enhancement processor | ✅ Created | `src/services/enhancementProcessor.ts` — validation, merge, partial failure |
| `/cards/enhance` endpoint | ✅ Created | `src/routes/enhance.ts` — registry dispatch via `getEnhancementConfig()`, TTS/images integrated, paired card grouping for deduped Unsplash calls |
| `image_search_query` | ✅ Added | AI-generated image queries in all enhancement + generation prompts; paired cards share one Unsplash call |
| Unit tests | ✅ Created | Enhancement processor tests |
| Integration tests | ✅ Created | Enhance endpoint tests |

### Phase 4: Asset Generation (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| TTS validation schemas | ✅ Created | `src/lib/validation/assets.ts` |
| TTS service | ✅ Created | `src/services/tts.ts` — OpenAI TTS, R2 caching, 15s timeout |
| Unsplash service | ✅ Created | `src/services/unsplash.ts` — 10s timeout, ToS compliance |
| Image query extractor | ✅ Created | `src/services/imageQueryExtractor.ts` — non-Latin translation |
| URL fetcher service | ✅ Created | `src/services/urlFetcher.ts` — fetch + HTML strip, 10s timeout, 100KB text limit |
| Assets routes | ✅ Created | `src/routes/assets.ts` — POST /tts, GET /tts/:key, POST /image |
| R2 TTS cache | ✅ Configured | Bucket: flashcard-tts-cache, 90-day lifecycle rule |
| Enhance integration | ✅ Updated | Per-section TTS (front/answer/example), `tts_back_url` always null; tts_voice/tts_language/tts_speed params |
| CJK answer length support | ✅ Added | `cardValidator.ts` — `isCJKDominant()`, `checkAnswerLength()` for GENERAL and MED validators |
| Usage service error handling | ✅ Added | `UsageServiceError` with typed error codes; Supabase query errors now throw instead of silently failing |
| HTML-aware validators | ✅ Updated | `cardValidator.ts` — `stripHtmlTags()` before text checks (answer length, context leaks) |
| LANG TTS whitelist | ✅ Created | `htmlUtils.ts` — `extractLangTtsContent()` whitelists fc-jp/fc-target for TTS; fc-word/fc-cloze only when non-Latin; strips cloze markers |
| Per-section TTS extraction | ✅ Created | `htmlUtils.ts` — `extractBackTtsSections()` splits back into answer (fc-meaning) + example (fc-example); LANG whitelist, non-LANG blacklist; div-depth parsing via `extractSectionHtml()` |
| TTS speed control | ✅ Added | `speed` param (0.5–2.0) in TTS service, cache key, enhance/assets schemas |
| Unit tests | ✅ Created | Run `npm test` for current count |

### Hook-Based Prompt Architecture (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| Hook type system | ✅ Created | `src/lib/prompts/hooks/types.ts` — `DomainHook`, `LangHook`, `FewShotExample`, `MismatchWarning` |
| Language detection | ✅ Created | `src/lib/prompts/hooks/detection.ts` — Unicode-block detectors (JA, ZH, KO, Devanagari, Arabic, Cyrillic) |
| Master base prompt | ✅ Created | `src/lib/prompts/hooks/master-base.ts` — universal SRS rules, 14-step assembly, directive mode (`DIRECTIVE_FIDELITY_RULE`) |
| Hook registry | ✅ Created | `src/lib/prompts/hooks/hook-registry.ts` — `getHook()`, `getHookOptionsForUI()`, `detectHookMismatch()` |
| LANG domain hook | ✅ Created | `src/lib/prompts/hooks/lang/lang-domain-hook.ts` — language-universal rules, schema builder, `image_search_query` in JSON Schema |
| Japanese sub-hook | ✅ Created | `src/lib/prompts/hooks/lang/ja.ts` — furigana (explicit section enumeration), JLPT, ruby annotations, 6 examples with `image_search_query` |
| Korean sub-hook | ✅ Created | `src/lib/prompts/hooks/lang/ko.ts` — TOPIK 1-6, speech levels, particle alternation, Hanja, Revised Romanization, 6 examples with `image_search_query` |
| Russian sub-hook | ✅ Created | `src/lib/prompts/hooks/lang/ru.ts` — CEFR A1-C2, stress marks (U+0301), verbal aspect, 6 grammatical cases, gender, scientific transliteration, 6 examples with `image_search_query` |
| Arabic sub-hook | ✅ Created | `src/lib/prompts/hooks/lang/ar.ts` — CEFR A1-C2, RTL rendering (`dir="rtl" lang="ar"` on fc-target), DIN 31635 romanization, triliteral root morphology, tashkeel policy, dialect labeling (MSA/Egyptian/Levantine/Gulf/Moroccan), 6 examples with `image_search_query` |
| Default CEFR sub-hook | ✅ Created | `src/lib/prompts/hooks/lang/default.ts` — romanization, IPA, CEFR A1-C2, 3 examples with `image_search_query` |
| LANGv2 schemas | ✅ Created | `src/lib/validation/cards.ts` — `LANGv2MetadataSchema` (includes `image_search_query`), `LANGv2CardSchema`, `LANGv2GenerateOutputSchema` |
| LANGv2 validator | ✅ Created | `src/services/cardValidator.ts` — `validateLANGv2Card()`, `filterAndValidateLANGv2Cards()`, `syncImageFieldsAcrossPairs()` |
| Route integration | ✅ Updated | `src/routes/generate.ts` — `hook_key` request field, hook-based LANG dispatch, prompt version `2.0.0` |
| Hook tests | ✅ Created | Registry, assembly, schema, detection, mismatch, validator, pair sync tests |
| GENERAL domain hook | ✅ Created | `src/lib/prompts/hooks/general/general-domain-hook.ts` — single-hook domain (no sub-hooks), `promptVersion: '2.0.0'` |
| MEM domain hook | ✅ Created | `src/lib/prompts/hooks/mem/mem-domain-hook.ts` — single-hook domain, re-exports `detectTechnique`, `isPersonalImageryList`, `MAJOR_SYSTEM_REFERENCE` |
| GENERAL/MEM registry | ✅ Updated | Registered in hook-registry.ts; generation registry uses `buildMasterPrompt()` |
| GENERAL/MEM tests | ✅ Created | 54 new tests: hooks-general (22) + hooks-mem (32) |
| SKILL domain hook | ✅ Created | `src/lib/prompts/hooks/skill/skill-domain-hook.ts` — single-hook domain, cloze AVOID, `promptVersion: '2.0.0'` |
| ARTS domain hook | ✅ Created | `src/lib/prompts/hooks/arts/arts-domain-hook.ts` — parent hook, cloze AVOID, audio_recommended, `promptVersion: '2.0.0'` |
| ARTS Music Theory sub-hook | ✅ Created | `src/lib/prompts/hooks/arts/arts-music-theory-hook.ts` — interval/scale/chord rules, cloze CONDITIONAL, audio_recommended default, `metadataSchemaExtensions` (4 fields: `notation_system`, `key_signature`, `music_level`, `theory_topic`), 3 examples |
| ARTS parent hook cleanup | ✅ Done | `displayName` → "Arts & Humanities (General)", `buildArtsOutputSchema(subHook?)` with deep-clone merge |
| ARTS music theory Zod schema | ✅ Updated | `ArtsMetadataSchema` — 4 optional fields: `notation_system`, `key_signature`, `music_level`, `theory_topic` |
| LAW domain hook | ✅ Created | `src/lib/prompts/hooks/law/law-domain-hook.ts` — single-hook domain, cloze PREFERRED, jurisdiction required, fc-source, `promptVersion: '2.0.0'` |
| SKILL/ARTS/LAW registry | ✅ Updated | Registered in hook-registry.ts; generation registry uses `buildMasterPrompt()` |
| SKILL/ARTS/LAW tests | ✅ Created | 98 new tests: hooks-skill (32) + hooks-arts (31) + hooks-law (35) |
| MED domain hook | ✅ Created | `src/lib/prompts/hooks/med/med-domain-hook.ts` — single-hook domain, cloze CONDITIONAL, fc-source, drug summary bullet format, `promptVersion: '2.0.0'` |
| FIN domain hook | ✅ Created | `src/lib/prompts/hooks/fin/fin-domain-hook.ts` — single-hook domain, cloze CONDITIONAL, fc-formula, LaTeX, GAAP/IFRS, `promptVersion: '2.0.0'` |
| MED/FIN registry | ✅ Updated | Registered in hook-registry.ts; generation registry uses `buildMasterPrompt()` |
| MED/FIN tests | ✅ Created | 68 new tests: hooks-med (34) + hooks-fin (34) |
| STEM-CS domain hook | ✅ Created | `src/lib/prompts/hooks/stem-cs/stem-cs-domain-hook.ts` — single-hook domain, cloze AVOID, fc-code, output prediction PREFERRED, `promptVersion: '2.0.0'` |
| STEM-M domain hook | ✅ Created | `src/lib/prompts/hooks/stem-m/stem-m-domain-hook.ts` — single-hook domain, cloze CONDITIONAL, fc-formula, LaTeX, Variable Definitions Required, `promptVersion: '2.0.0'` |
| STEM-CS/STEM-M registry | ✅ Updated | Registered in hook-registry.ts; generation registry uses `buildMasterPrompt()` |
| STEM-CS/STEM-M tests | ✅ Created | 71 new tests: hooks-stem-cs (35) + hooks-stem-m (36) |
| Chinese sub-hook | ✅ Created | `src/lib/prompts/hooks/lang/zh.ts` — HSK proficiency, pinyin, tone marking, simplified/traditional, 3 examples |
| MED Pharmacology sub-hook | ✅ Created | `src/lib/prompts/hooks/med/med-pharmacology-hook.ts` — drug card structure, MOA rules, adverse effects, contraindication precision, board relevance, `metadataSchemaExtensions` (4 fields), 3 examples |
| Schema builder infrastructure | ✅ Updated | `buildOutputSchema` type widened to `(subHook?: DomainHook) => Record` — deep-clone + merge for sub-hook schema extensions |
| MED pharmacology Zod schema | ✅ Updated | `MedMetadataSchema` — 4 optional fields: `mechanism`, `adverse_effects_summary`, `contraindications`, `board_relevance` |
| MED Pathology sub-hook | ✅ Created | `src/lib/prompts/hooks/med/med-pathology-hook.ts` — vignette construction, finding associations, clinical pearls, lab values, `metadataSchemaExtensions` (4 fields: `system`, `buzzword`, `classic_presentation`, `board_relevance`), 3 examples |
| MED pathology Zod schema | ✅ Updated | `MedMetadataSchema` — 3 additional optional fields: `system`, `buzzword`, `classic_presentation` |
| MED parent hook cleanup | ✅ Done | `displayName` → "Medical (General)", removed SUB-DOMAIN ROUTING block, removed pharmacology/pathology card rules from `cardTypeRules` |
| MED Anatomy sub-hook | ✅ Created | `src/lib/prompts/hooks/med/med-anatomy-hook.ts` — structure-focused cards, innervation/blood supply formats, spatial relationships, clinical relevance, `metadataSchemaExtensions` (4 fields: `structure_type`, `innervation`, `blood_supply`, `clinical_relevance`), 3 examples |
| MED anatomy Zod schema | ✅ Updated | `MedMetadataSchema` — 4 additional optional fields: `structure_type`, `innervation`, `blood_supply`, `clinical_relevance` |
| FIN parent hook upgrade | ✅ Done | `displayName` → "Finance (General)", `buildFinOutputSchema(subHook?)` with deep-clone merge |
| FIN Exam Prep sub-hook | ✅ Created | `src/lib/prompts/hooks/fin/fin-exam-prep-hook.ts` — certification routing (CFA/CPA/Series 7), IRAC ethics structure, journal entry DR/CR format, LOS references, `metadataSchemaExtensions` (2 fields: `exam_subject`, `los_reference`), 3 examples |
| FIN exam-prep Zod schema | ✅ Updated | `FinCardSubtypeSchema` +2 subtypes (`journal_entry_card`, `ethics_scenario_card`); `FinMetadataSchema` +2 optional fields: `exam_subject`, `los_reference` |
| STEM-M parent hook upgrade | ✅ Done | `displayName` → "Mathematics (General)", `buildStemMOutputSchema(subHook?)` with deep-clone merge |
| STEM-M Statistics sub-hook | ✅ Created | `src/lib/prompts/hooks/stem-m/stem-m-statistics-hook.ts` — hypothesis test cards, distribution parameter cards, p-value interpretation, test type routing, `metadataSchemaExtensions` (3 fields: `test_type`, `distribution`, `significance_level`), 3 examples |
| STEM-M Proofs sub-hook | ✅ Created | `src/lib/prompts/hooks/stem-m/stem-m-proofs-hook.ts` — theorem statement cards, proof strategy cards, counterexample cards, epsilon-delta format, cloze PREFERRED (overrides parent CONDITIONAL), `metadataSchemaExtensions` (3 fields: `proof_technique`, `theorem_name`, `proof_prerequisites`), 3 examples |
| STEM-M statistics + proofs Zod schema | ✅ Updated | `StemMCardSubtypeSchema` +5 subtypes; `StemMMetadataSchema` +6 optional fields (3 statistics + 3 proofs) |
| Priority 3 sub-hook tests | ✅ Created | 139 new tests: hooks-med-anatomy (37) + hooks-fin-exam-prep (32) + hooks-stem-m-statistics (35) + hooks-stem-m-proofs (35) |

**Architecture**: Master base (universal SRS rules) + domain hook + optional sub-hook. LANG uses domain hook + sub-hooks (JA, ZH, KO, RU, AR, default CEFR). MED uses domain hook + sub-hooks (pharmacology, pathology, anatomy). ARTS uses domain hook + sub-hook (music-theory). FIN uses domain hook + sub-hook (exam-prep). STEM-M uses domain hook + sub-hooks (statistics, proofs). Other 4 domains (GENERAL, MEM, SKILL, LAW) are single-hook domains (no sub-hooks). STEM-CS is also single-hook. Non-LANG sub-hooks use `metadataSchemaExtensions` on `DomainHook` — merged into the parent's JSON Schema via deep-clone at runtime (`buildMedOutputSchema(subHook?)`, `buildArtsOutputSchema(subHook?)`, `buildFinOutputSchema(subHook?)`, `buildStemMOutputSchema(subHook?)`). All 10 domains use hook architecture — no monolithic prompts remain in the generation registry. Assembled prompts eliminate duplicated universal rules (~19-32% size reduction). Monolithic v1.2.0 files are preserved as reference (constants and helpers are still imported by hooks).

### Enhancement Hook Architecture (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| Enhancement hook type system | ✅ Created | `src/lib/prompts/hooks/types.ts` — `EnhancementDomainHook`, `EnhanceFewShotExample` interfaces |
| Master enhance base | ✅ Created | `src/lib/prompts/hooks/master-enhance-base.ts` — universal enhance principles, 21-section assembly |
| Enhance hook registry | ✅ Created | `src/lib/prompts/hooks/enhance-hook-registry.ts` — `getEnhanceHook()`, Map-based O(1) lookup |
| Enhancement registry | ✅ Updated | `src/lib/prompts/enhancement/index.ts` — delegates all 10 domains to hooks, generic fallback for unknown |
| GENERAL enhance hook | ✅ Created | `hooks/general/general-enhance-hook.ts` |
| LANG enhance hook | ✅ Created | `hooks/lang/lang-enhance-hook.ts` — `principle1Additions` for furigana/ruby |
| MED enhance hook | ✅ Created | `hooks/med/med-enhance-hook.ts` — `disclaimer`, `userMessageExtra`, fc-source |
| FIN enhance hook | ✅ Created | `hooks/fin/fin-enhance-hook.ts` — `formattingAdditionalRules` for LaTeX |
| STEM-CS enhance hook | ✅ Created | `hooks/stem-cs/stem-cs-enhance-hook.ts` — `formattingAdditionalRules` for code blocks |
| STEM-M enhance hook | ✅ Created | `hooks/stem-m/stem-m-enhance-hook.ts` — `formattingAdditionalRules` for LaTeX |
| LAW enhance hook | ✅ Created | `hooks/law/law-enhance-hook.ts` — citation flag rules, fc-source |
| ARTS enhance hook | ✅ Created | `hooks/arts/arts-enhance-hook.ts` — artwork title flag rules |
| SKILL enhance hook | ✅ Created | `hooks/skill/skill-enhance-hook.ts` — measurement flag rules |
| MEM enhance hook | ✅ Created | `hooks/mem/mem-enhance-hook.ts` — mnemonic notation flag rules |
| Enhancement hook tests | ✅ Created | ~330 tests across 10 domain test files + parity tests |

**Architecture**: Master enhance base (universal principles, output format, failed cards) + domain hook (~25 injection points). Separate from generation hooks — different interface (`EnhancementDomainHook` vs `DomainHook`), no sub-hooks, different registry. All 10 domains at `promptVersion: '2.0.0'`. Route handler `enhance.ts` unchanged — consumes `getEnhancementConfig()` which delegates to hook system. Monolithic `enhance-{domain}-v1.2.0.ts` files preserved as reference (few-shot examples and constants still imported by hooks).

**Hook injection points**: `expertiseDescription`, `disclaimer?`, `principle1Additions?`, `triageExampleReason`, `contextSkipCriteria`, `tagsSkipCriteria`, `contextPriorityList`, `contextGoodExamples`, `contextBadExamples`, `tagNamespace`, `tagCategories`, `tagGoodExamples`, `tagBadExamples`, `formattingCssClasses`, `formattingAdditionalRules?`, `formattingFlagRules?`, `formattingSkipCriteria?`, `imageQueryGuidance`, `imageQueryNullConditions`, `imageQueryExamples`, `fewShotExamples`, `userMessageDomainLabel`, `userMessageExtra?`.

### Structural Refactor (Complete)

| Component | Status | Notes |
|-----------|--------|-------|
| Dead code removal | ✅ Done | Deleted 22 v1.0.0 prompt files + dead `lang-v1.2.0.ts` (~13,000 LOC) |
| LANG v1 validators | ✅ Done | Removed `validateLANGCard()`, `filterAndValidateCards()` + tests from cardValidator |
| File rename | ✅ Done | `html-utils.ts` → `htmlUtils.ts` (camelCase consistency) |
| Prompt reorganization | ✅ Done | Flat `prompts/` → `generation/`, `enhancement/`, `hooks/` subdirs |
| Generation registry | ✅ Done | `src/lib/prompts/generation/index.ts` — `getGenerationConfig()` replaces switch statement |
| Enhancement registry | ✅ Done | `src/lib/prompts/enhancement/index.ts` — `getEnhancementConfig()` replaces switch statement |
| Route split | ✅ Done | `cards.ts` (981 lines) → `generate.ts` + `enhance.ts` + thin router (13 lines) |

### Phase 5b: Billing (Complete)

Phase 5a (Export) postponed — client-side .apkg generation makes server endpoint unnecessary.

| Component | Status | Notes |
|-----------|--------|-------|
| Subscription DB columns | ✅ Done | 8 columns on `users`, billing index, `web_app` product source |
| Subscription types | ✅ Done | `SubscriptionTier`, `SubscriptionStatus`, Stripe env vars in `Env` |
| Usage service rewrite | ✅ Done | Subscription-aware `getUserUsageStatus()`, `canGenerateCards()` with overage support |
| Generate route update | ✅ Done | `cards_remaining` (replaces `free_remaining`), structured 402 response with `reason` |
| Stripe SDK + billing routes | ✅ Done | Checkout, portal, webhook handlers (stripe v20.3.1) |
| Usage route | ✅ Done | `GET /usage/current` with overage calculation |
| Overage reporting | ✅ Done | `invoice.created` webhook → `billing.meterEvents.create()` with `identifier`-based idempotency |

## Database Schema

### users (Supabase Auth + custom)

```sql
-- Extends Supabase auth.users
CREATE TABLE public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_customer_id TEXT,
  free_cards_used INTEGER NOT NULL DEFAULT 0,          -- @deprecated: use subscription-aware usage flow
  free_cards_reset_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- @deprecated: use subscription-aware usage flow
  subscription_tier TEXT NOT NULL DEFAULT 'free',        -- 'free' | 'plus' | 'pro'
  subscription_status TEXT NOT NULL DEFAULT 'active',    -- 'active' | 'past_due' | 'canceled' | 'unpaid'
  stripe_subscription_id TEXT,                           -- Stripe sub_xxx ID
  stripe_price_id TEXT,                                  -- Stripe price_xxx ID
  subscription_period_start TIMESTAMPTZ,                 -- Billing period start (null for free tier)
  subscription_period_end TIMESTAMPTZ,                   -- Billing period end (null for free tier)
  cards_limit_monthly INTEGER NOT NULL DEFAULT 50,       -- Cards included in tier (50/500/2000)
  overage_rate_cents INTEGER NOT NULL DEFAULT 0,         -- Per-card overage cost (0/2/2)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### usage_records

```sql
CREATE TABLE public.usage_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL CHECK (action_type IN ('generate', 'enhance', 'tts', 'image')),
  product_source TEXT NOT NULL CHECK (product_source IN ('anki_addon', 'browser_extension', 'android_app', 'api', 'web_app')),
  card_count INTEGER NOT NULL DEFAULT 0,
  tokens_used INTEGER NOT NULL DEFAULT 0,
  cost_cents INTEGER NOT NULL DEFAULT 0,
  stripe_usage_record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Billing query index (user + generate actions in period)
CREATE INDEX idx_usage_records_billing
  ON public.usage_records (user_id, action_type, created_at)
  WHERE action_type = 'generate';
```

### generation_requests

```sql
CREATE TABLE public.generation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL CHECK (content_type IN ('text', 'url', 'pdf', 'prompt')),
  domain TEXT NOT NULL,
  content_size_bytes INTEGER NOT NULL,
  source_content_hash TEXT NOT NULL,
  cards_generated INTEGER NOT NULL DEFAULT 0,
  prompt_version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### cards

```sql
CREATE TABLE cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  generation_request_id TEXT NOT NULL,
  front TEXT NOT NULL,
  back TEXT NOT NULL,
  card_type TEXT NOT NULL CHECK (card_type IN ('basic', 'cloze')),
  tags TEXT[] NOT NULL DEFAULT '{}',
  notes TEXT NOT NULL DEFAULT '',
  source_quote TEXT NOT NULL DEFAULT '',
  domain TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}',
  confidence_scores JSONB NOT NULL DEFAULT '{}',
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_cards_user_created ON cards (user_id, created_at DESC);
CREATE INDEX idx_cards_user_domain ON cards (user_id, domain) WHERE NOT is_deleted;
CREATE INDEX idx_cards_generation_request ON cards (generation_request_id);

-- RLS policies: select/insert/update/delete own rows (auth.uid() = user_id)
-- Auto-update updated_at trigger on UPDATE
```

## API Endpoints

| Endpoint | Method | Auth | Phase | Status |
|----------|--------|------|-------|--------|
| `/health` | GET | No | 1 | ✅ |
| `/health/ready` | GET | No | 1 | ✅ |
| `/auth/signup` | POST | No | 1 | ✅ |
| `/auth/login` | POST | No | 1 | ✅ |
| `/auth/refresh` | POST | No | 1 | ✅ |
| `/auth/me` | GET | Yes | 1 | ✅ |
| `/cards/generate` | POST | Yes | 2 | ✅ |
| `/cards/enhance` | POST | Yes | 3 | ✅ |
| `/assets/tts` | POST | Yes | 4 | ✅ |
| `/assets/tts/:cacheKey` | GET | Yes | 4 | ✅ |
| `/assets/image` | POST | Yes | 4 | ✅ |
| `/cards` | GET | Yes | 6 | ✅ |
| `/cards/:id` | PATCH | Yes | 6 | ✅ |
| `/cards/:id` | DELETE | Yes | 6 | ✅ |
| `/cards` | DELETE | Yes | 6 | ✅ |
| `/cards/import` | POST | Yes | SP4 | ✅ |
| `/account` | DELETE | Yes | 6 | ✅ |
| `/account/export` | GET | Yes | 6 | ✅ |
| `/usage/current` | GET | Yes | 5b | ✅ |
| `/billing/checkout` | POST | Yes | 5b | ✅ |
| `/billing/portal` | GET | Yes | 5b | ✅ |
| `/billing/webhook` | POST | No (Stripe sig) | 5b | ✅ |

## Environment Variables

| Variable | Required | Phase | Description |
|----------|----------|-------|-------------|
| SUPABASE_URL | Yes | 1 | Supabase project URL |
| SUPABASE_ANON_KEY | Yes | 1 | Supabase anonymous key |
| SUPABASE_SERVICE_ROLE_KEY | Yes | 1 | Supabase service role key |
| ANTHROPIC_API_KEY | Yes | 2 | Anthropic API key |
| OPENAI_API_KEY | Yes | 4 | OpenAI API key (TTS) |
| UNSPLASH_ACCESS_KEY | Yes | 4 | Unsplash API key |
| STRIPE_SECRET_KEY | Yes | 5b | Stripe secret key |
| STRIPE_WEBHOOK_SECRET | Yes | 5b | Stripe webhook signing secret |
| ALLOWED_ORIGINS | Yes | 1 | CORS origin allowlist (comma-separated) |
| RATE_LIMIT_KV | No | 2 | KV namespace for rate limiting (absent in local dev — uses in-memory fallback) |

## Security Considerations

- All secrets stored via `wrangler secret put`
- CORS origin allowlist via `ALLOWED_ORIGINS` env var (no wildcard)
- JWT validation on all protected routes
- X-Request-ID validated (1-128 chars, alphanumeric + dots/underscores/hyphens)
- Content size limits enforced before processing (Content-Length when present)
- Rate limiting per user: 10 req/min per handler (KV-backed fixed window)
- Tiered rate limits: hourly generation caps + daily operation caps per subscription tier
- Atomic usage check + reservation via Supabase RPC (eliminates TOCTOU race)
- No internal error details exposed to clients
- Parameterized queries for all database operations

## Future Upgrades

| Package | Current | Latest | Blocker |
|---------|---------|--------|---------|
| `vitest` | 3.2.4 | 4.0.18 | `@cloudflare/vitest-pool-workers` 0.12.x declares `vitest: 2.0.x–3.2.x` peer dep. Vitest 4 removed `vitest/execute` entry point, requiring a pool-workers rewrite. Cloudflare PR [workers-sdk#11632](https://github.com/cloudflare/workers-sdk/pull/11632) (55 commits, updated 2026-02-25) in progress. See `docs/backlog.md` § "Vitest 3→4 upgrade" for migration notes. |

**Note**: Tests and production both use `compatibilityDate: '2026-01-26'`. The vitest/pool-workers/wrangler stack was upgraded on 2026-02-25 (`vitest` 2.x → 3.2.x, `@cloudflare/vitest-pool-workers` 0.5.x → 0.12.x, `wrangler` 4.63 → 4.68) to fix Windows `workerd` concurrency failures (`ConnectEx` errors at ~25+ concurrent test files). See `docs/backlog.md` § Testing Infrastructure for details. Zod was upgraded from 3.x to 4.x on 2026-02-25.

## Test Infrastructure

The test suite uses vitest 3.2's `projects[]` array to split into two pools within a single `vitest.config.ts`:

| Project | Pool | Files | Tests | Purpose |
|---------|------|-------|-------|---------|
| `unit` | Node.js (default) | 52 | ~1564 | Pure function tests with manual mocking — no workerd overhead |
| `integration` | `@cloudflare/vitest-pool-workers` (workerd) | 9 | ~152 | Route handler tests requiring Hono app + middleware + bindings |

**Why**: All 58 files previously ran through workerd. On Windows, workerd uses loopback TCP connections that hit a concurrency ceiling (~25 files), causing integration test `beforeAll` warmup hooks to timeout under full-suite load. Splitting to Node pool for unit tests eliminates TCP contention entirely.

**Commands**:
- `npm run test` — runs both projects (61 files, ~1706 tests)
- `npm run test:unit` — unit project only (fast, Node pool)
- `npm run test:integration` — integration project only (Workers pool)
- `npm run test:coverage` — both projects with coverage merging

**Config details**: The unit project uses `extends: true` to inherit root `globals`, `testTimeout`, and `coverage`. The integration project uses `defineWorkersProject()` with explicit config because it needs full control of pool options (resolve conditions, main fields). Integration test warmup `beforeAll` blocks are still required — they pre-warm dynamic imports for route registration and prompt loading.

---

*Update this document when system structure changes.*
