# Flashcard Tools — Anki Add-on

AI-powered Anki add-on for generating and enhancing flashcards. Create cards from any content across 10 knowledge domains, then enrich them with context, smart tags, formatting fixes, TTS audio, and images.

Part of the [Memogenesis](../README.md) ecosystem — serverless API + Anki desktop add-on + web app.

## Features

### Card Generation
- **Content-to-cards** — Paste text, get structured flashcards (Basic and Cloze)
- **10 knowledge domains** — Language, general, medical, STEM-math, STEM-CS, finance, law, arts, skills, memorization
- **Language hooks** — Japanese (furigana, pitch accent) and CEFR default; backend supports Chinese, Korean, Russian, Arabic with add-on selector expansion planned
- **TTS & images at generation** — Optionally add pronunciation audio and relevant images during generation

### Card Enhancement
- **Context enrichment** — AI-generated mnemonics, related concepts, and background information
- **Smart tagging** — Domain-specific hierarchical tags (e.g., `med::pharmacology::nsaids`)
- **Formatting fixes** — Flag and fix common issues (flagged in notes, not auto-rewritten)
- **TTS audio** — Generate pronunciation audio via OpenAI TTS
- **Image search** — Find relevant images via Unsplash

### Card Styling
- **CSS stylesheet injection** — Install `fc-*` styles into any note type for structured card rendering
- **Night mode support** — Full dark theme via `.night_mode` selector and CSS custom properties

## Prerequisites

| Tool | Version | Notes |
|------|---------|-------|
| Anki | 2.1.50+ | Required for PyQt6 and updated add-on APIs |
| Python | 3.9+ | Bundled with Anki |
| Backend API | Running | See [flashcard-backend](../flashcard-backend/) |

## Development Setup

```bash
# Enter project (monorepo layout)
cd C:\Users\luisw\projects\flashcard-tools\flashcard-anki

# Create virtual environment for development tooling
python -m venv venv
venv\Scripts\activate           # Windows
# source venv/bin/activate      # Linux/Mac

# Install dev dependencies
pip install pytest pytest-qt requests-mock flake8 mypy

# Junction to Anki addons folder for live development
# Windows (run as admin):
# mklink /J "%APPDATA%\Anki2\addons21\flashcard-anki" "C:\Users\luisw\projects\flashcard-tools\flashcard-anki"
```

## Commands

| Command | Description |
|---------|-------------|
| `pytest tests/ -v` | Run tests |
| `pytest tests/ --cov=src --cov-report=html` | Run tests with coverage |
| `flake8 src/` | Lint check |
| `mypy src/` | Type check |
| `python tools/package.py` | Package as `.ankiaddon` |

## Documentation

| Document | Purpose |
|----------|---------|
| [PRD](../memogenesis-vault/requirements/_index.md) | Product requirements (full ecosystem, in vault) |
| [CLAUDE.md](./CLAUDE.md) | AI assistant context |
| [docs/architecture.md](./docs/architecture.md) | Add-on architecture |
| [docs/session-log.md](./docs/session-log.md) | Development history |

## Backend

This add-on requires the Flashcard Tools Backend API.

| Environment | URL |
|-------------|-----|
| Staging | https://flashcard-backend-staging.luiswgordon.workers.dev |
| Production | Not yet deployed |

Backend source: [`../flashcard-backend/`](../flashcard-backend/)

## License

Private — All rights reserved.
