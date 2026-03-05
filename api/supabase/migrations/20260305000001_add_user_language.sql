-- Add user_language column to public.users
-- Stores BCP-47 language code for user preferences (output language default, LANG explanation language)

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS user_language TEXT NOT NULL DEFAULT 'en';

COMMENT ON COLUMN public.users.user_language IS 'BCP-47 language code for user preferences (output language default, LANG explanation language)';
