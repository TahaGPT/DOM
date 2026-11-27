/**
 * Session storage for supabase-js (F1.2). Auth tokens live in the OS keychain / keystore (expo-secure-store),
 * never in plain key-value storage. Secure Store values are limited (~2 KB on some platforms) and a Supabase
 * session is larger, so values are split into chunks: `<key>.n` holds the chunk count, `<key>.0…` the parts.
 * Web (the D5 accessibility build) has no keychain, so it falls back to localStorage.
 */
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export const CHUNK = 1800;

export type AsyncStorageLike = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

type Backend = {
  get: (k: string) => Promise<string | null>;
  set: (k: string, v: string) => Promise<void>;
  del: (k: string) => Promise<void>;
};

/** Secure Store keys allow only [A-Za-z0-9._-]. */
const safe = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, '_');

export function chunkedStorage(b: Backend): AsyncStorageLike {
  async function removeItem(key: string) {
    const k = safe(key);
    const n = Number((await b.get(`${k}.n`)) ?? 0);
    for (let i = 0; i < n; i++) await b.del(`${k}.${i}`);
    await b.del(`${k}.n`);
  }
  return {
    async getItem(key) {
      const k = safe(key);
      const n = Number((await b.get(`${k}.n`)) ?? NaN);
      if (!Number.isInteger(n) || n < 1) return null;
      const parts: string[] = [];
      for (let i = 0; i < n; i++) {
        const part = await b.get(`${k}.${i}`);
        if (part == null) return null; // a torn write: treat as signed out rather than parse garbage
        parts.push(part);
      }
      return parts.join('');
    },
    async setItem(key, value) {
      await removeItem(key);
      const k = safe(key);
      const n = Math.max(1, Math.ceil(value.length / CHUNK));
      for (let i = 0; i < n; i++) await b.set(`${k}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
      await b.set(`${k}.n`, String(n)); // written last, so a crash mid-write never yields a partial session
    },
    removeItem,
  };
}

const secureBackend: Backend = {
  get: (k) => SecureStore.getItemAsync(k),
  set: (k, v) => SecureStore.setItemAsync(k, v, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK }),
  del: (k) => SecureStore.deleteItemAsync(k),
};

const webBackend: Backend = {
  get: async (k) => globalThis.localStorage?.getItem(k) ?? null,
  set: async (k, v) => globalThis.localStorage?.setItem(k, v),
  del: async (k) => globalThis.localStorage?.removeItem(k),
};

export const authStorage = chunkedStorage(Platform.OS === 'web' ? webBackend : secureBackend);
