# Flashcard Tools Backend
Serverless API powering the **Memogenesis** ecosystem: AI flashcard generation, enhancement, TTS/images, and usage-based billing.

## Current Status
- **Phase**: Phases 1-4 (Setup/Auth, Generation, Enhancement, Assets) complete. Phase 5a (Export) postponed — client-side .apkg. Phase 5b (Billing) complete — all migrations applied to production. Phase 6 (Card Library & GDPR) complete — cards table, CRUD, DELETE /account, GET /account/export. Phase 7a-7b (Structured HTML + Furigana) complete across all 10 domains. All Priority 1-3 sub-hooks complete (13 sub-hooks across 5 domains). Test suite split: unit tests run in Node pool, integration tests in Workers pool. `user_guidance` field added to generation. Session 54: codebase audit — 10 findings. Session 55: multi-language support — all 10 domains accept `source_language`/`output_language`, `user_language` DB column, `detected_language` in response. Session 59: directive mode (`content_type: 'prompt'`) — generate cards from instructions instead of source content, all 10 domains.
- **Staging URL**: https://flashcard-backend-staging.luiswgordon.workers.dev
- **Stripe account**: `acct_1Szh7MAN8DCenR0O` ("neurogenesis") — test-mode `sk_test_` key on production
- **Start of session**: Read the last 1-2 entries in `docs/session-log.md` for recent context

## Next Session Tasks
1. **Deploy to production** — Backend code deployment when ready (`npm run deploy:production`)
2. **Phase 5a (Export) postponed** — deferred until browser extension/Android app need it

## CRITICAL Constraints
- **NEVER** return internal error details to clients (stack traces, DB errors)
- **NEVER** process oversized content — validate Content-Length when present
- **NEVER** use `git clean` — it permanently deletes untracked files (audit docs, plans, configs). Use `git checkout -- .` to revert tracked file changes only.
- **NEVER** make code changes during a `/review` — reviews are read-only; report findings and stop.
- **ALWAYS** include `request_id` in every response (success and error)
- **ALWAYS** track `product_source` in UsageRecords
- **ALWAYS** validate input with Zod before any processing

## Content Limits
| Type | Max Size | Action |
|------|----------|--------|
| Text (raw) | 100KB | 413 response |
| URL (fetched) | 100KB after extraction | Truncate + warn |
| PDF file | 10MB | 413 response |
| PDF extracted | 100KB | Truncate + warn |

## Session Workflow
1. **Start**: Read @../../PRD.md (PRD 1) → identify current phase and acceptance criteria
2. **During**: Follow conventions below → implement against PRD requirements
3. **End**: Run Session Completion checklist below

## Commands
```bash
npm run dev                    # wrangler dev --local
npm run test                   # vitest (both unit + integration projects)
npm run test:unit              # vitest --project unit (Node pool, fast)
npm run test:integration       # vitest --project integration (Workers pool)
npm run test:coverage          # vitest --coverage (both projects)
npm run typecheck              # tsc --noEmit
npm run lint                   # eslint src/
npm run lint:fix               # eslint src/ --fix
npm run deploy:staging         # wrangler deploy --env staging
npm run deploy:production      # wrangler deploy --env production
npm run db:migrate             # Apply Supabase migrations
npm run db:generate            # Generate types → src/types/database.ts
```

## Documentation
| Document | Purpose | Update Frequency |
|----------|---------|------------------|
| @../../PRD.md | Source of truth for requirements (PRD 1) | When scope changes |
| @docs/architecture.md | Living system state | When structure changes |
| docs/session-log.md | Append-only session notes | Every session |
| README.md | Setup, commands, getting started | When setup/commands change |

**Rule**: If PRD.md and CLAUDE.md conflict, PRD.md wins. PRD lives at repo root: `../../PRD.md`

## Tech Stack
- Runtime: Cloudflare Workers
- Framework: Hono v4.x
- Database: Supabase (PostgreSQL)
- Auth: Supabase Auth (email + OAuth)
- Payments: Stripe (subscription + metered overage billing)
- AI: Claude API (claude-sonnet-4-5-20250929 primary, claude-haiku-4-5-20251001 for cost-sensitive)
- TTS: OpenAI TTS API (tts-1)
- Images: Unsplash API
- Object Storage: Cloudflare R2 (TTS cache)
- Testing: Vitest + @cloudflare/vitest-pool-workers

