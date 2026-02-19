/**
 * STEM-CS Domain Enhancement Hook
 *
 * Domain-specific enhancement prompt fragments for computer science.
 * Assembled by master-enhance-base.ts into a complete prompt.
 *
 * Uses formattingAdditionalRules for code block HTML format requirement
 * and formattingFlagRules for syntax errors, non-idiomatic code, deprecated APIs.
 *
 * Extracted from enhance-stem-cs-v1.2.0.ts (monolithic reference).
 */

import type { EnhancementDomainHook, EnhanceFewShotExample } from '../types';
import { ENHANCE_STEM_CS_FEW_SHOT_EXAMPLES } from '../../enhancement/enhance-stem-cs-v1.2.0';

export const STEM_CS_ENHANCE_HOOK: EnhancementDomainHook = {
  domain: 'stem-cs',
  displayName: 'computer science',
  promptVersion: '2.0.0',

  expertiseDescription: `- Algorithms: sorting, searching, graph algorithms, dynamic programming, greedy
- Data structures: arrays, linked lists, trees, graphs, hash tables, heaps, tries
- Programming languages: Python, JavaScript/TypeScript, Java, C/C++, Go, Rust
- System design: distributed systems, databases, caching, load balancing
- Design patterns: creational, structural, behavioral (GoF patterns)
- Complexity analysis: Big-O, Big-Theta, Big-Omega, amortized analysis`,

  triageExampleReason:
    'existing notes contain O(n log n) complexity and edge case warning',

  contextSkipCriteria: `- STEM-CS-specific skip criteria for add_context:
  - Skip when existing_notes already contains: a complexity note (Big-O) OR a gotcha/edge case warning.
  - Skip when existing_notes already contain version-specific notes or expected output.`,

  tagsSkipCriteria: `- Skip criteria for add_tags:
  - Skip when card already has a language tag (e.g., \`stem-cs::python\`) AND a pattern/ds tag (e.g., \`stem-cs::ds::hash-table\`).
  - Skip when card already has 4+ relevant, well-structured \`stem-cs::\` namespaced tags.`,

  contextPriorityList: `1. **Time/space complexity**: Big-O analysis — e.g., "O(n log n) time, O(n) space. Worst case O(n^2) for already-sorted input."
2. **Common gotchas**: Edge cases and pitfalls — e.g., "Gotcha: off-by-one error when using <= vs <. Empty array input returns -1."
3. **Version notes**: Language version specifics — e.g., "Python 3.10+: match/case. Not available in 3.9."
4. **Expected output**: Concrete example result — e.g., "Example: mergeSort([3,1,2]) -> [1,2,3]"
5. **Related concepts**: Connected patterns — e.g., "Related: quicksort (also divide-and-conquer), heapsort (O(n log n) guaranteed)"`,

  contextGoodExamples: `- "O(n log n) avg/best, O(n^2) worst. Stable sort. Gotcha: requires O(n) extra space."
- "Gotcha: dict keys must be hashable (no lists). Use frozenset for set-of-sets."
- "O(1) amortized insert, O(n) worst case (resize). Related: open addressing vs chaining."
- "Python 3.10+: structural pattern matching. Earlier: use if/elif chains."`,

  contextBadExamples: `- "This is an important algorithm" (generic, unhelpful)
- Full paragraph explanations exceeding 200 characters
- Context that restates the code without adding recall value`,

  tagNamespace: 'stem-cs::',

  tagCategories: `- **Language**: \`stem-cs::python\`, \`stem-cs::javascript\`, \`stem-cs::typescript\`, \`stem-cs::java\`, \`stem-cs::cpp\`, \`stem-cs::go\`, \`stem-cs::rust\`
- **Complexity**: \`stem-cs::complexity::o-1\`, \`stem-cs::complexity::o-n\`, \`stem-cs::complexity::o-n-log-n\`, \`stem-cs::complexity::o-n-squared\`
- **Pattern**: \`stem-cs::pattern::singleton\`, \`stem-cs::pattern::observer\`, \`stem-cs::pattern::factory\`, \`stem-cs::pattern::divide-and-conquer\`, \`stem-cs::pattern::dp\`
- **Data structure**: \`stem-cs::ds::array\`, \`stem-cs::ds::linked-list\`, \`stem-cs::ds::tree\`, \`stem-cs::ds::graph\`, \`stem-cs::ds::hash-table\`, \`stem-cs::ds::heap\`, \`stem-cs::ds::trie\`, \`stem-cs::ds::stack\`, \`stem-cs::ds::queue\`
- **Topic**: \`stem-cs::topic::sorting\`, \`stem-cs::topic::searching\`, \`stem-cs::topic::system-design\`, \`stem-cs::topic::concurrency\`, \`stem-cs::topic::databases\``,

  tagGoodExamples: `- ["stem-cs::topic::sorting", "stem-cs::pattern::divide-and-conquer", "stem-cs::complexity::o-n-log-n"] for a merge sort card
- ["stem-cs::python", "stem-cs::ds::hash-table", "stem-cs::complexity::o-1"] for a Python dictionary card
- ["stem-cs::topic::system-design", "stem-cs::topic::databases"] for a database sharding card`,

  tagBadExamples: `- ["programming", "algorithm", "code"] (not namespaced)
- Tags without the \`stem-cs::\` prefix
- More than 4 tags
- Tags with spaces or uppercase`,

  formattingCssClasses: `- \`fc-front\`, \`fc-back\` — outermost wrappers
- \`fc-section\` — content block (combine with: fc-meaning, fc-code, fc-notes, fc-meta)
- \`fc-heading\`, \`fc-content\` — section label and body
- \`fc-tag\` — metadata chips`,

  formattingAdditionalRules: `IMPORTANT: Code blocks MUST use \`<pre><code class="language-{lang}">\` tags, NOT markdown fences. Anki WebView renders HTML natively.`,

  formattingFlagRules: `- **Syntax errors in code**: Flag broken code — e.g., note "Syntax issue: missing semicolons in JavaScript code" in context_notes.
- **Non-idiomatic code**: Flag style issues — e.g., note "Style: Python prefers snake_case, not camelCase for function names" in context_notes.
- **Deprecated APIs**: Flag version-specific issues — e.g., note "Deprecated: .then() chains — use async/await in modern JS" in context_notes.`,

  imageQueryGuidance: `- Generate a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture
- Must be English regardless of card language
- NEVER use single technical terms as queries (e.g., "recursion", "binary tree")
- For system concepts: describe the physical infrastructure or setup
- For algorithms: describe someone INTERACTING with a computer or diagram`,

  imageQueryNullConditions:
    '- Return null for code snippets, syntax rules, or pure logic',

  imageQueryExamples: `- Good: "programmer debugging code monitor", "network cables server room"
- Bad: "binary tree" (single term), "algorithm concept" (too generic)`,

  fewShotExamples:
    ENHANCE_STEM_CS_FEW_SHOT_EXAMPLES as unknown as EnhanceFewShotExample[],

  userMessageDomainLabel: 'computer science',
};
