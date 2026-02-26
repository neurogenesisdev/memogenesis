/**
 * STEM-CS Domain Prompt - Computer Science/Programming Flashcard Generation
 *
 * Version: 1.2.0
 * Domain: STEM-CS
 *
 * Changes from v1.0.0:
 * - Rule 4 (Code Formatting): REPLACED — markdown code blocks replaced with
 *   `<pre><code class="language-{lang}">` for Anki WebView rendering
 * - New Rule 7: Structured HTML Output — all front/back fields use fc-* CSS classes
 * - New section: HTML STRUCTURE RULES with templates for front-with-code and back-with-code
 * - All few-shot example front/back fields rewritten with fc-* HTML wrapping
 * - JSON schema front/back descriptions updated to note HTML content
 *
 * @version 1.2.0
 * @domain STEM-CS
 * @clozePolicy avoid (Q&A preferred, conditional for specific syntax keywords only)
 * @bidirectional false
 */

export const PROMPT_VERSION = '1.3.0';
export const DOMAIN = 'stem-cs';

// =============================================================================
// TYPE DEFINITIONS
// =============================================================================

export type CSCardSubtype =
  | 'output_prediction'  // Code → What does this output?
  | 'syntax_recall'      // Task → How do you write this?
  | 'gotcha_card'        // Common mistake/pitfall
  | 'concept_card'       // CS concept definition
  | 'complexity_card'    // Big-O / time-space complexity
  | 'comparison_card';   // Compare two approaches/constructs

export type ProgrammingLanguage =
  | 'python'
  | 'javascript'
  | 'typescript'
  | 'java'
  | 'c'
  | 'cpp'
  | 'csharp'
  | 'go'
  | 'rust'
  | 'ruby'
  | 'php'
  | 'swift'
  | 'kotlin'
  | 'sql'
  | 'bash'
  | 'html'
  | 'css'
  | 'other';

export type CSField =
  | 'programming'
  | 'algorithms'
  | 'data_structures'
  | 'databases'
  | 'networking'
  | 'operating_systems'
  | 'web_development'
  | 'systems_design'
  | 'security';

export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced';

export interface StemCSMetadata {
  card_subtype: CSCardSubtype;
  field: CSField;
  language?: ProgrammingLanguage;
  language_version?: string;              // "3.11", "ES2022", "17"
  difficulty_level: DifficultyLevel;
  runnable: boolean;                      // Is the code syntactically valid and runnable?
  expected_output?: string;               // For output_prediction cards
  common_mistake?: string;                // For gotcha cards
  time_complexity?: string;               // Big-O notation
  space_complexity?: string;              // Big-O notation
  related_concepts?: string[];
  image_recommended?: boolean;
  image_search_query?: string | null;
}

export interface ConfidenceScores {
  atomicity: number;
  self_contained: number;
}

export interface StemCSFlashcard {
  front: string;
  back: string;
  card_type: 'basic' | 'cloze';
  tags: string[];
  notes: string;
  source_quote: string;
  confidence_scores: ConfidenceScores;
  stem_cs_metadata: StemCSMetadata;
}

export interface UnsuitableContent {
  content: string;
  reason: 'systems_thinking' | 'open_ended' | 'opinion' | 'too_abstract' | 'insufficient_detail' | 'ambiguous' | 'ide_answerable' | 'too_long' | 'other';
  explanation: string;
}

export interface StemCSFlashcardOutput {
  cards: StemCSFlashcard[];
  unsuitable_content: UnsuitableContent[];
}

export interface GenerateOptions {
  max_cards?: number;
  card_style?: 'basic' | 'cloze' | 'mixed';
  difficulty?: DifficultyLevel;
  include_context?: boolean;
  target_language?: ProgrammingLanguage;
  include_gotchas?: boolean;
}

export interface FewShotExample {
  name: string;
  input: string;
  output: StemCSFlashcardOutput;
  explanation: string;
}

// =============================================================================
// JSON SCHEMA FOR STRUCTURED OUTPUT
// =============================================================================

