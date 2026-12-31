# Memogenesis

AI-generated flashcards from any text: paste or capture content, get structured cards, improve them, and export them to Anki.

Memogenesis was my attempt at a software-as-a-service product, built solo between January and April 2026. It was never launched commercially: the product works end to end on a provisional deployment, but I stopped before buying a domain or opening sign-up, because I was not convinced by the output quality and had no clear business model. Development is paused. The code is public as a record of the work.

![Start page of the Memogenesis web app](docs/web-home.png)

## What was built

| Folder | Part | Stack |
|---|---|---|
| [`api/`](api/) | Serverless API: card generation and enhancement with the Claude API, text-to-speech and images, import and export, usage metering and Stripe billing | TypeScript, Hono, Cloudflare Workers, Supabase (PostgreSQL), Stripe, Zod |
| [`web/`](web/) | Web app: sign-up, subscription billing, card generation and review, a paginated library with filters, export to Anki (.apkg), CSV, Markdown and JSON | React 19, TypeScript, Vite, Tailwind CSS 4, Cloudflare Workers |
| [`anki/`](anki/) | Anki desktop add-on: generate and enhance cards inside Anki across ten knowledge domains, with tags, audio and images | Python, PyQt6 |
| [`extension/`](extension/) | Browser extension that captures web content and hands it to the web app; makes no API calls itself | TypeScript, WXT, React 19 |

```
Anki add-on ─┐
Web app ─────┼─► API on Cloudflare Workers ─► Supabase · Claude API · Stripe
Extension ───┘        (the extension hands off to the web app)
```

Each part has its own README and a `docs/architecture.md`. All four have automated tests; the API has the largest suite.

## Working with it

Each folder is an independent project with its own dependencies.

```sh
cd api && npm install && npm run dev        # local Worker; needs a .dev.vars file, see api/README.md
cd web && npm install && npm run dev        # Vite dev server
cd extension && npm install && npm run dev
```

The API and the web app deploy separately with Wrangler, each from its own folder (`npm run deploy:staging` in `api/` or `web/`). The add-on is installed by linking `anki/` into Anki's add-on folder; see `anki/README.md`.

## History

The four parts were developed in separate repositories and merged here in December 2026 with their commit history. Planning notes, session logs and agent tooling are kept in a private workspace repository.

## Reuse

The code is public to be read. No licence is granted; ask if you want to reuse something.

Luis Gordon · [neurogenesis.dev](https://neurogenesis.dev)
