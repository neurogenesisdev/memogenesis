# Flashcard Tools Ecosystem — Product Requirements Document

This document contains five PRDs for a suite of AI-powered flashcard tools sharing a common backend. Build in sequence: Backend → Anki Add-on → Web App → Browser Extension → Android App (gated on demand).

> **Current Status (2026-02-15)**: Backend complete through Phase 5 (structured output, hook architecture). Anki Add-on complete through Phase 6 (CSS styling, generation-with-assets pipeline). Next priorities: **Manual smoke test** of full generate-with-assets flow, then **Backend Phases 6–7** (Export + Billing) as prerequisites for the **Web App** (PRD 3).

---

# PRD 1: Flashcard Tools Backend

```yaml
title: "Flashcard Tools Backend"
status: active
priority: critical
created: 2025-01-26
updated: 2026-02-15
owner: Luis
dependencies: []
```

## Executive Summary

A serverless backend providing AI flashcard generation, content enhancement, asset creation (TTS/images), and usage-based billing. Powers three client applications: an Anki add-on, browser extension, and Android app. Features a domain-aware prompt system with 10 specialized domains and a hook-based composable architecture for the LANG domain enabling per-language sub-hooks.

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

Every generation and enhancement request specifies a `domain` that routes to specialized prompts with domain-specific metadata, tagging conventions, card subtypes, and quality criteria.

| Domain | Slug | Purpose | Key Features |
|--------|------|---------|--------------|
| Language | `lang` | Language learning (Japanese primary, CEFR default) | Bidirectional vocab, pitch accent, furigana, register marking, JLPT levels, grammar cloze, polysemy handling |
| General | `general` | General knowledge, trivia, interdisciplinary | Etymology, misconceptions, source notes, related concepts, hierarchical tags |
| Medical | `med` | Medical education | Drug/mechanism/vignette cards, clinical pearls, red flags, source citations |
| Mathematics | `stem-m` | STEM mathematics | LaTeX formulas, variable definitions, domain restrictions, prerequisite chains |
| Computer Science | `stem-cs` | Programming and CS concepts | Output prediction, syntax recall, gotcha cards, complexity analysis, code snippets |
| Finance | `fin` | Finance & business | Formula/ratio cards, GAAP/IFRS distinctions, ethics scenarios, certification tagging |
| Legal | `law` | Legal education | Rule decomposition, case holdings, statute cards, jurisdiction tagging |
| Arts | `arts` | Arts & humanities | Identification cards, movement classification, cultural context, medium tracking |
| Skills | `skill` | Hobbies & practical skills | Situation-response cards, technique cards, safety notes, practice tips |
| Memory | `mem` | Memory techniques | Technique definitions, step sequences, encoding cards, personal imagery flagging |

Each domain has a generation prompt and an enhancement prompt, plus a generic fallback enhancement prompt. All generation prompts share common quality gates: confidence scoring (atomicity, self-containment), unsuitable content filtering, and source quote attribution. All enhancement prompts share smart triage logic (skip enhancements when cards are already well-formed, with specific reasons).

### Prompt Architecture

**Non-LANG domains (9 domains):** Single-file prompts producing structured HTML with `fc-*` CSS classes. Dispatched via `getGenerationConfig()` / `getEnhancementConfig()` registry functions.

**LANG domain:** Hook-based composable architecture. Master base (universal SRS rules) + domain hook (language-universal) + language sub-hook (script-specific). Currently two sub-hooks:
- **Japanese (`ja`):** Furigana/ruby annotations, JLPT levels, 6 few-shot examples
- **Default CEFR (`default`):** Romanization, IPA, CEFR A1–C2, 3 examples (Hindi, German, Spanish)

### Structured HTML Output

All prompts output structured HTML with semantic `fc-*` CSS classes:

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

Domain-specific section types:

| Domain | Sections |
|--------|----------|
| LANG | fc-word, fc-reading (furigana), fc-meaning, fc-example, fc-notes, fc-meta |
| MED, LAW | fc-meaning, fc-notes, fc-source, fc-meta |
| STEM-M, FIN | fc-meaning, fc-formula, fc-notes, fc-meta |
| STEM-CS | fc-meaning, fc-code, fc-notes, fc-meta |
| GENERAL, ARTS, SKILL, MEM | fc-meaning, fc-notes, fc-meta |