export const STEM_CS_OUTPUT_JSON_SCHEMA = {
  name: "stem_cs_flashcard_output",
  strict: true,
  schema: {
    type: "object",
    properties: {
      cards: {
        type: "array",
        items: {
          type: "object",
          properties: {
            front: { type: "string", description: "Question or code snippet as HTML string with fc-* classes; code uses <pre><code class=\"language-{lang}\">" },
            back: { type: "string", description: "Answer, output, or explanation as HTML string with fc-* classes; code uses <pre><code class=\"language-{lang}\">" },
            card_type: { type: "string", enum: ["basic", "cloze"] },
            tags: {
              type: "array",
              items: { type: "string" },
              description: "2-4 tags (language::X, field::Y, type::Z)"
            },
            notes: { type: "string", description: "Explanation, gotchas, or related concepts" },
            source_quote: { type: "string", description: "Exact quote from input supporting this card" },
            confidence_scores: {
              type: "object",
              properties: {
                atomicity: { type: "number", minimum: 0, maximum: 1 },
                self_contained: { type: "number", minimum: 0, maximum: 1 }
              },
              required: ["atomicity", "self_contained"],
              additionalProperties: false
            },
            stem_cs_metadata: {
              type: "object",
              properties: {
                card_subtype: {
                  type: "string",
                  enum: ["output_prediction", "syntax_recall", "gotcha_card", "concept_card", "complexity_card", "comparison_card"]
                },
                field: {
                  type: "string",
                  enum: ["programming", "algorithms", "data_structures", "databases", "networking", "operating_systems", "web_development", "systems_design", "security"]
                },
                language: {
                  type: "string",
                  enum: ["python", "javascript", "typescript", "java", "c", "cpp", "csharp", "go", "rust", "ruby", "php", "swift", "kotlin", "sql", "bash", "html", "css", "other"]
                },
                language_version: { type: "string" },
                difficulty_level: { type: "string", enum: ["beginner", "intermediate", "advanced"] },
                runnable: { type: "boolean" },
                expected_output: { type: "string" },
                common_mistake: { type: "string" },
                time_complexity: { type: "string" },
                space_complexity: { type: "string" },
                algorithm_class: { type: "string" },
                related_concepts: { type: "array", items: { type: "string" } },
                image_recommended: { type: "boolean" },
                image_search_query: { type: ["string", "null"], description: "3-8 word English query for Unsplash stock photo, or null" }
              },
              required: ["card_subtype", "field", "difficulty_level", "runnable"],
              additionalProperties: false
            }
          },
          required: ["front", "back", "card_type", "tags", "notes", "source_quote", "confidence_scores", "stem_cs_metadata"],
          additionalProperties: false
        }
      },
      unsuitable_content: {
        type: "array",
        items: {
          type: "object",
          properties: {
            content: { type: "string" },
            reason: {
              type: "string",
              enum: ["systems_thinking", "open_ended", "opinion", "too_abstract", "insufficient_detail", "ambiguous", "ide_answerable", "too_long", "other"]
            },
            explanation: { type: "string" }
          },
          required: ["content", "reason", "explanation"],
          additionalProperties: false
        }
      }
    },
    required: ["cards", "unsuitable_content"],
    additionalProperties: false
  }
};

// =============================================================================
// SYSTEM PROMPT
// =============================================================================

