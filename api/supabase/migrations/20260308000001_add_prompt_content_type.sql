-- Add 'prompt' to the content_type CHECK constraint on generation_requests.
-- The existing constraint was defined inline in 20260127000002_create_usage_tables.sql.
--
-- Constraint name: PostgreSQL auto-names inline CHECK constraints as
-- {table}_{column}_check (i.e. generation_requests_content_type_check).
-- If the actual name differs, query pg_constraint to find it:
--   SELECT conname FROM pg_constraint
--   WHERE conrelid = 'generation_requests'::regclass
--     AND contype = 'c';

-- Drop the existing check constraint on content_type
ALTER TABLE generation_requests
  DROP CONSTRAINT generation_requests_content_type_check;

-- Re-create with 'prompt' included
ALTER TABLE generation_requests
  ADD CONSTRAINT generation_requests_content_type_check
  CHECK (content_type IN ('text', 'url', 'pdf', 'prompt'));
