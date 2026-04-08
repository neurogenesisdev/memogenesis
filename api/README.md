# Flashcard Tools Backend

Serverless API powering the **Memogenesis** ecosystem: AI flashcard generation, enhancement, TTS/images, and usage-based billing.

## Quick Start

```bash
# Install dependencies
npm install

# Create .dev.vars for local development (see Environment Files below)
# Then start local server
npm run dev

# Run tests
npm run test

# Deploy to staging
npm run deploy:staging
```

## Documentation

| Document | Purpose |
|----------|---------|
| [PRD](../memogenesis-vault/requirements/_index.md) | Product requirements (source of truth, in vault) |
| [CLAUDE.md](./CLAUDE.md) | AI assistant context |
| [docs/architecture.md](./docs/architecture.md) | System architecture |
| [docs/session-log.md](./docs/session-log.md) | Development history |

## Tech Stack

| Layer | Technology | Purpose |
|-------|------------|---------|
| Runtime | Cloudflare Workers | Serverless compute |
| Framework | Hono v4.x | HTTP routing |
| Database | Supabase (PostgreSQL) | Data persistence |
| Auth | Supabase Auth | User authentication |
| Payments | Stripe | Subscription + metered overage billing |
| AI | Claude API | Card generation |
| TTS | OpenAI TTS API | Audio generation |
| Images | Unsplash API | Image search |
| Object Storage | Cloudflare R2 | TTS cache |

## Development Environment Setup

### Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Node.js | v24.x | JavaScript runtime |
| npm | v11.x | Package manager |
| Wrangler | v4.x | Cloudflare Workers CLI |
| Supabase CLI | Latest | Database migrations |

### Environment Files

The project uses two separate environment files (both gitignored):