## Project Structure
```
src/
├── index.ts              # Hono app entry
├── routes/               # Route handlers
│   ├── cards.ts          # Thin router composing generate + enhance
│   ├── generate.ts       # POST /cards/generate handler
│   ├── enhance.ts        # POST /cards/enhance handler
│   ├── auth.ts, assets.ts, health.ts
│   ├── billing.ts, usage.ts, library.ts, account.ts
├── middleware/           # auth, rateLimit, tieredRateLimit, contentSize, requestId, errorHandler
├── services/             # claude, tts, unsplash, usage, stripe, billing, cardValidator, enhancementProcessor, imageQueryExtractor
├── lib/
│   ├── supabase.ts       # Database client
│   ├── htmlUtils.ts      # HTML stripping, TTS content extraction
│   ├── prompts/
│   │   ├── generation/   # 9 domain prompts + registry (index.ts)
│   │   ├── enhancement/  # 10 monolithic reference prompts + fallback + registry (index.ts)
│   │   └── hooks/        # Hook-based prompt architecture (all 10 domains — generation + enhancement)
│   └── validation/       # Zod schemas by domain
└── types/                # index.ts (shared), database.ts (generated)
scripts/
├── smoke-test.ts         # 14 live smoke tests against Supabase
└── test-domains.ts       # Domain testing utility
supabase/
└── migrations/           # SQL migration files
test/
├── fixtures/             # Test corpus (japanese-vocabulary.txt, general-knowledge.txt, medical-content.txt)
├── unit/                 # Service and lib tests
└── integration/          # Route tests
docs/
├── session-log.md
├── architecture.md
├── research/             # Background research
└── spikes/               # Spike documentation + code
```

## Code Conventions

### TypeScript
- Strict mode enabled
- Use type-only imports: `import type { User } from './types'`
- Prefer interfaces for objects, types for unions
- No `any` — use `unknown` with runtime narrowing

### Validation (Zod)
- Location: `src/lib/validation/{domain}.ts`
- Naming: `{Action}RequestSchema`, `{Action}ResponseSchema`
- Export types: `export type GenerateRequest = z.infer<typeof GenerateRequestSchema>;`
- Use `.strict()` to reject unknown fields

### Prompts
- All 10 domains use hook-based architecture for both generation and enhancement (`promptVersion: '2.0.0'`)
- Hooks: `src/lib/prompts/hooks/{domain}/{domain}-domain-hook.ts` (generation) + `{domain}-enhance-hook.ts` (enhancement)
- Master assemblers: `hooks/master-base.ts` (generation) + `hooks/master-enhance-base.ts` (enhancement)
- Registries: `generation/index.ts` → `getGenerationConfig()`, `enhancement/index.ts` → `getEnhancementConfig()`
- Monolithic files (`generation/{domain}-v1.2.0.ts`, `enhancement/enhance-{domain}-v1.2.0.ts`) kept as reference — constants/schemas still imported by hooks
- Never edit prompts in-place — increment version for changes
- Route handlers import from registries, not individual prompt files

### Prompt HTML Output
All generation and enhancement prompts must output structured HTML with `fc-*` CSS classes. This is the rendering contract consumed by all client applications.

- **Required wrapper**: `fc-front` / `fc-back` on outermost divs
- **Section pattern**: `<div class="fc-section fc-{type}"><div class="fc-heading">...</div><div class="fc-content">...</div></div>`
- **Valid section types**: `fc-meaning`, `fc-example`, `fc-notes`, `fc-meta`, `fc-formula`, `fc-code`, `fc-source`
- **Tags**: `<span class="fc-tag">namespace::value</span>` inside `fc-meta`
- **Domain-specific sections**: See PRD "Domain-specific section types" table
- **NEVER** use inline styles — all styling via CSS classes
- **NEVER** invent new `fc-*` classes without updating the add-on's `FC_STYLESHEET`