All CSS classes use the `fc-` prefix to avoid conflicts with Anki's own styles.

### Furigana (LANG Domain)

The LLM outputs `<ruby>` HTML for kanji with readings. Only kanji get furigana (not hiragana or katakana). Compound words are annotated per kanji: `<ruby>食<rt>た</rt></ruby>べる`. The `lang_metadata.reading` field continues to exist for accessibility/search, but furigana is also inline in the HTML.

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
  product_source: 'anki_addon' | 'web_app' | 'browser_extension' | 'android_app' | 'api';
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
| `/health/ready` | GET | Health check with Supabase connectivity | None |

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
  product_source: 'anki_addon' | 'web_app' | 'browser_extension' | 'android_app' | 'api';
  hook_key?: 'ja' | 'default';   // LANG domain only — selects language sub-hook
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
    front: string;              // Structured HTML with fc-* classes
    back: string;               // Structured HTML with fc-* classes
    card_type: 'basic' | 'cloze';
    tags: string[];
    notes: string;
    source_quote: string;
    confidence_scores: { atomicity: number; self_contained: number };
    // Domain-specific metadata (varies by domain):
    lang_metadata?: { reading, example_sentence, example_translation, register, jlpt_level, word_type, audio_recommended, image_recommended, target_language, proficiency_level };
    general_metadata?: { category, difficulty_level, related_concepts, image_recommended };
    med_metadata?: { sub_domain, card_subtype, source_citation, clinical_pearl, red_flag, ... };
    // ... similar for other domains
  }>;
  rejected?: Array<{ card: object; errors: string[] }>;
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
  product_source: 'anki_addon' | 'web_app' | 'browser_extension' | 'android_app' | 'api';
  domain: 'lang' | 'general' | 'med' | ... ;   // Default: 'general'
  enhancements: {
    add_tts: boolean;
    tts_voice: string;          // OpenAI voice ID, default 'alloy'
    tts_language: string;       // BCP-47, default 'en'
    add_images: boolean;
    add_context: boolean;
    add_tags: boolean;
    fix_formatting: boolean;    // Includes upgrading plain-text to fc-* HTML
  }
}

