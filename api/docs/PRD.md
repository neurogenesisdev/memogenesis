# Flashcard Tools Ecosystem — Product Requirements Document

This document contains four PRDs for a suite of AI-powered flashcard tools sharing a common backend. Build in sequence: Backend → Anki Add-on → Browser Extension → Android App.

> **Current Status (2026-02-11)**: Backend Phases 1–4 complete; `image_search_query` feature deployed across all 11 enhancement prompts. Anki Add-on Phases 1–6 complete (MVP feature-complete). Next priorities: **Phase 7 (CSS Styling & Furigana)** for the Anki add-on/backend, then Backend Phase 5a (Export) before browser extension/Android app. Phase 5b (Billing) postponed until active users exist.

---

# PRD 1: Flashcard Tools Backend

```yaml
title: "Flashcard Tools Backend"
status: active
priority: critical
created: 2025-01-26
updated: 2026-02-11
owner: Luis
dependencies: []
estimated_effort: 20-27 hours (Phases 1-4 done)
```

## Executive Summary

A serverless backend providing AI flashcard generation, content enhancement, asset creation (TTS/images), and usage-based billing. Powers three client applications: an Anki add-on, browser extension, and Android app. Features a domain-aware prompt system with 10 specialized domains, each with dedicated generation and enhancement prompts.

## Problem Statement

Creating flashcards from content is manual and tedious. Enhancing existing cards with audio, images, and context is even more so. Users need an AI-powered service that handles these transformations while tracking usage for billing.

**Who has this problem?** Learners who use spaced repetition but find card creation/enhancement to be the bottleneck in their workflow.

**Current alternatives:** Manual card creation, scattered browser extensions with no mobile support, no unified enhancement tools for existing decks.

## Goals & Success Metrics

| Metric | Target | Measurement |
|--------|--------|-------------|
| API response time | < 3s for card generation | P95 latency in Cloudflare analytics |
| Uptime | 99.5% | Cloudflare Workers metrics |
| Cost per card | < €0.02 average | Stripe usage records / card count |

## Domain System

The backend uses a domain-aware prompt architecture: every generation and enhancement request specifies a `domain` that routes to specialized prompts with domain-specific metadata, tagging conventions, card subtypes, and quality criteria.

| Domain | Slug | Purpose | Key Features |
|--------|------|---------|--------------|
| Language | `lang` | Japanese-English language learning | Bidirectional vocab pairs, pitch accent notation, furigana/reading in metadata, register marking (formal/neutral/casual/vulgar), JLPT level tagging, grammar cloze cards, expression cards, polysemy handling |
| General | `general` | General knowledge, trivia, interdisciplinary | Etymology, common misconceptions, source/origin notes, related concept linking, hierarchical `general::` namespaced tags |
| Medical | `med` | Medical education (pharmacology, pathology, anatomy) | Drug cards, mechanism cards, clinical vignettes, clinical pearls, red flags, distinguishing features, source citations |
| Mathematics | `stem-m` | STEM mathematics (formulas, theorems, proofs) | LaTeX formula rendering, variable definitions, domain restrictions, application contexts, prerequisite chains |
| Computer Science | `stem-cs` | Programming and CS concepts | Output prediction cards, syntax recall, gotcha cards, complexity analysis, runnable code snippets, language-versioned content |
| Finance | `fin` | Finance & business (CFA, CPA, accounting) | Formula cards, ratio cards, GAAP/IFRS distinctions, ethics scenarios, certification-level tagging (CFA L1-3, CPA, Series 7) |
| Legal | `law` | Legal education (bar exam, case law, statutes) | Rule element decomposition, case holdings, statute cards, majority/minority rules, jurisdiction tagging, bar-tested flagging |
| Arts | `arts` | Arts & humanities (art history, music, literature) | Identification cards, movement/period classification, artist/work metadata, cultural context, medium and location tracking |
| Skills | `skill` | Hobbies & practical skills (chess, cooking, sports) | Situation-response cards, technique cards, equipment lists, safety notes, common mistakes, practice tips |
| Memory | `mem` | Memory techniques (mnemonics, memory palaces, PAO) | Technique definitions, step sequences, encoding cards, competition relevance, personal imagery flagging |

Each domain has both a generation prompt (`{domain}-v1.0.0.ts`) and an enhancement prompt (`enhance-{domain}-v1.0.0.ts`), plus a generic fallback enhancement prompt (`enhance-v1.0.0.ts`). All generation prompts share common quality gates: confidence scoring (atomicity, self-containment), unsuitable content filtering, and source quote attribution. All enhancement prompts share smart triage logic (skip enhancements when cards are already well-formed, with specific reasons).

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
  email: string;
  stripe_customer_id: string;    // Created on first paid action
  free_cards_used: number;       // Reset monthly, max 50
  free_cards_reset_at: string;   // ISO8601
  created_at: string;
  updated_at: string;
}

