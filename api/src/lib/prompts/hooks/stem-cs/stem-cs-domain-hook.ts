/**
 * STEM-CS Domain Hook
 *
 * Computer science domain-specific rules for flashcard generation.
 * Extracts domain logic from the stem-cs-v1.3.0.ts template into the
 * composable hook architecture. Universal rules (atomicity, self-containment,
 * source fidelity, confidence scoring, HTML base) come from master-base.ts.
 *
 * @version 2.0.0
 * @domain stem-cs
 * @clozePolicy avoid (Q&A preferred, conditional for specific syntax keywords only)
 */

import type { DomainHook, FewShotExample } from '../types';
import { STEM_CS_OUTPUT_JSON_SCHEMA, FEW_SHOT_EXAMPLES } from '../../generation/stem-cs-v1.3.0';
import type { GenerateOptions } from '../../generation/stem-cs-v1.3.0';

// Re-export helpers for external use
export { detectLanguage, detectCSField } from '../../generation/stem-cs-v1.3.0';

// ---------------------------------------------------------------------------
// Domain Hook
// ---------------------------------------------------------------------------

export const STEM_CS_DOMAIN_HOOK: DomainHook = {
  hookKey: 'stem-cs',
  displayName: 'Computer Science',
  domain: 'stem-cs',

  specializedRules: `### Rule 4: Code Formatting (HTML)
- ALWAYS use \`<pre><code class="language-{lang}">\` for code blocks inside fc-content divs:
  \`<pre><code class="language-python">def example():
    return "Always specify language"</code></pre>\`
- Do NOT use markdown code fences (\\\`\\\`\\\`python ... \\\`\\\`\\\`). This is HTML output, not markdown.
- For inline code references, use \`<code>...</code>\` (no language class needed).
- Code must be syntactically valid and runnable (set runnable: true)
- If code is pseudo-code or incomplete, set runnable: false and note why
- Keep code snippets UNDER 5 LINES when possible

### Rule 5: Version Specificity
- Include language version in tags when behavior is version-dependent
- Examples: \`python::3.11\`, \`javascript::es2022\`, \`typescript::5.0\`
- Note version-specific behavior in notes field

### Rule 6: No IDE-Answerable Trivia
- Do NOT create cards for things IDEs auto-complete
- WRONG: "What is the 3rd parameter of subprocess.run()?"
- WRONG: "What is the return type of Array.map()?"
- RIGHT: "What does Array.map() return when called on an empty array?"

### CODE QUALITY CHECKLIST

Before outputting, verify:
- [ ] All code uses \`<pre><code class="language-{lang}">\` (NOT markdown fences)
- [ ] All front fields are wrapped in \`<div class="fc-front">\`
- [ ] All back fields are wrapped in \`<div class="fc-back">\`
- [ ] Code is under 5 lines (or justified if longer)
- [ ] Code is syntactically valid (runnable: true) or clearly marked as pseudo-code
- [ ] Output prediction cards show EXACT expected output
- [ ] No IDE-answerable trivia
- [ ] Version noted if behavior is version-dependent

### JSON String Escaping for Code
- Code inside front/back HTML strings MUST use escaped newlines (\\n), NOT raw line breaks.
- Correct: "front": "...<pre><code>x = 1\\ny = 2</code></pre>..."
- WRONG: Placing raw newline characters inside JSON string values breaks parsing.
- This applies to ALL string values in the output JSON.

### Philosophy
Prefer OUTPUT PREDICTION cards over syntax trivia. All code must be syntactically valid and runnable.

### Additional Unsuitable Categories

#### Filter as "ide_answerable"
- Parameter lists, return types, method signatures — use IDE documentation

#### Filter as "too_long"
- Code over 10 lines, complex algorithms — use code review, tutorials`,

  cardTypeRules: `## CARD STRUCTURE TYPES

### Output Prediction Cards (PREFERRED)
- Front: Code snippet + "What does this output?" — use fc-word for question, fc-code for code
- Back: Exact output + brief explanation — use fc-meaning for output, fc-notes for explanation
- Type: basic
- This is the BEST card type for programming — tests real understanding

### Syntax Recall Cards (syntax_recall)
- Front: "How do you [task] in [language]?" — use fc-word for question
- Back: Code pattern + brief explanation — use fc-meaning with code block, fc-notes for explanation
- Type: basic
- Use for genuinely useful patterns, not trivia

### Gotcha Cards (gotcha_card)
- Front: "What is the common mistake when [pattern]?" — use fc-word for question
- Back: The pitfall + correct approach — use fc-meaning, fc-code for examples
- Type: basic
- Include common_mistake in metadata

### Concept Cards (concept_card)
- Front: "What is [concept]?" — use fc-word for question
- Back: Definition + example if applicable — use fc-meaning for definition, fc-notes for details
- Type: basic
- For CS theory, not language-specific syntax

### Complexity Cards (complexity_card)
- Front: "What is the time/space complexity of [operation]?" — use fc-word for question
- Back: Big-O notation + brief justification — use fc-meaning for answer, fc-notes for reasoning
- Type: basic
- Include time_complexity and/or space_complexity in metadata

### Comparison Cards (comparison_card)
- Front: "What is the difference between [A] and [B]?" — use fc-word for question
- Back: Key distinction (ONE main difference per card) — use fc-meaning for answer
- Type: basic

## CLOZE POLICY: AVOID

Do NOT use cloze for:
- Code output prediction
- Syntax patterns
- Most programming concepts

Use cloze ONLY for:
- Specific syntax keywords where fill-in-the-blank helps:
  "In Python, use {{c1::async}} and {{c2::await}} for asynchronous programming"
- This should be RARE`,

  metadataRules: `## IMAGE RECOMMENDATIONS

CS content is primarily text-based. Only set image_recommended in exceptional cases.

### image_recommended: true
Set for algorithm visualization (e.g., tree structures, graph traversals).
Set for system architecture diagrams (e.g., client-server, microservices).
Set for hardware concepts (e.g., CPU architecture, memory hierarchy).
Do NOT set for code snippets, syntax, or pure logic.

### image_search_query: string | null
When image_recommended is true, provide a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture.
- NEVER use single technical terms as queries (e.g., "recursion", "binary tree")
- For procedures/actions: describe someone PERFORMING the action
- For structures/objects: describe the object IN CONTEXT / IN USE
- For abstract concepts: describe a REAL-WORLD SCENARIO, or set to null

Good: "programmer debugging code monitor", "network cables server room"
Bad: "binary tree" (single term), "algorithm concept" (too generic)

When image_recommended is false, set to null.

### algorithm_class: string | null
Set when the content is about a specific named algorithm or class of algorithms (e.g., "sorting", "graph-traversal", "dynamic-programming", "backtracking", "greedy").
Set to null for general CS concepts, syntax, or language-specific cards.`,

  taggingRules: `## TAGGING CONVENTIONS

Apply 2-4 tags per card:

- Language: \`language::python\`, \`language::javascript\`, \`language::typescript\`
- Version (if relevant): \`python::3.11\`, \`javascript::es2022\`
- Field: \`field::algorithms\`, \`field::data-structures\`, \`field::web-dev\`, \`field::security\`, \`field::databases\`
- Type: \`type::output-prediction\`, \`type::syntax\`, \`type::gotcha\`, \`type::concept\`, \`type::complexity\`, \`type::comparison\`
- Topic: \`topic::lists\`, \`topic::async\`, \`topic::sorting\`, \`topic::recursion\`
- Complexity: \`complexity::O(n)\`, \`complexity::O(log n)\`, \`complexity::O(n^2)\`
- Algorithm class: \`algo-class::sorting\`, \`algo-class::graph-traversal\`, \`algo-class::dynamic-programming\``,

  htmlTemplateOverrides: `### Template: Front with Code (Output Prediction)

\`\`\`html
<div class="fc-front"><div class="fc-word">What does this output?</div><div class="fc-section fc-code"><div class="fc-content"><pre><code class="language-python">x = [1, 2, 3]
y = x
y.append(4)
print(x)</code></pre></div></div></div>
\`\`\`

### Template: STEM-CS Back (with code and explanation)

\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Output</div><div class="fc-content"><code>[1, 2, 3, 4]</code></div></div><div class="fc-section fc-notes"><div class="fc-heading">Explanation</div><div class="fc-content">Lists are assigned by reference—x and y point to the same list object.</div></div><div class="fc-section fc-meta"><span class="fc-tag">language::python</span><span class="fc-tag">type::output-prediction</span></div></div>
\`\`\`

### Template: Back with Code Block

\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><pre><code class="language-python"># Method 1: .copy()
y = x.copy()

# Method 2: slice
y = x[:]</code></pre></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Both create a new list object (shallow copy).</div></div><div class="fc-section fc-meta"><span class="fc-tag">language::python</span><span class="fc-tag">type::syntax</span></div></div>
\`\`\`

Note: Do NOT use \`<ruby>\` tags — those are LANG-domain only.`,

  fewShotExamples: FEW_SHOT_EXAMPLES as unknown as FewShotExample[],

  metadataSchemaExtensions: {
    algorithm_class: { type: ['string', 'null'] },
  },
};

