/**
 * Supabase client (F1.1). Session persistence is OFF until F1.2 adds the expo-secure-store adapter —
 * auth tokens must never be stored in plain key-value storage.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config } from './env';

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (client) return client;
  if (!config.supabaseUrl || !config.supabaseKey) {
    throw new Error('Supabase is not configured: set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see .env.example).');
  }
  client = createClient(config.supabaseUrl, config.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}
