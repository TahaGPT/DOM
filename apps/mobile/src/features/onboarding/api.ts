/**
 * Onboarding completion API & offline-first persistence (F1.3).
 * Saves profile, safety settings, the first bike and the emergency contacts to Supabase (or queues them when
 * offline), and sets onboarded_at so the route guard transitions to Home.
 *
 * Review fix (2026-11-29): contacts and bike used to be kept only in local storage, so the server-side SOS dispatch
 * found no contacts and a crash right after onboarding alerted nobody. They are now synced (idempotently, so a queued
 * retry never duplicates them) and the encrypted contacts cache used by the offline SMS fallback is filled at once.
 */
import { kv } from '@/lib/kv';
import { isOnline } from '@/lib/netinfo';
import { queue, registerQueueHandler } from '@/lib/queue';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { markOnboarded, setContactPhone, useSession } from '@/features/auth/session';
import { parsePkMobile } from '@/features/auth/phone';
import { writeContactsCache } from '@/features/contacts/cache';
import { clearOnboardingDraft, type BikeDraft, type EmergencyContactDraft, type OnboardingDraft } from './store';

export const LOCAL_BIKE_KEY = (uid: string) => `onboarding.bike.${uid}`;
export const LOCAL_CONTACTS_KEY = (uid: string) => `onboarding.contacts.${uid}`;
export const LOCAL_SAFETY_KEY = (uid: string) => `onboarding.safety.${uid}`;

type OnboardingSyncPayload = {
  userId: string;
  /** optional so payloads queued by an older build still replay */
  bike?: BikeDraft | null;
  contacts?: EmergencyContactDraft[];
  displayName: string;
  /** E.164, optional */
  contactPhone?: string | null;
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
      // only written when given: a retry must never wipe a number saved from the profile screen
      ...(payload.contactPhone ? { contact_phone: payload.contactPhone } : {}),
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

  await syncContacts(sb, payload.userId, payload.contacts ?? []);
  if (payload.bike) await syncFirstBike(sb, payload.userId, payload.bike);
}

type Sb = ReturnType<typeof getSupabase>;

/** Inserts onboarding contacts the server doesn't have yet (matched by phone), keeping their order. */
export async function syncContacts(sb: Sb, userId: string, contacts: EmergencyContactDraft[]): Promise<void> {
  if (contacts.length === 0) return;
  const { data, error } = await sb.from('emergency_contacts').select('phone_e164, sort_order').eq('user_id', userId).is('deleted_at', null);
  if (error) throw error;
  const have = new Set((data ?? []).map((r) => r.phone_e164 as string));
  let order = (data ?? []).reduce((m, r) => Math.max(m, Number(r.sort_order) + 1), 0);
  const rows = contacts
    .filter((c) => c.phone && !have.has(c.phone))
    .map((c) => ({
      user_id: userId,
      name: c.name.trim(),
      phone_e164: c.phone,
      relationship: c.relationship?.trim() || null,
      sort_order: order++,
      sms_enabled: true,
      help_circle: true,
    }));
  if (rows.length === 0) return;
  const { error: insErr } = await sb.from('emergency_contacts').insert(rows);
  if (insErr) throw insErr;
}

/** Adds the onboarding bike as the primary bike, unless the rider already has one (retries never duplicate it). */
export async function syncFirstBike(sb: Sb, userId: string, bike: BikeDraft): Promise<void> {
  const { data, error } = await sb.from('bikes').select('id').eq('user_id', userId).is('deleted_at', null).limit(1);
  if (error) throw error;
  if ((data ?? []).length > 0) return;
  const year = Number.parseInt(bike.year, 10);
  const capacity = Number.parseFloat(bike.capacity);
  const { error: insErr } = await sb.from('bikes').insert({
    user_id: userId,
    make: bike.make.trim(),
    model: bike.model.trim(),
    year: Number.isFinite(year) ? year : new Date().getFullYear(),
    fuel_type: bike.fuelType,
    tank_litres: bike.fuelType === 'petrol' && Number.isFinite(capacity) ? capacity : null,
    range_km: bike.fuelType === 'ev' && Number.isFinite(capacity) ? capacity : null,
    is_primary: true,
  });
  if (insErr) throw insErr;
}

registerQueueHandler('onboarding.sync', async (item) => {
  await pushToSupabase(item.payload as OnboardingSyncPayload);
});

/** '' (skipped) → null; a valid Pakistani mobile → E.164; anything else → null (the screen checks before this). */
export const ownPhoneE164 = (digits: string): string | null => {
  const p = parsePkMobile(digits);
  return p.ok ? p.e164 : null;
};

export async function completeOnboarding(userId: string, draft: OnboardingDraft): Promise<'synced' | 'queued'> {
  if (draft.bike) {
    kv.setJson(LOCAL_BIKE_KEY(userId), draft.bike);
  }
  kv.setJson(LOCAL_CONTACTS_KEY(userId), draft.contacts);
  // available to emergency messages at once, even if the sync below has to wait for a connection
  const ownPhone = ownPhoneE164(draft.ownPhoneDigits);
  if (ownPhone) setContactPhone(userId, ownPhone);
  // The offline SOS fallback (native SMS composer) reads this encrypted cache: fill it now, before any sync.
  await writeContactsCache(
    userId,
    draft.contacts.map((c, i) => ({
      id: c.id,
      userId,
      name: c.name,
      phoneE164: c.phone,
      relationship: c.relationship ?? null,
      sortOrder: i,
      smsEnabled: true,
      helpCircle: true,
    })),
  ).catch(() => {});
  kv.setJson(LOCAL_SAFETY_KEY(userId), {
    crashDetectionEnabled: draft.crashDetectionEnabled,
    sensitivity: draft.sensitivity,
    autoDialEnabled: draft.autoDialEnabled,
  });

  const payload: OnboardingSyncPayload = {
    userId,
    bike: draft.bike,
    contacts: draft.contacts,
    displayName: draft.displayName.trim(),
    contactPhone: ownPhoneE164(draft.ownPhoneDigits),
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