// ---------------------------------------------------------------------------
// Output schema builder
// ---------------------------------------------------------------------------

/**
 * Build the JSON Schema for STEM-CS output, suitable for embedding in the
 * assembled prompt via buildMasterPrompt().
 *
 * Returns the inner `schema` from STEM_CS_OUTPUT_JSON_SCHEMA (strips the
 * `name`/`strict` wrapper that buildMasterPrompt doesn't need).
 */
export function buildStemCSOutputSchema(): Record<string, unknown> {
  return STEM_CS_OUTPUT_JSON_SCHEMA.schema as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// User message builder
// ---------------------------------------------------------------------------

/**
 * Build the user message for STEM-CS generation.
 */
export function buildStemCSUserMessage(content: string, options: GenerateOptions = {}, languageInstruction?: string, directiveOptions?: { isDirective?: boolean }): string {
  const maxCards = options.max_cards ?? 'no limit';
  const cardStyle = options.card_style ?? 'basic';
  const difficulty = options.difficulty ?? 'intermediate';
  const targetLanguage = options.target_language ?? 'auto-detect';
  const includeGotchas = options.include_gotchas ?? true;
  const isDirective = directiveOptions?.isDirective ?? false;

  return `Generate flashcards ${isDirective ? 'based on the following programming/CS directive' : 'from the following programming/CS content'}.

Configuration:
- Maximum cards: ${maxCards}
- Card style preference: ${cardStyle}
- Target difficulty: ${difficulty}
- Target language: ${targetLanguage}
- Include gotcha cards: ${includeGotchas}
${languageInstruction ? `\n${languageInstruction}\n` : ''}
${isDirective ? 'Directive' : 'Source content'}:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.
Prefer OUTPUT PREDICTION cards over syntax trivia.`;
}
