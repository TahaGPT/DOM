/**
 * Supabase client (F1.1, session persistence added in F1.2). The session is kept in the OS keychain/keystore via
 * the chunked Secure Store adapter (src/lib/secureStorage.ts), never in plain key-value storage. Tokens refresh
 * only while the app is in the foreground (Supabase's React Native guidance). PKCE is used for Google/Apple.
 */
import { AppState, Platform } from 'react-native';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config } from './env';
import { authStorage } from './secureStorage';

let client: SupabaseClient | null = null;

export const isSupabaseConfigured = () => !!config.supabaseUrl && !!config.supabaseKey;

export function getSupabase(): SupabaseClient {
  if (client) return client;
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase is not configured: set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see .env.example).');
  }
  client = createClient(config.supabaseUrl, config.supabaseKey, {
    auth: { storage: authStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' },
  });
  if (Platform.OS !== 'web') {
    const c = client;
    AppState.addEventListener('change', (s) => void (s === 'active' ? c.auth.startAutoRefresh() : c.auth.stopAutoRefresh()));
  }
  return client;
}
