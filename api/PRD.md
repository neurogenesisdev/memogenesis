# Flashcard Tools Ecosystem — Product Requirements Documents

This document contains four PRDs for a suite of AI-powered flashcard tools sharing a common backend. Build in sequence: Backend → Anki Add-on → Browser Extension → Android App.

> **Current Priority (2026-02-05)**: Backend Phases 1-4 complete. Next priority is the **Anki Add-on** (PRD 2). Backend Phase 5a (Export) is postponed until before browser extension/Android app. Phase 5b (Billing) is postponed until after active users exist.

---

# PRD 1: Flashcard Tools Backend

```yaml
---
title: "Flashcard Tools Backend"
type: prd
status: draft
priority: critical
created: 2025-01-26
updated: 2025-01-26
owner: Luis
dependencies: []
estimated_effort: 20-27 hours
---
```

## Executive Summary

A serverless backend providing AI flashcard generation, content enhancement, asset creation (TTS/images), and usage-based billing. Powers three client applications: an Anki add-on, browser extension, and Android app.

## Problem Statement

### What problem are we solving?
Creating flashcards from content is manual and tedious. Enhancing existing cards with audio, images, and context is even more so. Users need an AI-powered service that handles these transformations while tracking usage for billing.

### Who has this problem?
Learners who use spaced repetition but find card creation/enhancement to be the bottleneck in their workflow.

### Current alternatives
Manual card creation, scattered browser extensions with no mobile support, no unified enhancement tools for existing decks.

## Goals & Success Metrics

| Metric | Target | Measurement |
|--------|--------|-------------|
| API response time | < 3s for card generation | P95 latency in Cloudflare analytics |
| Uptime | 99.5% | Cloudflare Workers metrics |
| Cost per card | < €0.02 average | Stripe usage records / card count |

## Technical Specifications

### Tech Stack
- **Runtime**: Cloudflare Workers
- **Framework**: Hono v4.x
- **Database**: Supabase (PostgreSQL)
- **Auth**: Supabase Auth (email + OAuth)
- **Payments**: Stripe (metered billing)
- **AI**: Claude API (claude-sonnet-4-5-20250929 primary, claude-haiku-4-5-20251001 for cost-sensitive)
- **TTS**: OpenAI TTS API (tts-1 model)
- **Images**: Unsplash API
- **Object Storage**: Cloudflare R2

### Data Models

```typescript
// Supabase tables

interface User {
  id: string;                    // UUID, from Supabase Auth
  email: string;                 // Required
  stripe_customer_id: string;    // Created on first paid action
  free_cards_used: number;       // Reset monthly, max 50
  free_cards_reset_at: string;   // ISO8601
  created_at: string;            // ISO8601
  updated_at: string;            // ISO8601, auto-updated
}

interface UsageRecord {
  id: string;                    // UUID
  user_id: string;               // FK to User
  action_type: 'generate' | 'enhance' | 'tts' | 'image';
  product_source: 'anki_addon' | 'browser_extension' | 'android_app' | 'api';
  card_count: number;            // Number of cards affected
  tokens_used: number;           // Claude API tokens
  cost_cents: number;            // Calculated cost
  stripe_usage_record_id: string; // For metered billing
  created_at: string;            // ISO8601
  updated_at: string;            // ISO8601, auto-updated
}

interface GenerationRequest {
  id: string;                    // UUID
  user_id: string;               // FK to User
  content_type: 'text' | 'url' | 'pdf' | 'transcript';
  content_size_bytes: number;    // Track input size for analytics
  source_content: string;        // Raw input (truncated for storage)
  cards_generated: number;
  prompt_version: string;        // Semver (e.g., "1.2.0") for A/B testing prompts
  status: 'pending' | 'processing' | 'completed' | 'failed';
  error_message: string | null;
  created_at: string;            // ISO8601
  updated_at: string;            // ISO8601, auto-updated
}

// R2 object metadata (not a Supabase table)
interface TTSCacheEntry {
  cache_key: string;             // SHA256(text + voice + language)
  r2_path: string;               // e.g., "tts-cache/abc123.mp3"
  text_hash: string;             // For collision detection
  voice: string;                 // OpenAI voice ID
  language: string;              // ISO 639-1
  file_size_bytes: number;
  hit_count: number;             // Analytics
  created_at: string;            // ISO8601
  expires_at: string;            // ISO8601, 90 days from creation
}
```

### API Endpoints

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/auth/signup` | POST | Create account | None |
| `/auth/login` | POST | Get session token | None |
| `/auth/refresh` | POST | Refresh token | None |
| `/auth/me` | GET | Get authenticated user profile | Required |
| `/cards/generate` | POST | Generate flashcards from content | Required |
| `/cards/enhance` | POST | Enhance existing cards | Required |
| `/assets/tts` | POST | Generate audio for text | Required |
| `/assets/image` | POST | Search and return image | Required |
| `/export/cards` | POST | Return card data as JSON for client-side .apkg generation | Required |
| `/usage/current` | GET | Get current billing period usage | Required |
| `/billing/portal` | GET | Stripe customer portal URL | Required |
| `/health` | GET | Health check | None |

### Content Size Limits

**Critical**: Enforce size limits to prevent Claude token budget overruns and abuse.

| Content Type | Max Size | Enforcement |
|--------------|----------|-------------|
| Text (raw) | 100KB | 413 if exceeded |
| URL (fetched) | 100KB after extraction | Truncate with warning in response |
| PDF | 10MB file, 100KB extracted text | 413 if file too large; truncate text |

**Implementation**: Validate `Content-Length` header before reading body. Return:
```json
{
  "request_id": "...",
  "error": "Content exceeds maximum size of 100KB",
  "code": "CONTENT_TOO_LARGE",
  "details": { "max_bytes": 102400, "received_bytes": 512000 }
}
```

### Key Endpoint Contracts

**POST /cards/generate**
```typescript
// Request
{
  content: string;              // Raw text, URL, or base64 PDF
  content_type: 'text' | 'url' | 'pdf';
  product_source: 'anki_addon' | 'browser_extension' | 'android_app' | 'api';
  options: {
    max_cards: number;          // Default 10, max 50
    card_style: 'basic' | 'cloze' | 'mixed';
    difficulty: 'beginner' | 'intermediate' | 'advanced';
    include_context: boolean;   // Add source context to notes
  }
}

// Response (200)
{
  request_id: string;
  cards: Array<{
    front: string;
    back: string;
    card_type: 'basic' | 'cloze';
    tags: string[];
    notes: string;              // Context, mnemonics if requested
  }>;
  usage: {
    cards_generated: number;
    free_remaining: number;     // null if on paid plan
    cost_cents: number;         // 0 if within free tier
  };
  warnings: string[];           // e.g., ["Content truncated from 150KB to 100KB"]
}
```

**POST /cards/enhance**
```typescript
// Request
{
  cards: Array<{
    id: string;                 // Client-side ID for matching
    front: string;
    back: string;
    existing_tags: string[];
    existing_notes: string;
  }>;
  product_source: 'anki_addon' | 'browser_extension' | 'android_app' | 'api';
  enhancements: {
    add_tts: boolean;           // Generate audio for front/back
    add_images: boolean;        // Find relevant image
    add_context: boolean;       // Add mnemonics, related info
    add_tags: boolean;          // AI-suggested tags
    fix_formatting: boolean;    // Clean up HTML/styling
  }
}

