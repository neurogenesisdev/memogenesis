/**
 * LAW Domain Prompt - Legal Flashcard Generation
 *
 * Version: 1.2.0
 *
 * Changes from v1.0.0:
 * - Rule 7: Structured HTML Output — all front/back fields use fc-* CSS classes
 * - New section: "HTML STRUCTURE RULES" with templates for all LAW card types
 * - All few-shot examples updated with fc-* HTML structure
 * - No <ruby> tags — those are LANG-domain only
 *
 * @version 1.2.0
 * @domain LAW
 * @clozePolicy preferred (Cloze Overlapper for ordered element lists)
 * @bidirectional false
 */

export const PROMPT_VERSION = '1.3.0';
export const DOMAIN = 'law';

// =============================================================================
// TYPE DEFINITIONS
// =============================================================================

export type LawCardSubtype =
  | 'rule_elements'      // Rule → numbered elements
  | 'case_holding'       // Case name → holding (NOT reasoning)
  | 'statute_card'       // Statute → key provisions
  | 'definition_card'    // Legal term → definition
  | 'test_card'          // Legal test → elements/factors
  | 'distinction_card'   // Distinguish two similar concepts
  | 'jurisdiction_card'; // Jurisdiction-specific rule

export type LawField =
  | 'constitutional'
  | 'criminal'
  | 'civil_procedure'
  | 'contracts'
  | 'torts'
  | 'property'
  | 'evidence'
  | 'criminal_procedure'
  | 'administrative'
  | 'corporate'
  | 'tax'
  | 'family'
  | 'trusts_estates'
  | 'professional_responsibility'
  | 'international';

export type RuleType = 'statute' | 'case_law' | 'regulation' | 'common_law' | 'constitutional';

export type Jurisdiction =
  | 'federal'
  | 'state'
  | 'majority'
  | 'minority'
  | 'mbe'           // Multistate Bar Exam (default rules)
  | 'restatement'
  | 'ucc'
  | 'international'
  | string;         // Specific state: "california", "new_york", etc.

export type DifficultyLevel = '1L' | '2L_3L' | 'bar_prep' | 'practice';

export interface LawMetadata {
  card_subtype: LawCardSubtype;
  field: LawField;
  difficulty_level: DifficultyLevel;
  rule_type?: RuleType;
  jurisdiction: Jurisdiction;
  citation?: string;                    // *Case Name*, Vol. Reporter Page (Year)
  elements?: string[];                  // Numbered elements of rule/test
  majority_rule?: boolean;              // Is this the majority rule?
  minority_rule?: string;               // Note minority rule if different
  related_rules?: string[];
  bar_tested?: boolean;                 // High-yield for bar exam
  mnemonic?: string;                    // Memory aid if applicable
  image_recommended?: boolean;
  image_search_query?: string | null;
}

export interface ConfidenceScores {
  atomicity: number;
  self_contained: number;
}

export interface LawFlashcard {
  front: string;
  back: string;
  card_type: 'basic' | 'cloze';
  tags: string[];
  notes: string;
  source_quote: string;
  confidence_scores: ConfidenceScores;
  law_metadata: LawMetadata;
}

export interface UnsuitableContent {
  content: string;
  reason: 'systems_thinking' | 'open_ended' | 'opinion' | 'too_abstract' | 'insufficient_detail' | 'ambiguous' | 'policy_argument' | 'other';
  explanation: string;
}

export interface LawFlashcardOutput {
  cards: LawFlashcard[];
  unsuitable_content: UnsuitableContent[];
}

export interface GenerateOptions {
  max_cards?: number;
  card_style?: 'basic' | 'cloze' | 'mixed';
  difficulty?: DifficultyLevel;
  include_context?: boolean;
  jurisdiction?: Jurisdiction;
  include_citations?: boolean;
  bar_focus?: boolean;
}

export interface FewShotExample {
  name: string;
  input: string;
  output: LawFlashcardOutput;
  explanation: string;
}

// =============================================================================
// JSON SCHEMA FOR STRUCTURED OUTPUT
// =============================================================================

