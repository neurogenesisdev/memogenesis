# Flashcard Tools Backend
Serverless API powering AI flashcard generation, enhancement, TTS/images, and usage-based billing.

## Current Status
- **Phase**: 4 complete — TTS, images, multi-domain generation (all 10 domains)
- **Last Session**: Session 10 (2026-02-01) — Verified multi-domain support, documented flows
- **Staging URL**: https://flashcard-backend-staging.luiswgordon.workers.dev
- **Blockers**: None — ready for Phase 5 (export/billing) or production
<!-- Update at start of each session -->

## Next Session Tasks
1. **Add TTS/Image hints to generation prompts** — Update each `{domain}-v1.0.0.ts` to output metadata indicating when TTS or images would be beneficial (e.g., `audio_recommended: true` for LANG vocab, `image_required: true` for ARTS identification cards)
2. **Create domain-specific enhancement prompts** — Replace single `enhance-v1.0.0.ts` with domain-specific versions:
   - `enhance-lang-v1.0.0.ts` — Japanese-specific (readings, pitch accent, example sentences)
   - `enhance-general-v1.0.0.ts` — General knowledge context
   - `enhance-med-v1.0.0.ts` — Clinical pearls, drug interactions, red flags
   - etc. for other domains

## CRITICAL Constraints
- **NEVER** return internal error details to clients (stack traces, DB errors)
- **NEVER** process content before validating `Content-Length` header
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
1. **Start**: Read @PRD.md → identify current phase and acceptance criteria
2. **During**: Follow conventions below → implement against PRD requirements
3. **End**: Run Session Completion checklist below

## Commands
```bash
npm run dev                    # wrangler dev --local
npm run test                   # vitest
npm run test:coverage          # vitest --coverage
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
| @PRD.md | Source of truth for requirements | When scope changes |
| @docs/architecture.md | Living system state | When structure changes |
| @docs/session-log.md | Append-only session notes | Every session |
| @README.md | Setup, commands, getting started | When setup/commands change |

**Rule**: If PRD.md and CLAUDE.md conflict, PRD.md wins.

## Tech Stack
- Runtime: Cloudflare Workers
- Framework: Hono v4.x
- Database: Supabase (PostgreSQL)
- Auth: Supabase Auth (email + OAuth)
- Payments: Stripe (metered billing)
- AI: Claude API (claude-sonnet-4-5-20250929 primary, claude-haiku-4-5-20251001 for cost-sensitive)
- TTS: OpenAI TTS API (tts-1)
- Images: Unsplash API
- Object Storage: Cloudflare R2 (TTS cache)
- Testing: Vitest + @cloudflare/vitest-pool-workers

## Project Structure
```
src/
├── index.ts              # Hono app entry
├── routes/               # auth, cards, assets, health (export, billing: Phase 5)
├── middleware/           # auth, rateLimit, contentSize, requestId, errorHandler
├── services/             # claude, tts, unsplash, usage, cardValidator, enhancementProcessor, imageQueryExtractor
├── lib/
│   ├── supabase.ts       # Database client
│   ├── prompts/          # Prompt templates (versioned)
│   └── validation/       # Zod schemas by domain
└── types/                # index.ts (shared), database.ts (generated)
test/
├── fixtures/             # Test corpus (japanese-vocabulary.txt)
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
- Location: `src/lib/prompts/{action}-v{semver}.ts`
- Export version: `export const PROMPT_VERSION = '1.0.0';`
- Never edit in-place — increment version for changes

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
`VALIDATION_ERROR` | `CONTENT_TOO_LARGE` | `RATE_LIMITED` | `USAGE_EXCEEDED` | `UNAUTHORIZED` | `INTERNAL_ERROR`

## External API Patterns

| Service | Timeout | Retry | Notes |
|---------|---------|-------|-------|
| Claude API | 30s | Once on 5xx | Primary: `claude-sonnet-4-5-20250929` |
| OpenAI TTS | 15s | None | Cache in R2 first |
| Stripe | Default | Idempotency keys | Format: `{user_id}:{action}:{day}` |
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
| Setting | Staging | Production |
|---------|---------|------------|
| Rate limits | Disabled | Enforced (10 req/min) |
| Free tier | Bypassed | Enforced (50 cards/month) |
| Log level | debug | info |
| Stripe | Test mode | Live mode |

## Test Fixtures
Location: `test/fixtures/`
- `japanese-vocabulary.txt` — JLPT N5-N3 vocabulary, grammar, expressions (~4KB)

Additional domain-specific fixtures will be added as new domains are implemented.

## Session Completion
1. `npm run typecheck` — must pass
2. `npm run lint:fix` — fix warnings
3. `npm run test` — all tests pass
4. If schema changed: `npm run db:generate`
5. Append to `docs/session-log.md`
6. Update `docs/architecture.md` if structure changed
7. Update `README.md` if setup or commands changed
8. Update "Current Status" above
9. **Commit and push** — work is not complete until pushed

## Non-Goals (This Phase)
- WebSocket connections
- Batch job queuing
- Custom card templates
- Team/organization accounts
- API key auth (JWT only)
