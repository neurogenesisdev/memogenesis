CREATE TABLE vector_index (
  vector_id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('generated', 'imported', 'anki')),
  source_ref TEXT,                 -- card_id or external note_id
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_vector_index_user ON vector_index(user_id);
CREATE INDEX idx_vector_index_user_source ON vector_index(user_id, source);
CREATE INDEX idx_vector_index_source_ref ON vector_index(source_ref);

ALTER TABLE vector_index ENABLE ROW LEVEL SECURITY;
-- No anon/user policies — all access via service role key (bypasses RLS)