#### `.dev.vars` — Wrangler local development

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=eyJ...your-anon-key
SUPABASE_SERVICE_ROLE_KEY=eyJ...your-service-role-key
ANTHROPIC_API_KEY=sk-ant-api03-...your-anthropic-key
OPENAI_API_KEY=sk-...your-openai-key
UNSPLASH_ACCESS_KEY=...your-unsplash-key
```

Used by `wrangler dev` for local API development.

#### `.env` — Supabase CLI

```env
SUPABASE_ACCESS_TOKEN=sbp_...your-personal-access-token
```

Used by Supabase CLI for migrations. Generate token at https://supabase.com/dashboard/account/tokens

**Loading in PowerShell**:
```powershell
Get-Content .env | ForEach-Object { if ($_ -match '^([^#]\S+?)=(.*)$') { [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process') } }
```

### Supabase CLI Setup

```bash
# Link to project (one-time)
npx supabase link --project-ref YOUR_PROJECT_REF

# Apply migrations
npx supabase db push

# Generate TypeScript types (after schema changes)
npx supabase gen types typescript --project-id YOUR_PROJECT_ID > src/types/database.ts
```

### Cloudflare Secrets

```bash
# Set secrets for staging
wrangler secret put SUPABASE_URL --env staging
wrangler secret put SUPABASE_ANON_KEY --env staging
wrangler secret put SUPABASE_SERVICE_ROLE_KEY --env staging
wrangler secret put ANTHROPIC_API_KEY --env staging
wrangler secret put OPENAI_API_KEY --env staging
wrangler secret put UNSPLASH_ACCESS_KEY --env staging
wrangler secret put STRIPE_SECRET_KEY --env staging
wrangler secret put STRIPE_WEBHOOK_SECRET --env staging

# Set secrets for production
wrangler secret put SUPABASE_URL --env production
wrangler secret put SUPABASE_ANON_KEY --env production
wrangler secret put SUPABASE_SERVICE_ROLE_KEY --env production
wrangler secret put ANTHROPIC_API_KEY --env production
wrangler secret put OPENAI_API_KEY --env production
wrangler secret put UNSPLASH_ACCESS_KEY --env production
wrangler secret put STRIPE_SECRET_KEY --env production
wrangler secret put STRIPE_WEBHOOK_SECRET --env production
```

### Deployed Environments

| Environment | URL |
|-------------|-----|
| Staging | https://flashcard-backend-staging.luiswgordon.workers.dev |
| Production | Pending deployment (`npm run deploy:production`) |

## Project Structure

```
src/
├── index.ts              # Hono app entry point
├── routes/               # API route handlers
│   ├── cards.ts          # Thin router (composes generate + enhance)
│   ├── generate.ts       # POST /cards/generate handler
│   ├── enhance.ts        # POST /cards/enhance handler
│   ├── auth.ts           # Auth endpoints (signup, login, refresh, me)
│   ├── assets.ts         # TTS and image endpoints
│   ├── billing.ts        # Checkout, portal, webhook endpoints
│   ├── usage.ts          # /usage/current endpoint
│   └── health.ts         # Health check endpoints
├── middleware/           # Request middleware
│   ├── auth.ts           # JWT validation
│   ├── contentSize.ts    # Request size limits
│   ├── errorHandler.ts   # Consistent error responses
│   ├── rateLimit.ts      # Per-user rate limiting
│   └── requestId.ts      # UUID per request
├── services/             # External API wrappers
│   ├── claude.ts         # Claude API (60s timeout, retry on 5xx)
│   ├── cardValidator.ts  # Post-generation validation
│   ├── enhancementProcessor.ts  # Enhancement validation and merge
│   ├── tts.ts            # OpenAI TTS with R2 caching
│   ├── unsplash.ts       # Unsplash image search
│   ├── imageQueryExtractor.ts  # Non-Latin text translation
│   ├── billing.ts        # Webhook event handlers, tier mapping
│   ├── stripe.ts         # Stripe client, checkout/portal session creation
│   └── usage.ts          # Subscription-aware usage tracking and billing
├── lib/
│   ├── supabase.ts       # Database client helpers
│   ├── htmlUtils.ts      # HTML stripping, TTS content extraction
│   ├── prompts/
│   │   ├── generation/   # 9 domain prompts + registry (index.ts)
│   │   ├── enhancement/  # 10 domain prompts + fallback + registry (index.ts)
│   │   └── hooks/        # Hook-based prompt architecture (all 10 domains)
│   └── validation/       # Zod schemas by domain (cards, enhance, auth, assets, billing)
└── types/                # TypeScript definitions

test/
├── fixtures/             # Test data
├── unit/                 # Unit tests
└── integration/          # Integration tests

docs/
├── architecture.md       # System documentation
├── session-log.md        # Development history
└── spikes/               # Technical spike docs
```

## Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Start local dev server (`wrangler dev --local`) |
| `npm run test` | Run all tests (`vitest`) |
| `npm run test:unit` | Run unit tests only (Node pool) |
| `npm run test:integration` | Run integration tests only (Workers pool) |
| `npm run test:coverage` | Run all tests with coverage |
| `npm run typecheck` | TypeScript type checking (`tsc --noEmit`) |
| `npm run lint` | ESLint check |
| `npm run lint:fix` | ESLint with auto-fix |
| `npm run deploy:staging` | Deploy to staging |
| `npm run deploy:production` | Deploy to production |
| `npm run db:migrate` | Apply Supabase migrations |
| `npm run db:generate` | Generate types to `src/types/database.ts` |

## API Endpoints

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/health` | GET | No | Basic health check |
| `/health/ready` | GET | No | Readiness check (Supabase connectivity) |
| `/auth/signup` | POST | No | Create account |
| `/auth/login` | POST | No | Login, returns JWT tokens |
| `/auth/refresh` | POST | No | Refresh expired access token |
| `/auth/me` | GET | Yes | Get authenticated user profile |
| `/cards/generate` | POST | Yes | Generate flashcards from content |
| `/cards/enhance` | POST | Yes | Enhance existing cards |
| `/assets/tts` | POST | Yes | Generate TTS audio (R2 cached) |
| `/assets/tts/:cacheKey` | GET | Yes | Stream cached TTS audio |
| `/assets/image` | POST | Yes | Search Unsplash images |
| `/cards` | GET | Yes | Paginated card library with filters |
| `/cards/:id` | PATCH | Yes | Update card fields |
| `/cards/:id` | DELETE | Yes | Soft delete single card |
| `/cards` | DELETE | Yes | Bulk soft delete (up to 100) |
| `/account` | DELETE | Yes | GDPR account deletion (cascade all data) |
| `/account/export` | GET | Yes | GDPR data export (full JSON) |
| `/usage/current` | GET | Yes | Current billing period usage and subscription status |
| `/billing/checkout` | POST | Yes | Create Stripe Checkout session for new subscription |
| `/billing/portal` | GET | Yes | Stripe Customer Portal URL |
| `/billing/webhook` | POST | Stripe signature | Stripe webhook handler |

## License

Private — All rights reserved.
