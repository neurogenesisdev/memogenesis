# Flashcard Tools Configuration

## Settings

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| `api_base_url` | string | `https://flashcard-backend-staging...` | Backend API URL. Do not change unless directed. |
| `default_domain` | string | `"general"` | Default domain for card generation. Options: lang, general, med, stem-m, stem-cs, fin, law, arts, skill, mem |
| `default_card_style` | string | `"mixed"` | Default card style. Options: basic, cloze, mixed |
| `default_difficulty` | string | `"intermediate"` | Default difficulty. Options: beginner, intermediate, advanced |
| `default_max_cards` | integer | `10` | Default number of cards to generate (1-50) |
| `enhance_batch_size` | integer | `10` | Cards per enhancement batch (1-100) |
| `auto_enhance_on_review` | boolean | `false` | Auto-enhance cards during review |

## Authentication

Authentication tokens are stored in this configuration. **Do not manually edit token fields** unless testing — use the Login/Logout options in the Tools > Flashcard Tools menu.

Token values are stored as plain text, consistent with how Anki handles its own sync credentials.
