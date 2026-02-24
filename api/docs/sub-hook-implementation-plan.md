# Sub-Hook Implementation Plan

Plan for extending the composable hook architecture with sub-hooks beyond the LANG domain. Covers P1 and P2 backlog items, registry fixes, type system changes, and session decomposition.

---

## 0. Backward-Compatibility Decision

**No `hook_key` → fall back to parent domain hook's existing `GenerationPromptConfig`.**

The codebase implicitly assumes `hook_key` is absent for non-LANG domains:

- **Zod schema**: `hook_key: z.string().optional()` — optional field, omitted by all non-LANG clients
- **Test suite**: Every non-LANG test (`domain: 'general'`, `domain: 'med'`, `domain: 'fin'`, `domain: 'mem'`) in `test/integration/cards.test.ts` omits `hook_key` entirely
- **Route logic**: The `else` branch in `generate.ts` ignores `hook_key` — it calls `getGenerationConfig(domain)` unconditionally
- **Anki add-on**: Never sends `hook_key` for non-LANG requests

**Decision**: Existing clients work unchanged. When `hook_key` is absent (or matches the domain name), the route uses the parent config directly. When `hook_key` is present and different from the domain name, the route composes the sub-hook with the parent config. Unknown `hook_key` values return 400 with available options.

---

## 1. Registry Readiness Audit

### Current state

`getHookOptionsForUI(domain)` in `hook-registry.ts:69-80` iterates the full registry Map looking for keys prefixed with `{domain}:`. This works correctly for any domain — there is no LANG-specific logic in the function itself.

**However, the registry is NOT ready for non-LANG sub-hooks.** Three blockers exist:

#### Blocker A: Non-LANG domains register a single hook with `hookKey` matching the domain name

For example, `MED_DOMAIN_HOOK` has `hookKey: 'med'`, registering as `med:med`. When a user sends `hook_key: 'pharmacology'`, the registry would look up `med:pharmacology` and fail. This is correct behavior — the sub-hook doesn't exist yet. But the **parent domain hook must be preserved** as a valid option (e.g. `med:med` → "Medical (General)") so users who don't want a sub-specialty still get the existing behavior.

**Verdict**: No registry code change needed. The Map-based lookup and `getHookOptionsForUI` both work correctly. When `med:pharmacology` is registered, it will appear alongside `med:med`.

#### Blocker B: `generate.ts` only uses `hook_key` for LANG

Lines 118-147 of `generate.ts` have an explicit `if (domain === 'lang')` branch. Non-LANG domains use `getGenerationConfig(domain)` which returns a single config with no sub-hook dispatch. **This is the primary blocker.** The generate route must be generalized to support `hook_key` for any domain that has multiple hooks.

**Fix needed**: Refactor `generate.ts` so that when `hook_key` is provided for a non-LANG domain, it looks up the sub-hook from the registry and builds the prompt config using `buildMasterPrompt(parentHook, subHook, schema)`. The existing single-hook domains (which register as `{domain}:{domain}`) must continue to work unchanged.

#### Blocker C: `enhance.ts` has no `hook_key` support at all

Enhancement prompts dispatch by domain only. Sub-hooks need enhancement variants too (e.g. `med:pharmacology` enhance hook with pharma-specific context/tag rules). This is a lower priority — generation sub-hooks can ship first, with enhancement hooks following.

**Verdict**: Fix Blocker B before building any non-LANG sub-hook. Blocker C can be deferred to a follow-up session.

#### Blocker D: `detectHookMismatch()` is LANG-only

Line 97: `if (domain !== 'lang') return null;`. Non-LANG sub-hooks with content detectors (e.g. `med:pharmacology` detecting drug names) won't get mismatch warnings. Low priority — nice-to-have, not a blocker.

### Summary

| Item | Status | Action needed |
|------|--------|---------------|
| `getHookOptionsForUI()` | Ready | None |
| `getHook()` lookup | Ready | None |
| `registerHook()` | Ready | None |
| `generate.ts` dispatch | **NOT ready** | Generalize `hook_key` for all domains |
| `enhance.ts` dispatch | Not ready | Deferred to follow-up |
| `detectHookMismatch()` | LANG-only | Generalize later |

---

## 2. Type System Assessment

### Should non-LANG sub-hooks use `LangHook` or `DomainHook`?

