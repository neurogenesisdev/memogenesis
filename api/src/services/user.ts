import type { SupabaseClient } from '../lib/supabase';

/**
 * Get the user's preferred language from the database.
 * Returns the stored BCP-47 code or null if not set / user not found.
 */
export async function getUserLanguage(
  userId: string,
  supabase: SupabaseClient,
): Promise<string | null> {
  const { data, error } = await supabase
    .from('users')
    .select('user_language')
    .eq('id', userId)
    .single();

  if (error || !data) {
    return null;
  }

  return (data as { user_language: string }).user_language || null;
}
