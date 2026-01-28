-- Create usage_records table for tracking all billable actions
CREATE TABLE public.usage_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL CHECK (action_type IN ('generate', 'enhance', 'tts', 'image')),
  product_source TEXT NOT NULL CHECK (product_source IN ('anki_addon', 'browser_extension', 'android_app', 'api')),
  card_count INTEGER NOT NULL DEFAULT 0,
  tokens_used INTEGER NOT NULL DEFAULT 0,
  cost_cents INTEGER NOT NULL DEFAULT 0,
  stripe_usage_record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create generation_requests table for tracking card generation jobs
CREATE TABLE public.generation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL CHECK (content_type IN ('text', 'url', 'pdf')),
  domain TEXT NOT NULL,
  content_size_bytes INTEGER NOT NULL,
  source_content_hash TEXT NOT NULL,
  cards_generated INTEGER NOT NULL DEFAULT 0,
  prompt_version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Reuse the update_updated_at() trigger function from users table
CREATE TRIGGER set_updated_at_usage_records
  BEFORE UPDATE ON public.usage_records
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER set_updated_at_generation_requests
  BEFORE UPDATE ON public.generation_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at();

-- Indexes for common query patterns
CREATE INDEX idx_usage_records_user_created
  ON public.usage_records (user_id, created_at);

CREATE INDEX idx_usage_records_user_action_created
  ON public.usage_records (user_id, action_type, created_at);

CREATE INDEX idx_generation_requests_user_created
  ON public.generation_requests (user_id, created_at);

-- Enable Row Level Security
ALTER TABLE public.usage_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.generation_requests ENABLE ROW LEVEL SECURITY;

-- RLS: Users can read their own usage records
CREATE POLICY "usage_records_select_own"
  ON public.usage_records FOR SELECT
  USING (auth.uid() = user_id);

-- RLS: Users can insert their own usage records
CREATE POLICY "usage_records_insert_own"
  ON public.usage_records FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- RLS: Users can read their own generation requests
CREATE POLICY "generation_requests_select_own"
  ON public.generation_requests FOR SELECT
  USING (auth.uid() = user_id);

-- RLS: Users can insert their own generation requests
CREATE POLICY "generation_requests_insert_own"
  ON public.generation_requests FOR INSERT
  WITH CHECK (auth.uid() = user_id);