**`DomainHook` directly.** The `LangHook` interface adds 7 language-specific fields (`langCode`, `targetScript`, `proficiencyLevels`, `annotationPattern`, `isPhoneticScript`, `annotationSystem`, `annotationHtmlMethod`) that are meaningless for medical or music-theory sub-hooks. Forcing `med:pharmacology` to declare `isPhoneticScript: false` would be cargo-cult typing.

### What about the LANG P1 sub-hook (`lang:zh`)?

`lang:zh` **should** implement `LangHook`. It is a language sub-hook — it needs `langCode: 'zh'`, `proficiencyLevels: ['HSK1', ..., 'HSK9']`, `annotationSystem: 'pinyin'`, etc. This is exactly what `LangHook` was designed for.

### Type system changes needed

#### Change 1: Sub-hook type for non-LANG domains

No new interface needed. Non-LANG sub-hooks are just additional `DomainHook` objects with the same `domain` as the parent but a different `hookKey`. The master base already accepts `subHook?: DomainHook` — it will merge the sub-hook's `specializedRules`, `cardTypeRules`, etc. into the assembled prompt.

#### Change 2: Parent-hook / sub-hook relationship

Currently the LANG system has an implicit parent (`LANG_DOMAIN_HOOK`) + explicit sub-hooks (`JA_HOOK`, `DEFAULT_LANG_HOOK`). For MED, we need the same pattern: `MED_DOMAIN_HOOK` (parent, already exists) + `MED_PHARMACOLOGY_HOOK` / `MED_PATHOLOGY_HOOK` (sub-hooks).

The `buildMasterPrompt(domainHook, subHook, schema)` function already composes parent + sub-hook. No change needed to its signature.

#### Change 3: Output schema overrides

`med:pharmacology` needs additional metadata fields (`drug_class`, `mechanism`, etc.) in the JSON Schema sent to Claude. Currently the MED schema is built by `buildMedOutputSchema()` which returns a fixed schema from `MED_OUTPUT_JSON_SCHEMA`.

**Options**:
1. **Schema builder per sub-hook** (like `buildLangOutputSchema(subHook)`): Each MED sub-hook provides `metadataSchemaExtensions` and a builder merges them into the base MED schema.
2. **Per-sub-hook schema function**: Each sub-hook exports its own `buildOutputSchema()`.

Option 1 is more consistent with the LANG pattern. The `metadataSchemaExtensions` field on `DomainHook` already exists for exactly this purpose. **Recommend Option 1**: Create `buildMedSubHookOutputSchema(baseSchema, subHook)` that merges extensions.

#### Change 4: Zod schemas for validation

Each sub-hook's metadata extensions need corresponding Zod schemas. For example, `med:pharmacology` cards will have `drug_class` in their metadata — the Zod schema must accept it. Two approaches:

1. **Widen the existing `MedGenerateOutputSchema`** to allow all sub-hook fields as optional. Simple but loses per-sub-hook strictness.
2. **Per-sub-hook Zod schema** registered alongside the sub-hook. More correct but more files.

**Recommend approach 1 for P1**: Widen `MedMetadataSchema` to include optional pharma and pathology fields. This matches how `LANGv2MetadataSchema` has optional `jlpt_level` — it's present for JA, absent for default.

#### Summary of type system changes

| Change | Scope | Complexity |
|--------|-------|------------|
| None to `DomainHook` or `LangHook` | — | None |
| Add `buildMedSubHookOutputSchema()` | `med-domain-hook.ts` | Low |
| Widen `MedMetadataSchema` with optional pharma/path fields | `validation/cards.ts` | Low |
| Add `MedSubHookMetadataSchema` Zod variants | `validation/cards.ts` | Low |
| No change to `buildMasterPrompt` signature | — | None |

---

## 3. Implementation Sequence

### 3.0 — Generate Route Generalization (Prerequisite)

**Files to modify:**
- `src/routes/generate.ts` — Replace the `if (domain === 'lang')` / `else` branch with a unified dispatch that checks whether the domain has sub-hooks via the registry

**What changes:**
- New helper: `getGenerationPromptConfigForDomain(domain, hookKey?)` — if `hookKey` is provided, look up `getHook(domain, hookKey)` and compose with the parent domain hook; if not, fall through to `getGenerationConfig(domain)` for single-hook domains
- The LANG special case becomes just another multi-hook domain
- Non-LANG domains without sub-hooks continue to use `getGenerationConfig(domain)` unchanged

