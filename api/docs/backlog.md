# Backend Backlog

Items specific to the backend. For product context, see the Product Backlog section in the root PRD.md.

## Pending Deployment
- [x] Phase 5b billing — SQL migration to production (applied; subscription columns, tier rename, check_and_reserve_usage RPC all verified)
- [x] Cards table migration — applied to production (Session 46; table, indexes, RLS policies, updated_at trigger all verified)

## Planned API Changes
- [ ] `user_guidance` field — add optional string to POST /cards/generate Zod schema, inject into prompt context. See PRD Product Backlog item 2.
- [ ] Duplicate detection context — add optional `existing_cards` field (array of strings or hashes) to POST /cards/generate. Pass to prompt as "do not generate cards for these concepts." See PRD Product Backlog item 3. Consider token budget implications.
- [ ] Rejection visibility — no API change needed. `rejected` and `unsuitable_content` arrays already in generate response. Clients need to surface them.
- [ ] Card count behavior — investigate whether quality gate thresholds need tuning. May require prompt changes, not API changes.

## Planned Endpoints
- [x] `GET /cards` — paginated card library (web app Phase 2 prerequisite)
- [x] `DELETE /cards/:id` — soft delete single card
- [x] `DELETE /cards` — bulk soft delete
- [x] `POST /cards/generate` waitUntil() persistence to cards table (web app Phase 2)
- [ ] `DELETE /account` — GDPR account deletion cascade (web app Phase 5)
- [ ] `GET /account/export` — GDPR data export (web app Phase 5)

## Future Considerations
- [ ] Structured steering fields: `target_keywords`, `learning_goals`, `exclude_topics` — evaluate after free-text guidance ships
- [ ] Card count / max_cards contract — decide and document expected behavior

---

## Prompt Architecture: Sub-Hook Backlog

Sub-hooks extend the composable hook architecture by adding new specialization axes to existing domains. Each sub-hook is a new file in `src/lib/prompts/hooks/{domain}/`, registered in `hook-registry.ts`, and follows the same `DomainHook` interface. Before building any sub-hook, verify that `getHookOptionsForUI(domain)` in `hook-registry.ts` already handles the lookup correctly for non-lang domains — if not, fix the registry first.

**Inclusion criteria**: A sub-hook is only justified when it changes the output schema, card type patterns, HTML templates, or pedagogical framing. Metadata-only additions (new tags, new enum values, new optional fields) should be added to the parent domain hook directly.

### Priority 1 — Build before Phase 4

- [x] `lang:zh` — Chinese Mandarin sub-hook. Distinct from `lang:ja` in every structural axis: annotation system is pinyin-tones (not ruby), proficiency is HSK 1-9 (not JLPT), metadata extensions: `hsk_level`, `traditional_form`, `radical`, `stroke_count`. No `<ruby>` tags. Two variants needed architecturally: `lang:zh-cn` (Simplified) and `lang:zh-tw` (Traditional) — or a single hook with a `script_variant` flag. Decision deferred; start with `lang:zh` using Simplified as default. Tone tagging: `tone::1` through `tone::4`. Chengyu (成語) idioms must use expression card type (non-compositional meaning).
- [x] `med:pharmacology` — pharmacology sub-hook. Metadata extensions: `drug_class`, `mechanism`, `adverse_effects_summary`, `contraindications`, `board_relevance`. Card types: `drug_card` (summary), `mechanism_card` (cloze for MOA), `adverse_effect_card`. 3 pharma-specific few-shot examples replacing the current mixed examples. Currently the parent `med` hook has pharmacology, pathology, and anatomy all fighting each other in `cardTypeRules` — explicit sub-domain routing section at lines 46-73 of `med-domain-hook.ts` confirms the internal tension.
- [x] `med:pathology` — pathology sub-hook. Metadata extensions: `system`, `buzzword`, `classic_presentation`, `board_relevance`. Card types: `vignette_card`, `finding_card`, `clinical_pearl`. 3 few-shot examples. Parent `med` hook cleaned up (displayName → "Medical (General)", SUB-DOMAIN ROUTING removed, pharma/pathology card rules removed from cardTypeRules).

### Priority 2 — Build before browser extension launch

- [x] `lang:ko` — Korean sub-hook. Korean speech levels (존댓말/반말) require a 6-level register system instead of the current 4-value enum (`formal/neutral/casual/vulgar`). This is a metadata schema extension concern — the parent LANG_DOMAIN_HOOK register enum may need a `speech_level` field separate from `register`. Metadata extensions: `hanja_form`, `speech_level` (formal-polite/informal-polite/casual/written-formal/plain/intimate), `romanization` (Revised Romanization of Korean). Proficiency: TOPIK levels 1-6. No ruby tags — Hangul is phonetic.
- [x] `lang:ar` — Arabic sub-hook. Two structural requirements that the default hook cannot handle: (1) RTL rendering — `fc-target` span needs `dir="rtl"` and `lang="ar"` attributes; the default hook's HTML templates are silently broken for Arabic. (2) Root-pattern morphology — triliteral root is a key pedagogical feature; add `root` metadata field with cross-referencing notes. Metadata extensions: `root`, `dialect` (enum: 'msa'|'egyptian'|'levantine'|'gulf'|'moroccan'), `verbal_noun`, `derived_forms`. Proficiency: CEFR (Arabic official standard).
- [x] `lang:ru` — Russian sub-hook. Stress marks on every vocab card are mandatory — Russian pronunciation is unpredictable without them. Annotation system: `stressed-vowels` using combining acute accent (е́). Aspect pairs: every verb card must include both imperfective and perfective forms or tag which aspect and cross-reference the pair. Metadata extensions: `aspect` ('imperfective'|'perfective'|null), `aspect_pair`, `case_form`, `gender` ('masculine'|'feminine'|'neuter'). Proficiency: CEFR or TORFL. Romanization in `reading` field using ISO 9.
- [x] `arts:music-theory` — music theory sub-hook. Structurally distinct from art history: interval/chord identification, scale degrees, mode cards. Metadata extensions: `notation_system`, `key_signature`, `music_level`, `theory_topic`. Different asset flagging: `audio_recommended: true` (parent arts hook defaults to `image_recommended: true`). 3 music-theory-specific few-shot examples (interval identification, scale mode cloze, chord quality). Cloze policy: CONDITIONAL (overrides parent AVOID). Completed Session 45.

