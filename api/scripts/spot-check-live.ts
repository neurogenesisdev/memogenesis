/**
 * Live spot-check: calls Claude API directly with 2 domain enhance prompts.
 *
 * Run: npx tsx scripts/spot-check-live.ts
 */

import * as dotenv from 'dotenv';
import * as fs from 'fs';

// Load .dev.vars
const devVars = fs.readFileSync('.dev.vars', 'utf-8');
for (const line of devVars.split('\n')) {
  const match = line.match(/^([^#]\S+?)=["']?(.+?)["']?\s*$/);
  if (match) process.env[match[1]] = match[2];
}

const ANTHROPIC_API_KEY = process.env['ANTHROPIC_API_KEY'];
if (!ANTHROPIC_API_KEY) {
  console.error('Missing ANTHROPIC_API_KEY in .dev.vars');
  process.exit(1);
}

import { buildEnhanceGeneralSystemPrompt, buildEnhanceGeneralUserMessage } from '../src/lib/prompts/enhance-general-v1.0.0';
import { buildEnhanceStemCSSystemPrompt, buildEnhanceStemCSUserMessage } from '../src/lib/prompts/enhance-stem-cs-v1.0.0';
import { buildEnhanceLawSystemPrompt, buildEnhanceLawUserMessage } from '../src/lib/prompts/enhance-law-v1.0.0';

interface TestCase {
  name: string;
  buildSystemPrompt: () => string;
  buildUserMessage: typeof buildEnhanceGeneralUserMessage;
  cards: Array<{ id: string; front: string; back: string; existing_tags: string[]; existing_notes: string }>;
}

const tests: TestCase[] = [
  {
    name: 'GENERAL',
    buildSystemPrompt: buildEnhanceGeneralSystemPrompt,
    buildUserMessage: buildEnhanceGeneralUserMessage,
    cards: [
      { id: 'gen-live-1', front: 'What is the tallest mountain in the world?', back: 'Mount Everest', existing_tags: [], existing_notes: '' },
    ],
  },
  {
    name: 'STEM-CS',
    buildSystemPrompt: buildEnhanceStemCSSystemPrompt,
    buildUserMessage: buildEnhanceStemCSUserMessage,
    cards: [
      { id: 'cs-live-1', front: 'What is the time complexity of quicksort?', back: 'O(n log n) average case', existing_tags: ['sorting'], existing_notes: '' },
    ],
  },
  {
    name: 'LAW',
    buildSystemPrompt: buildEnhanceLawSystemPrompt,
    buildUserMessage: buildEnhanceLawUserMessage,
    cards: [
      { id: 'law-live-1', front: 'What is the rule in Hadley v Baxendale?', back: 'Damages must be foreseeable at the time of contract formation', existing_tags: ['contracts'], existing_notes: '' },
    ],
  },
];

async function callClaude(systemPrompt: string, userMessage: string): Promise<string> {
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': ANTHROPIC_API_KEY!,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-5-20250929',
      max_tokens: 2048,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }],
    }),
  });

  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`Claude API ${resp.status}: ${body}`);
  }

  const data = await resp.json() as { content: Array<{ text: string }> };
  return data.content[0].text;
}

async function main() {
  console.log('=== Live Enhancement Spot-Check (3 domains) ===\n');

  for (const test of tests) {
    console.log(`--- ${test.name} ---`);
    const systemPrompt = test.buildSystemPrompt();
    const userMessage = test.buildUserMessage(
      test.cards,
      { add_context: true, add_tags: true, fix_formatting: true },
    );

    try {
      const raw = await callClaude(systemPrompt, userMessage);
      let content = raw.trim();
      if (content.startsWith('```')) {
        content = content.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
      }
      const parsed = JSON.parse(content);

      // Validate structure
      const card = parsed.enhanced_cards?.[0];
      if (!card) {
        console.log('FAIL: no enhanced_cards in response');
        console.log('Raw:', content.slice(0, 200));
        continue;
      }

      const checks: string[] = [];
      if (card.id === test.cards[0].id) checks.push('id matches');
      else checks.push(`FAIL: id mismatch (${card.id} vs ${test.cards[0].id})`);

      if (card.context_notes && card.context_notes.length > 0) checks.push(`context: "${card.context_notes.slice(0, 80)}..."`);
      else checks.push('WARN: no context_notes');

      if (card.suggested_tags && card.suggested_tags.length > 0) checks.push(`tags: [${card.suggested_tags.join(', ')}]`);
      else checks.push('WARN: no suggested_tags');

      if (card.skipped_enhancements) checks.push(`skipped: ${card.skipped_enhancements.length} enhancements`);

      console.log('PASS');
      for (const c of checks) console.log(`  ${c}`);
    } catch (e) {
      console.log(`FAIL: ${e}`);
    }
    console.log();
  }
}

main().catch(console.error);