**Dependencies**: None — this is the gate.
**Complexity**: Moderate. Must preserve all existing behavior.

---

### 3.1 — `lang:zh` (Chinese Mandarin)

**New files:**
- `src/lib/prompts/hooks/lang/zh.ts` — exports `ZH_HOOK: LangHook`

**Changes to existing files:**
- `src/lib/prompts/hooks/hook-registry.ts` — `import { ZH_HOOK } from './lang/zh'` + `registerHook(ZH_HOOK)`
- `src/lib/prompts/hooks/detection.ts` — `detectChinese()` already exists; wire it into `ZH_HOOK.contentDetector`
- `src/lib/validation/cards.ts` — Add `hsk_level` to `LANGv2MetadataSchema` as optional (same pattern as `jlpt_level`)

**Interface changes:** None — `LangHook` already has all needed fields.

**Dependencies:** Blocker B (route generalization) — but actually `lang:zh` doesn't need it because LANG already has `hook_key` support. **No dependency on 3.0.**

**Complexity:** Moderate. The hook itself is straightforward (~300 lines, modeled on `ja.ts`), but the content is dense: pinyin tone rules, Simplified vs Traditional decision, HSK levels, chengyu handling, 6 few-shot examples with Chinese characters. Getting the few-shot examples correct requires careful Mandarin knowledge.

**Key decisions:**
- Start with Simplified Chinese only (`lang:zh`). Traditional Chinese (`lang:zh-tw`) deferred.
- Proficiency: `['HSK1', 'HSK2', ..., 'HSK9']` (new HSK standard)
- `annotationSystem: null` — pinyin goes in `reading` field, not ruby tags
- `isPhoneticScript: false` — Chinese is logographic
- Tone tags: `tone::1` through `tone::4` plus `tone::neutral`

---

### 3.2 — `med:pharmacology` + `med:pathology` (Must ship together)

These two must ship together because splitting MED into sub-hooks while leaving one half unimplemented would break the parent hook's mixed-content behavior.

#### 3.2a — `med:pharmacology`

**New files:**
- `src/lib/prompts/hooks/med/med-pharmacology-hook.ts` — exports `MED_PHARMACOLOGY_HOOK: DomainHook`

**Changes to existing files:**
- `src/lib/prompts/hooks/hook-registry.ts` — import + `registerHook(MED_PHARMACOLOGY_HOOK)`
- `src/lib/validation/cards.ts` — Add optional pharma fields to `MedMetadataSchema`: `drug_class`, `mechanism`, `adverse_effects_summary`, `contraindications`, `board_relevance`
- `src/lib/prompts/hooks/med/med-domain-hook.ts` — Add `buildMedSubHookOutputSchema(subHook)` function that merges base MED schema with sub-hook's `metadataSchemaExtensions`
- `src/lib/prompts/generation/index.ts` — Update MED entry to support sub-hook dispatch (or rely on generalized generate route from 3.0)

**Interface changes:** None to `types.ts`. `DomainHook.metadataSchemaExtensions` already supports this.

**Content:**
- `specializedRules`: Drug card structure, MOA/adverse effect rules, drug class tagging
- `cardTypeRules`: `drug_card` (summary), `mechanism_card` (cloze for MOA), `adverse_effect_card`
- `fewShotExamples`: 3 pharma-specific examples (drug summary, mechanism cloze, adverse effect)
- `metadataSchemaExtensions`: `{ drug_class, mechanism, adverse_effects_summary, contraindications, board_relevance }`
- `taggingRules`: `subdomain::pharmacology`, drug-class tags, system tags

**Complexity:** Moderate. ~250 lines. Requires medical knowledge for accurate few-shot examples.

#### 3.2b — `med:pathology`

**New files:**
- `src/lib/prompts/hooks/med/med-pathology-hook.ts` — exports `MED_PATHOLOGY_HOOK: DomainHook`

**Changes to existing files:**
- `src/lib/prompts/hooks/hook-registry.ts` — import + `registerHook(MED_PATHOLOGY_HOOK)`
- `src/lib/validation/cards.ts` — Add optional path fields to `MedMetadataSchema`: `system`, `buzzword`, `distinguishing_features`, `classic_presentation`