// Response (200)
{
  request_id: string;
  enhanced_cards: Array<{
    id: string;                 // Matches request
    front: string;              // Possibly reformatted
    back: string;
    tags: string[];             // Merged with existing
    notes: string;              // Appended context
    tts_front_url: string;      // Temporary URL, 1 hour expiry
    tts_back_url: string;
    image_url: string;          // Unsplash URL
    image_attribution: string;  // Required by Unsplash
  }>;
  usage: {
    cards_enhanced: number;
    tts_characters: number;
    cost_cents: number;
  }
}
```

**POST /export/cards**

> **Note**: .apkg file generation is handled client-side. This endpoint returns structured JSON that clients use to build .apkg files locally. See [spike documentation](docs/spikes/apkg-generation.md) for rationale.

```typescript
// Request
{
  deck_name: string;
  card_ids?: string[];           // Optional: specific cards to export (omit for all pending)
  include_media_urls: boolean;   // Whether to include TTS/image URLs in response
}

// Response (200)
{
  request_id: string;
  deck_name: string;
  cards: Array<{
    front: string;              // HTML allowed
    back: string;
    card_type: 'basic' | 'cloze';
    tags: string[];
    notes: string;
    media: Array<{              // Only if include_media_urls: true
      filename: string;
      url: string;              // Temporary URL, 1 hour expiry
      type: 'audio' | 'image';
    }>;
  }>;
  card_count: number;
}
```

### Error Response Format

All error responses follow this structure:

```typescript
{
  request_id: string;      // UUID for debugging/support
  error: string;           // Human-readable message
  code: string;            // Machine-readable code (see below)
  retry_after?: number;    // Seconds until retry (only for RATE_LIMITED)
  details?: object;        // Additional context (only for VALIDATION_ERROR)
}
```

**Error Codes**:
| Code | HTTP Status | When Used |
|------|-------------|-----------|
| `VALIDATION_ERROR` | 400 | Request body fails Zod schema validation |
| `UNAUTHORIZED` | 401 | Missing, invalid, or expired JWT |
| `USAGE_EXCEEDED` | 402 | Free tier exhausted, no payment method |
| `FORBIDDEN` | 403 | Valid auth but insufficient permissions |
| `NOT_FOUND` | 404 | Resource doesn't exist |
| `CONFLICT` | 409 | Duplicate resource (e.g., email already registered) |
| `CONTENT_TOO_LARGE` | 413 | Request body exceeds size limit |
| `RATE_LIMITED` | 429 | Per-user rate limit exceeded |
| `INTERNAL_ERROR` | 500 | Unexpected server error |

### Rate Limiting Configuration

| Limit Type | Value | Scope | Notes |
|------------|-------|-------|-------|
| Per-user requests | 10/minute | All authenticated endpoints | Token bucket in Workers KV |
| Per-user generation | 100/hour | `/cards/generate` only | Prevents abuse during prompt iteration |
| Per-user daily | 500/day | All card operations | Soft cap, upgradeable |
| Global DDoS | 1000/minute | All endpoints | Cloudflare Rate Limiting Rules |

**Quota Display**: Clients should show remaining quota when user is below 20% of any limit. Include `X-RateLimit-Remaining` and `X-RateLimit-Reset` headers in responses.

## Client Error Handling Contract

All clients must handle API errors consistently to ensure uniform UX across the ecosystem.

| Code | HTTP Status | Client Behavior |
|------|-------------|-----------------|
| `VALIDATION_ERROR` | 400 | Highlight invalid fields, show inline error messages |
| `UNAUTHORIZED` | 401 | Clear stored token, redirect to login screen |
| `USAGE_EXCEEDED` | 402 | Display upgrade modal, block the attempted action |
| `CONFLICT` | 409 | Show "already exists" message, suggest login instead |
| `CONTENT_TOO_LARGE` | 413 | Show "Content too large" message with size limit |
| `RATE_LIMITED` | 429 | Show toast notification, auto-retry after `retry_after` seconds |
| `INTERNAL_ERROR` | 500 | Show generic "Something went wrong" toast, log `request_id` for support |

**Implementation Notes**:
- All clients should extract `request_id` from error responses and include it in any user-facing "contact support" messaging
- `RATE_LIMITED` auto-retry should have a maximum of 2 attempts before surfacing the error to the user
- `USAGE_EXCEEDED` modal should display current usage from the response and link to `/billing/portal`

## Project Structure

```
flashcard-backend/
├── docs/
│   ├── session-log.md          # Append-only: what was done each session
│   ├── architecture.md         # Living doc: current system state
│   └── spikes/                 # Spike documentation
│       └── apkg-workers.md     # .apkg feasibility results
├── src/
│   ├── index.ts                # Hono app entry point
│   ├── routes/
│   │   ├── auth.ts             # Auth endpoints
│   │   ├── cards.ts            # Generate/enhance endpoints
│   │   ├── assets.ts           # TTS/image endpoints
│   │   ├── export.ts           # Card export (JSON for client-side .apkg)
│   │   ├── billing.ts          # Usage and portal
│   │   └── health.ts           # Health check
│   ├── middleware/
│   │   ├── auth.ts             # JWT validation
│   │   ├── rateLimit.ts        # Per-user rate limiting
│   │   ├── contentSize.ts      # Validate content size limits
│   │   ├── requestId.ts        # Generate UUID, attach to context
│   │   └── usage.ts            # Track and check usage
│   ├── services/
│   │   ├── claude.ts           # Claude API wrapper
│   │   ├── tts.ts              # OpenAI TTS wrapper
│   │   ├── unsplash.ts         # Image search
│   │   ├── export.ts            # Card export service
│   │   └── stripe.ts           # Billing operations
│   ├── lib/
│   │   ├── supabase.ts         # Database client
│   │   ├── prompts.ts          # Claude prompt templates (export CURRENT_PROMPT_VERSION)
│   │   └── validation.ts       # Zod schemas
│   └── types/
│       ├── index.ts            # Shared TypeScript types
│       └── database.ts         # Generated Supabase types
├── test/
│   ├── fixtures/               # Test corpus files
│   │   ├── wikipedia-sample.txt
│   │   ├── technical-docs.txt
│   │   ├── news-article.txt
│   │   ├── blog-post.txt
│   │   └── academic-abstract.txt
│   ├── unit/
│   │   ├── services/
│   │   └── lib/
│   └── integration/
│       └── routes/
├── wrangler.toml               # Cloudflare Workers config
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

## Boundaries

### ✅ Always
- Validate all input with Zod schemas before processing
- Enforce content size limits before reading request body
- Log all API errors with request context (no PII)
- Return consistent error response format: `{ request_id: string, error: string, code: string }`
- Check usage limits before processing paid operations
- Include `request_id` in all responses for debugging
- Use parameterized queries for all database operations
- Track `product_source` in all UsageRecords for analytics
- Update `docs/session-log.md` at the end of each implementation session
- Keep `docs/architecture.md` current as system evolves

### ⚠️ Ask First
- Adding new environment variables
- Changing database schema
- Modifying rate limits or pricing
- Adding new external API integrations
- Introducing API versioning (e.g., `/v1/` prefix)

### 🚫 Never
- Commit API keys or secrets (use Cloudflare secrets)
- Store raw user content longer than 30 days
- Make Claude API calls without timeout handling
- Return internal error details to clients
- Skip input validation for "trusted" sources
- Process content larger than defined limits

## Out of Scope (This Phase)
- WebSocket connections for real-time progress
- Batch job queuing (synchronous processing only)
- Multi-language TTS (English only MVP)
- Custom card templates
- Team/organization accounts
- API key authentication (JWT only)

## Implementation Phases

### Phase 1: Project Setup, Auth & Observability (4-5 hours) — COMPLETE

**Objectives**: Deployable Worker with auth flow and basic monitoring.