### Priority 3 — Backlog

- [ ] `med:anatomy` — anatomy sub-hook. Metadata extensions: `structure_type`, `innervation`, `blood_supply`, `clinical_relevance`. Card types: `structure_card` only. Completes the medical domain split started by `med:pharmacology` and `med:pathology`.
- [ ] `fin:exam-prep` — examination-focused finance sub-hook. Replaces the earlier `fin:accounting` + `fin:cfa` proposals with a unified exam-prep mode that adds: `certification_focus` enum ('cfa_l1'|'cfa_l2'|'cfa_l3'|'cpa'|'series_7'), `exam_subject` (topic area within certification), `los_reference` (Learning Outcome Statement for CFA). Card type additions: `journal_entry_card` (debit/credit pairs), `ethics_scenario_card` (IRAC-structured: violation → standard → analysis → conclusion). 3 exam-specific few-shot examples. The parent `fin` hook remains suitable for professional/academic use; this sub-hook adds certification structure on top.
- [ ] `stem-m:statistics` — statistics sub-hook. Structurally distinct from formula recall: hypothesis test cards (null/alternative hypothesis pairs with decision rule), distribution parameter cards (distribution → parameters → use case), p-value interpretation cards (scenario → statistical decision). Metadata extensions: `test_type` ('z'|'t'|'chi2'|'f'|'anova'), `distribution`, `significance_level`. Card types diverge from parent's formula/application/variable pattern. ~Moderate complexity.
- [ ] `stem-m:proofs` — proof-based mathematics sub-hook. Different pedagogical model from formula-focused parent: theorem statement cards, proof strategy cards (technique → when to use), counterexample cards (statement → why false), epsilon-delta cards. Metadata extensions: `proof_technique` ('direct'|'contradiction'|'induction'|'contrapositive'|'construction'), `theorem_name`, `prerequisites`. Cloze policy change: PREFERRED for proof steps (parent uses CONDITIONAL). ~Moderate complexity.

### Hook Enhancements (not sub-hooks)

These were previously in the sub-hook backlog but are better implemented as metadata additions to the parent domain hook:

- [x] `stem-cs` algorithm metadata — add optional `time_complexity`, `space_complexity`, `algorithm_class` fields to STEM-CS metadata schema. Tag additions: `complexity::O(n)`, `algo-class::sort`. No card structure change needed.
- [x] `law` bar-exam metadata — add optional `bar_tested: boolean`, `mbe_subject` enum to LAW metadata schema. Tag additions: `mbe::contracts`, `bar-tested::true`. IRAC formatting can be added as a `specializedRules` appendix in the parent hook.

### Indefinitely Deferred

- French (`lang:fr`), German (`lang:de`), Spanish (`lang:es`) lang sub-hooks — the default CEFR hook handles these adequately; no structural difference justifies a separate file.
- `skill:chess` — requires board position rendering (FEN strings) that the current client stack does not support. No value without the UI.
- `mem` sub-hooks — domain handles factual/personal-imagery binary well via metadata flag. Small, self-contained domain.
- `general` sub-hooks — monolithic by design; the domain's strength is generality. Splitting creates classification ambiguity.
- `skill` sub-hooks — topic diversity (cooking, sports, games) is metadata-level. Situation→response card pattern works universally.
- `arts:visual`, `arts:literature` — modality differences (image vs. text asset flagging) are metadata-driven (`image_recommended`), not structural. Parent hook handles both adequately.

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

### Windows workerd concurrency failure (resolved)

**Problem**: Running the full test suite (`npx vitest run`, 49 files) on Windows failed with `ERR_RUNTIME_FAILURE`. The `workerd` runtime uses loopback TCP connections to resolve Node modules, and Windows `ConnectEx()` refuses connections when too many test files run concurrently (threshold: ~25-26 files). The error originates in `kj/async-io-win32.c++:294`.

**Root cause**: `@cloudflare/vitest-pool-workers@0.5.x` bundles `miniflare@3` + an older `workerd` binary. The loopback TCP socket pool exhausts Windows connection limits under concurrent load.

**Resolution**: Upgraded `@cloudflare/vitest-pool-workers` 0.5.x → 0.12.x (bundles `miniflare@4` + newer `workerd`), `vitest` 2.x → 3.2.x, and aligned `compatibilityDate` to `2026-01-26`.

**Alternative mitigations considered** (in case of regression):
1. **Split vitest configs** — separate `vitest.config.ts` (unit) and `vitest.integration.config.ts` (integration) to run in two batches, keeping each under the ~25-file threshold
2. **Windows TCP tuning** — increase `MaxUserPort` (default 5000 → 65534) and decrease `TcpTimedWaitDelay` (default 240s → 30s) via registry edits at `HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters`
3. **singleWorker mode** — set `poolOptions.workers.singleWorker: true` in vitest config (serializes all tests, much slower)
