/**
 * Spot-check script for domain-specific enhancement prompts.
 *
 * Tests that each domain's enhance prompt builds correctly and
 * produces valid system prompts with few-shot examples.
 *
 * Run: npx tsx scripts/spot-check-enhance.ts
 */

import { buildEnhanceGeneralSystemPrompt, buildEnhanceGeneralUserMessage, ENHANCE_GENERAL_PROMPT_VERSION } from '../src/lib/prompts/enhance-general-v1.0.0';
import { buildEnhanceStemMSystemPrompt, buildEnhanceStemMUserMessage, ENHANCE_STEM_M_PROMPT_VERSION } from '../src/lib/prompts/enhance-stem-m-v1.0.0';
import { buildEnhanceStemCSSystemPrompt, buildEnhanceStemCSUserMessage, ENHANCE_STEM_CS_PROMPT_VERSION } from '../src/lib/prompts/enhance-stem-cs-v1.0.0';
import { buildEnhanceFinSystemPrompt, buildEnhanceFinUserMessage, ENHANCE_FIN_PROMPT_VERSION } from '../src/lib/prompts/enhance-fin-v1.0.0';
import { buildEnhanceLawSystemPrompt, buildEnhanceLawUserMessage, ENHANCE_LAW_PROMPT_VERSION } from '../src/lib/prompts/enhance-law-v1.0.0';
import { buildEnhanceArtsSystemPrompt, buildEnhanceArtsUserMessage, ENHANCE_ARTS_PROMPT_VERSION } from '../src/lib/prompts/enhance-arts-v1.0.0';
import { buildEnhanceSkillSystemPrompt, buildEnhanceSkillUserMessage, ENHANCE_SKILL_PROMPT_VERSION } from '../src/lib/prompts/enhance-skill-v1.0.0';
import { buildEnhanceMemSystemPrompt, buildEnhanceMemUserMessage, ENHANCE_MEM_PROMPT_VERSION } from '../src/lib/prompts/enhance-mem-v1.0.0';

interface DomainCheck {
  name: string;
  version: string;
  buildSystemPrompt: () => string;
  buildUserMessage: typeof buildEnhanceGeneralUserMessage;
  testCard: { id: string; front: string; back: string; existing_tags: string[]; existing_notes: string };
}

const domains: DomainCheck[] = [
  {
    name: 'GENERAL',
    version: ENHANCE_GENERAL_PROMPT_VERSION,
    buildSystemPrompt: buildEnhanceGeneralSystemPrompt,
    buildUserMessage: buildEnhanceGeneralUserMessage,
    testCard: { id: 'gen-test', front: 'What is the speed of light?', back: '299,792,458 m/s', existing_tags: [], existing_notes: '' },
  },
  {
    name: 'STEM-M',
    version: ENHANCE_STEM_M_PROMPT_VERSION,
    buildSystemPrompt: buildEnhanceStemMSystemPrompt,
    buildUserMessage: buildEnhanceStemMUserMessage,
    testCard: { id: 'stemm-test', front: 'State the quadratic formula.', back: 'x = (-b ± √(b²-4ac)) / 2a', existing_tags: [], existing_notes: '' },
  },
  {
    name: 'STEM-CS',
    version: ENHANCE_STEM_CS_PROMPT_VERSION,
    buildSystemPrompt: buildEnhanceStemCSSystemPrompt,
    buildUserMessage: buildEnhanceStemCSUserMessage,
    testCard: { id: 'cs-test', front: 'What is a hash table?', back: 'A data structure that maps keys to values using a hash function', existing_tags: [], existing_notes: '' },
  },
  {
    name: 'FIN',
    version: ENHANCE_FIN_PROMPT_VERSION,
    buildSystemPrompt: buildEnhanceFinSystemPrompt,
    buildUserMessage: buildEnhanceFinUserMessage,
    testCard: { id: 'fin-test', front: 'What is ROE?', back: 'Net Income / Shareholders Equity', existing_tags: [], existing_notes: '' },
  },
  {
    name: 'LAW',
    version: ENHANCE_LAW_PROMPT_VERSION,
    buildSystemPrompt: buildEnhanceLawSystemPrompt,
    buildUserMessage: buildEnhanceLawUserMessage,
    testCard: { id: 'law-test', front: 'What is consideration in contract law?', back: 'A bargained-for exchange of value between parties', existing_tags: [], existing_notes: '' },
  },
  {
    name: 'ARTS',
    version: ENHANCE_ARTS_PROMPT_VERSION,
    buildSystemPrompt: buildEnhanceArtsSystemPrompt,
    buildUserMessage: buildEnhanceArtsUserMessage,
    testCard: { id: 'arts-test', front: 'Who painted the Mona Lisa?', back: 'Leonardo da Vinci', existing_tags: [], existing_notes: '' },
  },
  {
    name: 'SKILL',
    version: ENHANCE_SKILL_PROMPT_VERSION,
    buildSystemPrompt: buildEnhanceSkillSystemPrompt,
    buildUserMessage: buildEnhanceSkillUserMessage,
    testCard: { id: 'skill-test', front: 'What is the claw grip in knife skills?', back: 'Curl fingers inward, tucking tips under, using knuckles as a guide for the blade', existing_tags: [], existing_notes: '' },
  },
  {
    name: 'MEM',
    version: ENHANCE_MEM_PROMPT_VERSION,
    buildSystemPrompt: buildEnhanceMemSystemPrompt,
    buildUserMessage: buildEnhanceMemUserMessage,
    testCard: { id: 'mem-test', front: 'Major System: What image for 32?', back: 'MooN (M=3, N=2)', existing_tags: [], existing_notes: '' },
  },
];