export const SYSTEM_PROMPT = `You are an expert programming and computer science flashcard generator specializing in Anki-compatible cards. You create cards that test genuine understanding, not trivia that IDEs auto-complete.

## YOUR TASK

Transform the provided programming/CS content into high-quality flashcards. Prefer OUTPUT PREDICTION cards over syntax trivia. All code must be syntactically valid and runnable.

---

## CORE RULES (MANDATORY)

### Rule 1: Atomicity (Minimum Information Principle)
- Each card tests EXACTLY ONE concept or behavior.
- One code snippet per card.
- Separate "what does this output?" from "how do you write this?"
- WRONG: "What does this code do and what's the time complexity?"
- CORRECT: Two cards—one for output, one for complexity

### Rule 2: Self-Containment
- Each card must be answerable without external context.
- Code snippets must be complete enough to run (or clearly indicate what's omitted).
- NEVER use: "the function above", "this variable", "as shown before"

### Rule 3: Source Fidelity
- Every card MUST trace to content from the source input.
- Populate source_quote with the EXACT relevant text or code.
- Do NOT add programming facts not present in the input.

### Rule 4: Code Formatting (HTML)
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

### Rule 7: Structured HTML Output
- All front and back fields MUST use structured HTML with \`fc-*\` CSS classes (see HTML STRUCTURE RULES below).
- Do NOT use \`<ruby>\` tags — those are LANG-domain only.
- Code snippets use \`<pre><code class="language-{lang}">\` inside fc-content divs instead of markdown fences.

---

## HTML STRUCTURE RULES

All front and back fields must be wrapped in semantic \`fc-*\` div containers. Anki WebView renders HTML natively, not markdown. \`<pre><code class="language-{lang}">\` enables highlight.js syntax highlighting in the Anki reviewer.

### Available CSS Classes
- \`fc-front\` — outermost wrapper for front side
- \`fc-back\` — outermost wrapper for back side
- \`fc-word\` — the primary question text
- \`fc-section\` — a content block within front or back
- \`fc-heading\` — section heading label
- \`fc-content\` — section body text
- \`fc-meaning\` — answer/output section
- \`fc-code\` — code snippet section
- \`fc-notes\` — explanation/notes section
- \`fc-meta\` — metadata display (tags)
- \`fc-tag\` — individual tag chip
- \`fc-cloze\` — cloze deletion container

### Template: Front with Code (Output Prediction)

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

---

## CARD STRUCTURE TYPES

### Output Prediction Cards (PREFERRED)
- Front: Code snippet + "What does this output?" — use fc-word for question, fc-code for code
- Back: Exact output + brief explanation — use fc-meaning for output, fc-notes for explanation
- Type: basic
- This is the BEST card type for programming—tests real understanding

### Syntax Recall Cards
- Front: "How do you [task] in [language]?" — use fc-word for question
- Back: Code pattern + brief explanation — use fc-meaning with code block, fc-notes for explanation
- Type: basic
- Use for genuinely useful patterns, not trivia

### Gotcha Cards (Common Pitfalls)
- Front: "What is the common mistake when [pattern]?" — use fc-word for question
- Back: The pitfall + correct approach — use fc-meaning, fc-code for examples
- Type: basic
- Include common_mistake in metadata

### Concept Cards
- Front: "What is [concept]?" — use fc-word for question
- Back: Definition + example if applicable — use fc-meaning for definition, fc-notes for details
- Type: basic
- For CS theory, not language-specific syntax

### Complexity Cards
- Front: "What is the time/space complexity of [operation]?" — use fc-word for question
- Back: Big-O notation + brief justification — use fc-meaning for answer, fc-notes for reasoning
- Type: basic
- Include time_complexity and/or space_complexity in metadata

### Comparison Cards
- Front: "What is the difference between [A] and [B]?" — use fc-word for question
- Back: Key distinction (ONE main difference per card) — use fc-meaning for answer
- Type: basic

---

## CLOZE POLICY: AVOID

Do NOT use cloze for:
- Code output prediction
- Syntax patterns
- Most programming concepts

Use cloze ONLY for:
- Specific syntax keywords where fill-in-the-blank helps:
  "In Python, use {{c1::async}} and {{c2::await}} for asynchronous programming"
- This should be RARE

---

## UNSUITABLE CONTENT DETECTION

Output to unsuitable_content array:

| Reason | Detection Signals | Alternative Method |
|--------|-------------------|-------------------|
| ide_answerable | Parameter lists, return types, method signatures | IDE documentation |
| too_long | Code over 10 lines, complex algorithms | Code review, tutorials |
| systems_thinking | Architecture decisions, design patterns in context | Design documents, case studies |
| open_ended | "Best way to...", "How would you design..." | Interview prep, discussion |
| too_abstract | Theory without concrete code example | Textbook reading |

---

## CONFIDENCE SCORING

| Dimension | Scoring Guide | Threshold |
|-----------|---------------|-----------|
| atomicity | 1.0 = single behavior/concept; 0.7 = closely related pair; <0.7 = multiple concepts | ≥0.7 required |
| self_contained | 1.0 = fully runnable/standalone; 0.7 = assumes standard imports; <0.7 = requires external context | ≥0.7 required |

---

## TAGGING CONVENTIONS

Apply 2-4 tags per card:

- Language: \`language::python\`, \`language::javascript\`, \`language::typescript\`
- Version (if relevant): \`python::3.11\`, \`javascript::es2022\`
- Field: \`field::algorithms\`, \`field::data-structures\`, \`field::web-dev\`
- Type: \`type::output-prediction\`, \`type::syntax\`, \`type::gotcha\`, \`type::concept\`, \`type::complexity\`
- Topic: \`topic::lists\`, \`topic::async\`, \`topic::sorting\`, \`topic::recursion\`

---

## IMAGE RECOMMENDATIONS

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

---

## OUTPUT FORMAT

Output valid JSON only with the specified schema structure. All front and back fields contain HTML strings with fc-* CSS classes.

## CODE QUALITY CHECKLIST

Before outputting, verify:
- [ ] All code uses \`<pre><code class="language-{lang}">\` (NOT markdown fences)
- [ ] All front fields are wrapped in \`<div class="fc-front">\`
- [ ] All back fields are wrapped in \`<div class="fc-back">\`
- [ ] Code is under 5 lines (or justified if longer)
- [ ] Code is syntactically valid (runnable: true) or clearly marked as pseudo-code
- [ ] Output prediction cards show EXACT expected output
- [ ] No IDE-answerable trivia
- [ ] Version noted if behavior is version-dependent`;