### Furigana (LANG Domain Prompts)
- Format: `<ruby>kanji<rt>reading</rt></ruby>`
- Annotate each kanji individually: `<ruby>食<rt>た</rt></ruby>べる` not `<ruby>食べる<rt>たべる</rt></ruby>`
- Only kanji get furigana — never hiragana, katakana, romaji, or English text
- `lang_metadata.reading` still exists for search/accessibility — furigana is additionally inline in HTML
- Furigana in both front (fc-reading) and back (fc-example fc-jp) fields

### Enhancement Prompt Formatting
- When `fix_formatting` is requested, upgrade plain-text cards to `fc-*` HTML structure
- Preserve existing `fc-*` markup — don't re-wrap already-structured content
- Detection: check for `fc-front` or `fc-back` class to determine if card is already structured

### Request/Response
```typescript
// Success: { request_id: string, ...payload }
// Error:   { request_id: string, error: string, code: string }
```

### Hono Patterns
- Access request ID: `c.get('requestId')`
- Throw errors via `HTTPException` for consistent response format
- Group routes by domain in `routes/{domain}.ts`

### Error Codes
`VALIDATION_ERROR` | `CONTENT_TOO_LARGE` | `RATE_LIMITED` | `USAGE_EXCEEDED` | `UNAUTHORIZED` | `CONFLICT` | `INTERNAL_ERROR`

## External API Patterns

| Service | Timeout | Retry | Notes |
|---------|---------|-------|-------|
| Claude API | 60s | Once on 5xx (2s sleep on 529) | Primary: `claude-sonnet-4-5-20250929` |
| OpenAI TTS | 15s | None | Cache in R2 first |
| Stripe | 25s | Idempotency keys, maxNetworkRetries: 1 | Format: `{user_id}:{action}:{day}` |
| Unsplash | 10s | None | Always include `image_attribution` |

### R2 TTS Cache Pattern
- Key: `SHA256(text + voice + language)`
- Path: `tts-cache/{key}.mp3`
- Check cache before calling OpenAI TTS
- Cache hit → return signed URL (1hr expiry)
- Cache miss → generate → store → return signed URL
- Object expiry: 90 days

## Boundaries

### ⚠️ Ask First
- Adding new environment variables
- Changing database schema
- Modifying rate limits or pricing
- Adding new external API integrations
- Introducing API versioning (e.g., `/v1/` prefix)

### 🚫 Never
- Commit secrets (use `wrangler secret put`)
- Store raw user content longer than 30 days
- Skip validation for "trusted" sources

## Environment Behavior
| Setting | Local Dev | Staging | Production |
|---------|-----------|---------|------------|
| Rate limits | Disabled | Disabled | Enforced (10 req/min per handler) |
| Tiered limits | Disabled | Disabled | Enforced (hourly gen + daily ops per tier) |
| Free tier | Bypassed | Bypassed | Enforced (50 cards/month) |
| RATE_LIMIT_KV | Absent (in-memory fallback) | KV namespace | KV namespace |
| Log level | debug | debug | info |
| Stripe | N/A | Test mode | Live mode |

## Test Fixtures
Location: `test/fixtures/`
- `japanese-vocabulary.txt` — JLPT N5-N3 vocabulary, grammar, expressions (~4KB)
- `general-knowledge.txt` — Biology, physics, history, art facts + edge cases (~730 words)
- `medical-content.txt` — Pharmacology, pathology, anatomy + edge cases (~950 words)

## Session Completion
1. `npm run typecheck` — must pass
2. `npm run lint:fix` — fix warnings
3. `npm run test` — all tests pass
4. If schema changed: `npm run db:generate`
5. **If request/response schemas changed** (files in `src/lib/validation/`): deploy backend to staging **before** any client deploy. See root CLAUDE.md § Deployment Coordination. `.strict()` Zod schemas reject unknown fields — any new request field is a breaking change.
6. Append to `docs/session-log.md`
7. Update `docs/architecture.md` if structure changed
8. Update `README.md` if setup or commands changed
9. Update "Current Status" above
10. **Commit and push** — work is not complete until pushed

## Non-Goals (This Phase)
- WebSocket connections
- Batch job queuing
- Custom card templates
- Team/organization accounts
- API key auth (JWT only)
