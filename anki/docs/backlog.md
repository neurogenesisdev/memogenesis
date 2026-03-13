# Anki Add-on Backlog

Items specific to the Anki add-on. For cross-product features requiring API changes, see the Product Backlog section in the root PRD.md.

## Pre-Release Polish
- [ ] UI polish pass — review all dialogs for consistent spacing, labels, error states
- [ ] Rejection visibility — display rejected card count and reasons in generation results dialog (data already in API response: `rejected[]` and `unsuitable_content[]`)
- [ ] Difficulty dropdown audit — generate same input at all 3 levels, document differences, decide keep/kill
- [ ] Card count expectations — show "Generated 8 of 10 requested (2 filtered by quality checks)" instead of just the count
- [ ] Test generation output across diverse inputs per domain — collect examples of good/bad output for prompt tuning
- [ ] Investigate card count consistently below max_cards — inspect rejected/unsuitable arrays to determine if quality gates are overzealous or appropriate

## Planned Features
- [ ] Duplicate detection — send existing card fronts from target deck to backend as generation context. Requires: new field in POST /cards/generate request body (see PRD Product Backlog item 3)
- [ ] User guidance field — add text input to generation dialog ("Focus on..." / "I want to learn..."). Requires: new `user_guidance` field in API (see PRD Product Backlog item 2)
- [ ] Domain-specific granularity tuning — per-domain prompt refinement for appropriate card density (see PRD Open Design Questions)
- [ ] Sub-hook expansion — additional language-specific and domain-specific sub-hooks for finer prompt control
- [ ] Phase 7d — note type templates (optional, deferred from Phase 7)
- [ ] AnkiWeb submission packaging and listing

## Audit Findings (Unaddressed)

Items from `docs/audits/addon-architecture-audit.md` that remain open:

- [ ] M-2: `auto_enhance_on_review` dead placeholder in config — intentionally deferred, wire up when feature is built
- [ ] M-4: `skipped_enhancements` parsed in enhance response but never displayed to user
- [ ] M-5 (partial): Response fields silently ignored — `source_quote`, `confidence_scores`, `lang_metadata`, `usage.cards_rejected`, `usage.tokens_used` not yet consumed
- [ ] M-6: Enhancement request missing `tts_voice` field — backend uses default voice; add when per-language voice selection is implemented
- [ ] M-8: `product_source` not sent with `/auth/refresh` request (M-7 resolved in Session 24)

## Prompt Improvements
- [ ] Audit granularity behavior per domain — are prompts producing keyword-level or concept-level cards? Document current behavior, adjust per domain
- [ ] Tune quality gate thresholds if rejection analysis shows overzealous filtering
- [ ] Add user_guidance injection point to generation prompt template (once API field exists)
- [ ] Add duplicate-aware context section to generation prompt template (once API field exists)
