/**
 * Onboarding completion API & offline-first persistence (F1.3).
 * Saves profile + user_safety_settings to Supabase (or queues when offline), caches local bike/contact
 * drafts for F1.4/F1.5, and sets onboarded_at so the route guard transitions to Home.
 */
import { kv } from '@/lib/kv';
import { isOnline } from '@/lib/netinfo';
import { queue, registerQueueHandler } from '@/lib/queue';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { markOnboarded, useSession } from '@/features/auth/session';
import { clearOnboardingDraft, type OnboardingDraft } from './store';

export const LOCAL_BIKE_KEY = (uid: string) => `onboarding.bike.${uid}`;
export const LOCAL_CONTACTS_KEY = (uid: string) => `onboarding.contacts.${uid}`;
export const LOCAL_SAFETY_KEY = (uid: string) => `onboarding.safety.${uid}`;

type OnboardingSyncPayload = {
  userId: string;
  displayName: string;
  city: string | null;
  crashDetectionEnabled: boolean;
  sensitivity: 'low' | 'medium' | 'high';
  autoDialEnabled: boolean;
};

async function pushToSupabase(payload: OnboardingSyncPayload): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const sb = getSupabase();
  const { error: profileErr } = await sb
    .from('profiles')
    .update({
      display_name: payload.displayName.trim() || null,
      city: payload.city?.trim() || null,
      onboarded_at: new Date().toISOString(),
    })
    .eq('id', payload.userId);
  if (profileErr) throw profileErr;

  const { error: safetyErr } = await sb.from('user_safety_settings').upsert(
    {
      user_id: payload.userId,
      crash_detection_enabled: payload.crashDetectionEnabled,
      sensitivity: payload.sensitivity,
      auto_dial_enabled: payload.autoDialEnabled,
    },
    { onConflict: 'user_id' },
  );
  if (safetyErr) throw safetyErr;
}

registerQueueHandler('onboarding.sync', async (item) => {
  await pushToSupabase(item.payload as OnboardingSyncPayload);
});

export async function completeOnboarding(userId: string, draft: OnboardingDraft): Promise<'synced' | 'queued'> {
  if (draft.bike) {
    kv.setJson(LOCAL_BIKE_KEY(userId), draft.bike);
  }
  kv.setJson(LOCAL_CONTACTS_KEY(userId), draft.contacts);
  kv.setJson(LOCAL_SAFETY_KEY(userId), {
    crashDetectionEnabled: draft.crashDetectionEnabled,
    sensitivity: draft.sensitivity,
    autoDialEnabled: draft.autoDialEnabled,
  });

  const payload: OnboardingSyncPayload = {
    userId,
    displayName: draft.displayName.trim(),
    city: draft.city.trim() || null,
    crashDetectionEnabled: draft.crashDetectionEnabled,
    sensitivity: draft.sensitivity,
    autoDialEnabled: draft.autoDialEnabled,
  };

  let result: 'synced' | 'queued' = 'synced';
  if (isSupabaseConfigured() && isOnline()) {
    try {
      await pushToSupabase(payload);
    } catch {
      queue.enqueue('onboarding.sync', payload);
      result = 'queued';
    }
  } else if (isSupabaseConfigured()) {
    queue.enqueue('onboarding.sync', payload);
    result = 'queued';
  }

  // Update session onboarded flag (uses Supabase if online, or local kv fallback if offline/queued)
  try {
    await markOnboarded();
  } catch {
    kv.set(`auth.onboarded.${userId}`, '1');
    useSession.setState({ onboarded: true });
  }

  clearOnboardingDraft(userId);
  return result;
}
