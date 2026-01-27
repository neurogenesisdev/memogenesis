# Flashcard Tools Backend

Serverless API powering AI flashcard generation, enhancement, TTS/images, and usage-based billing.

## Quick Start

```bash
# Install dependencies
npm install

# Set up Cloudflare secrets (see wrangler.toml for full list)
wrangler secret put SUPABASE_URL
wrangler secret put SUPABASE_ANON_KEY
wrangler secret put SUPABASE_SERVICE_ROLE_KEY

# Start local development
npm run dev

# Run tests
npm run test

# Deploy to staging
npm run deploy:staging
```

## Documentation

- [PRD.md](./PRD.md) — Product requirements (source of truth)
- [CLAUDE.md](./CLAUDE.md) — AI assistant context
- [docs/architecture.md](./docs/architecture.md) — System architecture
- [docs/session-log.md](./docs/session-log.md) — Development history

## Tech Stack

- **Runtime**: Cloudflare Workers
- **Framework**: Hono v4.x
- **Database**: Supabase (PostgreSQL)
- **Auth**: Supabase Auth
- **Payments**: Stripe
- **AI**: Claude API
- **TTS**: OpenAI TTS API
- **Images**: Unsplash API
- **Object Storage**: Cloudflare R2

## Project Structure

```
src/
├── index.ts              # Hono app entry
├── routes/               # API route handlers
├── middleware/           # Request middleware
├── services/             # External API wrappers
├── lib/                  # Utilities and helpers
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
| `npm run dev` | Start local dev server |
| `npm run test` | Run tests |
| `npm run typecheck` | TypeScript type checking |
| `npm run lint` | ESLint check |
| `npm run deploy:staging` | Deploy to staging |
| `npm run deploy:production` | Deploy to production |

## License

Private — All rights reserved.
