-- Cards table: stores generated flashcards per user
CREATE TABLE cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  generation_request_id TEXT NOT NULL,
  front TEXT NOT NULL,
  back TEXT NOT NULL,
  card_type TEXT NOT NULL CHECK (card_type IN ('basic', 'cloze')),
  tags TEXT[] NOT NULL DEFAULT '{}',
  notes TEXT NOT NULL DEFAULT '',
  source_quote TEXT NOT NULL DEFAULT '',
  domain TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}',
  confidence_scores JSONB NOT NULL DEFAULT '{}',
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_cards_user_created ON cards (user_id, created_at DESC);
CREATE INDEX idx_cards_user_domain ON cards (user_id, domain) WHERE NOT is_deleted;
CREATE INDEX idx_cards_generation_request ON cards (generation_request_id);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_cards_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER cards_updated_at
  BEFORE UPDATE ON cards
  FOR EACH ROW
  EXECUTE FUNCTION update_cards_updated_at();

-- RLS
ALTER TABLE cards ENABLE ROW LEVEL SECURITY;

CREATE POLICY cards_select_own ON cards
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY cards_insert_own ON cards
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY cards_update_own ON cards
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY cards_delete_own ON cards
  FOR DELETE USING (auth.uid() = user_id);
