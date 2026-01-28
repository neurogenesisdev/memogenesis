# Prompt Templates

BLOCKED: Awaiting domain taxonomy and prompting research.

## Planned Structure
Each domain gets its own versioned prompt file:
- `factual-v1.0.0.ts`
- `conceptual-v1.0.0.ts`
- `procedural-v1.0.0.ts`
- etc.

## File Format
```typescript
export const PROMPT_VERSION = '1.0.0';
export const DOMAIN = 'factual';
export const SYSTEM_PROMPT = `...`;
export const FEW_SHOT_EXAMPLES = [...];
```

## Research Inputs Needed
- Domain-specific card structure conventions
- Quality criteria per domain
- Few-shot examples demonstrating ideal output
- Edge cases and failure modes to guard against