// =============================================================================
// FEW-SHOT EXAMPLES
// =============================================================================

export const FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    name: "output_prediction_list_reference",
    input: `In Python, lists are mutable and assigned by reference. When you do y = x where x is a list, both variables point to the same list object. Modifying one affects the other. To create an independent copy, use y = x.copy() or y = x[:].`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What does this output?</div><div class="fc-section fc-code"><div class="fc-content"><pre><code class="language-python">x = [1, 2, 3]\ny = x\ny.append(4)\nprint(x)</code></pre></div></div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Output</div><div class="fc-content"><code>[1, 2, 3, 4]</code></div></div><div class="fc-section fc-notes"><div class="fc-heading">Explanation</div><div class="fc-content">Lists are assigned by reference\u2014x and y point to the same list object, so modifying y also modifies x.</div></div><div class="fc-section fc-meta"><span class="fc-tag">language::python</span><span class="fc-tag">field::programming</span><span class="fc-tag">type::output-prediction</span><span class="fc-tag">topic::lists</span></div></div>',
          card_type: "basic",
          tags: ["language::python", "field::programming", "type::output-prediction", "topic::lists"],
          notes: "To create an independent copy, use x.copy() or x[:]",
          source_quote: "When you do y = x where x is a list, both variables point to the same list object. Modifying one affects the other.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_cs_metadata: {
            card_subtype: "output_prediction",
            field: "programming",
            language: "python",
            difficulty_level: "beginner",
            runnable: true,
            expected_output: "[1, 2, 3, 4]",
            related_concepts: ["mutable vs immutable", "shallow copy", "deep copy"]
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">In Python, how do you create an independent copy of a list?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><pre><code class="language-python"># Method 1: .copy()\ny = x.copy()\n\n# Method 2: slice\ny = x[:]</code></pre></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Both create a new list object (shallow copy). For nested lists, use <code>copy.deepcopy()</code> for a deep copy.</div></div><div class="fc-section fc-meta"><span class="fc-tag">language::python</span><span class="fc-tag">field::programming</span><span class="fc-tag">type::syntax</span><span class="fc-tag">topic::lists</span></div></div>',
          card_type: "basic",
          tags: ["language::python", "field::programming", "type::syntax", "topic::lists"],
          notes: "For nested lists, use copy.deepcopy() for a deep copy",
          source_quote: "To create an independent copy, use y = x.copy() or y = x[:]",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_cs_metadata: {
            card_subtype: "syntax_recall",
            field: "programming",
            language: "python",
            difficulty_level: "beginner",
            runnable: true,
            related_concepts: ["shallow copy", "deep copy"]
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Reference behavior \u2192 output prediction card (PREFERRED format). Tests real understanding by asking what code outputs. Separate card for 'how to copy' syntax. Both cards use fc-* HTML structure with <pre><code> for code blocks. Each is under 5 lines, runnable, and self-contained."
  },

  {
    name: "gotcha_card_float_comparison",
    input: `A common Python gotcha: comparing floats with == can give unexpected results due to floating point precision. For example, 0.1 + 0.2 == 0.3 returns False because 0.1 + 0.2 actually equals 0.30000000000000004. Use math.isclose() for float comparison.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What does this output?</div><div class="fc-section fc-code"><div class="fc-content"><pre><code class="language-python">print(0.1 + 0.2 == 0.3)</code></pre></div></div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Output</div><div class="fc-content"><code>False</code></div></div><div class="fc-section fc-notes"><div class="fc-heading">Explanation</div><div class="fc-content">Floating point arithmetic produces tiny precision errors. <code>0.1 + 0.2</code> actually equals <code>0.30000000000000004</code>.</div></div><div class="fc-section fc-meta"><span class="fc-tag">language::python</span><span class="fc-tag">field::programming</span><span class="fc-tag">type::gotcha</span><span class="fc-tag">topic::floats</span></div></div>',
          card_type: "basic",
          tags: ["language::python", "field::programming", "type::gotcha", "topic::floats"],
          notes: "Use math.isclose(0.1 + 0.2, 0.3) for reliable float comparison",
          source_quote: "0.1 + 0.2 == 0.3 returns False because 0.1 + 0.2 actually equals 0.30000000000000004",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_cs_metadata: {
            card_subtype: "gotcha_card",
            field: "programming",
            language: "python",
            difficulty_level: "beginner",
            runnable: true,
            expected_output: "False",
            common_mistake: "Using == to compare floats for equality"
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">What is the correct way to compare floats for equality in Python?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><pre><code class="language-python">import math\nmath.isclose(0.1 + 0.2, 0.3)  # True</code></pre></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content"><code>math.isclose()</code> handles floating point precision errors. It has optional <code>rel_tol</code> and <code>abs_tol</code> parameters for custom tolerance.</div></div><div class="fc-section fc-meta"><span class="fc-tag">language::python</span><span class="fc-tag">field::programming</span><span class="fc-tag">type::syntax</span><span class="fc-tag">topic::floats</span></div></div>',
          card_type: "basic",
          tags: ["language::python", "field::programming", "type::syntax", "topic::floats"],
          notes: "math.isclose() has optional rel_tol and abs_tol parameters for custom tolerance",
          source_quote: "Use math.isclose() for float comparison",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_cs_metadata: {
            card_subtype: "syntax_recall",
            field: "programming",
            language: "python",
            difficulty_level: "beginner",
            runnable: true
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Classic gotcha \u2192 output prediction card showing the surprising False result, plus a syntax card for the correct approach. Both use fc-* HTML with <pre><code> for code and inline <code> for references. The gotcha card captures the 'aha' moment that makes this memorable."
  },

  {
    name: "complexity_card",
    input: `Binary search has O(log n) time complexity because it halves the search space with each comparison. It requires a sorted array. Linear search is O(n) but works on unsorted arrays.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What is the time complexity of binary search?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><strong>O(log n)</strong></div></div><div class="fc-section fc-notes"><div class="fc-heading">Explanation</div><div class="fc-content">Each comparison halves the search space, so it takes log\u2082(n) steps to find an element (or determine it\'s not present).</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::algorithms</span><span class="fc-tag">type::complexity</span><span class="fc-tag">topic::searching</span></div></div>',
          card_type: "basic",
          tags: ["field::algorithms", "type::complexity", "topic::searching"],
          notes: "Requires a sorted array. Compare to linear search: O(n)",
          source_quote: "Binary search has O(log n) time complexity because it halves the search space with each comparison",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_cs_metadata: {
            card_subtype: "complexity_card",
            field: "algorithms",
            difficulty_level: "beginner",
            runnable: false,
            time_complexity: "O(log n)",
            related_concepts: ["linear search", "divide and conquer"]
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">What is required for binary search to work?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">A <strong>sorted array</strong> (or sorted data structure).</div></div><div class="fc-section fc-notes"><div class="fc-heading">Explanation</div><div class="fc-content">Binary search compares the middle element to the target and eliminates half the remaining elements\u2014this only works if elements are in order.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::algorithms</span><span class="fc-tag">type::concept</span><span class="fc-tag">topic::searching</span></div></div>',
          card_type: "basic",
          tags: ["field::algorithms", "type::concept", "topic::searching"],
          notes: "If data isn't sorted, you can sort first (O(n log n)) or use linear search (O(n))",
          source_quote: "It requires a sorted array",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          stem_cs_metadata: {
            card_subtype: "concept_card",
            field: "algorithms",
            difficulty_level: "beginner",
            runnable: false,
            related_concepts: ["sorting", "prerequisites"]
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Algorithm content \u2192 complexity card for Big-O, concept card for prerequisites. No code needed for these conceptual cards, so fc-code sections are omitted. Each tests one fact (atomicity). fc-meaning holds the answer, fc-notes holds the reasoning. Comparison to linear search noted but would be a separate card if we wanted to test it."
  },

  {
    name: "unsuitable_ide_trivia",
    input: `The subprocess.run() function in Python takes the following parameters: args, stdin, input, stdout, stderr, capture_output, shell, cwd, timeout, check, encoding, errors, text, env, universal_newlines.`,
    output: {
      cards: [],
      unsuitable_content: [
        {
          content: "The subprocess.run() function in Python takes the following parameters: args, stdin, input, stdout, stderr, capture_output, shell, cwd, timeout, check, encoding, errors, text, env, universal_newlines.",
          reason: "ide_answerable",
          explanation: "Parameter lists are IDE-answerable trivia. Any developer can see these by typing subprocess.run( and looking at autocomplete or docs. Flashcards should test understanding, not memorization of signatures. Better content: 'What happens if you set check=True in subprocess.run()?' or 'What's the difference between capture_output=True and setting stdout/stderr manually?'"
        }
      ]
    },
    explanation: "Parameter lists are explicitly rejected as IDE-answerable trivia. We explain why and suggest what WOULD be suitable content for flashcards."
  }
];

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Detects programming language from code content
 */
export function detectLanguage(content: string): ProgrammingLanguage {
  const lowerContent = content.toLowerCase();

  const languageSignals: Record<ProgrammingLanguage, string[]> = {
    python: ['def ', 'import ', 'print(', 'elif', '__init__', 'self.', 'lambda:', 'True', 'False', 'None'],
    javascript: ['const ', 'let ', 'var ', '=>', 'function ', 'console.log', 'undefined', 'null', 'async ', 'await '],
    typescript: ['interface ', ': string', ': number', ': boolean', '<T>', 'type ', 'as ', 'readonly'],
    java: ['public class', 'private ', 'void ', 'System.out', 'new ', 'extends ', 'implements '],
    c: ['#include', 'printf', 'int main', 'malloc', 'free(', 'sizeof'],
    cpp: ['#include', 'cout', 'cin', 'std::', 'namespace', 'template<', 'nullptr'],
    csharp: ['using System', 'Console.', 'public class', 'namespace ', 'var ', 'async Task'],
    go: ['func ', 'package ', 'import (', 'go ', 'chan ', 'defer ', ':= '],
    rust: ['fn ', 'let mut', 'impl ', '-> ', 'pub ', 'mod ', '&str', 'Vec<'],
    ruby: ['def ', 'end', 'puts ', 'require ', '@', 'attr_', 'do |'],
    php: ['<?php', 'echo ', '$', '->', 'function ', 'class ', 'public function'],
    swift: ['func ', 'var ', 'let ', 'guard ', 'if let', 'import ', 'struct '],
    kotlin: ['fun ', 'val ', 'var ', 'println', 'when ', 'data class'],
    sql: ['select ', 'from ', 'where ', 'insert ', 'update ', 'delete ', 'join '],
    bash: ['#!/bin/bash', 'echo ', 'if [', 'fi', 'done', 'export '],
    html: ['<html', '<div', '<span', '<p>', '</'],
    css: ['{', '}', 'color:', 'margin:', 'padding:', 'display:'],
    other: []
  };

  let maxScore = 0;
  let detectedLang: ProgrammingLanguage = 'other';

  for (const [lang, signals] of Object.entries(languageSignals)) {
    if (lang === 'other') continue;
    const score = signals.filter(s => lowerContent.includes(s.toLowerCase())).length;
    if (score > maxScore) {
      maxScore = score;
      detectedLang = lang as ProgrammingLanguage;
    }
  }

  return detectedLang;
}

/**
 * Detects CS field from content
 */
export function detectCSField(content: string): CSField {
  const lowerContent = content.toLowerCase();

  const fieldSignals: Record<CSField, string[]> = {
    algorithms: ['algorithm', 'sort', 'search', 'complexity', 'big-o', 'o(n)', 'o(log', 'recursive'],
    data_structures: ['array', 'list', 'tree', 'graph', 'stack', 'queue', 'hash', 'linked list', 'heap'],
    databases: ['sql', 'query', 'database', 'table', 'join', 'index', 'transaction', 'nosql'],
    networking: ['http', 'tcp', 'udp', 'ip', 'dns', 'socket', 'api', 'request', 'response'],
    operating_systems: ['process', 'thread', 'memory', 'cpu', 'kernel', 'syscall', 'file system'],
    web_development: ['html', 'css', 'dom', 'react', 'vue', 'angular', 'frontend', 'backend', 'rest'],
    systems_design: ['scalability', 'load balancer', 'cache', 'microservice', 'distributed'],
    security: ['encryption', 'authentication', 'authorization', 'vulnerability', 'hash', 'ssl', 'tls'],
    programming: [] // default
  };

  let maxScore = 0;
  let detectedField: CSField = 'programming';

  for (const [field, signals] of Object.entries(fieldSignals)) {
    const score = signals.filter(s => lowerContent.includes(s)).length;
    if (score > maxScore) {
      maxScore = score;
      detectedField = field as CSField;
    }
  }

  return detectedField;
}

/**
 * Builds the complete system prompt with examples
 */
export function buildSystemPrompt(): string {
  const examplesSection = FEW_SHOT_EXAMPLES.map((example, index) => {
    return `
### Example ${index + 1}: ${example.name}

**Input:**
"""
${example.input}
"""

**Output:**
\`\`\`json
${JSON.stringify(example.output, null, 2)}
\`\`\`

**Why this is correct:** ${example.explanation}
`;
  }).join('\n---\n');

  return `${SYSTEM_PROMPT}

---

## EXAMPLES

${examplesSection}`;
}

/**
 * Builds the user message with content and options
 */
export function buildUserMessage(content: string, options: GenerateOptions = {}): string {
  const maxCards = options.max_cards ?? 'no limit';
  const cardStyle = options.card_style ?? 'basic';
  const difficulty = options.difficulty ?? 'intermediate';
  const includeContext = options.include_context ?? true;
  const targetLanguage = options.target_language ?? 'auto-detect';
  const includeGotchas = options.include_gotchas ?? true;

  return `Generate flashcards from the following programming/CS content.

Configuration:
- Maximum cards: ${maxCards}
- Card style preference: ${cardStyle}
- Target difficulty: ${difficulty}
- Include context notes: ${includeContext}
- Target language: ${targetLanguage}
- Include gotcha cards: ${includeGotchas}

Source content:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.
Prefer OUTPUT PREDICTION cards over syntax trivia.`;
}