**Content:**
- `specializedRules`: Vignette construction rules, buzzword associations, differential diagnosis
- `cardTypeRules`: `vignette_card`, `finding_card`, `clinical_pearl`
- `fewShotExamples`: 3 pathology-specific examples (clinical vignette, finding association, clinical pearl)
- `metadataSchemaExtensions`: `{ system, buzzword, distinguishing_features, classic_presentation }`
- `taggingRules`: `subdomain::pathology`, system tags, `high-yield`

**Complexity:** Moderate. ~250 lines. Similar structure to pharmacology.

#### 3.2c — Parent hook update

**Modify:** `src/lib/prompts/hooks/med/med-domain-hook.ts`
- Rename `displayName` to `'Medical (General)'` to distinguish from sub-hooks
- Extract the sub-domain routing section (lines 46-73 of `specializedRules`) — this content should live in the sub-hooks, not the parent. The parent keeps general medical rules only.
- Add `buildMedSubHookOutputSchema()` export

**Modify:** `src/services/cardValidator.ts`
- `filterAndValidateMedCards` must accept the widened schema with optional pharma/path fields

**Dependencies:** 3.0 (route generalization) must land first. 3.2a and 3.2b must ship together.

---

### 3.3 — P2: `lang:ko` (Korean)

**New files:**
- `src/lib/prompts/hooks/lang/ko.ts` — exports `KO_HOOK: LangHook`

**Changes:**
- `hook-registry.ts` — import + register
- `detection.ts` — `detectKorean()` already exists; wire into `KO_HOOK.contentDetector`
- `validation/cards.ts` — Add optional `speech_level` field to `LANGv2MetadataSchema`

**Key design:** Korean speech levels (6-level) vs current 4-value `register` enum. The `speech_level` field is a separate metadata field — does NOT replace `register`. The parent LANG hook's register enum stays as-is.

**Complexity:** Moderate. ~280 lines. Speech level system is the main complexity.

---

### 3.4 — P2: `lang:ar` (Arabic)

**New files:**
- `src/lib/prompts/hooks/lang/ar.ts` — exports `AR_HOOK: LangHook`

**Changes:**
- `hook-registry.ts` — import + register
- `detection.ts` — `detectArabicScript()` already exists; wire into `AR_HOOK.contentDetector`
- `validation/cards.ts` — Add optional `root`, `dialect`, `verbal_noun`, `derived_forms` to `LANGv2MetadataSchema`

**Key design:** RTL rendering requires `dir="rtl" lang="ar"` on `fc-target` spans in HTML templates. This is an `htmlTemplateOverrides` concern — the sub-hook provides templates with RTL attributes.

**Complexity:** High. RTL template changes + triliteral root system + dialect handling + MSA vs colloquial.

---

### 3.5 — P2: `lang:ru` (Russian)

**New files:**
- `src/lib/prompts/hooks/lang/ru.ts` — exports `RU_HOOK: LangHook`

**Changes:**
- `hook-registry.ts` — import + register
- `validation/cards.ts` — Add optional `aspect`, `aspect_pair`, `case_form`, `gender` to `LANGv2MetadataSchema`

**Key design:** Stress marks using combining acute accent (е́) in `specializedRules`. Aspect pair cross-referencing in `cardTypeRules`. `annotationSystem: 'stressed-vowels'`.

**Complexity:** Moderate. ~260 lines. Aspect pair logic is the main complexity.

---

### 3.6 — P2: `arts:music-theory`

**New files:**
- `src/lib/prompts/hooks/arts/arts-music-theory-hook.ts` — exports `ARTS_MUSIC_THEORY_HOOK: DomainHook`

**Changes:**
- `hook-registry.ts` — import + register
- `validation/cards.ts` — Add optional `notation`, `interval_semitones`, `mode`, `key_signature` to `ArtsMetadataSchema`
- `src/lib/prompts/hooks/arts/arts-domain-hook.ts` — Rename `displayName` to `'Arts (General)'`
- `src/lib/prompts/generation/index.ts` — Update ARTS entry for sub-hook support (or rely on 3.0)

**Dependencies:** 3.0 (route generalization).

**Complexity:** Moderate. ~200 lines. Music theory content is well-defined.

---

## 4. Hook Enhancements (Not Sub-Hooks)

### 4.1 — `stem-cs` Algorithm Metadata

