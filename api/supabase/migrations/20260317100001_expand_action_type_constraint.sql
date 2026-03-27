-- Expand action_type to include import and deck_index
ALTER TABLE public.usage_records DROP CONSTRAINT usage_records_action_type_check;
ALTER TABLE public.usage_records ADD CONSTRAINT usage_records_action_type_check
  CHECK (action_type IN ('generate', 'enhance', 'tts', 'image', 'import', 'deck_index'));
