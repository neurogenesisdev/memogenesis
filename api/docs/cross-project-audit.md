# Cross-Project Audit: Backend ↔ Anki Add-on

Audit of the API contract seam between `flashcard-backend` and `flashcard-anki`. The add-on is the primary API consumer.

*Audited: 2026-02-16*

---

## Summary

All 6 audit areas are **aligned** — no breaking mismatches found. A few informational notes are documented below for future reference.

---

## Aligned

### 1. Domain Enum

Backend `CardDomainSchema` and add-on both use the same 10 values:

```
lang, general, med, stem-m, stem-cs, fin, law, arts, skill, mem
```

No extras on either side.

### 2. Error Codes

| HTTP | Backend Source | `request_id` in body | Add-on Behavior |
|------|--------------|---------------------|-----------------|
| 401 | Auth middleware + route checks | Yes | Clear token → login dialog |
| 402 | `generate.ts` usage check (`USAGE_EXCEEDED`) | Yes | Show upgrade message |
| 429 | `rateLimit` middleware | Yes | Auto-retry (max 2) using `retry_after` |
| 400 | Zod validation + route checks (`VALIDATION_ERROR`) | Yes | Show user-friendly message |
| 413 | `contentSize` middleware (`CONTENT_TOO_LARGE`) | Yes | Show size limit message |
| 500 | `errorHandler` (`INTERNAL_ERROR`) | Yes | Show "Something went wrong" + `request_id` |

All error responses include `request_id`, `error` (message), and `code` (error code). The 429 response includes both `retry_after` in the JSON body (seconds) and a `Retry-After` HTTP header.

### 3. Product Source

Backend `ProductSourceSchema` accepts: `anki_addon`, `browser_extension`, `android_app`, `api`. Add-on sends `anki_addon`. No issues.

### 4. Enhancement Fields

**Request** — Add-on sends all required fields. `tts_voice` (default `alloy`) and `tts_speed` (default `1.0`) are optional with Zod defaults. For LANG domain, the enhance route overrides voice to `nova` and speed to `0.85`.

**Response** — Add-on reads all expected fields:
- `enhanced_cards[].{id, front, back, tags, notes, skipped_enhancements, tts_front_url, tts_back_url, image_url, image_attribution}`
- `failed_cards[].{id, error}`
- `usage.cards_enhanced`

### 5. Generate Fields

**Request** — Add-on sends `content`, `content_type`, `domain`, `product_source`, `options.{max_cards, card_style, difficulty, include_context}`. Backend accepts all. Optional `hook_key` (for LANG sub-hooks) defaults to `ja` if omitted.

**Response** — Add-on reads all expected fields:
- `cards[].{front, back, card_type, tags, notes}`
- `usage.{cards_generated, free_remaining}`
- `warnings[]`

### 6. TTS URL Handling

- Enhance response returns `tts_front_url`/`tts_back_url` as relative paths (e.g., `/assets/tts/abc123...`)
- `GET /assets/tts/:cacheKey` requires auth, returns binary `audio/mpeg` with `Cache-Control: private, max-age=3600`
- Cache key validated as 64-char hex (SHA256)

---

## Mismatches

None found.

---

## Informational

These are not mismatches — they document fields the backend returns that the add-on currently ignores, and behavioral details worth knowing.

### Generate: Extra response fields (backend → ignored by add-on)

- `cards[].{source_quote, confidence_scores, <domain>_metadata}`
- `rejected[]`, `unsuitable_content[]`
- `usage.{cards_rejected, tokens_used}`
- `request_id` (on success responses)

### Enhance: Extra response fields (backend → ignored by add-on)

- `enhanced_cards[].image_search_query`
- `usage.{tts_characters, cost_cents}`
- `request_id` (on success responses)

### 402 only fires from `/cards/generate`

The free-tier usage check (`USAGE_EXCEEDED`) is only in the generate handler. The enhance and asset routes do not enforce free-tier limits independently. This is by design — generation is the primary consumption action.

### LANG domain hook_key defaulting

If the add-on omits `hook_key` from a LANG generate request, the backend defaults to `ja` (Japanese). The add-on should send an explicit `hook_key` when supporting additional languages to avoid unexpected Japanese-specific behavior.

---

*No code changes made. This document is for reference only.*
