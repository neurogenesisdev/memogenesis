/**
 * LAW Domain Enhancement Hook
 *
 * Domain-specific enhancement prompt fragments for legal education.
 * Assembled by master-enhance-base.ts into a complete prompt.
 *
 * Uses formattingFlagRules for improper citations, un-enumerated elements,
 * inconsistent case name formatting. No formattingAdditionalRules or
 * custom formattingSkipCriteria (uses defaults).
 *
 * Extracted from enhance-law-v1.2.0.ts (monolithic reference).
 */

import type { EnhancementDomainHook, EnhanceFewShotExample } from '../types';
import { ENHANCE_LAW_FEW_SHOT_EXAMPLES } from '../../enhancement/enhance-law-v1.2.0';

export const LAW_ENHANCE_HOOK: EnhancementDomainHook = {
  domain: 'law',
  displayName: 'legal education',
  promptVersion: '2.0.0',

  expertiseDescription: `- Constitutional law: fundamental rights, due process, equal protection, separation of powers
- Criminal law and procedure: elements of crimes, defenses, Fourth/Fifth/Sixth Amendment
- Civil procedure: jurisdiction, pleading, discovery, summary judgment, appeals
- Contracts: formation, consideration, breach, remedies, UCC Article 2
- Torts: negligence, strict liability, intentional torts, defenses
- Property: estates, future interests, easements, takings
- Evidence: relevance, hearsay, privileges, expert testimony
- Bar exam: MBE (Multistate Bar Examination), MEE (Multistate Essay Examination)
- Bluebook citation format`,

  triageExampleReason:
    'existing notes contain jurisdiction note (federal) and element list for fraud',

  contextSkipCriteria: `- LAW-specific skip criteria for add_context:
  - Skip when existing_notes already contains: a jurisdiction note (federal/state, majority/minority rule) AND an element list or related rule.
  - Skip when existing_notes already contain bar exam relevance (MBE/MEE) notes.`,

  tagsSkipCriteria: `- Skip criteria for add_tags:
  - Skip when card already has a law subdomain tag (e.g., \`law::contracts\`) AND a jurisdiction tag (e.g., \`law::jurisdiction::federal\`).
  - Skip when card already has 4+ relevant, well-structured \`law::\` namespaced tags.`,

  contextPriorityList: `1. **Jurisdiction notes**: Federal/state, majority/minority — e.g., "Federal rule. Majority of states follow. Minority (NY, CA): different standard applies."
2. **Element enumeration**: List required elements — e.g., "Elements: (1) duty, (2) breach, (3) causation, (4) damages"
3. **Related rules**: Connected doctrines — e.g., "Related: res ipsa loquitur (shifts burden), contributory vs comparative negligence"
4. **Bar exam relevance**: Testing focus — e.g., "MBE: frequently tested. Know all 4 elements and exceptions."
5. **Key case**: Landmark decision — e.g., "See Palsgraf v. LIRR (1928) — foreseeability limits duty"`,

  contextGoodExamples: `- "Federal rule (FRCP 12(b)(6)). Elements: (1) legal sufficiency, (2) plausible claim. MBE tested."
- "Majority rule. Elements of fraud: (1) misrepresentation, (2) scienter, (3) reliance, (4) damages."
- "Related: parol evidence rule (bars prior agreements). UCC 2-202 differs from common law."
- "MBE: know the distinction. Larceny = taking + carrying away. Robbery = larceny + force/threat."`,

  contextBadExamples: `- "This is an important legal concept" (generic, unhelpful)
- Full paragraph explanations exceeding 200 characters
- Context that restates the rule without adding recall value`,

  tagNamespace: 'law::',

  tagCategories: `- **Sub-domain**: \`law::constitutional\`, \`law::criminal\`, \`law::civil\`, \`law::contracts\`, \`law::torts\`, \`law::property\`, \`law::evidence\`, \`law::crim-pro\`, \`law::civ-pro\`
- **Jurisdiction**: \`law::jurisdiction::federal\`, \`law::jurisdiction::state\`, \`law::jurisdiction::majority\`, \`law::jurisdiction::minority\`
- **Exam**: \`law::mbe\`, \`law::mee\`
- **Card type**: \`law::type::rule\`, \`law::type::case\`, \`law::type::element\`, \`law::type::test\`, \`law::type::defense\`, \`law::type::exception\``,

  tagGoodExamples: `- ["law::torts", "law::type::element", "law::jurisdiction::majority", "law::mbe"] for a negligence elements card
- ["law::contracts", "law::type::rule", "law::jurisdiction::federal"] for a UCC card
- ["law::criminal", "law::type::defense", "law::mbe"] for a self-defense card`,

  tagBadExamples: `- ["law", "torts", "negligence"] (not namespaced)
- Tags without the \`law::\` prefix
- More than 4 tags
- Tags with spaces or uppercase`,

  formattingCssClasses: `- \`fc-front\`, \`fc-back\` — outermost wrappers
- \`fc-section\` — content block (combine with: fc-meaning, fc-notes, fc-source, fc-meta)
- \`fc-heading\`, \`fc-content\` — section label and body
- \`fc-tag\` — metadata chips`,

  formattingFlagRules: `- **Improper citation format**: Flag non-Bluebook citations — e.g., note "Citation format: 'Miranda v. Arizona' should use Bluebook: Miranda v. Arizona, 384 U.S. 436 (1966)" in context_notes.
- **Un-enumerated elements**: Flag lists without numbers — e.g., note "Elements should be numbered: (1), (2), (3) for clarity" in context_notes.
- **Inconsistent case name formatting**: Flag style issues — e.g., note "Case names should be italicized per Bluebook Rule 2" in context_notes.`,

  imageQueryGuidance: `- Generate a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture
- Must be English regardless of card language
- NEVER use single technical terms as queries (e.g., "jurisdiction", "tort")
- For legal procedures: describe someone IN the legal setting
- For institutions: describe the physical building or courtroom`,

  imageQueryNullConditions:
    '- Return null for rules, statutes, case holdings, or definitions',

  imageQueryExamples: `- Good: "courtroom judge gaveling bench", "lawyer reviewing contract office"
- Bad: "tort" (single term), "legal concept" (too generic)`,

  fewShotExamples:
    ENHANCE_LAW_FEW_SHOT_EXAMPLES as unknown as EnhanceFewShotExample[],

  userMessageDomainLabel: 'legal',
};
