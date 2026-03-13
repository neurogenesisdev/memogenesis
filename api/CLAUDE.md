# Flashcard Tools Backend
Serverless API powering the **Memogenesis** ecosystem: AI flashcard generation, enhancement, TTS/images, and usage-based billing.

## Current Status
- **Phase**: All phases complete (Auth, Generation, Enhancement, Assets, Billing, Library/GDPR). All 10 domains hook-based. All priority sub-hooks complete. Directive mode (`content_type: 'prompt'`). Multi-language support. URL fetch + PDF multimodal support (`content_type: 'url'` and `'pdf'`).
- **Staging URL**: https://flashcard-backend-staging.luiswgordon.workers.dev
- **Start of session**: Read the last 1-2 entries in `docs/session-log.md` for recent context

## Next Session Tasks
1. **Apply Supabase migration** — `npx supabase login` then `npm run db:migrate` (adds `'prompt'` to `content_type` CHECK constraint)
2. **Deploy to staging** — URL/PDF support changes need deployment + smoke test before production
3. **Phase 5a (Export) postponed** — deferred until browser extension/Android app need it

## CRITICAL Constraints
- **NEVER** return internal error details to clients (stack traces, DB errors)
- **NEVER** process oversized content — validate Content-Length when present
- **ALWAYS** include `request_id` in every response (success and error)
- **ALWAYS** track `product_source` in UsageRecords
- **ALWAYS** validate input with Zod before any processing
- **Schema changes are breaking**: `.strict()` Zod rejects unknown fields. Deploy backend before any client. See root CLAUDE.md § Deployment Coordination.

## Commands
```bash
npm run dev                    # wrangler dev --local
npm run test                   # vitest (both unit + integration)
npm run test:unit              # unit tests only (Node pool, fast)
npm run test:integration       # integration tests only (Workers pool)
npm run typecheck              # tsc --noEmit
npm run lint:fix               # eslint src/ --fix
npm run deploy:staging         # wrangler deploy --env staging
npm run deploy:production      # wrangler deploy --env production
npm run db:migrate             # Apply Supabase migrations
npm run db:generate            # Generate types → src/types/database.ts
```

## Content Limits
| Type | Max Size | Action |
|------|----------|--------|
| Text (raw) | 100KB | 413 response |
| URL (fetched) | 100KB after extraction | Truncate + warn |
| PDF file | 10MB | 413 response |

## Environment Behavior
| Setting | Local Dev | Staging | Production |
|---------|-----------|---------|------------|
| Rate limits | Disabled | Disabled | Enforced (10 req/min) |
| Tiered limits | Disabled | Disabled | Enforced (hourly/daily per tier) |
| Free tier | Bypassed | Bypassed | Enforced (50 cards/month) |
| Stripe | N/A | Test mode | Live mode |

## External API Patterns
| Service | Timeout | Notes |
|---------|---------|-------|
| Claude API | 60s | Retry once on 5xx (2s sleep on 529) |
| OpenAI TTS | 15s | Cache in R2 first |
| Stripe | 25s | Idempotency keys |
| Unsplash | 10s | Always include `image_attribution` |

## Session Completion
1. `npm run typecheck` — must pass
2. `npm run lint:fix` — fix warnings
3. `npm run test` — all tests pass
4. If schema changed: `npm run db:generate`
5. **If validation schemas changed**: deploy backend to staging before any client deploy
6. Append to `docs/session-log.md`
7. Update `docs/architecture.md` if structure changed
8. Update "Current Status" above
9. **Commit and push** — work is not complete until pushed

## Documentation
| Document | Purpose |
|----------|---------|
| `../../PRD.md` | Source of truth for requirements (PRD 1) |
| `docs/architecture.md` | Living system state |
| `docs/session-log.md` | Append-only session notes |

**Rule**: If PRD.md and CLAUDE.md conflict, PRD.md wins.
