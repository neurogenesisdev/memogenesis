import { describe, it, expect } from 'vitest';
import { getHook, getHookOptionsForUI } from '../../../src/lib/prompts/hooks/hook-registry';
import { buildMasterPrompt } from '../../../src/lib/prompts/hooks/master-base';
import {
  ARTS_DOMAIN_HOOK,
  buildArtsOutputSchema,
} from '../../../src/lib/prompts/hooks/arts/arts-domain-hook';
import { ARTS_MUSIC_THEORY_HOOK } from '../../../src/lib/prompts/hooks/arts/arts-music-theory-hook';
import { composeWithSubHook } from '../../../src/routes/generate';
import { getGenerationConfig } from '../../../src/lib/prompts/generation';
import { ArtsCardSchema } from '../../../src/lib/validation/cards';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildMusicTheoryPrompt(): string {
  const schema = buildArtsOutputSchema(ARTS_MUSIC_THEORY_HOOK);
  return buildMasterPrompt(ARTS_DOMAIN_HOOK, ARTS_MUSIC_THEORY_HOOK, schema);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getArtsMetaProps(schema: Record<string, unknown>): Record<string, any> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const s = schema as any;
  return s['properties']['cards']['items']['properties']['arts_metadata']['properties'] as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Registry tests
// ---------------------------------------------------------------------------

describe('ARTS Music Theory Hook Registry', () => {
  it('getHook returns ARTS_MUSIC_THEORY_HOOK for arts:music-theory', () => {
    const hook = getHook('arts', 'music-theory');
    expect(hook.hookKey).toBe('music-theory');
    expect(hook.displayName).toBe('Music Theory');
    expect(hook.domain).toBe('arts');
  });

  it('getHookOptionsForUI returns 2 options for arts domain', () => {
    const options = getHookOptionsForUI('arts');
    expect(options).toHaveLength(2);
    const keys = options.map((o) => o.key);
    expect(keys).toContain('arts');
    expect(keys).toContain('music-theory');
  });

  it('getHook throws for nonexistent arts hook', () => {
    expect(() => getHook('arts', 'nonexistent')).toThrow('Hook not found');
  });
});

// ---------------------------------------------------------------------------
// Prompt assembly tests
// ---------------------------------------------------------------------------

describe('ARTS Music Theory Prompt Assembly', () => {
  const prompt = buildMusicTheoryPrompt();

  it('contains universal rules (atomicity, self-containment, source fidelity)', () => {
    expect(prompt).toContain('Atomicity');
    expect(prompt).toContain('Self-Containment');
    expect(prompt).toContain('Source Fidelity');
    expect(prompt).toContain('CONFIDENCE SCORING');
  });

  it('contains parent ARTS card types (identification, artist, work, movement)', () => {
    expect(prompt).toContain('Identification Cards');
    expect(prompt).toContain('Artist Cards');
    expect(prompt).toContain('Work Cards');
    expect(prompt).toContain('Movement Cards');
  });

  it('contains music theory-specific interval/scale/chord rules', () => {
    expect(prompt).toContain('Music Theory Sub-Hook Rules');
    expect(prompt).toContain('Interval Naming');
    expect(prompt).toContain('Scale and Mode Structure');
    expect(prompt).toContain('Chord Construction');
  });

  it('contains key signature and enharmonic rules', () => {
    expect(prompt).toContain('Key Signatures');
    expect(prompt).toContain('circle of fifths');
    expect(prompt).toContain('Enharmonic Equivalence');
  });

  it('contains cloze CONDITIONAL override', () => {
    expect(prompt).toContain('Cloze Policy Override: CONDITIONAL');
    expect(prompt).toContain('USE cloze');
    expect(prompt).toContain('DO NOT use cloze');
  });

  it('contains audio_recommended guidance', () => {
    expect(prompt).toContain('Audio Flagging Default');
    expect(prompt).toContain('audio_recommended: true');
  });

  it('excludes LANG-specific content', () => {
    expect(prompt).not.toContain('<ruby>\u98DF<rt>\u305F</rt></ruby>');
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('furigana');
  });

  it('excludes MED-specific content', () => {
    expect(prompt).not.toContain('educational purposes only');
    expect(prompt).not.toContain('sub_domain');
  });

  it('excludes STEM-CS-specific content', () => {
    expect(prompt).not.toContain('output_prediction');
    expect(prompt).not.toContain('fc-code');
  });

  it('assembled prompt is under 5000 words', () => {
    const words = prompt.split(/\s+/).length;
    expect(words).toBeLessThan(5000);
  });
});

// ---------------------------------------------------------------------------
// Schema builder tests
// ---------------------------------------------------------------------------

describe('buildArtsOutputSchema with music theory sub-hook', () => {
  it('without arg returns base schema (no music theory extensions)', () => {
    const schema = buildArtsOutputSchema();
    const metaProps = getArtsMetaProps(schema);
    expect(metaProps).toHaveProperty('field');
    expect(metaProps).toHaveProperty('card_subtype');
    expect(metaProps).not.toHaveProperty('notation_system');
    expect(metaProps).not.toHaveProperty('key_signature');
    expect(metaProps).not.toHaveProperty('music_level');
    expect(metaProps).not.toHaveProperty('theory_topic');
  });

  it('with ARTS_MUSIC_THEORY_HOOK includes all 4 extension fields', () => {
    const schema = buildArtsOutputSchema(ARTS_MUSIC_THEORY_HOOK);
    const metaProps = getArtsMetaProps(schema);
    expect(metaProps).toHaveProperty('notation_system');
    expect(metaProps).toHaveProperty('key_signature');
    expect(metaProps).toHaveProperty('music_level');
    expect(metaProps).toHaveProperty('theory_topic');
  });

  it('sub-hook schema still includes base arts fields', () => {
    const schema = buildArtsOutputSchema(ARTS_MUSIC_THEORY_HOOK);
    const metaProps = getArtsMetaProps(schema);
    expect(metaProps).toHaveProperty('field');
    expect(metaProps).toHaveProperty('card_subtype');
    expect(metaProps).toHaveProperty('difficulty_level');
    expect(metaProps).toHaveProperty('movement');
    expect(metaProps).toHaveProperty('image_recommended');
    expect(metaProps).toHaveProperty('audio_recommended');
    expect(metaProps).toHaveProperty('image_search_query');
  });

  it('does not mutate the base schema', () => {
    buildArtsOutputSchema(ARTS_MUSIC_THEORY_HOOK);
    const baseSchema = buildArtsOutputSchema();
    const baseMetaProps = getArtsMetaProps(baseSchema);
    expect(baseMetaProps).not.toHaveProperty('notation_system');
    expect(baseMetaProps).not.toHaveProperty('theory_topic');
  });
});

// ---------------------------------------------------------------------------
// Hook interface tests
// ---------------------------------------------------------------------------

describe('ARTS Music Theory Hook Interface', () => {
  it('hookKey is music-theory', () => {
    expect(ARTS_MUSIC_THEORY_HOOK.hookKey).toBe('music-theory');
  });

  it('domain is arts', () => {
    expect(ARTS_MUSIC_THEORY_HOOK.domain).toBe('arts');
  });

  it('displayName is Music Theory', () => {
    expect(ARTS_MUSIC_THEORY_HOOK.displayName).toBe('Music Theory');
  });
});

// ---------------------------------------------------------------------------
// Metadata extension tests
// ---------------------------------------------------------------------------

describe('ARTS Music Theory Metadata Extensions', () => {
  const extensions = ARTS_MUSIC_THEORY_HOOK.metadataSchemaExtensions;

  it('notation_system enum has 6 values (5 + null)', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ext = extensions['notation_system'] as any;
    expect(ext.enum).toHaveLength(6);
    expect(ext.enum).toContain('scientific_pitch');
    expect(ext.enum).toContain('helmholtz');
    expect(ext.enum).toContain('solfege');
    expect(ext.enum).toContain('nashville');
    expect(ext.enum).toContain('roman_numeral');
    expect(ext.enum).toContain(null);
  });

  it('theory_topic enum has 12 values (11 + null)', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ext = extensions['theory_topic'] as any;
    expect(ext.enum).toHaveLength(12);
    expect(ext.enum).toContain('intervals');
    expect(ext.enum).toContain('scales');
    expect(ext.enum).toContain('chords');
    expect(ext.enum).toContain('harmony');
    expect(ext.enum).toContain('rhythm');
    expect(ext.enum).toContain('form');
    expect(ext.enum).toContain('counterpoint');
    expect(ext.enum).toContain('orchestration');
    expect(ext.enum).toContain('ear_training');
    expect(ext.enum).toContain('sight_reading');
    expect(ext.enum).toContain('general');
    expect(ext.enum).toContain(null);
  });

  it('music_level enum has 5 values (4 + null)', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ext = extensions['music_level'] as any;
    expect(ext.enum).toHaveLength(5);
    expect(ext.enum).toContain('beginner');
    expect(ext.enum).toContain('intermediate');
    expect(ext.enum).toContain('advanced');
    expect(ext.enum).toContain('conservatory');
    expect(ext.enum).toContain(null);
  });

  it('key_signature is string type', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ext = extensions['key_signature'] as any;
    expect(ext.type).toContain('string');
    expect(ext.type).toContain('null');
  });
});

