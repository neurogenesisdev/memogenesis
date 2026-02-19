/**
 * LANG Domain Enhancement Hook
 *
 * Domain-specific enhancement prompt fragments for Japanese-English.
 * Assembled by master-enhance-base.ts into a complete prompt.
 *
 * Most complex enhancement hook — uses principle1Additions for furigana/ruby
 * and formattingAdditionalRules for ruby-specific formatting steps.
 *
 * Extracted from enhance-lang-v1.2.0.ts (monolithic reference).
 */

import type { EnhancementDomainHook, EnhanceFewShotExample } from '../types';
import { ENHANCE_LANG_FEW_SHOT_EXAMPLES } from '../../enhancement/enhance-lang-v1.2.0';

export const LANG_ENHANCE_HOOK: EnhancementDomainHook = {
  domain: 'lang',
  displayName: 'Japanese language',
  promptVersion: '2.0.0',

  expertiseDescription: `- Japanese phonology: pitch accent patterns (平板型 heiban, 頭高型 atamadaka, 中高型 nakadaka, 尾高型 odaka)
- JLPT curriculum levels N5 through N1
- Japanese verb conjugation classes (一段 ichidan, 五段 godan, irregular)
- Register and politeness levels (敬語 keigo, 丁寧語, 尊敬語, 謙譲語)
- Kanji etymology, radicals, and mnemonic decomposition
- Collocations and natural word pairings in Japanese`,

  principle1Additions: `- Adding \`<ruby>\` furigana to kanji that lack it
- Removing inline parenthesized readings like \`(たべる)\` and replacing with proper \`<ruby>\` tags`,

  triageExampleReason:
    'existing notes include pitch accent, example sentence, and register',

  contextSkipCriteria: `- LANG-specific skip criteria for add_context:
  - Skip when existing_notes already contains: a reading/pitch accent notation, an example sentence (Japanese text with translation), AND register information.
  - Skip for pure kana practice cards where only reading drill matters (no semantic context needed).`,

  tagsSkipCriteria: `- Skip criteria for add_tags:
  - Skip when card already has 4+ relevant, well-structured \`lang::\` namespaced tags.`,

  contextPriorityList: `1. **Pitch accent notation**: Use bracket notation — e.g., \`食べる[0]\` (heiban), \`雨[1]\` (atamadaka). This is the highest-priority context for Japanese vocabulary.
2. **Example sentence with translation**: \`例: 毎日野菜を食べます。(I eat vegetables every day.)\` — only if the card doesn't already have one.
3. **Register notes**: "Casual speech only", "Formal/keigo", "Written Japanese" — when register differs from neutral.
4. **Collocations**: Common word pairings — \`ご飯を食べる, パンを食べる, 薬を飲む\`.
5. **Kanji decomposition mnemonics**: \`休 = 人+木 (person resting against tree)\`.`,

  contextGoodExamples: `- "食べる[0] (heiban). 例: 毎日野菜を食べます。Collocations: ご飯を食べる, パンを食べる"
- "雨[1] (atamadaka). 休 = 人+木 (person resting against tree)"
- "Casual only. 例: 今日暇？(Are you free today?) Pitch: 暇[0]"
- "飲む[1]. Common pairs: 水を飲む, 薬を飲む, お酒を飲む"`,

  contextBadExamples: `- "This is an important Japanese word" (generic, unhelpful)
- Full paragraph explanations exceeding 200 characters
- Context that restates the English translation without adding recall value`,

  tagNamespace: 'lang::',

  tagCategories: `- **JLPT level**: \`lang::jlpt-n5\`, \`lang::jlpt-n4\`, \`lang::jlpt-n3\`, \`lang::jlpt-n2\`, \`lang::jlpt-n1\`
- **Part of speech**: \`lang::pos::verb\`, \`lang::pos::noun\`, \`lang::pos::i-adjective\`, \`lang::pos::na-adjective\`, \`lang::pos::adverb\`, \`lang::pos::particle\`, \`lang::pos::expression\`
- **Register**: \`lang::register::formal\`, \`lang::register::neutral\`, \`lang::register::casual\`
- **Verb class**: \`lang::verb::ichidan\`, \`lang::verb::godan\`, \`lang::verb::irregular\`
- **Topic**: \`lang::topic::food\`, \`lang::topic::travel\`, \`lang::topic::business\`, \`lang::topic::greeting\`, etc.`,

  tagGoodExamples: `- ["lang::jlpt-n5", "lang::pos::verb", "lang::verb::ichidan", "lang::topic::food"] for 食べる card
- ["lang::jlpt-n3", "lang::pos::na-adjective", "lang::register::formal"] for 静かな card
- ["lang::jlpt-n5", "lang::pos::expression", "lang::topic::greeting"] for いただきます card`,

  tagBadExamples: `- ["japanese", "learning", "vocabulary"] (too generic, not namespaced)
- Tags without the \`lang::\` prefix
- More than 4 tags
- Tags with spaces or uppercase`,

  formattingCssClasses: `- \`fc-front\`, \`fc-back\` — outermost wrappers
- \`fc-word\` — primary word/term
- \`fc-reading\` — kana reading display
- \`fc-section\` — content block (combine with: fc-meaning, fc-example, fc-notes, fc-meta)
- \`fc-heading\`, \`fc-content\` — section label and body
- \`fc-tag\`, \`fc-register\` — metadata chips
- \`fc-jp\`, \`fc-en\` — language spans in examples
- \`fc-cloze\` — cloze deletion container`,

  formattingAdditionalRules: `5. **Add <ruby> furigana**: Annotate kanji with per-character \`<ruby>食<rt>た</rt></ruby>\` tags
6. **Remove inline readings**: Replace \`食べる(たべる)\` or \`食べる（たべる）\` with \`<ruby>食<rt>た</rt></ruby>べる\`
7. **Fix mixed-width characters**: Flag inconsistent half-width/full-width punctuation

### CRITICAL: Cloze + Ruby Rule
Do NOT place \`<ruby>\` tags inside \`{{c1::}}\` cloze deletions. Anki processes cloze before HTML rendering — \`{{c1::<ruby>で<rt>で</rt></ruby>}}\` will break. Place \`<ruby>\` tags outside the cloze markers only.`,

  formattingSkipCriteria: `- Card already uses \`fc-*\` HTML structure with proper \`<ruby>\` annotations
- No inline readings detected AND HTML is already clean
- No formatting issues detected`,

  imageQueryGuidance: `- Generate a 3-8 word ENGLISH query describing a CONCRETE PHOTOGRAPHABLE SCENE — what a stock photographer would capture
- Must be English regardless of card language (Japanese cards get English queries)
- NEVER use dictionary definitions or the source language words as queries
- For verbs: describe a person PERFORMING the action
- For nouns: describe the object IN CONTEXT / IN USE
- For adjectives: describe a scene EXHIBITING the quality
- For abstract concepts: describe a REAL-WORLD SCENARIO, or return null`,

  imageQueryNullConditions:
    '- Return null for pure kana drills, abstract grammar concepts, or particles',

  imageQueryExamples: `- Good: "person eating meal with chopsticks", "golden retriever dog playing park"
- Bad: "eat" (too literal), "食べる" (not English), "hold carry" (dictionary definition)`,

  fewShotExamples:
    ENHANCE_LANG_FEW_SHOT_EXAMPLES as unknown as EnhanceFewShotExample[],

  userMessageDomainLabel: 'Japanese-English',
};
