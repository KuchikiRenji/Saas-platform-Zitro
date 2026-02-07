import { supabase } from './supabase';

/**
 * Returns headers with the current session token for authenticated API calls to the backend.
 * Use for /api/download-video, /api/export-ranking-video, etc. Add Content-Type yourself for JSON body.
 */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.access_token) {
    return { Authorization: `Bearer ${session.access_token}` };
  }
  return {};
}
