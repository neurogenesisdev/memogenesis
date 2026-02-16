import { describe, it, expect } from 'vitest';
import { getGenerationConfig } from '../../../src/lib/prompts/generation/index';
import { getEnhancementConfig } from '../../../src/lib/prompts/enhancement/index';
import type { CardDomain } from '../../../src/lib/validation/cards';

// --- Generation registry (9 domains, excludes 'lang' which uses hook system) ---

const GENERATION_DOMAINS: CardDomain[] = [
  'general',
  'med',
  'stem-m',
  'stem-cs',
  'fin',
  'law',
  'arts',
  'skill',
  'mem',
];

describe('generation prompt registry', () => {
  it.each(GENERATION_DOMAINS)(
    'returns a valid config for "%s" domain',
    (domain) => {
      const config = getGenerationConfig(domain);
      expect(config).toBeDefined();
      expect(typeof config!.buildSystemPrompt).toBe('function');
      expect(typeof config!.buildUserMessage).toBe('function');
      expect(typeof config!.promptVersion).toBe('string');
      expect(config!.promptVersion.length).toBeGreaterThan(0);
      expect(config!.zodSchema).toBeDefined();
      expect(typeof config!.validateAndFilter).toBe('function');
    },
  );

  it('returns undefined for "lang" domain (uses hook system)', () => {
    const config = getGenerationConfig('lang');
    expect(config).toBeUndefined();
  });

  it('buildSystemPrompt returns a non-empty string for all domains', () => {
    for (const domain of GENERATION_DOMAINS) {
      const config = getGenerationConfig(domain)!;
      const prompt = config.buildSystemPrompt();
      expect(prompt.length).toBeGreaterThan(0);
    }
  });
});

// --- Enhancement registry (all 10 domains + generic fallback) ---

const ENHANCEMENT_DOMAINS: CardDomain[] = [
  'lang',
  'general',
  'med',
  'stem-m',
  'stem-cs',
  'fin',
  'law',
  'arts',
  'skill',
  'mem',
];

describe('enhancement prompt registry', () => {
  it.each(ENHANCEMENT_DOMAINS)(
    'returns a valid config for "%s" domain',
    (domain) => {
      const config = getEnhancementConfig(domain);
      expect(config).toBeDefined();
      expect(typeof config.buildSystemPrompt).toBe('function');
      expect(typeof config.buildUserMessage).toBe('function');
      expect(typeof config.promptVersion).toBe('string');
      expect(config.promptVersion.length).toBeGreaterThan(0);
    },
  );

  it('returns generic fallback for unknown domain', () => {
    const config = getEnhancementConfig('unknown-domain' as CardDomain);
    expect(config).toBeDefined();
    expect(typeof config.buildSystemPrompt).toBe('function');
    expect(typeof config.buildUserMessage).toBe('function');
  });

  it('buildSystemPrompt returns a non-empty string for all domains', () => {
    for (const domain of ENHANCEMENT_DOMAINS) {
      const config = getEnhancementConfig(domain);
      const prompt = config.buildSystemPrompt();
      expect(prompt.length).toBeGreaterThan(0);
    }
  });
});
