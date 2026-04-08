# Flashcard Tools Backend
Serverless API powering the **Memogenesis** ecosystem: AI flashcard generation, enhancement, TTS/images, and usage-based billing.

See `memogenesis-vault/backlog/_index.md` for planned work and `memogenesis-vault/sessions/_index.md` for session history.

**Staging URL**: https://flashcard-backend-staging.luiswgordon.workers.dev

## CRITICAL Constraints
- **NEVER** return internal error details to clients (stack traces, DB errors)
- **NEVER** process oversized content — validate Content-Length when present
- **ALWAYS** include `request_id` in every response (success and error)
- **ALWAYS** track `product_source` in UsageRecords
- **ALWAYS** validate input with Zod before any processing
- **Schema changes are breaking**: `.strict()` Zod rejects unknown fields. Deploy backend before any client. See root CLAUDE.md § Deployment Coordination.
- **Entity-scope all bulk queries/deletes**: When querying or deleting by user + source type, ALWAYS scope to the specific entity (deck, batch, import). `WHERE source = 'anki'` hits ALL Anki vectors for the user — include entity identifiers in vector IDs, source_refs, and query filters. Validate identifiers with strict regex (e.g., `/^\d+$/` for Anki IDs used in LIKE clauses) to prevent wildcard injection.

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
| Claude API | 75s | Retry once on 5xx (2s sleep on 529) |
| OpenAI TTS | 15s | Cache in R2 first |
| Stripe | 25s | Idempotency keys |
| Unsplash | 10s | Always include `image_attribution` |

## Session Completion
1. `npm run typecheck` — must pass
2. `npm run lint:fix` — fix warnings
3. `npm run test` — all tests pass
4. If schema changed: `npm run db:generate`
5. **If validation schemas changed**: deploy backend to staging before any client deploy
6. Create vault session note via `/session-end` (vault: `memogenesis-vault/sessions/`)
7. Update `docs/architecture.md` if structure changed
8. Update `memogenesis-vault/backlog/` — update relevant item notes and `_index.md`
9. **Commit and push** — work is not complete until pushed

## Documentation
| Document | Purpose |
|----------|---------|
| `../../memogenesis-vault/requirements/_index.md` | Source of truth for requirements |
| `docs/architecture.md` | Living system state |
| `../../memogenesis-vault/sessions/` | Session notes (vault) |
| `docs/session-log.md` | Archived — pre-vault session history |

**Rule**: If PRD and CLAUDE.md conflict, PRD wins. PRD lives at `../../memogenesis-vault/requirements/_index.md`.