interface UsageRecord {
  id: string;                    // UUID
  user_id: string;               // FK to User
  action_type: 'generate' | 'enhance' | 'tts' | 'image';
  product_source: 'anki_addon' | 'browser_extension' | 'android_app' | 'api';
  card_count: number;
  tokens_used: number;           // Claude API tokens
  cost_cents: number;
  stripe_usage_record_id: string;
  created_at: string;
  updated_at: string;
}

interface GenerationRequest {
  id: string;                    // UUID
  user_id: string;               // FK to User
  content_type: 'text' | 'url' | 'pdf';
  content_size_bytes: number;
  source_content: string;        // Raw input (truncated for storage)
  cards_generated: number;
  prompt_version: string;        // Semver for A/B testing
  status: 'pending' | 'processing' | 'completed' | 'failed';
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

// R2 object metadata (not a Supabase table)
interface TTSCacheEntry {
  cache_key: string;             // SHA256(text + voice + language)
  r2_path: string;               // e.g., "tts-cache/abc123.mp3"
  text_hash: string;
  voice: string;                 // OpenAI voice ID
  language: string;              // ISO 639-1
  file_size_bytes: number;
  hit_count: number;
  created_at: string;
  expires_at: string;            // 90 days from creation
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
| `/assets/tts/:cacheKey` | GET | Retrieve cached TTS audio | Required |
| `/assets/image` | POST | Search and return image | Required |
| `/export/cards` | POST | Return card data as JSON for client-side .apkg generation | Required |
| `/usage/current` | GET | Get current billing period usage | Required |
| `/billing/portal` | GET | Stripe customer portal URL | Required |
| `/health` | GET | Health check | None |

### Content Size Limits

| Content Type | Max Size | Enforcement |
|--------------|----------|-------------|
| Text (raw) | 100KB | 413 if exceeded |
| URL (fetched) | 100KB after extraction | Truncate with warning in response |
| PDF | 10MB file, 100KB extracted text | 413 if file too large; truncate text |

### Key Endpoint Contracts

**POST /cards/generate**
```typescript
// Request
{
  content: string;
  content_type: 'text' | 'url' | 'pdf';
  domain: 'lang' | 'general' | 'med' | 'stem-m' | 'stem-cs' | 'fin' | 'law' | 'arts' | 'skill' | 'mem';
  product_source: 'anki_addon' | 'browser_extension' | 'android_app' | 'api';
  options: {
    max_cards: number;          // Default 10, max 50
    card_style: 'basic' | 'cloze' | 'mixed';
    difficulty: 'beginner' | 'intermediate' | 'advanced';
    include_context: boolean;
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
    notes: string;
    source_quote: string;
    confidence_scores: { atomicity: number; self_contained: number };
    // Domain-specific metadata (varies by domain):
    lang_metadata?: { reading, example_sentence, example_translation, register, jlpt_level, word_type, audio_recommended, image_recommended };
    general_metadata?: { category, difficulty_level, related_concepts, image_recommended };
    med_metadata?: { sub_domain, card_subtype, source_citation, clinical_pearl, red_flag, ... };
    // ... similar for other domains
  }>;
  rejected?: Array<{ card: object; errors: string[] }>;     // Cards failing quality gates
  unsuitable_content?: Array<{ content: string; reason: string; explanation: string }>;
  usage: {
    cards_generated: number;
    cards_rejected: number;
    free_remaining: number | null;
    tokens_used: number;
  };
  warnings: string[];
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
  domain: 'lang' | 'general' | 'med' | ... ;   // Default: 'general'
  enhancements: {
    add_tts: boolean;
    tts_voice: string;          // OpenAI voice ID, default 'alloy'
    tts_language: string;       // BCP-47, default 'en'
    add_images: boolean;
    add_context: boolean;
    add_tags: boolean;
    fix_formatting: boolean;
  }
}

// Response (200)
{
  request_id: string;
  enhanced_cards: Array<{
    id: string;                  // Matches request
    front: string;               // Possibly reformatted
    back: string;
    tags: string[];              // Merged: existing + suggested
    notes: string;               // Appended: existing + context
    skipped_enhancements: Array<{ type: string; reason: string }>;
    tts_front_url: string | null;
    tts_back_url: string | null;
    image_url: string | null;
    image_attribution: string | null;
    image_search_query: string | null;  // LLM-generated, English, 3-8 words
  }>;
  failed_cards: Array<{ id: string; error: string }>;
  usage: {
    cards_enhanced: number;
    tts_characters: number;
    cost_cents: number;
  }
}
```

**POST /export/cards** *(Not yet implemented — Phase 5a)*
```typescript
// Request
{
  deck_name: string;
  card_ids?: string[];
  include_media_urls: boolean;
}

// Response (200)
{
  request_id: string;
  deck_name: string;
  cards: Array<{
    front: string;
    back: string;
    card_type: 'basic' | 'cloze';
    tags: string[];
    notes: string;
    media: Array<{ filename: string; url: string; type: 'audio' | 'image' }>;
  }>;
  card_count: number;
}
```

### Error Response Format

```typescript
{
  request_id: string;
  error: string;           // Human-readable
  code: string;            // Machine-readable
  retry_after?: number;    // Seconds (only for RATE_LIMITED)
  details?: object;        // Additional context (only for VALIDATION_ERROR)
}
```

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

### Rate Limiting

| Limit Type | Value | Scope |
|------------|-------|-------|
| Per-user requests | 10/minute | All authenticated endpoints |
| Per-user generation | 100/hour | `/cards/generate` only |
| Per-user daily | 500/day | All card operations |
| Global DDoS | 1000/minute | All endpoints |

## Client Error Handling Contract

| Code | HTTP | Client Behavior |
|------|------|-----------------|
| `VALIDATION_ERROR` | 400 | Highlight invalid fields, show inline error messages |
| `UNAUTHORIZED` | 401 | Clear stored token, redirect to login screen |
| `USAGE_EXCEEDED` | 402 | Display upgrade modal, block the attempted action |
| `CONFLICT` | 409 | Show "already exists" message, suggest login instead |
| `CONTENT_TOO_LARGE` | 413 | Show "Content too large" with size limit |
| `RATE_LIMITED` | 429 | Show toast, auto-retry after `retry_after` (max 2 retries) |
| `INTERNAL_ERROR` | 500 | Show "Something went wrong" toast, log `request_id` |

## Project Structure

```
flashcard-backend/
├── docs/
│   ├── session-log.md
│   ├── architecture.md
│   └── spikes/
│       └── apkg-workers.md
├── src/
│   ├── index.ts
│   ├── routes/
│   │   ├── auth.ts
│   │   ├── cards.ts            # Generate + enhance endpoints
│   │   ├── assets.ts           # TTS + image endpoints
│   │   └── health.ts
│   ├── middleware/
│   │   ├── auth.ts
│   │   ├── rateLimit.ts
│   │   ├── contentSize.ts
│   │   ├── requestId.ts
│   │   └── usage.ts
│   ├── services/
│   │   ├── claude.ts
│   │   ├── tts.ts
│   │   ├── unsplash.ts
│   │   ├── imageQueryExtractor.ts   # Fallback image query from card.front
│   │   ├── enhancementProcessor.ts  # Claude output → API response mapping
│   │   ├── cardValidator.ts         # Per-domain post-processing validation
│   │   └── usage.ts
│   ├── lib/
│   │   ├── supabase.ts
│   │   ├── validation/
│   │   │   ├── cards.ts        # Generate schemas + domain taxonomy
│   │   │   ├── enhance.ts      # Enhance schemas
│   │   │   ├── auth.ts
│   │   │   └── assets.ts
│   │   └── prompts/
│   │       ├── lang-v1.0.0.ts          # LANG generation prompt
│   │       ├── enhance-lang-v1.0.0.ts  # LANG enhancement prompt
│   │       ├── general-v1.0.0.ts       # ... and so on for all 10 domains
│   │       ├── enhance-general-v1.0.0.ts
│   │       ├── ... (20 prompt files total: 10 generate + 10 enhance)
│   │       └── enhance-v1.0.0.ts       # Generic fallback enhance prompt
│   └── types/
│       ├── index.ts
│       └── database.ts
├── test/
│   ├── fixtures/
│   ├── unit/
│   └── integration/
├── wrangler.toml
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

## Boundaries

### ✅ Always
- Validate all input with Zod schemas before processing
- Enforce content size limits before reading request body
- Return consistent error response format with `request_id`
- Check usage limits before processing paid operations
- Track `product_source` in all UsageRecords
- Use domain-specific prompts for generation and enhancement
- Update `docs/session-log.md` at the end of each session

### ⚠️ Ask First
- Adding new environment variables or changing database schema
- Modifying rate limits or pricing
- Adding new external API integrations

### 🚫 Never
- Commit API keys or secrets
- Store raw user content longer than 30 days
- Make Claude API calls without timeout handling
- Return internal error details to clients

## Implementation Phases

### Phase 1: Project Setup, Auth & Observability — ✅ COMPLETE

Setup: Hono project, Supabase, auth endpoints (`/auth/signup`, `/auth/login`, `/auth/refresh`, `/auth/me`), middleware (auth, requestId, contentSize), `/health`, vitest, deploy to Cloudflare Workers, error alerting.

### Phase 2: Card Generation Endpoint — ✅ COMPLETE

Claude API service with retry/timeout, prompt templates for all 10 domains with domain-specific metadata schemas, URL content extraction, `/cards/generate` endpoint, Zod validation, UsageRecord tracking with `product_source`, free tier logic (50 cards/month unified), rate limiting, confidence scoring and post-processing validation per domain.

### Phase 3: Card Enhancement Endpoint — ✅ COMPLETE

`/cards/enhance` endpoint with domain-aware prompt routing, smart triage (AI skips unnecessary enhancements with reasons), `skipped_enhancements` and `failed_cards` in response, selective enhancement logic, batch processing with partial failure handling.

### Phase 4: Asset Generation — ✅ COMPLETE

OpenAI TTS service with R2 caching (SHA256 key), `/assets/tts` + `/assets/tts/:cacheKey` endpoints, Unsplash image search with attribution, TTS/images integrated into `/cards/enhance` flow (parallel processing), `image_search_query` field added to all 11 enhancement prompts (LLM generates 3-8 word English stock photo queries instead of literal translations from card.front).

**Test coverage**: 240/240 tests passing across 13 test files.

### Phase 5a: Card Export Endpoint — POSTPONED

> Postponed until before browser extension/Android app. Anki add-on uses direct note insertion, so it doesn't need this endpoint.

Returns structured JSON for client-side .apkg generation. Server-side .apkg generation is not viable in Cloudflare Workers (sql.js WASM incompatibility).

### Phase 5b: Billing Integration — POSTPONED

> Postponed until active users exist. Free tier (50 cards/month) already enforced.

Stripe metered billing, `/usage/current`, `/billing/portal`, webhook handling.

### Phase 7: CSS Styling & Furigana — PLANNED

> New phase. Applies to both backend and Anki add-on.

See [Phase 7 specification](#phase-7-css-styling--furigana) below.

## Commands

```bash
npm install                        # Install dependencies
npm run dev                        # wrangler dev --local
npm run test                       # vitest
npm run test:coverage              # vitest --coverage
npm run typecheck                  # tsc --noEmit
npm run lint                       # eslint src/
npm run lint:fix                   # eslint src/ --fix
npm run deploy:staging             # wrangler deploy --env staging
npm run deploy:production          # wrangler deploy --env production
```

## Environment Configuration

| Setting | Staging | Production |
|---------|---------|------------|
| Rate limits | Disabled | Enforced (10 req/min) |
| Free tier | Bypassed for test accounts | Enforced (50 cards/month) |
| Log level | `debug` | `info` |
| Stripe mode | Test | Live |
| Error alerting | Disabled | Enabled (1% threshold) |

---

# PRD 2: Anki Flashcard Add-on

```yaml
title: "Anki Flashcard Add-on"
status: active
priority: high
created: 2025-01-26
updated: 2026-02-11
owner: Luis
dependencies: ["Flashcard Tools Backend"]
estimated_effort: 15-19 hours (Phases 1-6 done)
```

## Executive Summary

A Python-based Anki add-on enabling users to generate AI-powered flashcards from pasted content and enhance existing cards with contextual notes, smart tagging, TTS audio, and images — directly within Anki's native interface. Supports all 10 backend domains for specialized card generation and enhancement.

## Problem Statement

Anki users who want to create cards from content they're studying and enrich existing decks without manual effort. No existing tool provides AI-powered generation or batch enhancement inside Anki.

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
- **Anki Version**: 2.1.50+ (required for PyQt6)
- **UI Framework**: PyQt6 (Anki's native)
- **HTTP Client**: `requests` (bundled with Anki)
- **Storage**: Anki's built-in SQLite database and config system

### API Integration

The add-on consumes these backend endpoints:
- `POST /auth/login` — Authentication
- `POST /auth/refresh` — Token renewal
- `POST /cards/generate` — Generate cards from content (with `domain` parameter)
- `POST /cards/enhance` — Enhance existing cards (with `domain` parameter)
- `GET /assets/tts/:cacheKey` — Download TTS audio (authenticated)

All API calls include `product_source: 'anki_addon'`.

## Project Structure

```
flashcard-anki/
├── __init__.py
├── manifest.json
├── config.json
├── src/
│   ├── api/
│   │   ├── client.py           # HTTP client with auth header injection
│   │   ├── auth.py             # Login, token refresh
│   │   ├── generate.py         # /cards/generate call + response parsing
│   │   └── enhance.py          # /cards/enhance call + response parsing
│   ├── ui/
│   │   ├── dialogs/
│   │   │   ├── login.py        # Login dialog
│   │   │   ├── generate.py     # Card generation dialog
│   │   │   ├── review.py       # Review generated cards before creation
│   │   │   ├── enhance.py      # Enhancement options dialog
│   │   │   └── settings.py     # Settings dialog
│   │   ├── widgets/
│   │   │   ├── domain_selector.py  # 10-domain dropdown
│   │   │   └── card_list.py        # Editable card list for review
│   │   └── browser.py          # Browser context menu integration
│   ├── generate/
│   │   ├── processor.py        # Generation orchestration
│   │   └── creator.py          # Anki note creation
│   ├── enhance/
│   │   ├── processor.py        # Enhancement application + media integration
│   │   └── media.py            # TTS/image download and storage
│   ├── hooks.py                # Anki hook registrations (menu items, shortcuts)
│   └── utils/
│       ├── config.py           # Configuration management with validated setters
│       └── logging.py          # Logging utilities
├── tests/
│   ├── test_api.py
│   ├── test_generate.py
│   ├── test_enhance.py
│   ├── test_media.py
│   ├── test_settings.py
│   └── conftest.py
└── tools/
    └── package.py              # Builds dist/flashcard-tools.ankiaddon
```

## Boundaries

### ✅ Always
- Preserve original card content (enhancements are additive)
- Handle network failures gracefully with retry option
- Show progress for batch operations
- Cache auth tokens securely in Anki's config
- Support undo for all operations via `mw.checkpoint()`
- Include `product_source: 'anki_addon'` in all API requests
- Sanitize user-provided text with `html.escape()` before injecting into card HTML

### ⚠️ Ask First
- Modifying note types (templates)
- Batch operations on > 50 cards (hard limit enforced)

### 🚫 Never
- Store passwords (only tokens)
- Modify cards without user confirmation
- Block the main thread during API calls (except media downloads for small files)

## Implementation Phases

### Phase 1: Project Setup & Auth — ✅ COMPLETE

- [x] Add-on structure following Anki conventions
- [x] Configuration management (`src/utils/config.py`)
- [x] Login dialog with email/password
- [x] Token storage (encrypted in config)
- [x] Token refresh logic
- [x] Menu items for login/logout
- [x] Installation via .ankiaddon file

### Phase 2: Card Generation UI — ✅ COMPLETE

- [x] "Generate Cards" in Tools menu
- [x] Generation dialog with text input, domain selector (10 domains), card style, difficulty, max cards
- [x] Call `POST /cards/generate` with `product_source: 'anki_addon'` and `domain`
- [x] Review dialog: editable card list with front, back, tags, notes per card
- [x] Delete individual cards from review list
- [x] Domain selector widget with all 10 domains
- [x] Usage counter display
- [x] API error handling (timeout, rate limit, usage exceeded)

### Phase 3: Card Creation in Anki — ✅ COMPLETE

- [x] Deck selector (existing decks + create new)
- [x] Note type mapping (Basic → front/back, Cloze → text/extra)
- [x] Apply tags from generated cards
- [x] Batch creation with progress indicator
- [x] Undo support via `mw.checkpoint("Generate Cards")`
- [x] Results summary ("Created 8 cards in deck 'Biology'")
- [x] Mixed card type handling (basic + cloze)

### Phase 4: Browser Integration & Enhancement — ✅ COMPLETE

- [x] "Enhance with AI" in browser context menu
- [x] Enhancement options dialog (context, tags, formatting, TTS, images)
- [x] Domain selector for enhancement requests
- [x] Card selection handling from browser
- [x] Keyboard shortcut (Ctrl+Shift+E)
- [x] Call `POST /cards/enhance` with selected cards and domain
- [x] Apply enhancements: merge tags, append notes, handle `skipped_enhancements`
- [x] Undo support via `mw.checkpoint("Enhance Cards")`
- [x] Handle partial failure (`failed_cards` in response)

### Phase 5: TTS & Image Handling — ✅ COMPLETE

- [x] Download TTS audio from `/assets/tts/:cacheKey` (authenticated)
- [x] Download images from Unsplash URLs (direct, no auth)
- [x] Save media via `col.media.write_data()` with deterministic filenames
- [x] Add `[sound:filename]` to front/back fields for TTS
- [x] Add `<img>` + attribution to back field for images
- [x] Two-layer dedup: field HTML check + `col.media.have()` check
- [x] All download failures return None silently (cards still get text enhancements)

**Test coverage**: 79/79 tests passing (at Phase 5 completion).

### Phase 6: Settings & Polish — ✅ COMPLETE

- [x] Settings dialog with 3 sections (generation defaults, enhancement defaults, API URL)
- [x] 7 validated config setters with `get_defaults()`
- [x] "Settings..." menu item in Tools menu (works without login)
- [x] Security hardening: `html.escape()` for `context_notes` and `image_attribution`
- [x] Batch size guard: truncate to 50 cards if >50 passed
- [x] Package builder (`tools/package.py` → `dist/flashcard-tools.ankiaddon`)

**Not implemented (deferred)**:
- Usage display widget (no `/usage/current` call)
- "Enhance on Review" feature (config flag exists, not wired up)

**Test coverage**: 98/98 tests passing, flake8 clean, mypy clean. Package builds (27 files, 33KB).

### Phase 7: CSS Styling & Furigana — PLANNED

**Objectives**: Structured, visually polished card output with styled sections and Japanese furigana support.

**Problem**: Currently, generated and enhanced cards output raw text with minimal formatting. Cards with multiple sections (definitions, example sentences, collocations, context notes, tags, sources) appear as undifferentiated text blocks. Japanese learners cannot see furigana above kanji.

**Scope**: This phase touches both the backend (prompt output formatting) and the Anki add-on (CSS injection and note type handling).

#### Backend Changes

**7a. Structured HTML output in prompts**

Update generation and enhancement prompts to output structured HTML instead of plain text. Cards should use semantic CSS classes (not inline styles) so that styling can be controlled by the Anki note type template.

Target structure for a generated vocabulary card (LANG domain example):
```html
<!-- Front -->
<div class="fc-front">
  <div class="fc-word">食べる</div>
  <div class="fc-reading"><ruby>食<rt>た</rt></ruby>べる</div>
</div>

<!-- Back -->
<div class="fc-back">
  <div class="fc-section fc-meaning">
    <div class="fc-heading">Meaning</div>
    <div class="fc-content">to eat</div>
  </div>
  <div class="fc-section fc-example">
    <div class="fc-heading">Example</div>
    <div class="fc-content">
      <div class="fc-jp">毎朝パンを<ruby>食<rt>た</rt></ruby>べます。</div>
      <div class="fc-en">I eat bread every morning.</div>
    </div>
  </div>
  <div class="fc-section fc-notes">
    <div class="fc-heading">Notes</div>
    <div class="fc-content">Ichidan (る) verb. Pitch: 食べる[0] (heiban)</div>
  </div>
  <div class="fc-section fc-meta">
    <span class="fc-tag">jlpt::n5</span>
    <span class="fc-tag">pos::verb</span>
    <span class="fc-register">neutral</span>
  </div>
</div>
```

Each domain defines its own section types appropriate to its content:
- **LANG**: word, reading (with furigana), meaning, example sentence, notes (pitch accent, register), tags
- **MED**: term, definition, clinical pearl, red flags, source citation, tags
- **STEM-M**: formula (LaTeX), variables table, application context, prerequisites, tags
- **STEM-CS**: code snippet (with syntax class), expected output, complexity, common mistake, tags
- **FIN**: formula, ratio breakdown, GAAP/IFRS comparison, certification context, tags
- **General/other domains**: term, definition/answer, related concepts, source, tags

All CSS classes use the `fc-` prefix to avoid conflicts with Anki's own styles or user note types.

**7b. Furigana in LANG domain**

For the LANG domain specifically, the LLM should output `<ruby>` HTML for kanji with readings:
- Generation prompts: front field gets furigana markup on kanji
- Enhancement prompts: when `fix_formatting` is requested, add furigana to existing kanji in front/back fields
- The `lang_metadata.reading` field continues to exist for accessibility/search, but furigana is now also inline in the HTML

Furigana rules:
- Only add furigana to kanji, not to hiragana or katakana
- Use standard `<ruby>kanji<rt>reading</rt></ruby>` HTML (supported natively by Anki's WebView)
- For compound words, annotate each kanji individually: `<ruby>食<rt>た</rt></ruby>べる`
- Do not add furigana to the English side of cards

#### Anki Add-on Changes

**7c. CSS stylesheet injection**

The add-on should inject a default CSS stylesheet into the user's Anki collection that styles the `fc-*` classes. This stylesheet is added once and provides sensible defaults that users can customize through Anki's card template editor.

Default CSS should provide:
- Clean section separators between `fc-section` blocks
- Subtle background/border for example sentences
- Larger font for `fc-word` on the front
- Smaller, muted styling for `fc-meta` tags
- `fc-reading` shown/hidden via Anki's card template (users can toggle furigana visibility)
- Responsive sizing that works on desktop and mobile (AnkiDroid/AnkiMobile)

**7d. Note type template support**

Optionally, the add-on could offer to create a "Flashcard Tools" note type with pre-configured front/back templates that reference the CSS classes. This is an "ask first" operation — the add-on should never modify existing note types without explicit user consent.

#### Implementation Notes

- Prompts should be updated to v1.2.0 (current: generation v1.0.0, enhancement v1.1.0)
- Backward compatibility: cards generated before this phase will still display correctly (they just won't have CSS classes)
- The CSS injection should be idempotent — re-running it shouldn't duplicate styles
- Furigana generation may increase token usage slightly for LANG domain; this is acceptable per the project's quality-over-cost principle

#### Acceptance Criteria

- [ ] Generated LANG cards display furigana above kanji in Anki reviewer
- [ ] Enhanced cards have structured sections with semantic CSS classes
- [ ] Default CSS stylesheet injected into Anki collection
- [ ] Cards are visually structured with clear section headings
- [ ] Example sentences visually distinct from definitions
- [ ] Tags displayed as styled badges
- [ ] Cards render correctly on desktop Anki, AnkiDroid, and AnkiMobile
- [ ] Existing (pre-Phase 7) cards continue to display correctly
- [ ] Users can customize styles via Anki's template editor

## Commands

```bash
# Testing
pytest tests/ -v
pytest tests/ --cov=src --cov-report=html

# Linting
flake8 src/
mypy src/

# Packaging
python tools/package.py  # Outputs: dist/flashcard-tools.ankiaddon

# Install for development (symlink to Anki addons folder)
# Windows: mklink /J "%APPDATA%\Anki2\addons21\flashcard-tools" flashcard-anki
# macOS:   ln -s $(pwd)/flashcard-anki ~/Library/Application\ Support/Anki2/addons21/flashcard-tools
```

---

# PRD 3: Flashcard Browser Extension

```yaml
title: "Flashcard Browser Extension"
status: draft
priority: high
created: 2025-01-26
updated: 2026-02-11
owner: Luis
dependencies: ["Flashcard Tools Backend"]
estimated_effort: 17-22 hours (core), +5-7 hours (chat feature)
```

## Executive Summary

A cross-browser extension enabling users to capture text from any webpage and generate Anki-compatible flashcards using AI. Cards can be exported as .apkg files for import into Anki.

## Technical Specifications

### Tech Stack
- **Framework**: WXT (WebExtension framework)
- **UI**: React 18 + Tailwind CSS
- **State**: Zustand
- **Build**: Vite (via WXT)
- **Testing**: Vitest + Playwright

### Extension Architecture

```
Content Script (Selection UI) → Background (Service Worker) → Backend API
                                        ↓
                                    Popup (React)
```

### Data Models

```typescript
interface StoredState {
  schemaVersion: number;
  auth: { token: string; refreshToken: string; expiresAt: number } | null;
  pendingCards: Card[];
  settings: {
    defaultCardStyle: 'basic' | 'cloze' | 'mixed';
    defaultDifficulty: 'beginner' | 'intermediate' | 'advanced';
    defaultDomain: CardDomain;
    autoCapture: boolean;
    theme: 'light' | 'dark' | 'system';
  };
  usage: { cardsGenerated: number; freeRemaining: number; lastUpdated: number };
}
```

## Project Structure

```
flashcard-extension/
├── src/
│   ├── entrypoints/
│   │   ├── background.ts
│   │   ├── content.ts
│   │   └── popup/
│   ├── components/
│   ├── stores/
│   ├── api/
│   └── utils/
├── wxt.config.ts
├── tailwind.config.js
└── tests/
```

## Implementation Phases

### Phase 1: Project Setup & Auth (2-3 hours)
WXT project, popup UI, login, Zustand auth store, token in `browser.storage.local`, token refresh in background.

### Phase 2: Content Selection UI (3-4 hours)
Content script detecting text selection, floating "Create Cards" button, keyboard shortcut (Ctrl+Shift+F), selection extraction.

### Phase 3: Card Generation Flow (4-5 hours)
Capture page in popup, domain selector, generation options, call `/cards/generate` from background, card review/editing, pending card storage, usage counter.

### Phase 4: Card Management & Export (4-5 hours)
Card list view, bulk selection, tag management, client-side .apkg generation using `sql.js` (WASM) + JSZip from `POST /export/cards` data, file download.

### Phase 5: Settings & Polish (3-4 hours)
Settings page, theme switching, default preferences, onboarding flow, cross-browser testing (Chrome, Firefox, Edge), store submission packaging.

### Phase 6 (Optional): Chat Feature (5-7 hours)
Conversational card refinement interface. Implement only if Phase 1-5 usage indicates demand.

## Commands

```bash
npm run dev              # Chrome dev mode
npm run dev:firefox      # Firefox dev mode
npm run test             # Vitest
npm run test:e2e         # Playwright
npm run build            # All browsers
npm run zip              # Create .zip for store upload
```

---

# PRD 4: Flashcard Android App

```yaml
title: "Flashcard Android App"
status: draft
priority: medium
created: 2025-01-26
updated: 2026-02-11
owner: Luis
dependencies: ["Flashcard Tools Backend"]
estimated_effort: 18-22 hours
```

## Executive Summary

A native Android app enabling users to capture content via share intent and generate Anki-compatible flashcards. Cards export as .apkg files that open directly in AnkiDroid.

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
Share Intent (System) → App Router (Expo Router) → Backend API
                                ↓
                          AnkiDroid (via Intent)
```

## Implementation Phases

### Phase 1: Project Setup & Auth (2-3 hours)
Expo project, login screen, auth flow, token in AsyncStorage.

### Phase 2: Content Input & Generation (3-4 hours)
Home screen with text input, domain selector, Zustand card store, `/cards/generate` integration, loading states, usage counter.

### Phase 3: Card List & Editor (3-4 hours)
FlatList card list, card editor, tag editing, deletion, AsyncStorage persistence.

### Phase 4: Share Intent (4-5 hours)
Share intent receiver via `expo-linking`, text/HTML/URL handling, cold start handling (`getInitialURL()`), offline queue with AsyncStorage persistence and 7-day expiry, network connectivity listener.

### Phase 5: Export & Polish (3-4 hours)
Client-side .apkg generation from `POST /export/cards` data, expo-sharing to open with AnkiDroid, settings screen, EAS Build for production.

## Commands

```bash
npx expo start                   # Start Metro
npx expo start --android         # Open emulator
npm run test                     # Jest
eas build --platform android     # Build APK/AAB
```

---

# Cross-Product Considerations

## Shared Backend Endpoints

| Endpoint | Anki | Extension | Android |
|----------|------|-----------|---------|
| `/auth/*` | ✓ | ✓ | ✓ |
| `/cards/generate` | ✓ | ✓ | ✓ |
| `/cards/enhance` | ✓ | | |
| `/assets/tts`, `/assets/image` | ✓ | | |
| `/export/cards` | | ✓ | ✓ |
| `/usage/current`, `/billing/portal` | ✓ | ✓ | ✓ |

## Account & Billing Unity

Single account across all products. Free tier: 50 cards/month unified across ecosystem. `product_source` field enables per-product analytics.

## .apkg Generation Strategy

Backend provides card data as JSON via `POST /export/cards`. Each client generates .apkg locally:

| Client | SQLite Library | Notes |
|--------|---------------|-------|
| Browser Extension | `sql.js` (WASM) + JSZip | WASM works in browsers |
| Android App | `sql.js` or native SQLite | React Native has native options |
| Anki Add-on | Direct note insertion via Anki API | No .apkg needed |

## Development Dependencies

```
Backend API → Anki Add-on → Browser Extension → Android App
```

Build in this order. Each validates patterns for the next.

## Phase Gates

**Gate 1 (After Backend Phase 2)**: Generate cards via curl for 5+ real sessions across 1 week. Prompt quality 90%+.

**Gate 2 (After Anki Add-on Phase 6)**: Enhance 50+ cards from actual decks. Are AI suggestions useful?

**Gate 3 (After Browser Extension Phase 4)**: Use for daily learning for 1 week. Decide on Phase 6 (chat) scope.

## Testing Strategy

| Layer | Backend | Anki | Extension | Android |
|-------|---------|------|-----------|---------|
| Unit | Vitest | Pytest | Vitest | Jest |
| Integration | Vitest + Supabase | Manual in Anki | WXT test utils | Detox (optional) |
| E2E | API tests | Manual | Playwright | Manual |

## Estimated Total Effort

| Product | Hours | Status |
|---------|-------|--------|
| Backend (Phases 1-4) | 20-27 | ✅ Complete |
| Backend (Phase 5a Export) | 2-3 | Postponed |
| Backend (Phase 5b Billing) | 4-5 | Postponed |
| Backend (Phase 7 CSS/Furigana) | 3-5 | Planned |
| Anki Add-on (Phases 1-6) | 15-19 | ✅ Complete |
| Anki Add-on (Phase 7 CSS/Furigana) | 3-5 | Planned |
| Browser Extension (core) | 17-22 | Not started |
| Browser Extension + Chat | +5-7 | Optional |
| Android App | 18-22 | Not started |
| **Total (MVP)** | **~80-100** | |

---

*Last updated: 2026-02-11*
*Changes: Unified PRD from divergent copies. Updated API contracts to match implementation (domain parameter, image_search_query, skipped_enhancements, failed_cards, rejected/unsuitable in generate response, CONFLICT error code). Checked off completed phases. Added domain system documentation. Added Phase 7 (CSS Styling & Furigana). Corrected project structure to match actual codebase. Fixed package output name to flashcard-tools.ankiaddon.*