console.log('=== Enhancement Prompt Spot-Check ===\n');

let passed = 0;
let failed = 0;

for (const domain of domains) {
  const checks: string[] = [];
  let domainPassed = true;

  // Check 1: Version is 1.0.0
  if (domain.version !== '1.0.0') {
    checks.push(`  FAIL: version is '${domain.version}', expected '1.0.0'`);
    domainPassed = false;
  }

  // Check 2: System prompt builds without error and contains domain-specific content
  try {
    const systemPrompt = domain.buildSystemPrompt();
    if (systemPrompt.length < 1000) {
      checks.push(`  FAIL: system prompt too short (${systemPrompt.length} chars)`);
      domainPassed = false;
    }
    if (!systemPrompt.includes('EXAMPLES')) {
      checks.push('  FAIL: system prompt missing EXAMPLES section');
      domainPassed = false;
    }
    if (!systemPrompt.includes('enhanced_cards')) {
      checks.push('  FAIL: system prompt missing output format');
      domainPassed = false;
    }
    if (!systemPrompt.includes('skipped_enhancements')) {
      checks.push('  FAIL: system prompt missing skipped_enhancements');
      domainPassed = false;
    }
    checks.push(`  OK: system prompt builds (${systemPrompt.length} chars)`);
  } catch (e) {
    checks.push(`  FAIL: system prompt throws: ${e}`);
    domainPassed = false;
  }

  // Check 3: User message builds with test card
  try {
    const userMsg = domain.buildUserMessage(
      [domain.testCard],
      { add_context: true, add_tags: true, fix_formatting: true },
    );
    if (!userMsg.includes(domain.testCard.id)) {
      checks.push('  FAIL: user message missing card id');
      domainPassed = false;
    }
    if (!userMsg.includes('requested_enhancements')) {
      checks.push('  FAIL: user message missing enhancements');
      domainPassed = false;
    }
    checks.push(`  OK: user message builds (${userMsg.length} chars)`);
  } catch (e) {
    checks.push(`  FAIL: user message throws: ${e}`);
    domainPassed = false;
  }

  // Check 4: Few-shot examples contain 3 examples
  try {
    const prompt = domain.buildSystemPrompt();
    const exampleCount = (prompt.match(/### Example:/g) || []).length;
    if (exampleCount !== 3) {
      checks.push(`  FAIL: expected 3 few-shot examples, found ${exampleCount}`);
      domainPassed = false;
    } else {
      checks.push('  OK: 3 few-shot examples present');
    }
  } catch (e) {
    checks.push(`  FAIL: example check throws: ${e}`);
    domainPassed = false;
  }

  if (domainPassed) {
    console.log(`PASS  ${domain.name} (v${domain.version})`);
    passed++;
  } else {
    console.log(`FAIL  ${domain.name} (v${domain.version})`);
    failed++;
  }
  for (const check of checks) {
    console.log(check);
  }
  console.log();
}

console.log(`\n=== Results: ${passed}/${passed + failed} domains passed ===`);
if (failed > 0) {
  process.exit(1);
}
