# Prompt Templates

Versioned prompt templates organized by action type.

## Directory Structure

```
prompts/
├── generation/               # Card generation prompts (9 domains)
│   ├── index.ts              # Registry: getGenerationConfig()
│   ├── general-v1.2.0.ts
│   ├── med-v1.2.0.ts
│   ├── stem-m-v1.2.0.ts
│   ├── stem-cs-v1.2.0.ts
│   ├── stem-cs-v1.3.0.ts
│   ├── fin-v1.2.0.ts
│   ├── law-v1.2.0.ts
│   ├── arts-v1.2.0.ts
│   ├── skill-v1.2.0.ts
│   └── mem-v1.2.0.ts
├── enhancement/              # Card enhancement prompts (10 domains + fallback)
│   ├── index.ts              # Registry: getEnhancementConfig()
│   ├── enhance-v1.2.0.ts    # Generic fallback
│   ├── enhance-lang-v1.2.0.ts
│   ├── enhance-general-v1.2.0.ts
│   ├── enhance-med-v1.2.0.ts
│   ├── enhance-stem-m-v1.2.0.ts
│   ├── enhance-stem-cs-v1.2.0.ts
│   ├── enhance-fin-v1.2.0.ts
│   ├── enhance-law-v1.2.0.ts
│   ├── enhance-arts-v1.2.0.ts
│   ├── enhance-skill-v1.2.0.ts
│   └── enhance-mem-v1.2.0.ts
├── hooks/                    # Hook-based prompt architecture (LANG domain)
│   ├── types.ts              # DomainHook, LangHook, FewShotExample
│   ├── detection.ts          # Unicode-block language detectors
│   ├── master-base.ts        # Universal SRS rules, buildMasterPrompt()
│   ├── hook-registry.ts      # getHook(), getHookOptionsForUI()
│   └── lang/                 # LANG domain hook + sub-hooks
│       ├── lang-domain-hook.ts
│       ├── ja.ts             # Japanese sub-hook (furigana, JLPT)
│       └── default.ts        # CEFR default sub-hook
└── README.md                 # This file
```

## Conventions

- **Versioned files**: `{action}[-{domain}]-v{semver}.ts`
- **Never edit in-place** — increment version for changes
- **Exports**: `buildSystemPrompt()`, `buildUserMessage()`, `PROMPT_VERSION`
- **Registry pattern**: Route handlers import from `generation/index.ts` or `enhancement/index.ts`, not individual prompt files

## LANG Domain

LANG generation uses the **hook system** (`hooks/`), not the generation registry. The hook system composes prompts from: master base (universal SRS rules) + domain hook (language-universal) + sub-hook (script-specific like JA or CEFR default).

All other domains use the generation registry in `generation/index.ts`.
