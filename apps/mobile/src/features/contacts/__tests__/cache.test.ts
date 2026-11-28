/**
 * Encrypted device cache unit tests (F1.5).
 */
import type { AsyncStorageLike } from '@/lib/secureStorage';
import { clearContactsCache, readContactsCache, writeContactsCache, type CachedEmergencyContact } from '../cache';

function makeMemoryStorage(): AsyncStorageLike {
  const store = new Map<string, string>();
  return {
    getItem: async (k) => store.get(k) ?? null,
    setItem: async (k, v) => {
      store.set(k, v);
    },
    removeItem: async (k) => {
      store.delete(k);
    },
  };
}

const SAMPLE: CachedEmergencyContact[] = [
  {
    id: 'c1',
    userId: 'u1',
    name: 'Bilal',
    phoneE164: '+923001112233',
    relationship: 'Brother',
    sortOrder: 0,
    smsEnabled: true,
    helpCircle: true,
  },
];

describe('emergency contacts device cache', () => {
  it('writes and reads contacts with no network', async () => {
    const storage = makeMemoryStorage();
    await writeContactsCache('u1', SAMPLE, storage);
    const read = await readContactsCache('u1', storage);
    expect(read).toEqual(SAMPLE);
  });

  it('returns empty array when cache is missing or corrupted', async () => {
    const storage = makeMemoryStorage();
    expect(await readContactsCache('u1', storage)).toEqual([]);
    await storage.setItem('dom.emergency_contacts.u1', '{not-json');
    expect(await readContactsCache('u1', storage)).toEqual([]);
  });

  it('clears cached contacts for a user', async () => {
    const storage = makeMemoryStorage();
    await writeContactsCache('u1', SAMPLE, storage);
    await clearContactsCache('u1', storage);
    expect(await readContactsCache('u1', storage)).toEqual([]);
  });
});