**Requirements**:
1. Initialize Hono project with TypeScript
2. Configure wrangler.toml for Cloudflare Workers
3. Set up Supabase project and create User table
4. Implement `/auth/signup` with email verification
5. Implement `/auth/login` returning JWT
6. Implement `/auth/refresh` for token renewal
7. Create auth middleware validating Supabase JWTs
8. Implement request ID middleware
9. Implement content size validation middleware
10. Implement `/health` endpoint
11. Set up vitest with test utilities
12. Write integration tests for auth flow
13. Deploy to Cloudflare Workers (dev environment)

**Observability Setup**:
14. Enable Cloudflare Analytics for request volume/latency
15. Configure Workers error alerting (email alerts at 1% error rate threshold)
16. Implement structured logging with request_id for all errors
17. Create simple dashboard query for Workers Analytics (document in architecture.md)

**Acceptance Criteria**:
- [ ] `npm run dev` starts local development server
- [ ] `npm run deploy` deploys to Cloudflare
- [ ] New user can sign up and receive verification email
- [ ] Verified user can log in and receive JWT
- [ ] Protected routes reject invalid/expired tokens
- [ ] All responses include `request_id` header and field
- [ ] Requests >100KB return 413 before processing
- [ ] All auth tests pass
- [ ] Error alerts configured and tested
- [ ] Cloudflare Analytics dashboard accessible

**Commands**:
```bash
# Setup
npm create hono@latest flashcard-backend -- --template cloudflare-workers
cd flashcard-backend
npm install @supabase/supabase-js zod
npm install -D vitest @cloudflare/vitest-pool-workers

# Development
npm run dev              # wrangler dev
npm run test             # vitest
npm run deploy           # wrangler deploy
```

### Phase 2: Card Generation Endpoint (5-7 hours) — COMPLETE

**Objectives**: Working `/cards/generate` endpoint with Claude integration.

**Note on prompt iteration**: Budget 2-3 hours specifically for prompt testing and refinement. Validate generation quality before moving on. Poor prompts will cascade into poor UX across all clients.

**Prompt Versioning**: Store `prompt_version` in every `GenerationRequest` to enable A/B testing, rollback, and quality analysis.

**Prompt Success Criteria**:

| Card Type | Quality Gate |
|-----------|--------------|
| Basic | Front is a question (ends with `?`) or clear prompt; back is 15-60 words |
| Cloze | Exactly one `{{c1::...}}` deletion testing a single concept |
| Tags | 2-4 tags per card derived from content concepts, no generic tags like "learning" |
| Overall | 90%+ of generated cards require no manual editing for test corpus |

**Test Corpus** (validate against all before moving to Phase 3):
1. Wikipedia article (~1000 words, factual)
2. Technical documentation (~500 words, procedural)
3. News article (~800 words, narrative)
4. Blog post (~600 words, opinion/analysis)
5. Academic abstract (~300 words, dense)

**Requirements**:
1. Create Claude API service with retry logic and timeout
2. Design prompt templates for card generation (basic, cloze, mixed)
3. Implement content extraction for URLs (fetch + parse)
4. Implement `/cards/generate` endpoint
5. Add Zod validation for request body (including product_source)
6. Create UsageRecord table in Supabase (with product_source column)
7. Track token usage from Claude responses
8. Track content_size_bytes in GenerationRequest
9. Implement free tier logic (50 cards/month unified)
10. Add rate limiting middleware (10 requests/minute per user)
11. Implement Claude API observability (log latency, token counts, and errors per prompt_version)
12. Write unit tests for Claude service
13. Write integration tests for generation endpoint

**Acceptance Criteria**:
- [ ] Given text content, when calling `/cards/generate`, then receive valid flashcards
- [ ] Given a URL, when calling `/cards/generate` with `content_type: 'url'`, then content is fetched and cards generated
- [ ] Given content >100KB, when calling endpoint, then receive 413 with clear error
- [ ] Given user at free limit, when generating cards, then receive 402 error with upgrade prompt
- [ ] Given malformed request, when calling endpoint, then receive 400 with validation errors
- [ ] Claude API timeout (30s) returns graceful error
- [ ] Prompt success criteria met (90%+ cards need no editing across test corpus)
- [ ] product_source recorded in all UsageRecords

### Phase 3: Card Enhancement Endpoint (3-4 hours) — COMPLETE

**Objectives**: Working `/cards/enhance` with AI-powered improvements.

**Processing Strategy**: Sequential processing for MVP. Cards are enhanced one at a time to simplify partial failure handling. Parallel processing can be added later if users request faster batch times.

**Requirements**:
1. Implement `/cards/enhance` endpoint
2. Create enhancement prompt template
3. Add selective enhancement logic (only apply requested types)
4. Implement smart triage (AI decides which enhancements benefit each card)
5. Handle batch processing with partial failure (return successful + failed)
6. Track enhancement usage separately from generation (with product_source)
7. Write unit tests for enhancement logic
8. Write integration tests

**Acceptance Criteria**:
- [ ] Given cards with `add_context: true`, when enhancing, then notes field contains mnemonics/context
- [ ] Given cards with `add_tags: true`, when enhancing, then tags array includes AI suggestions merged with existing
- [ ] Given 20 cards, when enhancing sequentially, then all processed within 90-120 seconds
- [ ] Given partial Claude failure, when enhancing batch, then successful cards returned with error details for failed

### Phase 4: Asset Generation (3-4 hours) — COMPLETE

**Objectives**: Working TTS and image search endpoints.

**TTS Caching Strategy**: Common phrases will be requested thousands of times across users. Implement a shared cache in Cloudflare R2:
- Hash input text + voice + language to generate cache key
- Check cache before calling OpenAI TTS API
- Store generated audio with 90-day expiry
- Expected cost reduction: 40-60% on TTS API costs

**Requirements**:
1. Implement OpenAI TTS service
2. Implement `/assets/tts` endpoint
3. Implement TTS cache layer (R2 bucket with hash-based keys)
4. Store generated audio in Cloudflare R2
5. Implement Unsplash API service
6. Implement `/assets/image` endpoint
7. Add Unsplash attribution requirements to response
8. Integrate TTS/images into `/cards/enhance` flow
9. Track TTS character usage for billing (cache hits = no charge)
10. Write unit tests for asset services
11. Write integration tests

**Acceptance Criteria**:
- [ ] Given text under 500 characters, when calling `/assets/tts`, then receive audio URL
- [ ] Given search query, when calling `/assets/image`, then receive Unsplash URL + attribution
- [ ] Given cards with `add_tts: true`, when enhancing, then `tts_front_url` and `tts_back_url` populated

### Phase 5a: Card Export Endpoint (2-3 hours) — POSTPONED

> **Note**: Postponed until before browser extension/Android app development. The Anki add-on (next priority) uses AnkiConnect for direct card insertion, so it does not need this endpoint.

**Objectives**: Working `/export/cards` endpoint returning JSON for client-side .apkg generation.

**Background**: The .apkg spike (see [docs/spikes/apkg-generation.md](docs/spikes/apkg-generation.md)) confirmed that server-side .apkg generation is **not viable** in Cloudflare Workers due to `sql.js` WASM/asm.js incompatibilities with the Workers runtime. The pivot is to have the backend return card data as JSON and let each client generate .apkg files locally.

**Requirements**:
1. Implement `/export/cards` endpoint returning structured JSON
2. Add Zod validation for request body
3. Support optional card ID filtering
4. Include media URLs (TTS/images) when requested
5. Write integration tests for export endpoint

**Acceptance Criteria**:
- [x] Spike documented: sql.js does NOT work in Workers — client-side generation chosen
- [ ] Given array of card IDs, when calling `/export/cards`, then receive JSON with card data
- [ ] Media URLs included when `include_media_urls: true`
- [ ] Response includes deck_name and card_count metadata

### Phase 5b: Billing Integration (4-5 hours) — POSTPONED

