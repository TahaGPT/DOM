/**
 * Session state (F1.2): who is signed in and whether they finished onboarding. Fed by supabase-js
 * (getSession + onAuthStateChange); the root route guard reads it. The "onboarded" flag is cached per user, so a
 * rider who restarts the app with no signal still lands on Home instead of being sent back to onboarding.
 */
import { create } from 'zustand';
import type { Session } from '@supabase/supabase-js';
import { kv } from '@/lib/kv';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

export type SessionState = {
  status: AuthStatus;
  userId: string | null;
  phone: string | null;
  email: string | null;
  onboarded: boolean;
  /** false when the build has no Supabase URL/key: sign-in screens explain it instead of failing silently */
  configured: boolean;
};

const initial: SessionState = { status: 'loading', userId: null, phone: null, email: null, onboarded: false, configured: true };

export const useSession = create<SessionState>(() => initial);

const onboardedKey = (uid: string) => `auth.onboarded.${uid}`;

export function applySession(session: Session | null) {
  if (!session) {
    useSession.setState({ status: 'signedOut', userId: null, phone: null, email: null, onboarded: false });
    return;
  }
  const uid = session.user.id;
  const phone = session.user.phone ? `+${session.user.phone.replace(/^\+/, '')}` : null;
  useSession.setState({ status: 'signedIn', userId: uid, phone, email: session.user.email || null, onboarded: kv.get(onboardedKey(uid)) === '1' });
}

/** Reads profiles.onboarded_at. Network failures keep the cached value (offline-first). */
export async function refreshProfile() {
  const { userId } = useSession.getState();
  if (!userId) return;
  const { data, error } = await getSupabase().from('profiles').select('onboarded_at').eq('id', userId).maybeSingle();
  if (error || useSession.getState().userId !== userId) return;
  setOnboarded(userId, !!data?.onboarded_at);
}

function setOnboarded(uid: string, value: boolean) {
  if (value) kv.set(onboardedKey(uid), '1');
  else kv.remove(onboardedKey(uid));
  useSession.setState({ onboarded: value });
}

/** Placeholder until F1.3: marks onboarding finished so the guard can route to Home. */
export async function markOnboarded() {
  const { userId } = useSession.getState();
  if (!userId) return;
  const { error } = await getSupabase().from('profiles').update({ onboarded_at: new Date().toISOString() }).eq('id', userId);
  if (error) throw error;
  setOnboarded(userId, true);
}

export function forgetUser(uid: string | null) {
  if (uid) kv.remove(onboardedKey(uid));
}

/** Starts listening to Supabase Auth. Returns an unsubscribe function. */
export function startSession(): () => void {
  if (!isSupabaseConfigured()) {
    useSession.setState({ ...initial, status: 'signedOut', configured: false });
    return () => {};
  }
  const sb = getSupabase();
  let cancelled = false;
  void sb.auth.getSession().then(({ data }) => {
    if (cancelled) return;
    applySession(data.session);
    void refreshProfile();
  });
  const { data } = sb.auth.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION') return; // handled by getSession above
    applySession(session);
    if (event === 'SIGNED_IN' || event === 'USER_UPDATED') void refreshProfile();
  });
  return () => {
    cancelled = true;
    data.subscription.unsubscribe();
  };
}