**File to edit:** `src/lib/prompts/hooks/stem-cs/stem-cs-domain-hook.ts`

**Minimal change:**
- Add to `metadataSchemaExtensions`:
  ```typescript
  time_complexity: { type: ['string', 'null'] },
  space_complexity: { type: ['string', 'null'] },
  algorithm_class: { type: ['string', 'null'] },
  ```
- Add a sentence to `taggingRules` about `complexity::O(n)` and `algo-class::sort` tag patterns
- Add a sentence to `metadataRules` explaining when to populate these fields

**Validation change:** Add optional fields to `StemCSMetadataSchema` in `validation/cards.ts`.

**Complexity:** Low. ~15 lines changed across 2 files.

### 4.2 — `law` Bar-Exam Metadata

**File to edit:** `src/lib/prompts/hooks/law/law-domain-hook.ts`

**Minimal change:**
- Add to `metadataSchemaExtensions`:
  ```typescript
  bar_tested: { type: 'boolean' },
  mbe_subject: {
    type: ['string', 'null'],
    enum: ['contracts', 'torts', 'property', 'criminal-law', 'evidence', 'con-law', 'civil-procedure', null],
  },
  ```
- Add a sentence to `taggingRules` about `mbe::contracts` and `bar-tested::true` patterns
- Optionally add IRAC formatting guidance to `specializedRules`

**Validation change:** Add optional fields to `LawMetadataSchema` in `validation/cards.ts`.

**Complexity:** Low. ~20 lines changed across 2 files.

---

## 5. Session Decomposition

Each session is independently completable and testable. Sessions are ordered by dependency.

### Session A: Generate Route Generalization (Gate)
**Scope:** Refactor `generate.ts` to support `hook_key` for any domain
**Deliverables:**
- Generalized dispatch in `generate.ts` replacing `if (domain === 'lang')` branch
- Helper function or registry update to compose parent + sub-hook configs
- All existing tests pass unchanged
- New test: `hook_key` with non-LANG domain returns 400 (no sub-hooks registered yet)
**Estimated time:** 15-20 min
**Prerequisite for:** Sessions C, H

**Success Criterion:**
1. `npm run test` — all existing tests pass unchanged (zero regressions)
2. New unit test: `composeWithSubHook()` returns a config whose `buildSystemPrompt()` output includes the sub-hook's `specializedRules`, while preserving the parent's `zodSchema`, `validateAndFilter`, `buildUserMessage`, and `promptVersion`
3. New integration test: `POST /cards/generate` with `{ domain: 'med', hook_key: 'nosuchkey' }` returns 400 with `code: 'VALIDATION_ERROR'` and error listing available hooks
4. New integration test: `POST /cards/generate` with `{ domain: 'med' }` (no hook_key) returns 200 — backward compatibility confirmed
5. New integration test: `POST /cards/generate` with `{ domain: 'med', hook_key: 'med' }` returns 200 — parent-key passthrough confirmed

### Session B: `lang:zh` Chinese Mandarin Sub-Hook
**Scope:** New LANG sub-hook for Chinese
**Deliverables:**
- `src/lib/prompts/hooks/lang/zh.ts` (~300 lines)
- Registry registration
- Zod schema widening (`hsk_level` optional field)
- Test file: `test/unit/hooks-lang-zh.test.ts` (~35 tests)
**Estimated time:** 15-20 min
**Prerequisite for:** None (LANG already supports `hook_key`)

### Session C: MED Sub-Hook Infrastructure + `med:pharmacology`
**Scope:** Schema builder, route support, pharmacology sub-hook
**Deliverables:**
- `buildMedSubHookOutputSchema()` in `med-domain-hook.ts`
- `src/lib/prompts/hooks/med/med-pharmacology-hook.ts` (~250 lines)
- Registry registration
- Zod schema widening (pharma metadata fields)
- Test file: `test/unit/hooks-med-pharmacology.test.ts` (~35 tests)
**Estimated time:** 15-20 min
**Prerequisite for:** Session D
**Depends on:** Session A

**Transition Risk:** Session C creates `med:pharmacology` and wires it into the registry, but does NOT remove pharmacology card-type rules from the parent `med-domain-hook.ts`. The parent hook retains all its current `specializedRules` content through Session C. This means `domain: 'med'` without `hook_key` still works with the full mixed-content prompt.