> **Note**: Postponed until after active users exist. Free tier (50 cards/month) is already enforced. Billing integration adds complexity without value until there are paying users.

**Objectives**: Stripe metered billing working.

**Note**: Stripe webhook testing typically takes 2+ hours alone.

**Requirements**:
1. Set up Stripe product with metered pricing
2. Implement Stripe customer creation on first paid action
3. Implement `/usage/current` endpoint
4. Implement `/billing/portal` for Stripe portal redirect
5. Create usage reporting cron (daily Stripe meter events)
6. Handle webhook signature verification
7. Test billing flow end-to-end in Stripe test mode
8. Write integration tests for billing flow

**Acceptance Criteria**:
- [ ] Given user exceeds free tier, when generating cards, then Stripe customer created and charged
- [ ] Given paid user, when visiting `/billing/portal`, then redirected to Stripe portal
- [ ] Webhook signature verification works correctly
- [ ] Daily usage sync to Stripe metering

## Commands

```bash
# Install dependencies
npm install

# Local development
npm run dev                    # wrangler dev --local

# Run tests
npm run test                   # vitest
npm run test:coverage          # vitest --coverage

# Type checking
npm run typecheck              # tsc --noEmit

# Linting
npm run lint                   # eslint src/
npm run lint:fix               # eslint src/ --fix

# Deploy
npm run deploy:staging         # wrangler deploy --env staging
npm run deploy:production      # wrangler deploy --env production

# Database migrations
npm run db:migrate             # Apply Supabase migrations
npm run db:generate            # Generate types → src/types/database.ts
```

## Environment Configuration

| Setting | Staging | Production |
|---------|---------|------------|
| Rate limits | Disabled or elevated | Enforced (10 req/min) |
| Free tier | Bypassed for test accounts | Enforced (50 cards/month) |
| Log level | `debug` | `info` |
| Stripe mode | Test | Live |
| Email verification | Auto-verify or skip | Required |
| Error alerting | Disabled | Enabled (1% threshold) |

**wrangler.toml configuration:**
```toml
[env.staging]
name = "flashcard-backend-staging"
vars = { LOG_LEVEL = "debug", STRIPE_MODE = "test", RATE_LIMIT_ENABLED = "false" }

[env.production]
name = "flashcard-backend"
vars = { LOG_LEVEL = "info", STRIPE_MODE = "live", RATE_LIMIT_ENABLED = "true" }
```

---

# PRD 2: Anki Flashcard Add-on

```yaml
---
title: "Anki Flashcard Add-on"
type: prd
status: draft
priority: high
created: 2025-01-26
owner: Luis
dependencies: ["Flashcard Tools Backend"]
estimated_effort: 15-19 hours
---
```

## Executive Summary

A Python-based Anki add-on enabling users to generate AI-powered flashcards from pasted content and enhance existing cards with contextual notes, smart tagging, TTS audio, and images—directly within Anki's native interface.

## Problem Statement

### What problem are we solving?
Creating flashcards from study material is manual and tedious. Enhancing existing cards with audio, images, and context is even more so. Users need an AI-powered tool inside Anki that handles both generation and enhancement.

### Who has this problem?
Anki users who want to create cards from content they're studying and enrich existing decks without manual effort.

### Current alternatives
Manual card creation, manual audio recording, manual image search, no AI-powered generation or batch enhancement inside Anki.

## Goals & Success Metrics

| Metric | Target | Measurement |
|--------|--------|-------------|
| Generation latency | < 10s for 10 cards | Timed API calls |
| Enhancement latency | < 5s per card | Timed API calls |
| User adoption | 100 downloads in first month | Anki add-on stats |
| User satisfaction | 4+ star rating | AnkiWeb reviews |

## Technical Specifications