// ---------------------------------------------------------------------------
// Few-shot examples tests
// ---------------------------------------------------------------------------

describe('ARTS Music Theory Few-Shot Examples', () => {
  it('has exactly 3 examples', () => {
    expect(ARTS_MUSIC_THEORY_HOOK.fewShotExamples).toHaveLength(3);
  });

  it('interval example has audio_recommended: true', () => {
    const example = ARTS_MUSIC_THEORY_HOOK.fewShotExamples.find((e) => e.name === 'interval_identification');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cards = (example!.output as any).cards;
    expect(cards[0].arts_metadata.audio_recommended).toBe(true);
    expect(cards[0].arts_metadata.notation_system).toBe('scientific_pitch');
    expect(cards[0].arts_metadata.theory_topic).toBe('intervals');
  });

  it('scale example uses cloze card_type', () => {
    const example = ARTS_MUSIC_THEORY_HOOK.fewShotExamples.find((e) => e.name === 'scale_mode_cloze');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cards = (example!.output as any).cards;
    expect(cards[0].card_type).toBe('cloze');
    expect(cards[0].arts_metadata.theory_topic).toBe('scales');
  });

  it('chord example has key_signature populated', () => {
    const example = ARTS_MUSIC_THEORY_HOOK.fewShotExamples.find((e) => e.name === 'chord_quality');
    expect(example).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cards = (example!.output as any).cards;
    expect(cards[0].arts_metadata.key_signature).toBe('C major');
    expect(cards[0].arts_metadata.theory_topic).toBe('chords');
  });
});