### Session D: `med:pathology` Sub-Hook + Parent Cleanup
**Scope:** Pathology sub-hook, parent hook cleanup, MED sub-hook integration test
**Deliverables:**
- `src/lib/prompts/hooks/med/med-pathology-hook.ts` (~250 lines)
- Registry registration
- Zod schema widening (pathology metadata fields)
- Parent hook cleanup: rename displayName, extract sub-domain routing to sub-hooks
- Test file: `test/unit/hooks-med-pathology.test.ts` (~35 tests)
- Integration test: both sub-hooks + parent hook coexist correctly
**Estimated time:** 15-20 min
**Depends on:** Session C

**Transition Risk:** The parent hook cleanup (removing pharmacology and pathology card-type rules from `specializedRules`, renaming `displayName` to `'Medical (General)'`) happens ONLY as the final step of Session D, after `med:pathology` is created and registered. This ensures the parent is never in a state where sub-domain content is removed but the corresponding sub-hook doesn't exist yet.

### Session E: Hook Enhancements (stem-cs + law metadata)
**Scope:** Metadata-only additions to existing parent hooks
**Deliverables:**
- `stem-cs-domain-hook.ts` metadata extensions (~15 lines)
- `law-domain-hook.ts` metadata extensions (~20 lines)
- Zod schema updates in `validation/cards.ts`
- Test updates for both hooks
**Estimated time:** 10 min
**Prerequisite for:** None (independent)

### Session F1: `lang:ko` Korean Sub-Hook
**Scope:** Korean sub-hook with 6-level speech system
**Deliverables:**
- `src/lib/prompts/hooks/lang/ko.ts` (~280 lines)
- Registry registration
- Zod schema widening: add optional `speech_level` (6-value enum), `hanja_form` to `LANGv2MetadataSchema`
- Test file: `test/unit/hooks-lang-ko.test.ts` (~35 tests)
**Key design:** `speech_level` is a NEW optional metadata field alongside the existing `register` enum — does not replace `register`. The `LangHook` interface is unchanged; speech levels go in `metadataSchemaExtensions`.
**Estimated time:** 10-15 min
**Depends on:** None (LANG already supports `hook_key`)

### Session F2: `lang:ru` Russian Sub-Hook
**Scope:** Russian sub-hook with stress marks and aspect pairs
**Deliverables:**
- `src/lib/prompts/hooks/lang/ru.ts` (~260 lines)
- Registry registration
- Zod schema widening: add optional `aspect`, `aspect_pair`, `case_form`, `gender` to `LANGv2MetadataSchema`
- Test file: `test/unit/hooks-lang-ru.test.ts` (~35 tests)
**Estimated time:** 10-15 min
**Depends on:** None (independent of F1 — no shared interface changes; both use `metadataSchemaExtensions` which are additive)

### Session G: `lang:ar` Arabic Sub-Hook
**Scope:** Arabic sub-hook with RTL support
**Deliverables:**
- `src/lib/prompts/hooks/lang/ar.ts` (~300 lines)
- Registry registration
- Zod schema widening (root, dialect, verbal_noun, derived_forms)
- RTL template overrides
- Test file: `test/unit/hooks-lang-ar.test.ts` (~35 tests)
**Estimated time:** 15-20 min
**Prerequisite for:** None

### Session H: `arts:music-theory` Sub-Hook
**Scope:** Music theory sub-hook for ARTS domain
**Deliverables:**
- `src/lib/prompts/hooks/arts/arts-music-theory-hook.ts` (~200 lines)
- Registry registration, parent displayName rename
- Zod schema widening (notation, interval_semitones, mode, key_signature)
- Test file: `test/unit/hooks-arts-music-theory.test.ts` (~30 tests)
**Estimated time:** 10-15 min
**Depends on:** Session A

### Recommended ordering

```
Session A (gate)  ──┬──→  Session C  ──→  Session D
                    │
                    └──→  Session H

Session B (independent, can run in parallel with A)

Session E (independent, can run at any time)

Session F1 (independent, can run at any time)

Session F2 (independent, can run at any time)

Session G (independent, can run at any time)
```

**Critical path:** A → C → D (MED sub-hooks depend on route generalization)

**Quick wins first:** B and E can ship immediately with zero prerequisites.

---

*Created: 2026-02-24*
