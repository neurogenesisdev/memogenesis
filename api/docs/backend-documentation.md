# Flashcard Tools Backend — Complete Documentation

*Last updated: 2026-01-28 (Session 5 — Phase 2 complete)*

This document consolidates architecture, infrastructure setup, development environment configuration, and project progress for the Flashcard Tools Backend.

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [Infrastructure Stack](#infrastructure-stack)
3. [Development Environment Setup](#development-environment-setup)
4. [Project Structure](#project-structure)
5. [Database Schema](#database-schema)
6. [API Endpoints](#api-endpoints)
7. [Environment Configuration](#environment-configuration)
8. [Security Considerations](#security-considerations)
9. [Progress Tracker](#progress-tracker)
10. [Session History](#session-history)
11. [Next Steps](#next-steps)

---

## Project Overview

Serverless API powering AI flashcard generation, enhancement, TTS/images, and usage-based billing. Powers three client applications: Anki add-on, browser extension, and Android app.

| Property | Value |
|----------|-------|
| Project Name | flashcard-backend |
| Local Path | `C:\Users\luisw\Projects\flashcard-backend` |
| Runtime | Cloudflare Workers |
| Framework | Hono v4.x |
| Status | Phase 2 — Complete |

---

## Infrastructure Stack

### Core Services

| Layer | Technology | Purpose | Status |
|-------|------------|---------|--------|
| Runtime | Cloudflare Workers | Serverless compute | ✅ Configured |
| Framework | Hono v4.x | HTTP routing | ✅ Installed |
| Database | Supabase (PostgreSQL) | Data persistence | ✅ Project created |
| Auth | Supabase Auth | User authentication | ✅ Configured |
| Payments | Stripe | Metered billing | ⏳ Phase 5b |
| AI | Claude API | Card generation | ✅ Working |
| TTS | OpenAI TTS API | Audio generation | ⏳ Phase 4 |
| Images | Unsplash API | Image search | ⏳ Phase 4 |
| Object Storage | Cloudflare R2 | TTS cache | ⏳ Phase 4 |

### Supabase Project

| Property | Value |
|----------|-------|
| Project Ref | `netjvshhpnesuyrkhmcw` |
| Region | (check dashboard) |
| URL | `https://netjvshhpnesuyrkhmcw.supabase.co` |
| Auth | Email enabled, confirmation disabled (dev) |

---

## Development Environment Setup

### Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Node.js | v24.12.0 | JavaScript runtime |
| npm | v11.8.0 | Package manager |
| Wrangler | v3.x | Cloudflare Workers CLI |
| Supabase CLI | Latest | Database migrations |
| Claude Code | v2.x | AI development assistant |

### Initial Project Setup

```powershell
# 1. Create project directory
mkdir C:\Users\luisw\Projects\flashcard-backend
cd C:\Users\luisw\Projects\flashcard-backend

# 2. Initialize git
git init

# 3. Scaffold Hono + Cloudflare Workers
npm create hono@latest . -- --template cloudflare-workers

# 4. Install dependencies
npm install @supabase/supabase-js zod hono
npm install -D vitest @cloudflare/vitest-pool-workers wrangler typescript @types/node eslint supabase
```

### Environment Files

The project uses two separate environment files:

#### `.dev.vars` — Wrangler local development (API keys)

```env
SUPABASE_URL=https://netjvshhpnesuyrkhmcw.supabase.co
SUPABASE_ANON_KEY=eyJ...your-anon-key
SUPABASE_SERVICE_ROLE_KEY=eyJ...your-service-role-key
ANTHROPIC_API_KEY=sk-ant-api03-...your-anthropic-key
```

**Purpose**: Used by `wrangler dev` for local API development. Contains keys your application code uses to talk to Supabase and Claude.

#### `.env` — Supabase CLI (personal access token)

```env
SUPABASE_ACCESS_TOKEN=sbp_...your-personal-access-token
```

**Purpose**: Used by Supabase CLI for migrations and admin operations. Token generated at https://supabase.com/dashboard/account/tokens

**Loading in PowerShell**:
```powershell
Get-Content .env | ForEach-Object { if ($_ -match '^([^#]\S+?)=(.*)$') { [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process') } }
```

Both files are gitignored.

### Supabase CLI Setup

```powershell
# Install as dev dependency
npm install -D supabase

# Generate personal access token at:
# https://supabase.com/dashboard/account/tokens

# Load token into environment
$env:SUPABASE_ACCESS_TOKEN = "sbp_...your-token"

# Link to project (one-time)
npx supabase link --project-ref netjvshhpnesuyrkhmcw

# Apply migrations
npx supabase db push

# Generate TypeScript types (after schema changes)
npx supabase gen types typescript --project-id netjvshhpnesuyrkhmcw > src/types/database.ts
```

### Cloudflare Secrets (Production)

```powershell
# Set secrets for deployed Workers (not needed for local dev)
wrangler secret put SUPABASE_URL
wrangler secret put SUPABASE_ANON_KEY
wrangler secret put SUPABASE_SERVICE_ROLE_KEY
wrangler secret put ANTHROPIC_API_KEY
```

---

## Project Structure

```
flashcard-backend/
├── .env                      # Supabase CLI token (gitignored)
├── .dev.vars                 # Wrangler local env (gitignored)
├── .gitignore
├── CLAUDE.md                 # AI assistant context
├── PRD.md                    # Product requirements (source of truth)
├── README.md
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── wrangler.toml             # Cloudflare Workers config
├── eslint.config.mjs
│
├── docs/
│   ├── architecture.md       # System architecture (living doc)
│   ├── backend-documentation.md  # This file
│   ├── session-log.md        # Development history
│   ├── research/
│   │   └── flashcard-generation-research.md  # Domain taxonomy + prompting research
│   └── spikes/
│       └── apkg-generation.md  # .apkg spike results (BLOCKED)
│
├── scripts/
│   └── smoke-test.ts         # Smoke test runner (14 tests)
│
├── src/
│   ├── index.ts              # Hono app entry point
│   ├── routes/
│   │   ├── auth.ts           # Auth endpoints (signup, login, refresh, me)
│   │   ├── cards.ts          # Card generation endpoint
│   │   └── health.ts         # Health check endpoints
│   ├── middleware/
│   │   ├── auth.ts           # JWT validation middleware
│   │   ├── contentSize.ts    # Request size limits
│   │   ├── errorHandler.ts   # Consistent error responses (app.onError)
│   │   ├── rateLimit.ts      # Per-user rate limiting
│   │   └── requestId.ts      # UUID per request
│   ├── services/
│   │   ├── claude.ts         # Claude API wrapper (30s timeout, retry on 5xx)
│   │   ├── cardValidator.ts  # Post-generation validation (confidence thresholds)
│   │   └── usage.ts          # Free tier logic (50 cards/month)
│   ├── lib/
│   │   ├── supabase.ts       # Database client helpers
│   │   ├── validation/
│   │   │   ├── auth.ts       # Zod schemas for auth
│   │   │   └── cards.ts      # Zod schemas for card generation (LANG-specific)
│   │   ├── prompts/
│   │   │   └── lang-v1.0.0.ts  # LANG domain system prompt + few-shot examples
│   │   └── apkg/             # .apkg generation (extract to shared package)
│   │       ├── schema.ts     # Anki SQLite schema
│   │       └── generator.ts  # APKG generator
│   └── types/
│       ├── index.ts          # Shared TypeScript types
│       └── database.ts       # Generated Supabase types
│
├── supabase/
│   └── migrations/           # Database migrations
│       ├── 20260127_create_users.sql
│       └── 20260128_create_usage_tables.sql  # usage_records + generation_requests
│
└── test/
    ├── fixtures/
    │   └── japanese-vocabulary.txt  # LANG domain test corpus (N5-N3)
    ├── unit/
    │   └── services/
    │       ├── claude.test.ts       # Claude API service tests
    │       ├── cardValidator.test.ts  # Validation logic tests (16 tests)
    │       └── usage.test.ts        # Free tier logic tests
    └── integration/
        ├── auth.test.ts      # Auth endpoint tests (20 tests)
        ├── cards.test.ts     # Card generation tests (12 tests)
        └── health.test.ts    # Health endpoint tests (5 tests)
```

---

## Database Schema

### Applied Migrations

#### 1. `20260127_create_users.sql` — User profiles

```sql
CREATE TABLE public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  stripe_customer_id TEXT,
  free_cards_used INTEGER NOT NULL DEFAULT 0,
  free_cards_reset_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS policies
-- Trigger for auto-create on auth.users insert
-- Trigger for auto-update updated_at
```

#### 2. `20260128_create_usage_tables.sql` — Usage tracking

```sql
CREATE TABLE public.usage_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL CHECK (action_type IN ('generate', 'enhance', 'tts', 'image')),
  product_source TEXT NOT NULL CHECK (product_source IN ('anki_addon', 'browser_extension', 'android_app', 'api')),
  card_count INTEGER NOT NULL DEFAULT 0,
  tokens_used INTEGER NOT NULL DEFAULT 0,
  cost_cents INTEGER NOT NULL DEFAULT 0,
  stripe_usage_record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.generation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL CHECK (content_type IN ('text', 'url', 'pdf')),
  domain TEXT NOT NULL,
  content_size_bytes INTEGER NOT NULL,
  source_content_hash TEXT NOT NULL,
  cards_generated INTEGER NOT NULL DEFAULT 0,
  prompt_version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS policies for both tables
-- Indexes on (user_id, created_at)
-- Triggers for updated_at
```

---

## API Endpoints

### Auth Routes (`/auth/*`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/auth/signup` | None | Create account with email/password |
| POST | `/auth/login` | None | Login, returns JWT tokens |
| POST | `/auth/refresh` | None | Refresh expired access token |
| GET | `/auth/me` | Required | Get authenticated user profile |

### Card Routes (`/cards/*`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/cards/generate` | Required | Generate flashcards from content |

**POST /cards/generate** request:
```typescript
{
  content: string;           // Source text
  content_type: 'text';      // Only 'text' supported in MVP
  domain: 'lang';            // Only 'lang' (Japanese-English) in MVP
  product_source: 'anki_addon' | 'browser_extension' | 'android_app' | 'api';
  options: {
    max_cards?: number;      // Default 10, max 50
  }
}
```

**POST /cards/generate** response:
```typescript
{
  request_id: string;
  cards: LANGCard[];         // Valid cards passing quality thresholds
  rejected?: RejectedCard[]; // Cards failing validation with reasons
  unsuitable_content?: UnsuitableContent[];  // Content filtered out
  usage: {
    cards_generated: number;
    cards_rejected: number;
    free_remaining: number;
    tokens_used: number;
  };
  warnings: string[];
}
```

### Health Routes (`/health/*`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/health` | None | Basic health check |
| GET | `/health/ready` | None | Readiness check (Supabase connectivity) |

---

## Environment Configuration

### Required Environment Variables

| Variable | Phase | Source |
|----------|-------|--------|
| SUPABASE_URL | 1 | `.dev.vars` or Cloudflare secret |
| SUPABASE_ANON_KEY | 1 | `.dev.vars` or Cloudflare secret |
| SUPABASE_SERVICE_ROLE_KEY | 1 | `.dev.vars` or Cloudflare secret |
| ANTHROPIC_API_KEY | 2 | `.dev.vars` or Cloudflare secret |
| OPENAI_API_KEY | 4 | `.dev.vars` or Cloudflare secret |
| UNSPLASH_ACCESS_KEY | 4 | `.dev.vars` or Cloudflare secret |
| STRIPE_SECRET_KEY | 5b | `wrangler secret put` |
| STRIPE_WEBHOOK_SECRET | 5b | `wrangler secret put` |

---

## Security Considerations

- **Secrets**: Never committed; stored in `.dev.vars` (local) or Cloudflare secrets (deployed)
- **JWT Validation**: Service role key used server-side (bypasses RLS)
- **Content Limits**: 100KB text, 10MB PDF enforced before processing
- **Rate Limiting**: 10 req/min per user (production only)
- **Error Responses**: Internal details never exposed to clients
- **RLS**: Users can only read/update their own data; sensitive fields updated via service role
- **Parameterized Queries**: All database operations use parameterized queries

---

## Progress Tracker

### Phase 1: Project Setup & Auth ✅ COMPLETE

| Task | Status | Notes |
|------|--------|-------|
| Initialize Hono project | ✅ | `create-hono` + dependencies |
| Configure wrangler.toml | ✅ | Staging + production envs |
| Set up Supabase project | ✅ | Project ref: `netjvshhpnesuyrkhmcw` |
| Create users table | ✅ | Migration applied |
| Create triggers + RLS | ✅ | Auto-create user, auto-update timestamp |
| Implement `/auth/signup` | ✅ | Email verification flow, duplicate detection (409) |
| Implement `/auth/login` | ✅ | Generic failure messages (no email enumeration) |
| Implement `/auth/refresh` | ✅ | Zod-validated, returns rotated tokens |
| Create auth middleware | ✅ | JWT validation, sets userId/userEmail on context |
| Implement `/auth/me` | ✅ | Returns authenticated user profile |
| Request ID middleware | ✅ | UUID per request |
| Content size middleware | ✅ | 100KB/10MB limits |
| Error handler middleware | ✅ | `app.onError()` pattern |
| Implement `/health` | ✅ | Basic health check |
| Implement `/health/ready` | ✅ | Real Supabase connectivity check |
| Set up Vitest | ✅ | Cloudflare Workers pool |
| Write integration tests | ✅ | 25 tests (20 auth + 5 health) |
| Smoke tests | ✅ | 14/14 passing |
| .apkg spike | ✅ | Completed — pivot to client-side |
| Deploy to Cloudflare | ⏳ | Deferred until account setup |
| Cloudflare alerting | ⏳ | Deferred until deployment |

### Phase 2: Card Generation Endpoint ✅ COMPLETE

| Task | Status | Notes |
|------|--------|-------|
| Create Claude API service | ✅ | 30s timeout, retry on 5xx, error logging |
| Create usage tracking migration | ✅ | usage_records + generation_requests tables |
| Implement rate limiting middleware | ✅ | 10 req/min per user (in-memory for dev) |
| Implement free tier logic | ✅ | 50 cards/month, bypass for paid users |
| Create LANG domain prompt | ✅ | 6 core rules, card types, few-shot examples |
| Create card validator | ✅ | Confidence thresholds ≥0.7, format checks |
| Create Zod schemas (LANG) | ✅ | Rich output schema with metadata |
| Implement `/cards/generate` | ✅ | Full pipeline with validation |
| Create JLPT test corpus | ✅ | N5-N3 vocabulary, grammar, expressions |
| Write unit tests | ✅ | 16 validator tests, Claude service tests |
| Write integration tests | ✅ | 12 endpoint tests |
| Live prompt testing | ✅ | Working — returns valid bidirectional cards |
| Apply migration to Supabase | ✅ | Tables created |
| URL content extraction | — | Deferred to client-side |

### Phase 3-5: Not Started

---

## Session History

### 2026-01-27 — Session 1 (~2h)

**Objective**: Set up project infrastructure and implement Phase 1 auth

**Completed**:
- [x] Created project directory and initialized git
- [x] Scaffolded Hono + Cloudflare Workers project
- [x] Installed all dependencies (runtime + dev)
- [x] Created project structure from template (routes, middleware, lib, types)
- [x] Set up Supabase account and project
- [x] Generated Supabase personal access token
- [x] Linked Supabase CLI to project
- [x] Created database migration for users table + triggers + RLS
- [x] Applied migration via `npx supabase db push`
- [x] Created `.dev.vars` for Wrangler local development
- [x] Created `.env` for Supabase CLI token
- [x] Created `src/middleware/auth.ts` — JWT validation middleware
- [x] Implemented `POST /auth/signup` — email verification flow, duplicate detection
- [x] Implemented `POST /auth/login` — generic failure messages (no email enumeration)
- [x] Implemented `POST /auth/refresh` — Zod-validated, returns rotated tokens
- [x] Added `GET /auth/me` — returns authenticated user profile
- [x] Registered path-scoped auth middleware on protected routes
- [x] Updated `/health/ready` with real Supabase connectivity check
- [x] Fixed error handler registration (`app.use` → `app.onError`)
- [x] Wrote 25 integration tests (20 auth + 5 health)
- [x] All checks pass: typecheck, lint, tests

**Decisions**:
- Use `.dev.vars` for API keys (Wrangler), `.env` for CLI token (Supabase) — separation of concerns
- Add `/auth/me` endpoint (not in PRD) for token verification
- Auth middleware uses admin client (`createSupabaseAdminClient`) for JWT validation (bypasses RLS)
- Auth routes use anon client (`createSupabaseClient`) for signup/login/refresh
- `/auth/refresh` does NOT require Authorization header (would deadlock on expired JWT)
- Fixed `app.use('*', errorHandler())` → `app.onError(errorHandler())` — ErrorHandler is not MiddlewareHandler

**Issues**:
- Initial confusion between Supabase API keys and personal access token — resolved by generating token at dashboard/account/tokens
- Supabase CLI required `sbp_...` format token, not `sb_secret_...` keys
- `res.json()` returns `unknown` under strict TypeScript — resolved with typed helpers and `as` casts

---

### 2026-01-27 — Session 2 (~1.5h)

**Objective**: Complete Phase 1 smoke tests + .apkg generation spike

**Completed**:
- [x] Created smoke test script (`scripts/smoke-test.ts`)
- [x] Fixed Supabase email provider settings (was accidentally disabled)
- [x] Fixed duplicate email handling (was returning 500, now returns 409 CONFLICT)
- [x] All 14 smoke tests passing
- [x] Completed .apkg generation spike (`docs/spikes/apkg-generation.md`)
- [x] Phase 1 fully complete

**Spike Findings (.apkg generation)**:
- sql.js WASM build: FAILED — uses `fs.readFileSync`, not available in Workers
- sql.js asm.js build: FAILED — unprefixed `require()` calls break esbuild bundling
- JSZip: SUCCESS — works in Workers
- SQLite schema + generator logic: VALIDATED — 12 tests pass in vitest

**Decision**: Server-side .apkg generation NOT viable in Cloudflare Workers. Pivot to client-side:
- Backend provides `/export/cards` endpoint returning JSON
- Browser extension uses sql.js (WASM works in browsers) + JSZip
- Android app uses sql.js or native SQLite
- Anki add-on uses Python's built-in sqlite3

---

### 2026-01-27 — Session 3 (~1h)

**Objective**: Phase 2 infrastructure (Claude service, rate limiter, usage, schemas, migration)

**Completed**:
- [x] Created Zod schemas for card generation (`src/lib/validation/cards.ts`)
- [x] Created database migration for usage_records + generation_requests
- [x] Implemented Claude API service with timeout, retry, structured output support
- [x] Implemented rate limiting middleware (in-memory for dev)
- [x] Implemented free tier usage service (50 cards/month)
- [x] Created stub files for prompts and test corpus
- [x] Wrote unit tests for Claude service, usage service, rate limiter

**Decisions**:
- Domain enum includes `lang` only for MVP — other domains return 400
- In-memory rate limiting acceptable for dev; TODO for KV in production

---

### 2026-01-28 — Session 4 (~2h)

**Objective**: Implement LANG domain card generation as vertical slice

**Completed**:
- [x] Created JLPT test corpus (`test/fixtures/japanese-vocabulary.txt`) — N5-N3 vocabulary, grammar, expressions, edge cases
- [x] Rewrote `src/lib/validation/cards.ts` — LANG-specific output schemas (confidence scores, LANG metadata, unsuitable content)
- [x] Created `src/lib/prompts/lang-v1.0.0.ts` — comprehensive system prompt with 6 core rules, card type rules, polysemy handling, tagging conventions, 6 few-shot examples, JSON Schema for structured output
- [x] Created `src/services/cardValidator.ts` — `validateLANGCard` (confidence thresholds ≥ 0.7, inline reading detection, cloze syntax check) + `filterAndValidateCards`
- [x] Updated `src/services/claude.ts` — added optional `responseSchema` for structured output
- [x] Created `src/routes/cards.ts` — `POST /cards/generate` with full pipeline
- [x] Wired `cardsRoutes` into `src/index.ts`
- [x] Created `test/unit/services/cardValidator.test.ts` — 16 tests
- [x] Created `test/integration/cards.test.ts` — 12 tests
- [x] All checks pass: typecheck, lint (0 warnings), 81/81 tests across 7 files

**Decisions**:
- Domain enum narrowed to `'lang'` only for MVP
- Card validator uses 0.7 threshold for both atomicity and self_contained
- Inline reading detection uses regex for both half-width `()` and full-width `（）` parentheses
- `maxTokens: 8192` for card generation
- Rate limit: 10 requests/minute on `/cards/generate`

**Issues**:
- Unnecessary `eslint-disable-next-line no-console` directives on `console.error` calls — ESLint only restricts `console.log`. Removed the directives.

---

### 2026-01-28 — Session 5 (~1h)

**Objective**: Debug Claude API integration and complete Phase 2 live testing.

**Completed**:
- [x] Added error body logging to `src/services/claude.ts`
- [x] Fixed `CLAUDE_API_KEY` → `ANTHROPIC_API_KEY` to match `.dev.vars` naming
- [x] Disabled non-existent structured outputs beta header
- [x] Added markdown code fence stripping — Claude wraps JSON in ```json blocks
- [x] Live tested `/cards/generate` endpoint — working
- [x] Applied usage tables migration to Supabase
- [x] Phase 2 complete (URL extraction deferred)

**Decisions**:
- URL content extraction deferred — browser extension can extract client-side
- Structured outputs beta doesn't exist. Relying on prompt instructions works fine.

**Issues**:
- Code used `env.CLAUDE_API_KEY` but `.dev.vars` had `ANTHROPIC_API_KEY` — caused auth failure. Fixed by renaming in code.
- Anthropic API returned 400 for `structured-outputs-2025-01-01` header — feature doesn't exist
- Claude wraps JSON in markdown code fences despite prompt instructions

---

## Next Steps

### Phase 3: Card Enhancement Endpoint

Next phase implements `/cards/enhance` for improving existing flashcards with:
- AI-generated context and mnemonics
- Auto-tagging
- Formatting cleanup

See PRD.md Phase 3 for full requirements.

### Deployment (Ready Now)

1. Set up Cloudflare account
2. Deploy to staging: `npm run deploy:staging`
3. Set production secrets via `wrangler secret put`
4. Configure error alerting

### Future: Extract .apkg Module

When implementing clients, extract `src/lib/apkg/` to a shared npm package:
- `schema.ts` — Anki SQLite schema (v11)
- `generator.ts` — In-memory .apkg generation using sql.js + JSZip

### Deployment (When Ready)

1. Set up Cloudflare account
2. Deploy to staging: `npm run deploy:staging`
3. Configure error alerting
4. Set production secrets via `wrangler secret put`

---

## Commands Reference

```powershell
# Development
npm run dev                    # Start local server (wrangler dev --local)
npm run test                   # Run tests (vitest)
npm run typecheck              # TypeScript check (tsc --noEmit)
npm run lint:fix               # ESLint with auto-fix

# Smoke tests
npx tsx scripts/smoke-test.ts  # Run against localhost:8787

# Database
npx supabase db push           # Apply migrations
npx supabase gen types typescript --project-id netjvshhpnesuyrkhmcw > src/types/database.ts

# Deployment
npm run deploy:staging         # Deploy to staging
npm run deploy:production      # Deploy to production

# Secrets (production)
wrangler secret put SECRET_NAME

# Kill zombie processes (Windows)
taskkill /F /IM node.exe
```

---

*This document should be updated at the end of each development session.*
