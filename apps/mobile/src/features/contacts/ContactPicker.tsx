/**
 * ContactPicker (F1.5): picks a name + normalised E.164 phone from the device phone book.
 * Lazy-requires `expo-contacts` so Jest tests don't crash on native class inheritance.
 */
import { requestPermission } from '@/lib/permissions';
import { normalizeContactPhone } from './normalize';

export type PickedContact =
  | { status: 'picked'; name: string; phoneE164: string }
  | { status: 'cancelled' }
  | { status: 'denied' }
  | { status: 'invalid_number'; name: string; rawNumber: string };

export async function pickFromPhoneBook(): Promise<PickedContact> {
  const perm = await requestPermission('contacts');
  if (perm !== 'granted') return { status: 'denied' };

  const Contacts = await import('expo-contacts');
  const picked = await Contacts.presentContactPickerAsync();
  if (!picked) return { status: 'cancelled' };

  const rawNumber = picked.phoneNumbers?.[0]?.number ?? '';
  const name = picked.name?.trim() || rawNumber || '';
  const parsed = normalizeContactPhone(rawNumber);
  if (!parsed.ok) {
    return { status: 'invalid_number', name, rawNumber };
  }
  return { status: 'picked', name, phoneE164: parsed.e164 };
}

