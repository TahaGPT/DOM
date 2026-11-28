/**
 * Encrypted device cache for emergency contacts (F1.5).
 * Uses authStorage (expo-secure-store on native, localStorage on web) so an SOS with no data
 * connection can still read emergency contacts for the native SMS composer (F3.2).
 */
import { authStorage, type AsyncStorageLike } from '@/lib/secureStorage';

export const MAX_CONTACTS = 5;

export type EmergencyContact = {
  id: string;
  userId: string;
  name: string;
  phoneE164: string;
  relationship: string | null;
  sortOrder: number;
  smsEnabled: boolean;
  helpCircle: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type EmergencyContactInput = {
  name: string;
  phoneE164: string;
  relationship?: string | null;
  smsEnabled?: boolean;
  helpCircle?: boolean;
};

export type TestSmsStatus = 'idle' | 'sending' | 'delivered' | 'failed';

export type CachedEmergencyContact = {
  id: string;
  userId: string;
  name: string;
  phoneE164: string;
  relationship: string | null;
  sortOrder: number;
  smsEnabled: boolean;
  helpCircle: boolean;
};

const CACHE_KEY = (uid: string) => `dom.emergency_contacts.${uid}`;

export async function readContactsCache(
  userId: string,
  storage: AsyncStorageLike = authStorage,
): Promise<CachedEmergencyContact[]> {
  try {
    const raw = await storage.getItem(CACHE_KEY(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as CachedEmergencyContact[]) : [];
  } catch {
    return [];
  }
}

export async function writeContactsCache(
  userId: string,
  contacts: CachedEmergencyContact[],
  storage: AsyncStorageLike = authStorage,
): Promise<void> {
  await storage.setItem(CACHE_KEY(userId), JSON.stringify(contacts));
}

export async function clearContactsCache(
  userId: string,
  storage: AsyncStorageLike = authStorage,
): Promise<void> {
  await storage.removeItem(CACHE_KEY(userId));
}

