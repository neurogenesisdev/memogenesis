# Backend Backlog

Items specific to the backend. For product context, see `memogenesis-vault/backlog/_index.md` and `memogenesis-vault/prd/_index.md`.

## Planned API Changes
- [ ] Duplicate detection context — add optional `existing_cards` field (array of strings or hashes) to POST /cards/generate. Pass to prompt as "do not generate cards for these concepts." See PRD Product Backlog item 3. Consider token budget implications.
- [ ] Rejection visibility — no API change needed. `rejected` and `unsuitable_content` arrays already in generate response. Clients need to surface them.
- [ ] Card count behavior — investigate whether quality gate thresholds need tuning. May require prompt changes, not API changes.

## Future Considerations
- [ ] Structured steering fields: `target_keywords`, `learning_goals`, `exclude_topics` — evaluate after free-text guidance ships
- [ ] Card count / max_cards contract — decide and document expected behavior

---

## Prompt Architecture: Sub-Hook Backlog

Sub-hooks extend the composable hook architecture by adding new specialization axes to existing domains. Each sub-hook is a new file in `src/lib/prompts/hooks/{domain}/`, registered in `hook-registry.ts`, and follows the same `DomainHook` interface. Before building any sub-hook, verify that `getHookOptionsForUI(domain)` in `hook-registry.ts` already handles the lookup correctly for non-lang domains — if not, fix the registry first.

**Inclusion criteria**: A sub-hook is only justified when it changes the output schema, card type patterns, HTML templates, or pedagogical framing. Metadata-only additions (new tags, new enum values, new optional fields) should be added to the parent domain hook directly.

### Indefinitely Deferred

- French (`lang:fr`), German (`lang:de`), Spanish (`lang:es`) lang sub-hooks — the default CEFR hook handles these adequately; no structural difference justifies a separate file.
- `skill:chess` — requires board position rendering (FEN strings) that the current client stack does not support. No value without the UI.
- `mem` sub-hooks — domain handles factual/personal-imagery binary well via metadata flag. Small, self-contained domain.
- `general` sub-hooks — monolithic by design; the domain's strength is generality. Splitting creates classification ambiguity.
- `skill` sub-hooks — topic diversity (cooking, sports, games) is metadata-level. Situation→response card pattern works universally.
- `arts:visual`, `arts:literature` — modality differences (image vs. text asset flagging) are metadata-driven (`image_recommended`), not structural. Parent hook handles both adequately.

---

## Multi-Language Support (Complete — Session 55)

All domains now support multi-language generation:

- **Non-LANG domains**: Accept `source_language` (content hint) and `output_language` (generation language) in POST /cards/generate. Server resolves fallback chain: `output_language` → `user_language` (DB) → null (match source). Language instruction injected into all 9 domain user messages.
- **LANG domain**: Accepts `source_language` for explanation language (meanings, notes, production card fronts). Defaults to `user_language` → `'en'`. `output_language` is ignored (LANG always outputs in both languages).
- **Database**: `user_language TEXT NOT NULL DEFAULT 'en'` column on `public.users` — stores user's preferred BCP-47 language code.
- **Response**: `detected_language: string | null` in generate response (auto-detected for non-LANG, null for LANG).
- **Enhancement**: Language preservation instruction added — enhancer doesn't translate existing cards.
- **Tags + image_search_query**: Always English regardless of output language.

### Remaining UI work (not this session)
- [ ] Web app: output language selector defaulting to `user_language` setting
- [ ] Web app: LANG domain source language selector
- [ ] Anki add-on: language preference in settings
- [ ] Account settings endpoint for updating `user_language`

---

## Testing Infrastructure

### Vitest 3→4 upgrade (blocked)

**Status**: Blocked by `@cloudflare/vitest-pool-workers` — no released version supports vitest 4.

**Blocker**: `@cloudflare/vitest-pool-workers@0.12.x` declares `"peerDependencies": { "vitest": "2.0.x - 3.2.x" }`. Vitest 4 removed the `vitest/execute` entry point that pool-workers relies on for the custom pool runner. Cloudflare has an active PR ([workers-sdk#11632](https://github.com/cloudflare/workers-sdk/pull/11632), 55 commits, updated 2026-02-25) but it hasn't merged yet.

**When unblocked, migration requires**:
1. `vitest.config.ts` — `poolOptions.workers.*` config structure will change (TBD by Cloudflare migration guide)
2. `vi.restoreAllMocks()` → `vi.clearAllMocks()` — vitest 4 changed `restoreAllMocks()` to only restore `vi.spyOn()`, not `vi.fn()`. Affected files (11):
   - `test/integration/assets.test.ts`
   - `test/integration/billing.test.ts`
   - `test/integration/cards.test.ts`
   - `test/integration/enhance.test.ts`
   - `test/integration/library.test.ts`
   - `test/integration/usage.test.ts`
   - `test/unit/services/billing.test.ts`
   - `test/unit/services/claude.test.ts`
   - `test/unit/services/imageQueryExtractor.test.ts`
   - `test/unit/services/tts.test.ts`
   - `test/unit/services/unsplash.test.ts`
3. Everything else (`describe`, `it`, `expect`, `vi.fn`, `vi.mock`, `vi.spyOn`) is unchanged.

**Action**: Do nothing now. Revisit when pool-workers ships a vitest 4–compatible release.