// ---------------------------------------------------------------------------
// Cross-domain exclusion tests
// ---------------------------------------------------------------------------

describe('ARTS Music Theory Cross-Domain Exclusion', () => {
  const prompt = buildMusicTheoryPrompt();

  it('no LANG-specific ruby/furigana usage in prompt', () => {
    // Parent ARTS hook mentions <ruby> in a "Do NOT use" instruction — that's fine.
    // What matters is no LANG-specific furigana *generation* rules or examples.
    expect(prompt).not.toContain('<ruby>\u98DF<rt>\u305F</rt></ruby>');
    expect(prompt).not.toContain('furigana');
  });

  it('no JLPT/HSK/TOPIK proficiency levels', () => {
    expect(prompt).not.toContain('jlpt_level');
    expect(prompt).not.toContain('hsk_level');
    expect(prompt).not.toContain('topik_level');
  });

  it('no fc-jp/fc-hanzi language-specific classes', () => {
    expect(prompt).not.toContain('fc-jp');
    expect(prompt).not.toContain('fc-hanzi');
  });
});

// ---------------------------------------------------------------------------
// Validator tests
// ---------------------------------------------------------------------------

describe('ARTS Music Theory Validator', () => {
  it('valid music theory card passes ArtsCardSchema', () => {
    const card = {
      front: '<div class="fc-front"><div class="fc-word">What interval is 4 semitones?</div></div>',
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Major 3rd</div></div></div>',
      card_type: 'basic',
      tags: ['field::music', 'topic::intervals'],
      notes: 'Test note',
      source_quote: 'Test quote',
      confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
      arts_metadata: {
        card_subtype: 'term_card',
        field: 'music',
        difficulty_level: 'survey',
        audio_recommended: true,
      },
    };
    const result = ArtsCardSchema.safeParse(card);
    expect(result.success).toBe(true);
  });

  it('card with music-theory metadata extensions passes', () => {
    const card = {
      front: '<div class="fc-front"><div class="fc-word">What is the Dorian mode formula?</div></div>',
      back: '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">W-H-W-W-W-H-W</div></div></div>',
      card_type: 'basic',
      tags: ['field::music', 'topic::scales'],
      notes: '',
      source_quote: 'Test quote',
      confidence_scores: { atomicity: 1.0, self_contained: 1.0 },
      arts_metadata: {
        card_subtype: 'term_card',
        field: 'music',
        difficulty_level: 'intermediate',
        notation_system: 'scientific_pitch',
        key_signature: 'D minor',
        music_level: 'intermediate',
        theory_topic: 'scales',
        audio_recommended: true,
      },
    };
    const result = ArtsCardSchema.safeParse(card);
    expect(result.success).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Parent displayName tests
// ---------------------------------------------------------------------------

describe('ARTS Parent displayName Update', () => {
  it('parent is now "Arts & Humanities (General)"', () => {
    expect(ARTS_DOMAIN_HOOK.displayName).toBe('Arts & Humanities (General)');
  });

  it('sub-hook is "Music Theory"', () => {
    expect(ARTS_MUSIC_THEORY_HOOK.displayName).toBe('Music Theory');
  });
});

// ---------------------------------------------------------------------------
// composeWithSubHook integration tests
// ---------------------------------------------------------------------------

describe('composeWithSubHook integration for music theory', () => {
  it('composed config buildSystemPrompt includes sub-hook specializedRules', () => {
    const parentConfig = getGenerationConfig('arts')!;
    const composed = composeWithSubHook(parentConfig, ARTS_MUSIC_THEORY_HOOK);
    const prompt = composed.buildSystemPrompt();
    expect(prompt).toContain('Music Theory Sub-Hook Rules');
    expect(prompt).toContain('Interval Naming');
    expect(prompt).toContain('Chord Construction');
  });

  it('composed config preserves parent zodSchema and promptVersion', () => {
    const parentConfig = getGenerationConfig('arts')!;
    const composed = composeWithSubHook(parentConfig, ARTS_MUSIC_THEORY_HOOK);
    expect(composed.zodSchema).toBe(parentConfig.zodSchema);
    expect(composed.promptVersion).toBe(parentConfig.promptVersion);
  });

  it('composed config schema includes music theory metadata extensions', () => {
    const parentConfig = getGenerationConfig('arts')!;
    const composed = composeWithSubHook(parentConfig, ARTS_MUSIC_THEORY_HOOK);
    const prompt = composed.buildSystemPrompt();
    expect(prompt).toContain('"notation_system"');
    expect(prompt).toContain('"key_signature"');
    expect(prompt).toContain('"music_level"');
    expect(prompt).toContain('"theory_topic"');
  });
});
