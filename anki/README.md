# Flashcard Tools — Anki Enhancement Add-on

AI-powered Anki add-on for enhancing existing flashcards with contextual notes, smart tagging, formatting fixes, TTS audio, and images.

Part of the [Flashcard Tools ecosystem](../flashcard-backend/).

## Features (Planned)

- **Context Enhancement** — AI-generated mnemonics, related concepts, and background information
- **Smart Tagging** — Domain-specific hierarchical tags (e.g., `med::pharmacology::nsaids`)
- **Formatting Fixes** — Flag and fix common issues (flagged in notes, not auto-rewritten)
- **TTS Audio** — Generate pronunciation audio via OpenAI TTS
- **Image Search** — Find relevant images via Unsplash

## Prerequisites

| Tool | Version | Notes |
|------|---------|-------|
| Anki | 2.1.50+ | Required for PyQt6 and updated add-on APIs |
| Python | 3.9+ | Bundled with Anki |
| Backend API | Running | See [flashcard-backend](../flashcard-backend/) |

## Development Setup

```bash
# Clone and enter project
cd C:\Users\luisw\projects\flashcard-anki

# Create virtual environment for development tooling
python -m venv venv
venv\Scripts\activate           # Windows
# source venv/bin/activate      # Linux/Mac

# Install dev dependencies
pip install pytest pytest-qt requests-mock flake8 mypy

# Symlink to Anki addons folder for live development
# Windows (run as admin):
# mklink /J "%APPDATA%\Anki2\addons21\flashcard-anki" "C:\Users\luisw\projects\flashcard-anki"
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
| [PRD.md](../PRD.md) | Product requirements (full ecosystem, at repo root) |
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
