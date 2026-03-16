import type { SupabaseClient } from '@supabase/supabase-js';
import type { CardDomain } from '../lib/validation/cards';
import type { Env } from '../types';
import { indexCards } from './embeddings';

interface GeneratedCard {
  front: string;
  back: string;
  card_type: string;
  tags: string[];
  notes: string;
  source_quote: string;
  confidence_scores: { atomicity: number; self_contained: number };
  [key: string]: unknown;
}

function asGeneratedCard(card: unknown): GeneratedCard {
  return card as GeneratedCard;
}

/**
 * Extracts domain-specific metadata from a generated card.
 * Each domain stores its metadata under a `{domain}_metadata` key.
 */
function extractMetadata(card: GeneratedCard, domain: CardDomain): Record<string, unknown> {
  const metadataKeys: Record<CardDomain, string> = {
    lang: 'lang_metadata',
    general: 'general_metadata',
    med: 'med_metadata',
    'stem-m': 'stem_m_metadata',
    'stem-cs': 'stem_cs_metadata',
    fin: 'fin_metadata',
    law: 'law_metadata',
    arts: 'arts_metadata',
    skill: 'skill_metadata',
    mem: 'mem_metadata',
  };

  const key = metadataKeys[domain];
  const metadata = card[key];
  return (metadata && typeof metadata === 'object' ? metadata : {}) as Record<string, unknown>;
}

/**
 * Persists generated cards to the database.
 * Designed to run in `waitUntil` — never throws, only logs errors.
 */
export async function persistGeneratedCards(
  supabase: SupabaseClient,
  userId: string,
  generationRequestId: string,
  domain: CardDomain,
  rawCards: unknown[],
  env?: Env,
): Promise<void> {
  const cards = rawCards.map(asGeneratedCard);
  if (cards.length === 0) return;

  const rows = cards.map((card) => ({
    user_id: userId,
    generation_request_id: generationRequestId,
    front: card.front,
    back: card.back,
    card_type: card.card_type,
    tags: card.tags,
    notes: card.notes,
    source_quote: card.source_quote,
    domain,
    metadata: extractMetadata(card, domain),
    confidence_scores: card.confidence_scores,
  }));

  try {
    const { data, error } = await supabase
      .from('cards')
      .insert(rows)
      .select('id, front, domain');
    if (error) {
      console.error(
        JSON.stringify({
          event: 'card_persistence_failed',
          user_id: userId,
          generation_request_id: generationRequestId,
          card_count: cards.length,
          error: error.message,
        }),
      );
      return;
    }

    // Index cards into Vectorize (fire-and-forget within waitUntil)
    if (env?.CARD_FRONTS_INDEX && data) {
      try {
        await indexCards(userId, data, env, supabase, 'generated');
      } catch {
        // Never let indexing fail persistence
      }
    }
  } catch (err) {
    console.error(
      JSON.stringify({
        event: 'card_persistence_error',
        user_id: userId,
        generation_request_id: generationRequestId,
        error: err instanceof Error ? err.message : 'Unknown error',
      }),
    );
  }
}
