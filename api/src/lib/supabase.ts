import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Env } from '../types';

// Re-export for convenience
export type { SupabaseClient };

/**
 * Creates a Supabase client with the anon key.
 * Use for client-facing operations that respect RLS.
 */
export function createSupabaseClient(env: Env): SupabaseClient {
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Creates a Supabase admin client with the service role key.
 * Use for server-side operations that bypass RLS.
 * 
 * CRITICAL: Never expose this client to client-side code.
 */
export function createSupabaseAdminClient(env: Env): SupabaseClient {
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Validates a Supabase JWT and returns the user.
 * Returns null if the token is invalid or expired.
 */
export async function validateSupabaseToken(
  client: SupabaseClient,
  token: string
): Promise<{ id: string; email: string } | null> {
  try {
    const {
      data: { user },
      error,
    } = await client.auth.getUser(token);

    if (error || !user) {
      return null;
    }

    return {
      id: user.id,
      email: user.email ?? '',
    };
  } catch {
    return null;
  }
}
