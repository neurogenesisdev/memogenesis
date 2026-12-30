# Flashcard Tools Configuration

Complete reference for all configuration keys. Edit via **Tools > Flashcard Tools > Settings** or directly in Anki's add-on config editor.

## Generation Defaults

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| `default_domain` | string | `"general"` | Domain hint for card generation. Options: lang, general, med, stem-m, stem-cs, fin, law, arts, skill, mem |
| `default_card_style` | string | `"mixed"` | Card format. Options: basic, cloze, mixed |
| `default_difficulty` | string | `"intermediate"` | Target difficulty. Options: beginner, intermediate, advanced |
| `default_max_cards` | integer | `10` | Max cards per generation (1–50) |
| `default_lang_hook` | string | `"ja"` | Language hook for lang domain. Options: ja (Japanese), default (CEFR) |
| `generate_add_tts` | boolean | `false` | Request TTS audio during generation |
| `generate_add_images` | boolean | `false` | Request images during generation |

## Enhancement Defaults

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| `default_enhancements.add_context` | boolean | `true` | Add contextual notes to cards |
| `default_enhancements.add_tags` | boolean | `true` | Add AI-suggested tags |
| `default_enhancements.fix_formatting` | boolean | `true` | Fix formatting issues |
| `default_enhancements.add_tts` | boolean | `false` | Add text-to-speech audio |
| `default_enhancements.add_images` | boolean | `false` | Add relevant images |
| `enhance_batch_size` | integer | `10` | Cards per enhancement batch (1–100) |

## Style Settings

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| `styled_note_types` | string[] | `[]` | Note types with Flashcard Tools CSS injected |
| `auto_prompt_styles` | boolean | `true` | Prompt to add styles after generate/enhance |

## Deferred Features

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| `auto_enhance_on_review` | boolean | `false` | Not yet active — reserved for future auto-enhancement during review |

## Connection

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| `api_base_url` | string | `"https://flashcard-backend-staging.luiswgordon.workers.dev"` | Backend API URL. Do not change unless directed. |

## Authentication

The following keys are managed automatically by the add-on. Do not edit manually — use the Login/Logout options in the Tools > Flashcard Tools menu.

| Key | Type | Description |
|-----|------|-------------|
| `auth_token` | string | JWT access token |
| `refresh_token` | string | Refresh token for silent renewal |
| `token_expires_at` | integer | Token expiry as Unix timestamp |
| `user_email` | string | Logged-in user's email |
| `user_id` | string | Logged-in user's ID |

Token values are stored as plain text, consistent with how Anki handles its own sync credentials.
