-- Tighten RLS policies for security hardening
-- 1. Remove usage_records INSERT policy — only service role should insert
-- 2. Restrict users UPDATE policy to exclude billing/stripe columns

-- Remove the overly permissive INSERT policy on usage_records
DROP POLICY IF EXISTS "usage_records_insert_own" ON public.usage_records;

-- Replace the blanket UPDATE policy on users with a column-restricted version.
-- Users can only update non-sensitive fields; billing columns are service-role-only.
DROP POLICY IF EXISTS "users_update_own" ON public.users;

-- Note: Supabase RLS WITH CHECK cannot restrict specific columns directly.
-- The safest approach is to remove the UPDATE policy entirely since all user
-- updates go through the service role key (which bypasses RLS).
-- If direct-client updates are ever needed for non-sensitive fields,
-- a BEFORE UPDATE trigger should enforce column restrictions.
-- For now, no anon-key UPDATE access is granted.