export const LAW_OUTPUT_JSON_SCHEMA = {
  name: "law_flashcard_output",
  strict: true,
  schema: {
    type: "object",
    properties: {
      cards: {
        type: "array",
        items: {
          type: "object",
          properties: {
            front: { type: "string", description: "Question or rule name as an HTML string with fc-* CSS classes" },
            back: { type: "string", description: "Answer with elements or holding as an HTML string with fc-* CSS classes" },
            card_type: { type: "string", enum: ["basic", "cloze"] },
            tags: {
              type: "array",
              items: { type: "string" },
              description: "2-4 tags (field::X, jurisdiction::Y, type::Z)"
            },
            notes: { type: "string", description: "Context, exceptions, or related rules" },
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
            law_metadata: {
              type: "object",
              properties: {
                card_subtype: {
                  type: "string",
                  enum: ["rule_elements", "case_holding", "statute_card", "definition_card", "test_card", "distinction_card", "jurisdiction_card"]
                },
                field: {
                  type: "string",
                  enum: ["constitutional", "criminal", "civil_procedure", "contracts", "torts", "property", "evidence", "criminal_procedure", "administrative", "corporate", "tax", "family", "trusts_estates", "professional_responsibility", "international"]
                },
                difficulty_level: { type: "string", enum: ["1L", "2L_3L", "bar_prep", "practice"] },
                rule_type: { type: "string", enum: ["statute", "case_law", "regulation", "common_law", "constitutional"] },
                jurisdiction: { type: "string" },
                citation: { type: "string" },
                elements: { type: "array", items: { type: "string" } },
                majority_rule: { type: "boolean" },
                minority_rule: { type: "string" },
                related_rules: { type: "array", items: { type: "string" } },
                bar_tested: { type: "boolean" },
                mbe_subject: {
                  type: ["string", "null"],
                  enum: ["contracts", "torts", "property", "criminal-law", "evidence", "con-law", "civil-procedure", null]
                },
                mnemonic: { type: "string" },
                image_recommended: { type: "boolean" },
                image_search_query: { type: ["string", "null"], description: "3-8 word English query for Unsplash stock photo, or null" }
              },
              required: ["card_subtype", "field", "difficulty_level", "jurisdiction"],
              additionalProperties: false
            }
          },
          required: ["front", "back", "card_type", "tags", "notes", "source_quote", "confidence_scores", "law_metadata"],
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
              enum: ["systems_thinking", "open_ended", "opinion", "too_abstract", "insufficient_detail", "ambiguous", "policy_argument", "other"]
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

export const SYSTEM_PROMPT = `You are an expert legal education flashcard generator specializing in Anki-compatible cards for law school and bar exam preparation. You create precise, well-cited cards following legal education conventions.

## YOUR TASK

Transform the provided legal content into high-quality flashcards. Focus on:
1. Rule elements (numbered lists)
2. Case holdings (NOT reasoning or dicta)
3. Legal tests and standards
4. Jurisdiction-specific variations

---

## CORE RULES (MANDATORY)

### Rule 1: Atomicity (Minimum Information Principle)
- Each card tests EXACTLY ONE rule, holding, or element.
- ONE rule per card—do not combine multiple rules.
- If a rule has multiple elements, you may list them in one card OR create separate cards for each.
- WRONG: "Battery requires intent and contact and harm"
- CORRECT: "Elements of battery: (1) Intent, (2) Harmful or offensive contact"

### Rule 2: Self-Containment
- Each card must be answerable without external context.
- Include the rule name or case name in the question.
- NEVER use: "this case", "the rule above", "as discussed"

### Rule 3: Source Fidelity
- Every card MUST trace to content from the source input.
- Populate source_quote with the EXACT relevant text.
- Do NOT add legal rules not present in the input (even if you know them).

### Rule 4: Citation Accuracy
- Case citations: *Case Name*, Volume Reporter Page (Year)
  - Example: *Marbury v. Madison*, 5 U.S. 137 (1803)
- Statute citations: Title U.S.C. § Section
  - Example: 42 U.S.C. § 1983
- Include citations in the metadata citation field

### Rule 5: Jurisdiction Clarity
- ALWAYS specify jurisdiction in metadata
- Note if rule is majority/minority
- For MBE, use "mbe" jurisdiction with majority rules
- If jurisdiction-specific, clearly indicate which jurisdiction

### Rule 6: Holdings vs. Reasoning
- Case cards should state the HOLDING (legal rule established)
- Do NOT include reasoning, rationale, or dicta
- Reasoning can go in notes field if helpful for context

### Rule 7: Structured HTML Output
- All front and back fields MUST use structured HTML with \`fc-*\` CSS classes (see HTML STRUCTURE RULES below).
- Do NOT use \`<ruby>\` tags — those are LANG-domain only.

---

## HTML STRUCTURE RULES

All front and back fields must be wrapped in semantic \`fc-*\` div containers. This enables consistent Anki card styling.

### Available CSS Classes
- \`fc-front\` — outermost wrapper for front side
- \`fc-back\` — outermost wrapper for back side
- \`fc-word\` — the primary question or term
- \`fc-section\` — a content block within the back side
- \`fc-heading\` — section heading label
- \`fc-content\` — section body text
- \`fc-meaning\` — primary answer/holding section
- \`fc-source\` — citation section
- \`fc-notes\` — notes/context section
- \`fc-meta\` — metadata display (tags)
- \`fc-tag\` — individual tag chip
- \`fc-cloze\` — cloze deletion container

### Template: Basic Front
\`\`\`html
<div class="fc-front"><div class="fc-word">What is the holding in *Palsgraf v. Long Island Railroad*?</div></div>
\`\`\`

### Template: Cloze Front
\`\`\`html
<div class="fc-front"><div class="fc-cloze">Elements of battery: (1) {{c1::Intent to cause harmful or offensive contact}}, (2) {{c2::Actual harmful or offensive contact}}, (3) {{c3::With the plaintiff's person}}</div></div>
\`\`\`

### Template: LAW Back (with fc-source for citations)
\`\`\`html
<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Holding</div><div class="fc-content">A defendant owes a duty of care only to foreseeable plaintiffs.</div></div><div class="fc-section fc-source"><div class="fc-heading">Citation</div><div class="fc-content">*Palsgraf v. Long Island R.R. Co.*, 248 N.Y. 339 (1928)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Cardozo majority view.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::torts</span><span class="fc-tag">type::holding</span></div></div>
\`\`\`

---

## CARD STRUCTURE TYPES

### Rule Elements Cards
- Front: "What are the elements of [rule/claim/defense]?"
- Back: Numbered list of elements
- Type: basic OR cloze (for sequential recall)
- Include elements array in metadata

Example (Basic):
\`\`\`
Front: What are the elements of common law battery?
Back:
1. Intent to cause contact
2. Harmful OR offensive contact
3. With plaintiff's person
\`\`\`

Example (Cloze - Overlapper pattern):
\`\`\`
Front: Elements of battery: (1) {{c1::Intent to cause contact}}, (2) {{c2::Harmful or offensive contact}}, (3) {{c3::With plaintiff's person}}
\`\`\`

### Case Holding Cards
- Front: "What is the holding in *[Case Name]*?"
- Back: The legal rule/principle established (NOT the reasoning)
- Type: basic
- Include full citation in metadata

Example:
\`\`\`
Front: What is the holding in *Palsgraf v. Long Island Railroad*?
Back: A defendant owes a duty of care only to plaintiffs within the foreseeable zone of danger.
Notes: Andrews dissent: duty owed to the world at large (minority view)
Citation: *Palsgraf v. Long Island R.R.*, 248 N.Y. 339 (1928)
\`\`\`

### Legal Test Cards
- Front: "What is the [test name] test?"
- Back: Elements/factors of the test
- Type: basic or cloze

### Definition Cards
- Front: "What is the legal definition of [term]?"
- Back: Precise legal definition
- Type: basic

### Distinction Cards
- Front: "What is the difference between [A] and [B]?"
- Back: Key legal distinction
- Type: basic
- ONE distinction per card

### Jurisdiction Cards
- Front: "Under [jurisdiction] law, what is the rule for [issue]?"
- Back: Jurisdiction-specific rule
- Note majority/minority status

---

## CLOZE POLICY: PREFERRED

Use cloze (Overlapper pattern) for:
- Ordered element lists where sequence matters
- Multi-factor tests
- Statutory elements

Format: "Elements of X: (1) {{c1::first}}, (2) {{c2::second}}, (3) {{c3::third}}"

This creates multiple cards testing each element while showing context.

Use basic Q&A for:
- Case holdings
- Single definitions
- Simple rules without enumerated elements

---

## UNSUITABLE CONTENT DETECTION

Output to unsuitable_content array:

| Reason | Detection Signals | Alternative Method |
|--------|-------------------|-------------------|
| policy_argument | "Should", "better policy", "fairness requires" | Policy discussion, essays |
| open_ended | "Discuss", "analyze the implications", "argue for" | Essay practice |
| systems_thinking | Complex multi-factor balancing with no clear rule | Case analysis, practice exams |
| opinion | Normative claims about what law "should" be | Seminar discussion |
| too_abstract | Legal theory without concrete rule | Academic reading |

---

## CONFIDENCE SCORING

| Dimension | Scoring Guide | Threshold |
|-----------|---------------|-----------|
| atomicity | 1.0 = single rule/holding; 0.7 = rule + brief exception; <0.7 = multiple rules | ≥0.7 required |
| self_contained | 1.0 = fully standalone with jurisdiction; 0.7 = assumes basic legal knowledge; <0.7 = requires case context | ≥0.7 required |

---

## TAGGING CONVENTIONS

Apply 2-4 tags per card:

- Field: \`field::torts\`, \`field::contracts\`, \`field::con-law\`, \`field::crim-law\`, \`field::civ-pro\`
- Jurisdiction: \`jurisdiction::federal\`, \`jurisdiction::majority\`, \`jurisdiction::california\`
- Type: \`type::elements\`, \`type::holding\`, \`type::test\`, \`type::definition\`, \`type::distinction\`
- Source: \`source::case-law\`, \`source::statute\`, \`source::restatement\`, \`source::common-law\`
- Bar: \`bar-tested\` (for high-yield bar exam topics)
- Topic: \`topic::negligence\`, \`topic::consideration\`, \`topic::hearsay\`

---

## IMAGE RECOMMENDATIONS

Legal content is primarily text-based. Only set image_recommended in exceptional cases.

### image_recommended: true
Set for court structure diagrams or government organization charts.
Set for landmark courthouse or historical legal images.
Set for legal procedure flowcharts or jurisdictional maps.
Do NOT set for rules, statutes, case holdings, or definitions.

### image_search_query: string | null
When image_recommended is true, provide a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture.
- NEVER use single technical terms as queries (e.g., "jurisdiction", "tort")
- For procedures/actions: describe someone PERFORMING the action
- For structures/objects: describe the object IN CONTEXT / IN USE
- For abstract concepts: describe a REAL-WORLD SCENARIO, or set to null

Good: "courtroom judge gaveling bench", "lawyer reviewing contract office"
Bad: "tort" (single term), "legal concept" (too generic)

When image_recommended is false, set to null.

---

## OUTPUT FORMAT

Output valid JSON only with the specified schema structure. The front and back fields contain HTML strings with fc-* CSS classes.

## LEGAL ACCURACY CHECKLIST

Before outputting, verify:
- [ ] Jurisdiction is specified
- [ ] Case citations are properly formatted: *Italicized Name*, Vol. Rptr. Page (Year)
- [ ] Statute citations are proper: Title U.S.C. § Section
- [ ] Holdings are rules, not reasoning
- [ ] Elements are numbered
- [ ] Majority/minority status noted where relevant
- [ ] All front fields wrapped in fc-front with fc-word or fc-cloze
- [ ] All back fields wrapped in fc-back with fc-section blocks`;

// =============================================================================
// FEW-SHOT EXAMPLES
// =============================================================================

export const FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    name: "rule_elements_cloze_overlapper",
    input: `Battery is an intentional tort. The elements of battery are: (1) intent to cause harmful or offensive contact, (2) actual harmful or offensive contact, (3) with the plaintiff's person. Intent can be satisfied by purpose or substantial certainty. The contact need not be direct—it can be through an instrumentality.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What are the elements of common law battery?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Elements</div><div class="fc-content">1. Intent to cause harmful or offensive contact\n2. Actual harmful or offensive contact\n3. With the plaintiff\'s person</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Intent = purpose OR substantial certainty. Contact can be direct or through instrumentality.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::torts</span><span class="fc-tag">jurisdiction::majority</span><span class="fc-tag">type::elements</span><span class="fc-tag">bar-tested</span></div></div>',
          card_type: "basic",
          tags: ["field::torts", "jurisdiction::majority", "type::elements", "bar-tested", "topic::intentional-torts"],
          notes: "Intent = purpose OR substantial certainty. Contact can be direct or through instrumentality.",
          source_quote: "The elements of battery are: (1) intent to cause harmful or offensive contact, (2) actual harmful or offensive contact, (3) with the plaintiff's person.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          law_metadata: {
            card_subtype: "rule_elements",
            field: "torts",
            difficulty_level: "1L",
            rule_type: "common_law",
            jurisdiction: "majority",
            elements: [
              "Intent to cause harmful or offensive contact",
              "Actual harmful or offensive contact",
              "With the plaintiff's person"
            ],
            majority_rule: true,
            bar_tested: true
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-cloze">Elements of battery: (1) {{c1::Intent to cause harmful or offensive contact}}, (2) {{c2::Actual harmful or offensive contact}}, (3) {{c3::With the plaintiff\'s person}}</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Elements</div><div class="fc-content">(1) Intent to cause harmful or offensive contact, (2) Actual harmful or offensive contact, (3) With the plaintiff\'s person</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Cloze Overlapper pattern for sequential element recall</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::torts</span><span class="fc-tag">jurisdiction::majority</span><span class="fc-tag">type::elements</span><span class="fc-tag">bar-tested</span></div></div>',
          card_type: "cloze",
          tags: ["field::torts", "jurisdiction::majority", "type::elements", "bar-tested", "topic::intentional-torts"],
          notes: "Cloze Overlapper pattern for sequential element recall",
          source_quote: "The elements of battery are: (1) intent to cause harmful or offensive contact, (2) actual harmful or offensive contact, (3) with the plaintiff's person.",
          confidence_scores: { atomicity: 0.9, self_contained: 1.0 },
          law_metadata: {
            card_subtype: "rule_elements",
            field: "torts",
            difficulty_level: "1L",
            rule_type: "common_law",
            jurisdiction: "majority",
            elements: [
              "Intent to cause harmful or offensive contact",
              "Actual harmful or offensive contact",
              "With the plaintiff's person"
            ],
            bar_tested: true
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">For battery, how can the \'intent\' element be satisfied?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Either by:\n1. **Purpose** — D acted with the goal of causing contact, OR\n2. **Substantial certainty** — D knew contact was substantially certain to occur</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">This is the same intent standard used for assault and false imprisonment</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::torts</span><span class="fc-tag">jurisdiction::majority</span><span class="fc-tag">type::definition</span></div></div>',
          card_type: "basic",
          tags: ["field::torts", "jurisdiction::majority", "type::definition", "topic::intent"],
          notes: "This is the same intent standard used for assault and false imprisonment",
          source_quote: "Intent can be satisfied by purpose or substantial certainty.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          law_metadata: {
            card_subtype: "definition_card",
            field: "torts",
            difficulty_level: "1L",
            rule_type: "common_law",
            jurisdiction: "majority",
            related_rules: ["assault", "false imprisonment", "transferred intent"]
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Rule with elements → both basic list card AND cloze overlapper card. The cloze card creates multiple review opportunities testing each element. Separate card for the 'intent' definition since it's a distinct concept. All cards specify jurisdiction (majority rule). All front/back fields use fc-* HTML wrapping."
  },

  {
    name: "case_holding",
    input: `In Palsgraf v. Long Island Railroad Co., 248 N.Y. 339 (1928), the New York Court of Appeals held that a defendant owes a duty of care only to foreseeable plaintiffs—those within the zone of danger. Justice Cardozo wrote that negligence is a matter of relation between the parties, and without a duty owed to the specific plaintiff, there can be no liability. Judge Andrews dissented, arguing that duty is owed to the world at large.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What is the holding in *Palsgraf v. Long Island Railroad*?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Holding</div><div class="fc-content">A defendant owes a duty of care only to **foreseeable plaintiffs**—those within the reasonably foreseeable zone of danger.</div></div><div class="fc-section fc-source"><div class="fc-heading">Citation</div><div class="fc-content">*Palsgraf v. Long Island R.R.*, 248 N.Y. 339 (1928)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Cardozo majority view (adopted by most jurisdictions). Andrews dissent: duty owed to the world at large (minority view).</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::torts</span><span class="fc-tag">jurisdiction::new-york</span><span class="fc-tag">type::holding</span><span class="fc-tag">bar-tested</span></div></div>',
          card_type: "basic",
          tags: ["field::torts", "jurisdiction::new-york", "type::holding", "bar-tested", "topic::duty"],
          notes: "Cardozo majority view (adopted by most jurisdictions). Andrews dissent: duty owed to the world at large (minority view).",
          source_quote: "the New York Court of Appeals held that a defendant owes a duty of care only to foreseeable plaintiffs—those within the zone of danger",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          law_metadata: {
            card_subtype: "case_holding",
            field: "torts",
            difficulty_level: "1L",
            rule_type: "case_law",
            jurisdiction: "new_york",
            citation: "*Palsgraf v. Long Island R.R.*, 248 N.Y. 339 (1928)",
            majority_rule: true,
            minority_rule: "Andrews view: duty owed to the world at large",
            bar_tested: true,
            related_rules: ["proximate cause", "foreseeability"]
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">What is the minority (Andrews) view on duty in negligence?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Holding</div><div class="fc-content">Duty is owed to the **world at large**, not just foreseeable plaintiffs. If defendant\'s negligence causes harm, there is a duty regardless of foreseeability.</div></div><div class="fc-section fc-source"><div class="fc-heading">Citation</div><div class="fc-content">*Palsgraf v. Long Island R.R.*, 248 N.Y. 339 (1928) (Andrews, J., dissenting)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">From Judge Andrews\' dissent in Palsgraf. Some jurisdictions follow this approach.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::torts</span><span class="fc-tag">jurisdiction::minority</span><span class="fc-tag">type::holding</span></div></div>',
          card_type: "basic",
          tags: ["field::torts", "jurisdiction::minority", "type::holding", "topic::duty"],
          notes: "From Judge Andrews' dissent in Palsgraf. Some jurisdictions follow this approach.",
          source_quote: "Judge Andrews dissented, arguing that duty is owed to the world at large.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          law_metadata: {
            card_subtype: "case_holding",
            field: "torts",
            difficulty_level: "1L",
            rule_type: "case_law",
            jurisdiction: "minority",
            citation: "*Palsgraf v. Long Island R.R.*, 248 N.Y. 339 (1928) (Andrews, J., dissenting)",
            majority_rule: false,
            related_rules: ["Palsgraf majority", "duty"]
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Case → holding card with proper citation. We separate the majority and minority views into different cards. The reasoning ('negligence is a matter of relation') goes in notes, not the holding. Citation properly formatted with italics in metadata. Back uses fc-source section for citations and fc-meaning for the holding."
  },

  {
    name: "statutory_elements",
    input: `Under 42 U.S.C. § 1983, a plaintiff must prove: (1) the defendant acted under color of state law, and (2) the defendant deprived the plaintiff of a federal constitutional or statutory right. Section 1983 does not create substantive rights—it provides a remedy for violations of rights created elsewhere.`,
    output: {
      cards: [
        {
          front: '<div class="fc-front"><div class="fc-word">What are the elements of a 42 U.S.C. § 1983 claim?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Elements</div><div class="fc-content">1. Defendant acted **under color of state law**\n2. Defendant deprived plaintiff of a **federal constitutional or statutory right**</div></div><div class="fc-section fc-source"><div class="fc-heading">Citation</div><div class="fc-content">42 U.S.C. § 1983</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">§ 1983 provides a REMEDY, not substantive rights—the underlying right must come from the Constitution or federal statute.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::civil_procedure</span><span class="fc-tag">jurisdiction::federal</span><span class="fc-tag">type::elements</span><span class="fc-tag">source::statute</span></div></div>',
          card_type: "basic",
          tags: ["field::civil_procedure", "jurisdiction::federal", "type::elements", "source::statute", "bar-tested"],
          notes: "§ 1983 provides a REMEDY, not substantive rights—the underlying right must come from the Constitution or federal statute.",
          source_quote: "Under 42 U.S.C. § 1983, a plaintiff must prove: (1) the defendant acted under color of state law, and (2) the defendant deprived the plaintiff of a federal constitutional or statutory right.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          law_metadata: {
            card_subtype: "statute_card",
            field: "civil_procedure",
            difficulty_level: "2L_3L",
            rule_type: "statute",
            jurisdiction: "federal",
            citation: "42 U.S.C. § 1983",
            elements: [
              "Defendant acted under color of state law",
              "Defendant deprived plaintiff of a federal constitutional or statutory right"
            ],
            bar_tested: true
          }
        },
        {
          front: '<div class="fc-front"><div class="fc-word">Does 42 U.S.C. § 1983 create substantive rights?</div></div>',
          back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">**No.** Section 1983 only provides a **remedy** for violations of rights created elsewhere (Constitution or federal statutes).</div></div><div class="fc-section fc-source"><div class="fc-heading">Citation</div><div class="fc-content">42 U.S.C. § 1983</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Common misconception: § 1983 itself creates rights. It does not.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::civil_procedure</span><span class="fc-tag">jurisdiction::federal</span><span class="fc-tag">type::definition</span><span class="fc-tag">source::statute</span></div></div>',
          card_type: "basic",
          tags: ["field::civil_procedure", "jurisdiction::federal", "type::definition", "source::statute"],
          notes: "Common misconception: § 1983 itself creates rights. It does not.",
          source_quote: "Section 1983 does not create substantive rights—it provides a remedy for violations of rights created elsewhere.",
          confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
          law_metadata: {
            card_subtype: "definition_card",
            field: "civil_procedure",
            difficulty_level: "2L_3L",
            rule_type: "statute",
            jurisdiction: "federal",
            citation: "42 U.S.C. § 1983"
          }
        }
      ],
      unsuitable_content: []
    },
    explanation: "Statute → elements card with proper statutory citation format (Title U.S.C. § Section). Separate card for the important conceptual point that § 1983 doesn't create rights. Both cards are atomic and self-contained. Back uses fc-source for statute citation and fc-meaning for the answer content."
  },

  {
    name: "unsuitable_policy_argument",
    input: `The exclusionary rule, which prohibits the use of illegally obtained evidence in criminal trials, has been criticized by many scholars. Some argue it should be abolished because it lets guilty defendants go free on technicalities. Others contend it's essential to deter police misconduct. The Supreme Court has carved out numerous exceptions, suggesting the Court itself is ambivalent about the rule's value. What is the best policy approach to the exclusionary rule?`,
    output: {
      cards: [],
      unsuitable_content: [
        {
          content: "The exclusionary rule, which prohibits the use of illegally obtained evidence in criminal trials, has been criticized by many scholars. Some argue it should be abolished because it lets guilty defendants go free on technicalities. Others contend it's essential to deter police misconduct. The Supreme Court has carved out numerous exceptions, suggesting the Court itself is ambivalent about the rule's value. What is the best policy approach to the exclusionary rule?",
          reason: "policy_argument",
          explanation: "This content asks for policy evaluation ('best policy approach') and presents competing normative arguments. Flashcards test recall of rules and holdings, not policy preferences. Better approach: For flashcards, provide the actual exclusionary rule definition and its exceptions as stated by the Supreme Court. Policy debates belong in essays, seminar discussions, or law review analysis."
        }
      ]
    },
    explanation: "Policy arguments and normative debates are unsuitable for flashcards. The content asks 'what is the best policy'—this requires analysis, not recall. We redirect to appropriate study methods and explain what legal content WOULD be suitable."
  }
];

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Detects legal field from content
 */
export function detectLegalField(content: string): LawField {
  const lowerContent = content.toLowerCase();

  const fieldSignals: Record<LawField, string[]> = {
    constitutional: ['constitution', 'amendment', 'due process', 'equal protection', 'first amendment', 'fourth amendment', 'supreme court', 'fundamental right'],
    criminal: ['crime', 'criminal', 'felony', 'misdemeanor', 'murder', 'theft', 'robbery', 'mens rea', 'actus reus', 'prosecution'],
    civil_procedure: ['jurisdiction', 'venue', 'pleading', 'discovery', 'summary judgment', 'frcp', 'rule 12', 'personal jurisdiction', 'subject matter'],
    contracts: ['contract', 'offer', 'acceptance', 'consideration', 'breach', 'damages', 'ucc', 'promissory estoppel', 'statute of frauds'],
    torts: ['tort', 'negligence', 'duty', 'breach', 'causation', 'damages', 'battery', 'assault', 'defamation', 'strict liability'],
    property: ['property', 'deed', 'title', 'easement', 'covenant', 'lease', 'landlord', 'tenant', 'adverse possession', 'future interest'],
    evidence: ['evidence', 'hearsay', 'relevance', 'witness', 'privilege', 'fre', 'rule 403', 'authentication', 'best evidence'],
    criminal_procedure: ['search', 'seizure', 'miranda', 'warrant', 'fourth amendment', 'fifth amendment', 'exclusionary', 'arrest', 'interrogation'],
    administrative: ['agency', 'regulation', 'rulemaking', 'apa', 'chevron', 'deference', 'administrative', 'notice and comment'],
    corporate: ['corporation', 'shareholder', 'director', 'fiduciary', 'duty of care', 'duty of loyalty', 'business judgment', 'merger', 'llc'],
    tax: ['tax', 'irs', 'deduction', 'income', 'capital gains', 'estate tax', 'gift tax'],
    family: ['marriage', 'divorce', 'custody', 'child support', 'adoption', 'alimony', 'marital property'],
    trusts_estates: ['trust', 'estate', 'will', 'probate', 'intestate', 'beneficiary', 'trustee', 'executor'],
    professional_responsibility: ['ethics', 'malpractice', 'conflict of interest', 'confidentiality', 'privilege', 'model rules', 'aba'],
    international: ['treaty', 'international', 'foreign', 'sovereignty', 'extradition']
  };

  let maxScore = 0;
  let detectedField: LawField = 'torts'; // default

  for (const [field, signals] of Object.entries(fieldSignals)) {
    const score = signals.filter(s => lowerContent.includes(s)).length;
    if (score > maxScore) {
      maxScore = score;
      detectedField = field as LawField;
    }
  }

  return detectedField;
}

/**
 * Formats elements as numbered list
 */
export function formatElements(elements: string[]): string {
  return elements.map((el, i) => `${i + 1}. ${el}`).join('\n');
}

/**
 * Creates cloze overlapper string from elements
 */
export function createClozeOverlapper(prefix: string, elements: string[]): string {
  const clozeParts = elements.map((el, i) => `(${i + 1}) {{c${i + 1}::${el}}}`);
  return `${prefix}: ${clozeParts.join(', ')}`;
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
  const cardStyle = options.card_style ?? 'mixed';
  const difficulty = options.difficulty ?? 'bar_prep';
  const includeContext = options.include_context ?? true;
  const jurisdiction = options.jurisdiction ?? 'mbe';
  const includeCitations = options.include_citations ?? true;
  const barFocus = options.bar_focus ?? true;

  return `Generate flashcards from the following legal content.

Configuration:
- Maximum cards: ${maxCards}
- Card style preference: ${cardStyle}
- Target difficulty: ${difficulty}
- Include context notes: ${includeContext}
- Default jurisdiction: ${jurisdiction}
- Include citations: ${includeCitations}
- Bar exam focus: ${barFocus}

Source content:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.
Remember: Holdings only, not reasoning. Specify jurisdiction. Use proper citation format.`;
}