### Tech Stack
- **Language**: Python 3.9+ (Anki's bundled version)
- **Anki Version**: 2.1.50+ (required for PyQt6 and updated add-on APIs)
- **UI Framework**: PyQt6 (Anki's native)
- **HTTP Client**: `requests` (bundled with Anki)
- **Storage**: Anki's built-in SQLite database

### Data Models

```python
# Stored in Anki's configuration system (addon_manager.getConfig)

class AddonConfig(TypedDict):
    api_base_url: str           # Backend URL
    auth_token: str             # JWT, encrypted at rest
    default_enhancements: dict  # User's default enhancement selections
    auto_enhance_on_review: bool  # Trigger enhancement during reviews
    enhance_batch_size: int     # Cards per batch (default 10)
```

### API Integration

The add-on consumes these backend endpoints:
- `POST /auth/login` — Initial authentication
- `POST /auth/refresh` — Token renewal
- `POST /cards/generate` — Generate cards from content
- `POST /cards/enhance` — Enhance existing cards
- `POST /assets/tts` — Individual TTS generation
- `POST /assets/image` — Individual image search
- `GET /usage/current` — Display usage in UI

**Note**: All API calls must include `product_source: 'anki_addon'` in request body.

## Project Structure

```
flashcards-anki/
├── __init__.py              # Anki add-on entry point
├── manifest.json            # Anki add-on metadata
├── config.json              # Default configuration
├── config.md                # Configuration documentation
├── src/
│   ├── api/
│   │   ├── client.py        # HTTP client wrapper
│   │   ├── auth.py          # Authentication handling
│   │   └── endpoints.py     # Endpoint definitions
│   ├── ui/
│   │   ├── dialogs/
│   │   │   ├── login.py     # Login dialog
│   │   │   ├── generate.py  # Card generation dialog
│   │   │   ├── enhance.py   # Enhancement options dialog
│   │   │   ├── settings.py  # Settings dialog
│   │   │   └── usage.py     # Usage stats dialog
│   │   ├── widgets/
│   │   │   ├── card_preview.py   # Card preview (generated + enhanced)
│   │   │   └── progress.py       # Progress indicators
│   │   └── browser.py       # Browser integration
│   ├── generate/
│   │   ├── processor.py     # Generation orchestration
│   │   └── creator.py       # Anki note creation
│   ├── enhance/
│   │   ├── processor.py     # Enhancement orchestration
│   │   ├── media.py         # Media file handling
│   │   └── fields.py        # Field manipulation
│   ├── hooks.py             # Anki hook registrations
│   └── utils/
│       ├── config.py        # Configuration management
│       └── logging.py       # Logging utilities
├── tests/
│   ├── test_api.py
│   ├── test_generate.py
│   ├── test_enhance.py
│   └── conftest.py
└── tools/
    └── package.py           # Build script for .ankiaddon
```

## Boundaries

### ✅ Always
- Preserve original card content (enhancements are additive)
- Handle network failures gracefully with retry option
- Show progress for batch operations
- Cache auth tokens securely in Anki's config
- Support undo for all enhancement operations
- Log errors for debugging (no PII)
- Include `product_source: 'anki_addon'` in all API requests

### ⚠️ Ask First
- Modifying note types (templates)
- Adding new fields to existing note types
- Batch operations on > 100 cards

### 🚫 Never
- Store passwords (only tokens)
- Modify cards without user confirmation
- Make API calls during Anki sync
- Block the main thread during API calls

## Out of Scope (This Phase)
- Deck sharing/export with enhancements
- Custom AI prompts (use backend defaults)
- Multi-language support (English UI only)

## Implementation Phases

### Phase 1: Project Setup & Auth (2-3 hours)

**Objectives**: Working add-on skeleton with login.

**Requirements**:
1. Create add-on structure following Anki conventions
2. Implement configuration management
3. Create login dialog with email/password
4. Implement token storage (encrypted in config)
5. Implement token refresh logic
6. Add menu item for login/logout
7. Test installation in Anki

**Acceptance Criteria**:
- [ ] Add-on installs via .ankiaddon file
- [ ] Login dialog appears from Tools menu
- [ ] Successful login stores token
- [ ] Token persists across Anki restart
- [ ] Logout clears stored credentials

**Commands**:
```bash
# Development setup
cd flashcards-anki
python -m venv venv
source venv/bin/activate
pip install pytest pytest-qt requests-mock

# Testing
pytest tests/

# Packaging
python tools/package.py  # Creates .ankiaddon file
```

### Phase 2: Card Generation UI (3-4 hours)

**Objectives**: Generate flashcards from pasted content via the backend API.

**Requirements**:
1. Add "Generate Cards" menu item (Tools menu)
2. Create generation dialog with:
   - Text input field (paste/type content)
   - Domain selector dropdown (10 domains: lang, general, med, stem-m, stem-cs, fin, law, arts, skill, mem)
   - Card style selector (basic, cloze, mixed)
   - Difficulty selector (beginner, intermediate, advanced)
   - Max cards spinner (1-50, default 10)
3. Call `POST /cards/generate` with `product_source: 'anki_addon'`
4. Display generated cards in a review/edit list before creation
5. Allow editing front, back, tags, and notes per card before accepting
6. Allow deleting individual cards from the list
7. Show usage counter (free remaining)
8. Handle API errors (timeout, rate limit, usage exceeded)
9. Write unit tests for generation processor

**Acceptance Criteria**:
- [ ] Tools menu shows "Generate Cards" option
- [ ] Pasting content and clicking Generate returns cards
- [ ] Cards are editable before creation
- [ ] Domain selector shows all 10 domains
- [ ] Usage counter updates after generation
- [ ] Network failure shows retry dialog

### Phase 3: Card Creation in Anki (2-3 hours)

**Objectives**: Create Anki notes from generated cards.

**Requirements**:
1. Deck selector (existing decks + create new)
2. Note type mapping (Basic → front/back, Cloze → text/extra)
3. Apply tags from generated cards
4. Batch creation with progress indicator
5. Undo support via `mw.checkpoint("Generate Cards")`
6. Show results summary ("Created 8 cards in deck 'Biology'")
7. Handle mixed card types (basic + cloze in same batch)
8. Write unit tests for note creator

**Acceptance Criteria**:
- [ ] Generated cards create valid Anki notes
- [ ] Basic and Cloze note types mapped correctly
- [ ] Tags applied to created notes
- [ ] Deck selector works with existing and new decks
- [ ] Ctrl+Z undoes card creation
- [ ] Progress bar shows during batch creation

### Phase 4: Browser Integration & Enhancement (3-4 hours)

**Objectives**: Enhance existing cards from the card browser.

**Requirements**:
1. Add "Enhance Selected" to browser context menu
2. Create enhancement options dialog (context, tags, formatting, TTS, images)
3. Implement card selection handling
4. Add keyboard shortcut (Ctrl+Shift+E)
5. Call `POST /cards/enhance` with selected cards
6. Apply enhancements to card fields (merge tags, append notes)
7. Implement undo support via Anki's checkpoint system
8. Handle partial failure (show successful + failed)
9. Write unit tests for enhancement processor

**Acceptance Criteria**:
- [ ] Right-click in browser shows "Enhance with AI" option
- [ ] Dialog shows enhancement options (context, tags, formatting, TTS, images)
- [ ] Selected cards enhanced with chosen options
- [ ] Ctrl+Z undoes enhancement operation
- [ ] Keyboard shortcut triggers dialog
- [ ] Network failure shows retry dialog

### Phase 5: TTS & Image Handling (2-3 hours)

**Objectives**: Media assets from enhancement responses integrated into Anki.

**Requirements**:
1. Download TTS audio files from `/assets/tts/:cacheKey`
2. Rename media files to Anki's format (hash-based)
3. Add `[sound:filename]` tag to appropriate field
4. Download images and add to media folder
5. Add image HTML to appropriate field
6. Handle media conflicts (skip if exists)
7. Progress indicator for media downloads

**Acceptance Criteria**:
- [ ] TTS audio plays in Anki reviewer
- [ ] Images display in card preview
- [ ] Duplicate media files handled gracefully
- [ ] Media syncs to AnkiWeb correctly

### Phase 6: Settings & Polish (2-3 hours)

**Objectives**: Production-ready add-on.

**Requirements**:
1. Create settings dialog (default domain, default enhancements, batch size)
2. Implement usage display widget
3. Add "Enhance on Review" feature (optional auto-enhance)
4. Create user documentation (config.md)
5. Package for distribution
6. Test full workflow end-to-end

**Acceptance Criteria**:
- [ ] Settings persist across sessions
- [ ] Usage shows cards generated + enhanced / remaining
- [ ] .ankiaddon file installs cleanly
- [ ] Documentation covers all features

## Commands

```bash
# Install for development (symlink to Anki addons folder)
ln -s $(pwd) ~/Library/Application\ Support/Anki2/addons21/anki-enhance-dev

# Run tests
pytest tests/ -v

# Run tests with coverage
pytest tests/ --cov=src --cov-report=html

# Package for distribution
python tools/package.py  # Outputs: flashcards-anki.ankiaddon

# Lint
flake8 src/
mypy src/
```

---

# PRD 3: Flashcard Browser Extension

```yaml
---
title: "Flashcard Browser Extension"
type: prd
status: draft
priority: high
created: 2025-01-26
owner: Luis
dependencies: ["Flashcard Tools Backend"]
estimated_effort: 17-22 hours (core), +5-7 hours (chat feature)
---
```

## Executive Summary

A cross-browser extension enabling users to capture text from any webpage and generate Anki-compatible flashcards using AI. Cards can be exported as .apkg files for import into Anki.

## Problem Statement

### What problem are we solving?
When reading articles, documentation, or study materials online, users want to create flashcards without leaving the page or manually copying content between applications.

### Who has this problem?
Students, language learners, and professionals who consume online content and use Anki for retention.

### Current alternatives
Manual copy-paste to Anki, existing extensions with limited AI capabilities, no cross-browser solution with modern AI.

## Goals & Success Metrics

| Metric | Target | Measurement |
|--------|--------|-------------|
| Time to first card | < 30 seconds | User testing |
| Cards per session | 5-10 average | Analytics |
| Cross-browser support | Chrome, Firefox, Edge | Manual testing |

## Technical Specifications

### Tech Stack
- **Framework**: WXT (WebExtension framework)
- **UI**: React 18 + Tailwind CSS
- **State**: Zustand
- **Build**: Vite (via WXT)
- **Testing**: Vitest + Playwright

### Extension Architecture

```
┌─────────────────┐     ┌──────────────┐     ┌─────────────┐
│  Content Script │────▶│  Background  │────▶│   Backend   │
│  (Selection UI) │     │   (Service   │     │    API      │
│                 │◀────│    Worker)   │◀────│             │
└─────────────────┘     └──────────────┘     └─────────────┘
         │                      │
         │                      ▼
         │              ┌──────────────┐
         └─────────────▶│    Popup     │
                        │   (React)    │
                        └──────────────┘
```

### Data Models

```typescript
// Stored in browser.storage.local

interface StoredState {
  schemaVersion: number;    // Start at 1, increment on breaking changes
  auth: {
    token: string;           // JWT
    refreshToken: string;
    expiresAt: number;       // Unix timestamp
  } | null;
  pendingCards: Card[];      // Cards awaiting export
  settings: {
    defaultCardStyle: 'basic' | 'cloze' | 'mixed';
    defaultDifficulty: 'beginner' | 'intermediate' | 'advanced';
    autoCapture: boolean;    // Show UI on text selection
    theme: 'light' | 'dark' | 'system';
  };
  usage: {
    cardsGenerated: number;
    freeRemaining: number;
    lastUpdated: number;
  };
}

interface Card {
  id: string;                // UUID
  front: string;
  back: string;
  cardType: 'basic' | 'cloze';
  tags: string[];
  notes: string;
  sourceUrl: string;
  sourceTitle: string;
  createdAt: number;
}
```

## Project Structure

```
flashcard-extension/
├── src/
│   ├── entrypoints/
│   │   ├── background.ts       # Service worker
│   │   ├── content.ts          # Content script
│   │   └── popup/              # Popup React app
│   │       ├── main.tsx
│   │       ├── App.tsx
│   │       └── pages/
│   │           ├── Login.tsx
│   │           ├── Capture.tsx
│   │           ├── CardList.tsx
│   │           └── Settings.tsx
│   ├── components/
│   │   ├── CardPreview.tsx
│   │   ├── CardEditor.tsx
│   │   └── SelectionPopup.tsx  # Floating UI on selection
│   ├── stores/
│   │   ├── auth.ts
│   │   ├── cards.ts
│   │   └── settings.ts
│   ├── api/
│   │   ├── client.ts           # Fetch wrapper with auth
│   │   └── endpoints.ts
│   ├── utils/
│   │   ├── storage.ts          # browser.storage helpers
│   │   └── extraction.ts       # Content extraction
│   └── assets/
│       └── icons/
├── public/
│   └── icon.png
├── wxt.config.ts
├── tailwind.config.js
├── package.json
└── tests/
    ├── unit/
    └── e2e/
```

## Boundaries

### ✅ Always
- Work offline for viewing/editing pending cards
- Preserve card data if generation fails mid-batch
- Support all Manifest V3 requirements
- Handle page navigation during capture gracefully
- Include source URL and title in card metadata
- Update usage display after API calls
- Include `product_source: 'browser_extension'` in all API requests

### ⚠️ Ask First
- Accessing page content beyond selected text
- Storing browsing history
- Adding new permissions

### 🚫 Never
- Track pages visited without card creation
- Store authentication credentials in localStorage (use browser.storage)
- Make cross-origin requests from content scripts (use background)
- Auto-submit cards without user review

## Out of Scope (This Phase)
- Safari support (different extension API)
- Mobile browser support (conscious trade-off—adds significant testing complexity for limited MVP benefit)
- Direct Anki sync (use .apkg export)
- OCR/image text extraction
- PDF handling within browser

## Implementation Phases

### Phase 1: Project Setup & Auth (2-3 hours)

**Objectives**: Working extension shell with authentication.

**Requirements**:
1. Initialize WXT project with React + TypeScript
2. Configure for Chrome + Firefox targets
3. Create popup UI skeleton with routing
4. Implement login screen
5. Create auth store with Zustand
6. Store tokens in browser.storage.local
7. Implement token refresh in background script
8. Test installation in Chrome and Firefox

**Acceptance Criteria**:
- [ ] Extension loads in Chrome and Firefox
- [ ] Popup shows login form
- [ ] Successful login persists across browser restart
- [ ] Invalid credentials show error message

**Commands**:
```bash
# Setup
npx wxt@latest init flashcard-extension
cd flashcard-extension
npm install react react-dom zustand
npm install -D @types/react @types/react-dom tailwindcss

# Development
npm run dev              # Start dev mode (Chrome)
npm run dev:firefox      # Start dev mode (Firefox)

# Building
npm run build            # Build for all targets
npm run build:chrome     # Chrome only
npm run build:firefox    # Firefox only

# Testing
npm run test             # Vitest
npm run test:e2e         # Playwright
```

### Phase 2: Content Selection UI (3-4 hours)

**Objectives**: Floating UI appears on text selection.

**Requirements**:
1. Create content script that detects text selection
2. Build floating button component (appears near selection)
3. Implement selection extraction (plain text + context)
4. Add keyboard shortcut support (Ctrl+Shift+F)
5. Handle selection in editable fields (skip)
6. Communicate selection to background script
7. Write tests for selection logic

**Acceptance Criteria**:
- [ ] Selecting text shows floating "Create Cards" button
- [ ] Clicking button captures selection
- [ ] Button disappears when selection cleared
- [ ] Works on typical sites (Wikipedia, MDN, Medium)
- [ ] Does not appear in input fields

### Phase 3: Card Generation Flow (4-5 hours)

**Objectives**: Full capture-to-card workflow.

**Requirements**:
1. Create capture page in popup
2. Show selected text with source info
3. Implement generation options (card style, difficulty)
4. Call `/cards/generate` from background script (with product_source)
5. Display generated cards for review
6. Implement card editing (front, back, tags)
7. Store pending cards in browser.storage
8. Show usage counter

**Acceptance Criteria**:
- [ ] Selected text appears in popup
- [ ] Generation creates cards with loading state
- [ ] Cards are editable before saving
- [ ] Cards persist in pending list
- [ ] Usage updates after generation

### Phase 4: Card Management & Export (4-5 hours)

**Objectives**: Manage pending cards and export to Anki.

**Note**: .apkg generation is done client-side using `sql.js` (WASM) + JSZip. The backend `POST /export/cards` endpoint provides card data as JSON. See [spike documentation](docs/spikes/apkg-generation.md).

**Requirements**:
1. Create card list view with preview
2. Implement card deletion
3. Implement bulk selection
4. Implement tag management across cards
5. Fetch card data from `POST /export/cards` endpoint
6. Generate .apkg client-side using `sql.js` (WASM) + JSZip
7. Handle file download in extension context
8. Clear exported cards from pending list
9. Write integration tests

**Acceptance Criteria**:
- [ ] Card list shows all pending cards
- [ ] Cards can be selected and deleted
- [ ] Export generates .apkg file client-side
- [ ] .apkg imports successfully into Anki
- [ ] Exported cards cleared from list

### Phase 5: Settings & Polish (3-4 hours)

**Objectives**: Production-ready extension.

**Requirements**:
1. Create settings page
2. Implement theme switching (light/dark/system)
3. Add default generation preferences
4. Implement auto-capture toggle
5. Add onboarding flow for new users
6. Create extension icons and promotional images
7. Test cross-browser compatibility
8. Package for store submission

**Acceptance Criteria**:
- [ ] Settings persist correctly
- [ ] Theme follows system preference
- [ ] Works on Chrome, Firefox, and Edge
- [ ] Store listing assets ready

### Phase 6 (Optional): Chat Feature (5-7 hours)

**Objectives**: Conversational interface for card refinement.

**Note**: Implement only if Phase 1-5 usage indicates demand.

**Requirements**:
1. Add chat UI component
2. Implement conversation state management
3. Create chat-to-card-edit pipeline
4. Support "explain this card" queries
5. Support "make this easier/harder" requests
6. Maintain conversation context per card

**Acceptance Criteria**:
- [ ] Chat icon appears on card preview
- [ ] User can ask questions about card content
- [ ] AI suggestions can be applied to card
- [ ] Conversation history maintained during session

## Commands

```bash
# Development
npm run dev                     # Chrome dev mode
npm run dev:firefox             # Firefox dev mode

# Testing
npm run test                    # Unit tests (Vitest)
npm run test:e2e                # E2E tests (Playwright)
npm run test:coverage           # Coverage report

# Building
npm run build                   # All browsers
npm run build:chrome            # Chrome only
npm run build:firefox           # Firefox only

# Packaging
npm run zip                     # Create .zip for store upload
```

---

# PRD 4: Flashcard Android App

```yaml
---
title: "Flashcard Android App"
type: prd
status: draft
priority: medium
created: 2025-01-26
owner: Luis
dependencies: ["Flashcard Tools Backend"]
estimated_effort: 18-22 hours
---
```

## Executive Summary

A native Android app enabling users to capture content via share intent and generate Anki-compatible flashcards. Cards export as .apkg files that open directly in AnkiDroid.

## Problem Statement

### What problem are we solving?
Mobile users reading articles, watching videos (with transcripts), or consuming content in apps have no convenient way to create flashcards without switching to desktop or manual typing.

### Who has this problem?
Mobile-first learners who consume content primarily on phones and use AnkiDroid for review.

### Current alternatives
Manual typing in AnkiDroid (tedious), no AI-powered mobile card generation that integrates with Anki.

## Goals & Success Metrics

| Metric | Target | Measurement |
|--------|--------|-------------|
| Share-to-cards time | < 20 seconds | User testing |
| AnkiDroid handoff success | 95%+ | Error rate tracking |
| Crash-free rate | 99%+ | Expo/Sentry metrics |

## Technical Specifications

### Tech Stack
- **Framework**: Expo (React Native)
- **Navigation**: Expo Router
- **UI**: React Native Paper
- **State**: Zustand
- **Storage**: AsyncStorage
- **Build**: EAS Build

### App Architecture

```
┌──────────────────┐
│   Share Intent   │
│  (System Entry)  │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐     ┌─────────────┐
│    App Router    │────▶│   Backend   │
│   (Expo Router)  │     │    API      │
│                  │◀────│             │
└────────┬─────────┘     └─────────────┘
         │
         ▼
┌──────────────────┐
│    AnkiDroid     │
│   (via Intent)   │
└──────────────────┘
```

### Data Models

```typescript
// Stored in AsyncStorage

interface AppState {
  auth: {
    token: string;
    refreshToken: string;
    expiresAt: number;
  } | null;
  pendingCards: Card[];
  offlineQueue: QueuedContent[];
  settings: {
    defaultCardStyle: 'basic' | 'cloze' | 'mixed';
    defaultDifficulty: 'beginner' | 'intermediate' | 'advanced';
  };
}

interface Card {
  id: string;
  front: string;
  back: string;
  cardType: 'basic' | 'cloze';
  tags: string[];
  notes: string;
  sourceApp: string;
  sourceContent: string;
  createdAt: number;
}

interface QueuedContent {
  id: string;
  content: string;
  contentType: 'text' | 'url';
  sourceApp: string;
  queuedAt: number;
  expiresAt: number;       // 7 days from queuedAt
}
```

## Project Structure

```
flashcard-app/
├── app/                        # Expo Router pages
│   ├── _layout.tsx             # Root layout
│   ├── index.tsx               # Home/capture screen
│   ├── login.tsx               # Login screen
│   ├── cards/
│   │   ├── index.tsx           # Card list
│   │   └── [id].tsx            # Card editor
│   ├── export.tsx              # Export screen
│   └── settings.tsx            # Settings
├── components/
│   ├── CardPreview.tsx
│   ├── CardEditor.tsx
│   ├── GenerationOptions.tsx
│   ├── UsageCounter.tsx
│   └── OfflineQueueBadge.tsx
├── stores/
│   ├── auth.ts
│   ├── cards.ts
│   ├── offlineQueue.ts
│   └── settings.ts
├── api/
│   ├── client.ts
│   └── endpoints.ts
├── hooks/
│   ├── useShareIntent.ts
│   ├── useAuth.ts
│   └── useNetworkStatus.ts
├── utils/
│   ├── storage.ts
│   └── anki.ts
├── app.json
├── eas.json
└── package.json
```

## Boundaries

### ✅ Always
- Handle share intent even when app is cold (not running)
- Preserve pending cards across app restart
- Show clear loading states during API calls
- Include source attribution in card notes
- Handle network errors with retry option
- Support system back button navigation
- Include `product_source: 'android_app'` in all API requests
- Queue content when offline, process when connectivity restored

### ⚠️ Ask First
- Adding new native modules
- Changing minimum Android version
- Adding new permissions

### 🚫 Never
- Access device contacts, camera, or location
- Run background processes when app is closed
- Store full shared content permanently
- Auto-upload content without user action

## Out of Scope (This Phase)
- iOS version
- Direct AnkiDroid content provider integration
- Offline card generation
- Image capture from camera
- Widget for quick capture
- Notification-based capture

## Implementation Phases

### Phase 1: Project Setup & Auth (2-3 hours)

**Objectives**: Working Expo app with login.

**Requirements**:
1. Initialize Expo project with TypeScript
2. Configure Expo Router for navigation
3. Set up React Native Paper theme
4. Create login screen
5. Implement auth flow with backend
6. Store token in AsyncStorage
7. Create authenticated layout wrapper
8. Test on Android emulator

**Acceptance Criteria**:
- [ ] App builds and runs on Android emulator
- [ ] Login screen validates input
- [ ] Successful login navigates to home
- [ ] Token persists across app restart

**Commands**:
```bash
# Setup
npx create-expo-app@latest flashcard-app --template expo-template-blank-typescript
cd flashcard-app
npx expo install expo-router react-native-paper
npx expo install @react-native-async-storage/async-storage

# Development
npx expo start                   # Start dev server
npx expo start --android         # Open on Android

# Building
eas build --platform android     # Build APK/AAB
eas build --platform android --profile preview  # Debug build
```

### Phase 2: Content Input & Generation (3-4 hours)

**Objectives**: Manual capture flow working.

**Requirements**:
1. Create home screen with text input
2. Implement content validation (max 50KB)
3. Create Zustand store for cards
4. Integrate with `/cards/generate` API (with product_source)
5. Show loading state during generation
6. Navigate to card list on success
7. Handle API errors with user feedback
8. Show usage counter
9. Write tests for card store

**Acceptance Criteria**:
- [ ] Pasting text and tapping generate creates cards
- [ ] Loading overlay shows during API call
- [ ] Generated cards appear in list
- [ ] Error message shows on API failure

### Phase 3: Card List & Editor (3-4 hours)

**Objectives**: Full card management UI.

**Requirements**:
1. Create card list screen with FlatList
2. Implement card preview component
3. Create card editor screen
4. Implement basic/cloze card type toggle
5. Implement tag editing
6. Implement card deletion with confirmation
7. Implement "Clear All" with confirmation
8. Persist pending cards to AsyncStorage
9. Load pending cards on app start

**Acceptance Criteria**:
- [ ] Card list scrolls smoothly with 50+ cards
- [ ] Editor saves changes correctly
- [ ] Deleted cards removed from list
- [ ] Cards persist after app restart

### Phase 4: Share Intent (4-5 hours)

**Objectives**: Receive content from other apps.

**Critical Note on Cold Start**: When the app is force-closed and receives a share intent, the intent data can be lost if not handled correctly in Expo. Use `expo-linking` with `getInitialURL()` and test thoroughly with this specific scenario: app force-closed → user shares from Chrome → app launches.

**Offline Resilience**: Share intent can fire without network connectivity. The app must not fail immediately—instead:
- Queue shared content locally in AsyncStorage with timestamp
- Show "Saved for later" confirmation with offline indicator
- On app foreground + connectivity restored, prompt user to generate cards from queued content
- Auto-expire queued content after 7 days with user notification

**Requirements**:
1. Configure share intent in app.json
2. Implement share intent receiver hook using `expo-linking`
3. Handle text/plain intent
4. Handle text/html intent (strip HTML)
5. Handle URL sharing (fetch content)
6. Auto-navigate to generation on share
7. Handle app cold start from share (use `getInitialURL`)
8. Test cold start scenario explicitly
9. Test with multiple source apps
10. Implement content size validation (max 100KB)
11. For URL shares: fetch content on user action, not immediately
12. Show content preview before generation
13. Implement offline queue with AsyncStorage persistence
14. Add network connectivity listener (NetInfo)
15. Show pending queue count badge on home screen

**Acceptance Criteria**:
- [ ] Sharing from Chrome opens app with content
- [ ] Sharing URL fetches and shows content
- [ ] App handles share when previously closed (cold start)
- [ ] Works with Firefox, Twitter, RSS readers
- [ ] Sharing text >100KB shows truncation warning
- [ ] Sharing while offline queues content
- [ ] Queued content appears on home screen when connectivity restored
- [ ] Queued content auto-expires after 7 days

### Phase 5: Export & Polish (3-4 hours)

**Objectives**: AnkiDroid export and production readiness.

**Note**: .apkg generation is done client-side. Fetch card data from `POST /export/cards`, then generate .apkg locally using `sql.js` or native SQLite. See [spike documentation](docs/spikes/apkg-generation.md).

**Requirements**:
1. Create export screen
2. Fetch card data from `POST /export/cards` API
3. Generate .apkg client-side using `sql.js` or native SQLite
4. Save .apkg to device storage
5. Use expo-sharing to open with AnkiDroid
6. Clear cards after successful export
7. Create settings screen
8. Add logout functionality
9. Handle Android back button properly
10. Test full flow on physical device
11. Configure EAS Build for production

**Acceptance Criteria**:
- [ ] Export generates .apkg file client-side
- [ ] "Open with" shows AnkiDroid option
- [ ] AnkiDroid imports deck successfully
- [ ] App icon and splash screen configured
- [ ] Production build installs on device

## Commands

```bash
# Development
npx expo start                   # Start Metro bundler
npx expo start --android         # Open Android emulator
npx expo start --clear           # Clear cache and start

# Testing
npm run test                     # Jest tests
npm run lint                     # ESLint

# Building
eas build --platform android --profile development  # Dev build
eas build --platform android --profile preview      # Test build
eas build --platform android --profile production   # Release build

# Submitting (future)
eas submit --platform android    # Submit to Play Store
```

---

# Cross-Product Considerations

## Shared Backend Endpoints

All three clients use the same backend endpoints:

| Endpoint | Anki Add-on | Browser Ext | Android App |
|----------|-------------|-------------|-------------|
| `/auth/signup` | ✓ | ✓ | ✓ |
| `/auth/login` | ✓ | ✓ | ✓ |
| `/auth/refresh` | ✓ | ✓ | ✓ |
| `/auth/me` | ✓ | ✓ | ✓ |
| `/cards/generate` | ✓ | ✓ | ✓ |
| `/cards/enhance` | ✓ | | |
| `/assets/tts` | ✓ | | |
| `/assets/image` | ✓ | | |
| `/export/cards` | | ✓ | ✓ |
| `/usage/current` | ✓ | ✓ | ✓ |
| `/billing/portal` | ✓ | ✓ | ✓ |

## Account & Billing Unity

- Single account across all products
- **Free tier strategy**: 50 free cards/month unified across ecosystem
  - Build for unified 50/month (simpler billing logic)
  - `product_source` field in UsageRecord enables future segmentation if needed
- Stripe billing shared
- Usage tracked globally with per-product breakdown via `product_source` for analytics

## .apkg Generation Strategy

> **Decision**: .apkg files are generated **client-side**, not on the backend. See [spike documentation](docs/spikes/apkg-generation.md).

The backend provides card data as structured JSON via `POST /export/cards`. Each client generates `.apkg` files locally:

| Client | SQLite Library | Notes |
|--------|---------------|-------|
| Browser Extension | `sql.js` (WASM) | WASM works in browsers; use JSZip for packaging |
| Android App | `sql.js` or native SQLite | React Native has native SQLite options |
| Anki Add-on | Python `sqlite3` (built-in) | Trivial — Python has native SQLite support |

**Benefits**:
- Works offline (cards already stored locally in each client)
- No Workers runtime constraints (sql.js WASM/asm.js incompatible with Cloudflare Workers)
- Reduces backend compute costs and response latency
- Media files can be fetched directly by the client

The `src/lib/apkg/` module (schema + generator) created during the spike can be extracted into a shared npm package for the browser extension and Android app.

## Development Dependencies

```mermaid
graph TD
    Backend[Backend API] --> AnkiAddon[Anki Add-on]
    Backend --> Extension[Browser Extension]
    Backend --> AndroidApp[Android App]
    
    AnkiAddon -.-> Extension
    Extension -.-> AndroidApp
    
    style Backend fill:#f9f,stroke:#333
    style AnkiAddon fill:#bbf,stroke:#333
    style Extension fill:#bfb,stroke:#333
    style AndroidApp fill:#fbb,stroke:#333
```

Solid arrows: API dependency
Dotted arrows: Recommended build order (each validates patterns for next)

## Testing Strategy

| Layer | Backend | Anki Add-on | Extension | Android |
|-------|---------|-------------|-----------|---------|
| Unit | Vitest | Pytest | Vitest | Jest |
| Integration | Vitest + Supabase | Manual in Anki | WXT test utils | Detox (optional) |
| E2E | API tests | Manual | Playwright | Manual |

## Estimated Total Effort

| Product | Estimated Hours | Complexity | Notes |
|---------|-----------------|------------|-------|
| Backend | 20-27 | High | Split Phase 5: +5-6h .apkg spike, +4-5h Stripe |
| Anki Add-on | 15-19 | Medium | 6 phases: generation before enhancement |
| Browser Extension | 17-22 | High | Core MVP without chat |
| Browser Extension + Chat | 22-29 | High | If adding Phase 6 |
| Android App | 18-22 | Medium | +1h cold start, +2h offline queue |
| **Total (MVP)** | **70-90 hours** | | Without extension chat |
| **Total (Full)** | **75-97 hours** | | With extension chat |

At 20-30 hours/week: **3-4 weeks** for MVP, **3.5-4.5 weeks** with chat.

## Phase Gates

Do not proceed to the next product until the gate criteria are met.

### Gate 1: After Backend Phase 2
**Criteria**: Successfully generate cards via curl for 5+ real learning sessions across 1 week
**Why**: Prompt quality cascades into all client UX. Validate before building UIs.
**Exit**: Prompt success criteria met (90%+ cards need no editing)
**Data to collect**: Review `product_source` distribution and card edit rates

### Gate 2: After Anki Add-on Phase 5  
**Criteria**: Enhance 50+ cards from your actual decks
**Why**: Proves enhancement value proposition before building more products
**Exit**: Subjective—are the AI suggestions genuinely useful?

### Gate 3: After Browser Extension Phase 4
**Criteria**: Use for daily learning for 1 week
**Why**: Chat feature (Phase 6) may be unnecessary—or essential. Let usage decide.
**Exit**: Decision made on Phase 6 scope

---

# Pre-Development Checklist

Before starting development, complete these items:

- [x] **Spike .apkg generation** (completed Session 2): `sql.js` NOT viable in Workers. Pivoted to client-side generation. See [docs/spikes/apkg-generation.md](docs/spikes/apkg-generation.md).
- [ ] **Prepare test corpus**: Gather the 5 content samples (Wikipedia, tech docs, news, blog, academic) and save to `test/fixtures/`.
- [ ] **Decide free tier model**: Confirm unified 50/month or alternative. Document rationale.
- [ ] **Set up Cloudflare alerting**: Configure Workers error alerts before first deployment.

---

*Last updated: 2026-01-27 21:37 UTC+1*
*Changes: Pivoted Phase 5a from server-side to client-side .apkg generation (spike confirmed Workers incompatibility). Added `/auth/me` and `/export/cards` endpoints. Updated browser extension and Android app phases for client-side .apkg. Added .apkg Generation Strategy to Cross-Product Considerations.*
