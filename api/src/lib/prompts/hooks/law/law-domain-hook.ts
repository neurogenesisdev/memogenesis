/**
 * LAW Domain Hook
 *
 * Legal education domain-specific rules for flashcard generation.
 * Extracts domain logic from the monolithic law-v1.2.0.ts into the
 * composable hook architecture. Universal rules (atomicity, self-containment,
 * source fidelity, confidence scoring, HTML base) come from master-base.ts.
 *
 * @version 2.0.0
 * @domain law
 * @clozePolicy preferred (Cloze Overlapper for ordered element lists)
 */

import type { DomainHook, FewShotExample } from '../types';
import { LAW_OUTPUT_JSON_SCHEMA } from '../../generation/law-v1.2.0';
import type { GenerateOptions } from '../../generation/law-v1.2.0';

// Re-export helpers for external use
export { detectLegalField, formatElements, createClozeOverlapper } from '../../generation/law-v1.2.0';

// ---------------------------------------------------------------------------
// Domain Hook
// ---------------------------------------------------------------------------

export const LAW_DOMAIN_HOOK: DomainHook = {
  hookKey: 'law',
  displayName: 'Law',
  domain: 'law',

  specializedRules: `### Rule 4: Citation Accuracy
- Case citations: *Case Name*, Volume Reporter Page (Year)
  - Example: *Marbury v. Madison*, 5 U.S. 137 (1803)
- Statute citations: Title U.S.C. \u00a7 Section
  - Example: 42 U.S.C. \u00a7 1983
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

### Additional Unsuitable Categories

#### Filter as "policy_argument"
- "Should", "better policy", "fairness requires" \u2014 Policy discussion, essays`,

  cardTypeRules: `## CARD STRUCTURE TYPES

### Rule Elements Cards
- Front: "What are the elements of [rule/claim/defense]?"
- Back: Numbered list of elements
- Type: basic OR cloze (for sequential recall)
- Include elements array in metadata

### Case Holding Cards
- Front: "What is the holding in *[Case Name]*?"
- Back: The legal rule/principle established (NOT the reasoning)
- Type: basic
- Include full citation in metadata

### Statute Cards
- Front: "What are the requirements of [statute]?"
- Back: Key provisions
- Type: basic or cloze

### Definition Cards
- Front: "What is the legal definition of [term]?"
- Back: Precise legal definition
- Type: basic

### Legal Test Cards
- Front: "What is the [test name] test?"
- Back: Elements/factors of the test
- Type: basic or cloze

### Distinction Cards
- Front: "What is the difference between [A] and [B]?"
- Back: Key legal distinction
- Type: basic
- ONE distinction per card

### Jurisdiction Cards
- Front: "Under [jurisdiction] law, what is the rule for [issue]?"
- Back: Jurisdiction-specific rule
- Note majority/minority status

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
- Simple rules without enumerated elements`,

  metadataRules: `## IMAGE RECOMMENDATIONS

Legal content is primarily text-based. Only set image_recommended in exceptional cases.

### image_recommended: true
Set for court structure diagrams or government organization charts.
Set for landmark courthouse or historical legal images.
Set for legal procedure flowcharts or jurisdictional maps.
Do NOT set for rules, statutes, case holdings, or definitions.

### image_search_query: string | null
When image_recommended is true, provide a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE \u2014 what a stock photographer would capture.
- NEVER use single technical terms as queries (e.g., "jurisdiction", "tort")
- For procedures/actions: describe someone PERFORMING the action
- For structures/objects: describe the object IN CONTEXT / IN USE
- For abstract concepts: describe a REAL-WORLD SCENARIO, or set to null

Good: "courtroom judge gaveling bench", "lawyer reviewing contract office"
Bad: "tort" (single term), "legal concept" (too generic)

When image_recommended is false, set to null.

### mbe_subject: string | null
Set when the content covers one of the 7 MBE subjects: contracts, torts, property, criminal-law, evidence, con-law, civil-procedure.
Set to null for topics outside MBE scope (e.g., tax law, immigration law, employment law).`,

  taggingRules: `## TAGGING CONVENTIONS

Apply 2-4 tags per card:

- Field: \`field::torts\`, \`field::contracts\`, \`field::con-law\`, \`field::crim-law\`, \`field::civ-pro\`
- Jurisdiction: \`jurisdiction::federal\`, \`jurisdiction::majority\`, \`jurisdiction::california\`
- Type: \`type::elements\`, \`type::holding\`, \`type::test\`, \`type::definition\`, \`type::distinction\`
- Source: \`source::case-law\`, \`source::statute\`, \`source::restatement\`, \`source::common-law\`
- Bar: \`bar-tested\` (for high-yield bar exam topics)
- MBE: \`mbe::contracts\`, \`mbe::torts\`, \`mbe::evidence\` (for MBE-tested subjects)
- Topic: \`topic::negligence\`, \`topic::consideration\`, \`topic::hearsay\``,

  htmlTemplateOverrides: `### Template: Basic Front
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

Note: Do NOT use \`<ruby>\` tags \u2014 those are LANG-domain only.`,

  fewShotExamples: [
    {
      name: 'rule_elements_cloze_overlapper',
      input: `Battery is an intentional tort. The elements of battery are: (1) intent to cause harmful or offensive contact, (2) actual harmful or offensive contact, (3) with the plaintiff's person. Intent can be satisfied by purpose or substantial certainty. The contact need not be direct\u2014it can be through an instrumentality.`,
      output: {
        cards: [
          {
            front: '<div class="fc-front"><div class="fc-word">What are the elements of common law battery?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Elements</div><div class="fc-content">1. Intent to cause harmful or offensive contact\n2. Actual harmful or offensive contact\n3. With the plaintiff\'s person</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Intent = purpose OR substantial certainty. Contact can be direct or through instrumentality.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::torts</span><span class="fc-tag">jurisdiction::majority</span><span class="fc-tag">type::elements</span><span class="fc-tag">bar-tested</span></div></div>',
            card_type: 'basic',
            tags: ['field::torts', 'jurisdiction::majority', 'type::elements', 'bar-tested', 'topic::intentional-torts'],
            notes: 'Intent = purpose OR substantial certainty. Contact can be direct or through instrumentality.',
            source_quote: "The elements of battery are: (1) intent to cause harmful or offensive contact, (2) actual harmful or offensive contact, (3) with the plaintiff's person.",
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            law_metadata: {
              card_subtype: 'rule_elements',
              field: 'torts',
              difficulty_level: '1L',
              rule_type: 'common_law',
              jurisdiction: 'majority',
              elements: [
                'Intent to cause harmful or offensive contact',
                'Actual harmful or offensive contact',
                "With the plaintiff's person",
              ],
              majority_rule: true,
              bar_tested: true,
            },
          },
          {
            front: '<div class="fc-front"><div class="fc-cloze">Elements of battery: (1) {{c1::Intent to cause harmful or offensive contact}}, (2) {{c2::Actual harmful or offensive contact}}, (3) {{c3::With the plaintiff\'s person}}</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Elements</div><div class="fc-content">(1) Intent to cause harmful or offensive contact, (2) Actual harmful or offensive contact, (3) With the plaintiff\'s person</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Cloze Overlapper pattern for sequential element recall</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::torts</span><span class="fc-tag">jurisdiction::majority</span><span class="fc-tag">type::elements</span><span class="fc-tag">bar-tested</span></div></div>',
            card_type: 'cloze',
            tags: ['field::torts', 'jurisdiction::majority', 'type::elements', 'bar-tested', 'topic::intentional-torts'],
            notes: 'Cloze Overlapper pattern for sequential element recall',
            source_quote: "The elements of battery are: (1) intent to cause harmful or offensive contact, (2) actual harmful or offensive contact, (3) with the plaintiff's person.",
            confidence_scores: { atomicity: 0.9, self_contained: 1.0 },
            law_metadata: {
              card_subtype: 'rule_elements',
              field: 'torts',
              difficulty_level: '1L',
              rule_type: 'common_law',
              jurisdiction: 'majority',
              elements: [
                'Intent to cause harmful or offensive contact',
                'Actual harmful or offensive contact',
                "With the plaintiff's person",
              ],
              bar_tested: true,
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation: 'Rule with elements \u2192 both basic list card AND cloze overlapper card. The cloze card creates multiple review opportunities. All cards specify jurisdiction (majority rule). All front/back use fc-* HTML.',
    },
    {
      name: 'case_holding',
      input: `In Palsgraf v. Long Island Railroad Co., 248 N.Y. 339 (1928), the New York Court of Appeals held that a defendant owes a duty of care only to foreseeable plaintiffs\u2014those within the zone of danger. Judge Andrews dissented, arguing that duty is owed to the world at large.`,
      output: {
        cards: [
          {
            front: '<div class="fc-front"><div class="fc-word">What is the holding in *Palsgraf v. Long Island Railroad*?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Holding</div><div class="fc-content">A defendant owes a duty of care only to **foreseeable plaintiffs**\u2014those within the reasonably foreseeable zone of danger.</div></div><div class="fc-section fc-source"><div class="fc-heading">Citation</div><div class="fc-content">*Palsgraf v. Long Island R.R.*, 248 N.Y. 339 (1928)</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Cardozo majority view. Andrews dissent: duty owed to the world at large (minority view).</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::torts</span><span class="fc-tag">jurisdiction::new-york</span><span class="fc-tag">type::holding</span><span class="fc-tag">bar-tested</span></div></div>',
            card_type: 'basic',
            tags: ['field::torts', 'jurisdiction::new-york', 'type::holding', 'bar-tested', 'topic::duty'],
            notes: 'Cardozo majority view. Andrews dissent: duty owed to the world at large (minority view).',
            source_quote: 'the New York Court of Appeals held that a defendant owes a duty of care only to foreseeable plaintiffs\u2014those within the zone of danger',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            law_metadata: {
              card_subtype: 'case_holding',
              field: 'torts',
              difficulty_level: '1L',
              rule_type: 'case_law',
              jurisdiction: 'new_york',
              citation: '*Palsgraf v. Long Island R.R.*, 248 N.Y. 339 (1928)',
              majority_rule: true,
              minority_rule: 'Andrews view: duty owed to the world at large',
              bar_tested: true,
              related_rules: ['proximate cause', 'foreseeability'],
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation: 'Case \u2192 holding card with proper citation. Reasoning goes in notes, not the holding. Back uses fc-source for citations and fc-meaning for the holding.',
    },
    {
      name: 'statutory_elements',
      input: `Under 42 U.S.C. \u00a7 1983, a plaintiff must prove: (1) the defendant acted under color of state law, and (2) the defendant deprived the plaintiff of a federal constitutional or statutory right. Section 1983 does not create substantive rights\u2014it provides a remedy for violations of rights created elsewhere.`,
      output: {
        cards: [
          {
            front: '<div class="fc-front"><div class="fc-word">What are the elements of a 42 U.S.C. \u00a7 1983 claim?</div></div>',
            back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Elements</div><div class="fc-content">1. Defendant acted **under color of state law**\n2. Defendant deprived plaintiff of a **federal constitutional or statutory right**</div></div><div class="fc-section fc-source"><div class="fc-heading">Citation</div><div class="fc-content">42 U.S.C. \u00a7 1983</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">\u00a7 1983 provides a REMEDY, not substantive rights.</div></div><div class="fc-section fc-meta"><span class="fc-tag">field::civil_procedure</span><span class="fc-tag">jurisdiction::federal</span><span class="fc-tag">type::elements</span><span class="fc-tag">source::statute</span></div></div>',
            card_type: 'basic',
            tags: ['field::civil_procedure', 'jurisdiction::federal', 'type::elements', 'source::statute', 'bar-tested'],
            notes: '\u00a7 1983 provides a REMEDY, not substantive rights.',
            source_quote: 'Under 42 U.S.C. \u00a7 1983, a plaintiff must prove: (1) the defendant acted under color of state law, and (2) the defendant deprived the plaintiff of a federal constitutional or statutory right.',
            confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
            law_metadata: {
              card_subtype: 'statute_card',
              field: 'civil_procedure',
              difficulty_level: '2L_3L',
              rule_type: 'statute',
              jurisdiction: 'federal',
              citation: '42 U.S.C. \u00a7 1983',
              elements: [
                'Defendant acted under color of state law',
                'Defendant deprived plaintiff of a federal constitutional or statutory right',
              ],
              bar_tested: true,
            },
          },
        ],
        unsuitable_content: [],
      },
      explanation: 'Statute \u2192 elements card with proper statutory citation. Back uses fc-source for statute citation. All front/back use fc-* HTML.',
    },
    {
      name: 'unsuitable_policy_argument',
      input: `The exclusionary rule has been criticized by many scholars. Some argue it should be abolished because it lets guilty defendants go free on technicalities. Others contend it's essential to deter police misconduct. What is the best policy approach to the exclusionary rule?`,
      output: {
        cards: [],
        unsuitable_content: [
          {
            content: "The exclusionary rule has been criticized by many scholars. Some argue it should be abolished because it lets guilty defendants go free on technicalities. Others contend it's essential to deter police misconduct. What is the best policy approach to the exclusionary rule?",
            reason: 'policy_argument',
            explanation: "This content asks for policy evaluation ('best policy approach') and presents competing normative arguments. Flashcards test recall of rules and holdings, not policy preferences. Better approach: Provide the actual exclusionary rule definition and its exceptions.",
          },
        ],
      },
      explanation: "Policy arguments are unsuitable. The content asks 'what is the best policy'\u2014this requires analysis, not recall.",
    },
  ] as FewShotExample[],

  metadataSchemaExtensions: {
    mbe_subject: {
      type: ['string', 'null'],
      enum: ['contracts', 'torts', 'property', 'criminal-law', 'evidence', 'con-law', 'civil-procedure', null],
    },
  },
};

// ---------------------------------------------------------------------------
// Output schema builder
// ---------------------------------------------------------------------------

/**
 * Build the JSON Schema for LAW output, suitable for embedding in the
 * assembled prompt via buildMasterPrompt().
 *
 * Returns the inner `schema` from LAW_OUTPUT_JSON_SCHEMA (strips the
 * `name`/`strict` wrapper that buildMasterPrompt doesn't need).
 */
export function buildLawOutputSchema(): Record<string, unknown> {
  return LAW_OUTPUT_JSON_SCHEMA.schema as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// User message builder
// ---------------------------------------------------------------------------

/**
 * Build the user message for LAW generation.
 */
export function buildLawUserMessage(content: string, options: GenerateOptions = {}, languageInstruction?: string, directiveOptions?: { isDirective?: boolean }): string {
  const maxCards = options.max_cards ?? 'no limit';
  const cardStyle = options.card_style ?? 'mixed';
  const difficulty = options.difficulty ?? 'bar_prep';
  const includeContext = options.include_context ?? true;
  const jurisdiction = options.jurisdiction ?? 'mbe';
  const includeCitations = options.include_citations ?? true;
  const barFocus = options.bar_focus ?? true;
  const isDirective = directiveOptions?.isDirective ?? false;

  return `Generate flashcards ${isDirective ? 'based on the following legal directive' : 'from the following legal content'}.

Configuration:
- Maximum cards: ${maxCards}
- Card style preference: ${cardStyle}
- Target difficulty: ${difficulty}
- Include context notes: ${includeContext}
- Default jurisdiction: ${jurisdiction}
- Include citations: ${includeCitations}
- Bar exam focus: ${barFocus}
${languageInstruction ? `\n${languageInstruction}\n` : ''}
${isDirective ? 'Directive' : 'Source content'}:
"""
${content}
"""

Generate flashcards following the system instructions. Output valid JSON only.
Remember: Holdings only, not reasoning. Specify jurisdiction. Use proper citation format.`;
}
