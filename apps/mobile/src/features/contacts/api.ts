/**
 * Emergency contacts API (F1.5): CRUD, reorder, test SMS Edge Function, and encrypted device cache sync.
 */
import { kv } from '@/lib/kv';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { useSession } from '@/features/auth/session';
import { LOCAL_CONTACTS_KEY } from '@/features/onboarding/api';
import {
  MAX_CONTACTS,
  readContactsCache,
  writeContactsCache,
  type EmergencyContact,
  type EmergencyContactInput,
  type TestSmsStatus,
} from './cache';

export { MAX_CONTACTS, type EmergencyContact, type EmergencyContactInput, type TestSmsStatus };

function fromRow(row: any): EmergencyContact {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    phoneE164: row.phone_e164,
    relationship: row.relationship ?? null,
    sortOrder: row.sort_order ?? 0,
    smsEnabled: row.sms_enabled ?? true,
    helpCircle: row.help_circle ?? true,
    deletedAt: row.deleted_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function requireUserId(): string {
  const uid = useSession.getState().userId;
  if (!uid) throw new Error('Not signed in');
  return uid;
}

async function syncCaches(uid: string, contacts: EmergencyContact[]): Promise<void> {
  await writeContactsCache(
    uid,
    contacts.map((c) => ({
      id: c.id,
      userId: c.userId,
      name: c.name,
      phoneE164: c.phoneE164,
      relationship: c.relationship,
      sortOrder: c.sortOrder,
      smsEnabled: c.smsEnabled,
      helpCircle: c.helpCircle,
    })),
  );
  kv.setJson(
    LOCAL_CONTACTS_KEY(uid),
    contacts.map((c) => ({ name: c.name, phoneE164: c.phoneE164, relationship: c.relationship ?? '' })),
  );
}

/** Fetch active emergency contacts; falls back to encrypted device cache when offline. */
export async function fetchContacts(): Promise<EmergencyContact[]> {
  const uid = requireUserId();
  if (!isSupabaseConfigured()) {
    const cached = await readContactsCache(uid);
    return cached.map((c) => ({ ...c, deletedAt: null, createdAt: '', updatedAt: '' }));
  }
  try {
    const sb = getSupabase();
    const { data, error } = await sb
      .from('emergency_contacts')
      .select('*')
      .eq('user_id', uid)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) throw error;
    const list = (data ?? []).map(fromRow);
    await syncCaches(uid, list);
    return list;
  } catch {
    const cached = await readContactsCache(uid);
    return cached.map((c) => ({ ...c, deletedAt: null, createdAt: '', updatedAt: '' }));
  }
}

export async function addContact(input: EmergencyContactInput): Promise<EmergencyContact> {
  const uid = requireUserId();
  if (!isSupabaseConfigured()) throw new Error('Supabase not configured');
  const existing = await fetchContacts();
  const nextOrder = existing.length > 0 ? Math.max(...existing.map((c) => c.sortOrder)) + 1 : 0;

  const sb = getSupabase();
  const { data, error } = await sb
    .from('emergency_contacts')
    .insert({
      user_id: uid,
      name: input.name.trim(),
      phone_e164: input.phoneE164,
      relationship: input.relationship?.trim() || null,
      sort_order: nextOrder,
      sms_enabled: input.smsEnabled ?? true,
      help_circle: input.helpCircle ?? true,
    })
    .select()
    .single();
  if (error) throw error;
  const created = fromRow(data);
  await syncCaches(uid, [...existing, created]);
  return created;
}

export async function updateContact(
  id: string,
  patch: Partial<EmergencyContactInput & { sortOrder: number }>,
): Promise<EmergencyContact> {
  const uid = requireUserId();
  if (!isSupabaseConfigured()) throw new Error('Supabase not configured');
  const dbPatch: Record<string, unknown> = {};
  if (patch.name !== undefined) dbPatch.name = patch.name.trim();
  if (patch.phoneE164 !== undefined) dbPatch.phone_e164 = patch.phoneE164;
  if (patch.relationship !== undefined) dbPatch.relationship = patch.relationship?.trim() || null;
  if (patch.smsEnabled !== undefined) dbPatch.sms_enabled = patch.smsEnabled;
  if (patch.helpCircle !== undefined) dbPatch.help_circle = patch.helpCircle;
  if (patch.sortOrder !== undefined) dbPatch.sort_order = patch.sortOrder;

  const sb = getSupabase();
  const { data, error } = await sb
    .from('emergency_contacts')
    .update(dbPatch)
    .eq('id', id)
    .eq('user_id', uid)
    .select()
    .single();
  if (error) throw error;
  await fetchContacts();
  return fromRow(data);
}

export async function softDeleteContact(id: string): Promise<void> {
  const uid = requireUserId();
  if (!isSupabaseConfigured()) throw new Error('Supabase not configured');
  const sb = getSupabase();
  const { error } = await sb
    .from('emergency_contacts')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', uid);
  if (error) throw error;
  await fetchContacts();
}

export async function restoreContact(id: string): Promise<void> {
  const uid = requireUserId();
  if (!isSupabaseConfigured()) throw new Error('Supabase not configured');
  const sb = getSupabase();
  const { error } = await sb
    .from('emergency_contacts')
    .update({ deleted_at: null })
    .eq('id', id)
    .eq('user_id', uid);
  if (error) throw error;
  await fetchContacts();
}

export async function reorderContacts(orderedIds: string[]): Promise<void> {
  const uid = requireUserId();
  if (!isSupabaseConfigured()) throw new Error('Supabase not configured');
  const sb = getSupabase();
  await Promise.all(
    orderedIds.map((id, idx) =>
      sb.from('emergency_contacts').update({ sort_order: idx }).eq('id', id).eq('user_id', uid),
    ),
  );
  await fetchContacts();
}

export async function sendTestSms(contactId: string): Promise<{ status: 'sending' | 'delivered' | 'failed'; error?: string }> {
  if (!isSupabaseConfigured()) return { status: 'failed', error: 'offline' };
  const sb = getSupabase();
  const { data, error } = await sb.functions.invoke('contact-test-sms', {
    body: { contactId },
  });
  if (error) {
    return { status: 'failed', error: error.message };
  }
  const res = data as { status?: 'sending' | 'delivered' | 'failed' } | null;
  return { status: res?.status ?? 'delivered' };
}