// Response (200)
{
  request_id: string;
  enhanced_cards: Array<{
    id: string;                  // Matches request
    front: string;               // Possibly reformatted with fc-* HTML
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

**POST /export/cards** *(Phase 6 — not yet implemented)*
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
| Asset rate limit | 30/minute | `/assets/*` endpoints |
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
│   ├── research/
│   └── spikes/
├── scripts/
│   └── smoke-test.ts
├── src/
│   ├── index.ts
│   ├── routes/
│   │   ├── cards.ts
│   │   ├── generate.ts
│   │   ├── enhance.ts
│   │   ├── auth.ts
│   │   ├── assets.ts
│   │   └── health.ts
│   ├── middleware/
│   │   ├── auth.ts
│   │   ├── rateLimit.ts
│   │   ├── contentSize.ts
│   │   ├── requestId.ts
│   │   └── errorHandler.ts
│   ├── services/
│   │   ├── claude.ts
│   │   ├── tts.ts
│   │   ├── unsplash.ts
│   │   ├── imageQueryExtractor.ts
│   │   ├── enhancementProcessor.ts
│   │   ├── cardValidator.ts
│   │   └── usage.ts
│   ├── lib/
│   │   ├── supabase.ts
│   │   ├── htmlUtils.ts
│   │   ├── validation/
│   │   │   ├── cards.ts
│   │   │   ├── enhance.ts
│   │   │   ├── auth.ts
│   │   │   └── assets.ts
│   │   └── prompts/
│   │       ├── generation/
│   │       │   ├── index.ts
│   │       │   ├── general-v1.2.0.ts
│   │       │   └── ... (9 domain prompts)
│   │       ├── enhancement/
│   │       │   ├── index.ts
│   │       │   ├── enhance-v1.2.0.ts
│   │       │   └── ... (10 domain prompts + fallback)
│   │       └── hooks/
│   │           ├── types.ts
│   │           ├── detection.ts
│   │           ├── master-base.ts
│   │           ├── hook-registry.ts
│   │           └── lang/
│   │               ├── lang-domain-hook.ts
│   │               ├── ja.ts
│   │               └── default.ts
│   └── types/
│       ├── index.ts
│       └── database.ts
├── test/
│   ├── fixtures/
│   ├── unit/
│   └── integration/
├── supabase/
│   └── migrations/
├── wrangler.jsonc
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
- Use registry functions (`getGenerationConfig`, `getEnhancementConfig`) for prompt dispatch
- Strip HTML tags before text-based validation checks
- Update `docs/session-log.md` at the end of each session

### ⚠️ Ask First
- Adding new environment variables or changing database schema
- Modifying rate limits or pricing
- Adding new external API integrations
- Adding new language sub-hooks to the hook system

### 🚫 Never
- Commit API keys or secrets
- Store raw user content longer than 30 days
- Make Claude API calls without timeout handling
- Return internal error details to clients
- Edit prompt files in-place — increment version for changes

## Implementation Phases

### Phase 1: Project Setup, Auth & Observability — ✅ COMPLETE

Hono project, Supabase integration, auth endpoints, middleware stack (auth, requestId, contentSize, errorHandler), health routes, vitest, Cloudflare Workers deployment, smoke tests.

### Phase 2: Card Generation — ✅ COMPLETE

Claude API service with retry/timeout, domain-specific generation prompts with metadata schemas, `/cards/generate` endpoint with Zod validation, UsageRecord tracking with `product_source`, free tier logic (50 cards/month), rate limiting, per-domain post-processing validation with confidence scoring.

### Phase 3: Card Enhancement — ✅ COMPLETE

`/cards/enhance` endpoint with domain-aware prompt routing, smart triage (skip unnecessary enhancements with reasons), `skipped_enhancements` and `failed_cards` in response, batch processing with partial failure handling.

### Phase 4: Asset Generation — ✅ COMPLETE

OpenAI TTS with R2 caching, `/assets/tts` and `/assets/tts/:cacheKey` endpoints, Unsplash image search with attribution, TTS/images integrated into enhance flow with parallel processing, LLM-generated `image_search_query` in all enhancement prompts, non-Latin query translation via Claude Haiku.

### Phase 5: Structured Output & Hook Architecture — ✅ COMPLETE

All prompts produce structured HTML with `fc-*` CSS classes. Validators strip HTML before text-based checks. LANG domain decomposed into composable master base + domain hook + language sub-hooks (Japanese, CEFR default) with `hook_key` request parameter. CJK-aware answer length validation. Prompt dispatch via registry pattern.

### Phase 6: Card Export — PREREQUISITE FOR WEB APP

Returns structured JSON for client-side .apkg generation. Anki add-on uses direct note insertion so doesn't need this. Server-side generation not viable in Cloudflare Workers (spike documented in `docs/spikes/`).

### Phase 7: Billing Integration — PREREQUISITE FOR WEB APP

> Free tier (50 cards/month) already enforced. Full billing needed before web app launch.

Stripe metered billing, `/usage/current`, `/billing/portal`, webhook handling.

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
npm run db:migrate                 # Apply Supabase migrations
npm run db:generate                # Generate types → src/types/database.ts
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
updated: 2026-02-15
owner: Luis
dependencies: ["Flashcard Tools Backend"]
```

## Executive Summary

A Python-based Anki add-on enabling users to generate AI-powered flashcards from pasted content and enhance existing cards with contextual notes, smart tagging, TTS audio, and images — directly within Anki's native interface. Supports all 10 backend domains, language sub-hook selection for LANG, optional TTS/image generation during card creation, and CSS stylesheet injection for styled card output.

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
- **Storage**: Anki's built-in config system
- **Testing**: pytest + pytest-qt + requests-mock

### API Integration

The add-on consumes these backend endpoints:
- `POST /auth/login` — Authentication
- `POST /auth/refresh` — Token renewal
- `GET /auth/me` — Verify auth status
- `POST /cards/generate` — Generate cards (with `domain` and `hook_key`)
- `POST /cards/enhance` — Enhance existing cards (with `domain`)
- `POST /assets/tts` — Individual TTS generation (via generate-with-assets flow)
- `GET /assets/tts/:cacheKey` — Download TTS audio (authenticated)
- `POST /assets/image` — Image search (via generate-with-assets flow)

All API calls include `product_source: 'anki_addon'`.

### Timeouts

| Endpoint | Timeout | Rationale |
|----------|---------|-----------|
| Auth endpoints | 10s | Simple operations |
| `/cards/generate` | 60s | Multi-hop: client → backend → Claude → backend → client |
| `/cards/enhance` | 120s | Sequential card processing: 10 cards × ~5s each |
| `/assets/tts` | 15s | Single audio file |
| `/assets/image` | 10s | Single image search |

## Project Structure

```
flashcard-anki/
├── __init__.py
├── manifest.json
├── config.json
├── config.md
├── src/
│   ├── api/
│   │   ├── client.py
│   │   ├── auth.py
│   │   ├── cards.py
│   │   ├── endpoints.py
│   │   ├── enhance.py
│   │   ├── generate_with_assets.py
│   │   └── worker.py
│   ├── ui/
│   │   ├── constants.py
│   │   └── dialogs/
│   │       ├── helpers.py
│   │       ├── login.py
│   │       ├── generate.py
│   │       ├── review.py
│   │       ├── enhance.py
│   │       ├── settings.py
│   │       └── styles.py
│   ├── generate/
│   │   └── processor.py
│   ├── enhance/
│   │   ├── processor.py
│   │   └── media.py
│   ├── styles/
│   │   └── stylesheet.py
│   ├── hooks.py
│   └── utils/
│       ├── config.py
│       └── logging.py
├── tests/
├── tools/
│   └── package.py
├── docs/
│   ├── architecture.md
│   └── session-log.md
├── pyproject.toml
└── README.md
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
- Use shared constants from `ui/constants.py` for domain/style/difficulty options
- Use `detach_worker()` helper when closing dialogs with running workers

### ⚠️ Ask First
- Modifying note types (templates) — including CSS injection
- Batch operations on > 50 cards (hard limit enforced)

### 🚫 Never
- Store passwords (only tokens)
- Modify cards without user confirmation
- Block the main thread during API calls (except media downloads for small files)
- Add `StreamHandler` to logging (Anki captures stderr as errors)

## Implementation Phases

### Phase 1: Project Setup & Auth — ✅ COMPLETE

Add-on skeleton, config management, login dialog, token storage and refresh, menu integration with `profile_did_open` guard, `.ankiaddon` packaging.

### Phase 2: Card Generation UI — ✅ COMPLETE

Generation dialog with text input, 10-domain selector, card style/difficulty/max cards options. Calls `/cards/generate` with ApiWorker. Review dialog with editable card list, usage counter, and per-card delete.

### Phase 3: Card Creation in Anki — ✅ COMPLETE

Deck selector, note type mapping (Basic → front/back, Cloze → text/extra), tag application, batch creation with progress, undo support, results summary.

### Phase 4: Browser Integration & Enhancement — ✅ COMPLETE

Browser context menu "Enhance with AI" and Ctrl+Shift+E shortcut. Enhancement dialog with domain selector and 5 enhancement checkboxes. Calls `/cards/enhance`, applies results with change-detection, handles partial failures and skipped enhancements.

### Phase 5: TTS & Image Handling — ✅ COMPLETE

Media download (TTS authenticated, images direct), `col.media.write_data()` with deterministic filenames, two-layer dedup (field HTML + `col.media.have()`), `[sound:]` and `<img>` injection. All download failures non-fatal.

### Phase 6: CSS Styling & Generation Assets Pipeline — ✅ COMPLETE

**CSS injection:** `FC_STYLESHEET` with all `fc-*` classes, CSS custom properties, night mode. Idempotent inject/remove per note type with marker-based detection. Styles dialog with note type checkboxes and CSS preview. Auto-prompt after generate/enhance.

**Generation with assets:** `generate_with_assets()` orchestration pipeline: generate → enhance (asset-only) → download TTS/images. TTS/images checkboxes in generate dialog. Review dialog shows play buttons (QMediaPlayer) and image thumbnails. TTS side filtering by card type (recognition cards drop back TTS, production cards drop front TTS). Asset enrichment failure is non-fatal.

**Language hooks:** `hook_key` parameter in generation requests, language combo in generate dialog (visible only for LANG domain), language combo in settings.

**Settings:** Settings dialog with generation defaults, enhancement defaults, API URL and auth status. Validated config setters with shared constant validation.

**Packaging:** `tools/package.py` → `dist/flashcard-tools.ankiaddon`.

**Deferred:** Usage display widget, "Enhance on Review" feature.

### Phase 7: Note Type Templates — PLANNED (Optional)

Optionally offer to create a "Flashcard Tools" note type with pre-configured front/back templates referencing the CSS classes. This is an "ask first" operation.

### Acceptance Criteria (CSS & Styling)

- [x] Generated LANG cards display furigana above kanji in Anki reviewer
- [x] Enhanced cards have structured sections with semantic CSS classes
- [x] Default CSS stylesheet injected into Anki collection (via styles dialog)
- [x] Cards are visually structured with clear section headings
- [x] Example sentences visually distinct from definitions
- [x] Tags displayed as styled badges
- [ ] Cards render correctly on desktop Anki, AnkiDroid, and AnkiMobile (needs manual verification)
- [x] Existing (pre-styled) cards continue to display correctly
- [x] Users can customize styles via Anki's template editor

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
# Windows: mklink /J "%APPDATA%\Anki2\addons21\flashcard-anki" flashcard-anki
# macOS:   ln -s $(pwd)/flashcard-anki ~/Library/Application\ Support/Anki2/addons21/flashcard-tools
```

---

# PRD 3: Flashcard Tools Web App

```yaml
title: "Flashcard Tools Web App"
status: draft
priority: high
created: 2026-02-15
updated: 2026-02-15
owner: Luis
dependencies: ["Flashcard Tools Backend (Phases 6-7)"]
estimated_effort: 25-32 hours
```

## Executive Summary

A Next.js web application serving as the central hub for the Flashcard Tools ecosystem. Handles user signup, subscription billing, card generation and management, and .apkg export. Also serves as the landing off-ramp for the browser capture extension and (eventually) mobile share intents. Marketing pages are SSR for SEO; the authenticated app is client-rendered.

## Problem Statement

Billing requires a URL. Users need somewhere to sign up, subscribe, and manage their account. Rather than building a disconnected billing page, the web app becomes the full card generation and management experience outside of Anki — generate cards from pasted content, review/edit, organize into decks, and export as .apkg for Anki import.

**Who needs this?** All Flashcard Tools users for billing and account management. Plus learners who want to generate cards from content without having Anki open.

## Goals & Success Metrics

| Metric | Target | Measurement |
|--------|--------|-------------|
| Landing → signup conversion | 5%+ | Analytics |
| Time to first card | < 60 seconds from signup | User testing |
| Subscription conversion | 10% of active free users | Stripe analytics |
| Lighthouse performance | 90+ | Lighthouse CI |

## Technical Specifications

### Tech Stack
- **Framework**: Next.js 16 (App Router)
- **UI**: React 18 + Tailwind CSS + shadcn/ui
- **Auth**: Supabase Auth (shared with backend)
- **Payments**: Stripe Checkout + Customer Portal
- **State**: Zustand (client-side card management)
- **Export**: `sql.js` (WASM) + JSZip for client-side .apkg generation
- **Hosting**: TBD (Vercel or Cloudflare Pages)
- **Testing**: Vitest + Playwright

### Architecture

```
┌─────────────────────────────────────────────────┐
│                   Next.js App                    │
│                                                  │
│  Marketing Pages (SSR)    App Pages (CSR)        │
│  ├── /                    ├── /app/generate      │
│  ├── /pricing             ├── /app/cards         │
│  └── /login, /signup      ├── /app/export        │
│                           ├── /app/settings      │
│                           └── /app/billing       │
└─────────────┬───────────────────────┬────────────┘
              │                       │
              ▼                       ▼
      Supabase Auth          Flashcard Backend API
      (shared accounts)      (existing endpoints)
              │
              ▼
         Stripe Billing
```

### Page Structure

**Public pages** (SSR, SEO-optimized):
- `/` — Landing page with product demo, value proposition
- `/pricing` — Free tier vs paid plans, Stripe Checkout links
- `/login`, `/signup` — Auth flows via Supabase Auth

**App pages** (CSR, authenticated):
- `/app/generate` — Card generation: paste content or receive from extension, select domain, configure options, review/edit cards
- `/app/cards` — Card management: pending cards, deck organization, bulk operations
- `/app/export` — Export to .apkg: deck selection, media inclusion, client-side generation + download
- `/app/settings` — Default domain, default options, notification preferences
- `/app/billing` — Current usage, plan details, Stripe Customer Portal link, upgrade/downgrade

**Extension handoff endpoint:**
- `/app/generate?content=...&source_url=...&source_title=...` — Pre-fills generation form from extension capture

### Data Models

```typescript
// Client-side state (Zustand, persisted to localStorage)

interface AppState {
  pendingCards: Card[];
  decks: Deck[];
  generationDefaults: {
    domain: CardDomain;
    card_style: 'basic' | 'cloze' | 'mixed';
    difficulty: 'beginner' | 'intermediate' | 'advanced';
    max_cards: number;
  };
}

interface Card {
  id: string;
  front: string;
  back: string;
  cardType: 'basic' | 'cloze';
  tags: string[];
  notes: string;
  sourceUrl?: string;
  sourceTitle?: string;
  deckId: string;
  createdAt: number;
}

interface Deck {
  id: string;
  name: string;
  cardCount: number;
  createdAt: number;
}
```

### Billing Integration

Stripe handles all payment flows. The web app is the only place users interact with billing.

**Plans:**
- **Free**: 50 cards/month, all features, no payment required
- **Pro**: Unlimited cards, priority processing, TBD price. Stripe metered billing via usage records.

**Implementation:**
- Stripe Checkout for initial subscription (hosted by Stripe, redirect back)
- Stripe Customer Portal for plan changes, payment updates, cancellation
- Backend `GET /billing/portal` returns portal URL
- Backend `GET /usage/current` provides real-time usage display
- Stripe webhooks handled by backend — web app just reads state

## Project Structure

```
flashcard-web/
├── app/
│   ├── layout.tsx
│   ├── page.tsx
│   ├── pricing/page.tsx
│   ├── login/page.tsx
│   ├── signup/page.tsx
│   └── app/
│       ├── layout.tsx
│       ├── generate/page.tsx
│       ├── cards/page.tsx
│       ├── export/page.tsx
│       ├── settings/page.tsx
│       └── billing/page.tsx
├── components/
│   ├── ui/
│   ├── cards/
│   ├── export/
│   └── marketing/
├── lib/
│   ├── api/
│   ├── auth/
│   ├── export/
│   └── stores/
├── public/
├── next.config.ts
├── tailwind.config.ts
├── package.json
└── tests/
```

## Boundaries

### ✅ Always
- Use Supabase Auth (shared accounts across ecosystem)
- Include `product_source: 'web_app'` in all API requests
- Handle extension handoff via URL params (no postMessage)
- Client-side .apkg generation (no server-side SQLite)
- Responsive down to 320px

### ⚠️ Ask First
- Adding server-side data storage beyond Supabase Auth
- Changing Stripe plan structure or pricing

### 🚫 Never
- Store card content server-side (cards live in client state until exported)
- Handle Stripe webhooks in the web app (backend responsibility)
- Require the extension for any core functionality

## Implementation Phases

### Phase 1: Project Setup, Auth & Landing (4-5 hours)

Next.js 16 project with Tailwind + shadcn/ui. Supabase Auth integration (shared with backend). Landing page, pricing page, login/signup flows. Vercel (or Cloudflare Pages) deployment.

### Phase 2: Card Generation & Review (5-7 hours)

Generation page: text input, domain selector, hook_key for LANG, card style/difficulty/max cards. Calls `POST /cards/generate` with loading states. Review/edit UI: editable card list, delete individual cards, deck assignment. Zustand store with localStorage persistence. Extension handoff: parse URL params into pre-filled form.

### Phase 3: Card Management & Export (5-7 hours)

Card list with deck organization, bulk selection, tag management. Client-side .apkg generation using `sql.js` WASM + JSZip (adapt spike code from `flashcard-backend/docs/spikes/apkg-code/`). Calls `POST /export/cards` for structured data, generates .apkg in-browser, triggers download.

**Backend dependency:** Phase 6 (Export endpoint) must be implemented.

### Phase 4: Billing & Account (4-5 hours)

Billing page with current plan, usage display, renewal date. Stripe Checkout for upgrades, Customer Portal link for management. Account settings. Usage exceeded state with upgrade CTA.

**Backend dependency:** Phase 7 (Billing) must be implemented for actual payments. Usage display works with existing free tier tracking.

### Phase 5: Polish & PWA (3-4 hours)

PWA manifest and service worker (offline card viewing). Responsive design pass. Dark mode. SEO optimization. Error boundaries. Lighthouse audit. Analytics integration (privacy-respecting). Onboarding flow.

## Commands

```bash
npm run dev                      # Next.js dev server
npm run build                    # Production build
npm run start                    # Production server
npm run test                     # Vitest
npm run test:e2e                 # Playwright
npm run lint                     # ESLint
npm run typecheck                # tsc --noEmit
```

---

# PRD 4: Browser Capture Extension

```yaml
title: "Browser Capture Extension"
status: draft
priority: high
created: 2026-02-15
updated: 2026-02-15
owner: Luis
dependencies: ["Flashcard Tools Web App"]
estimated_effort: 8-12 hours
```

## Executive Summary

A lightweight cross-browser extension that captures selected text from any webpage and hands it off to the Flashcard Tools web app. The extension is purely a capture mechanism — all card generation, management, and export happens in the web app.

## Problem Statement

When reading articles or study materials online, users want to capture text for flashcard generation without manually copy-pasting into the web app. The extension provides a one-click capture flow: select text → click → land in the web app with content pre-filled.

## Technical Specifications

### Tech Stack
- **Framework**: WXT (WebExtension framework)
- **UI**: Minimal — small popup + content script floating button
- **Build**: Vite (via WXT)
- **Testing**: Vitest

### Architecture

```
Content Script          Background (SW)          Popup
(floating button        (minimal state)          (status + quick
 on text selection)                               capture button)
       │                      │                      │
       └──────────────────────┼──────────────────────┘
                              │
                    Opens web app URL with params:
                    /app/generate?content=...&source_url=...&source_title=...
```

The extension does **not** call the backend API directly. It captures content and opens the web app.

### Data Flow

1. User selects text on any webpage
2. Floating "Create Cards" button appears near selection
3. User clicks button (or Ctrl+Shift+F)
4. Extension extracts: selected text, page URL, page title
5. Extension opens web app in new tab with URL params
6. Web app pre-fills the generation form

### Data Models

```typescript
// browser.storage.local — minimal state
interface ExtensionState {
  webAppUrl: string;             // Default: "https://flashcard-tools.com"
  captureCount: number;          // Simple analytics counter
  settings: {
    showFloatingButton: boolean;
    keyboardShortcut: boolean;
  };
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
│   │   └── FloatingButton.tsx
│   └── utils/
│       ├── capture.ts
│       └── handoff.ts
├── wxt.config.ts
├── package.json
└── tests/
```

## Boundaries

### ✅ Always
- Open web app for all card operations (no in-extension generation)
- URL-encode all content params (handle Unicode, HTML entities)
- Truncate selection to 50KB before handoff
- Respect `contenteditable` and input fields (don't show button)

### 🚫 Never
- Call the backend API directly
- Store card data in the extension
- Handle authentication flows (web app does this)
- Show card generation UI in the popup

## Implementation Phases

### Phase 1: Project Setup & Content Capture (3-4 hours)

WXT project with minimal popup. Content script detecting text selection. Floating button near selection. Text extraction with truncation. URL construction for web app handoff. Keyboard shortcut (Ctrl+Shift+F). Edge case handling (no selection, input fields, long text).

### Phase 2: Polish & Cross-Browser (3-4 hours)

Popup with status display and quick-capture from clipboard. Settings (toggle floating button, configure web app URL). Cross-browser testing (Chrome, Firefox, Edge). Store submission packaging.

### Phase 3: Enhanced Capture (Optional, 2-4 hours)

Full-page capture mode (article extraction). URL-based capture (send just the URL, let backend extract). Right-click context menu integration.

## Commands

```bash
npm run dev              # Chrome dev mode
npm run dev:firefox      # Firefox dev mode
npm run test             # Vitest
npm run build            # All browsers
npm run zip              # Create .zip for store upload
```

---

# PRD 5: Flashcard Android App

```yaml
title: "Flashcard Android App"
status: draft
priority: medium
created: 2025-01-26
updated: 2026-02-15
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

## Hub-and-Spoke Architecture

The web app is the central hub. All other clients are spokes that either operate independently (Anki add-on) or hand off to the hub (browser extension, mobile apps for billing).

```
                    ┌──────────────────┐
                    │   Web App (Hub)  │
                    │  Billing, Cards, │
                    │  Export, Account │
                    └────────┬─────────┘
                             │
        ┌────────────────────┼────────────────────┐
        │                    │                    │
        ▼                    ▼                    ▼
┌──────────────┐   ┌─────────────────┐   ┌──────────────┐
│ Browser Ext  │   │  Anki Add-on   │   │ Android App  │
│ (capture →   │   │ (standalone,   │   │ (share sheet │
│  web app)    │   │  direct API)   │   │  + generate) │
└──────────────┘   └─────────────────┘   └──────────────┘
```

**Anki add-on** is the exception: it calls the backend directly and doesn't need the web app for card operations. Users still visit the web app for billing and account management.

## Shared Backend Endpoints

| Endpoint | Anki | Web App | Extension | Android |
|----------|------|---------|-----------|---------|
| `/auth/*` | ✓ | ✓ | | ✓ |
| `/cards/generate` | ✓ | ✓ | | ✓ |
| `/cards/enhance` | ✓ | | | |
| `/assets/tts`, `/assets/image` | ✓ | | | |
| `/export/cards` | | ✓ | | ✓ |
| `/usage/current`, `/billing/portal` | | ✓ | | |

## Account & Billing Unity

Single account across all products. Free tier: 50 cards/month unified across ecosystem. `product_source` field enables per-product analytics. All billing flows go through the web app.

## .apkg Generation Strategy

Backend provides card data as JSON via `POST /export/cards`. Each client generates .apkg locally:

| Client | SQLite Library | Notes |
|--------|---------------|-------|
| Web App | `sql.js` (WASM) + JSZip | Spike code preserved in backend repo |
| Android App | `sql.js` or native SQLite | React Native has native options |
| Anki Add-on | Direct note insertion via Anki API | No .apkg needed |

## Development Order

```
Backend (Phases 1-5) ✅
    → Anki Add-on (Phases 1-6) ✅
        → Backend Phase 6 (Export) + Phase 7 (Billing)
            → Web App
                → Browser Extension
                    → Android App (if demand exists)
```

Backend Phases 6 (Export) and 7 (Billing) are prerequisites for the web app and must be implemented before web app development begins.

## Phase Gates

**Gate 1 (After Backend Phase 2)** ✅ Passed.

**Gate 2 (After Anki Add-on Phase 6)**: Enhance 50+ cards from actual decks. Are AI suggestions useful?

**Gate 3 (After Web App Phase 3)**: Full generate → export flow working. Is the web experience sufficient without the browser extension?

**Gate 4 (After Extension Phase 2 + 1 month usage)**: Are users trying to capture from mobile? Is the web app's PWA mode sufficient or do they need native share sheet?

## Testing Strategy

| Layer | Backend | Anki | Web App | Extension | Android |
|-------|---------|------|---------|-----------|---------|
| Unit | Vitest | Pytest | Vitest | Vitest | Jest |
| Integration | Vitest + Supabase | Manual in Anki | Vitest + MSW | WXT utils | |
| E2E | Smoke tests | Manual | Playwright | Manual | Manual |

## Estimated Total Effort

| Product | Status |
|---------|--------|
| Backend (Phases 1–5) | ✅ Complete |
| Backend (Phase 6 Export) | Prerequisite for web app (2-3 hrs) |
| Backend (Phase 7 Billing) | Prerequisite for web app (4-5 hrs) |
| Anki Add-on (Phases 1–6) | ✅ Complete |
| Anki Add-on (Phase 7 Note Types) | Optional |
| Web App | Not started (25-32 hrs) |
| Browser Extension | Not started (8-12 hrs) |
| Android App | Not started (18-22 hrs) |

## Future Considerations

### iOS App

An iOS companion app using the same Expo/React Native codebase as the Android app. Would provide share sheet capture from Safari and other iOS apps, generating cards and exporting to AnkiMobile. Gated on Gate 4 demand data and Android app validation. Estimated 10-15 hours of incremental effort over the Android app (shared codebase, platform-specific adjustments for share sheet and AnkiMobile integration, App Store submission).

---

*Last updated: 2026-02-15*
