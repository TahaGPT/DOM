/**
 * Small persistent key-value storage for preferences (theme, language, onboarding step) — F1.1.
 * Uses expo-sqlite's built-in kv-store instead of a second native storage module (MMKV).
 * NOT for secrets: auth tokens go to expo-secure-store (F1.2).
 *
 * Never throws: if storage is unavailable (web without cross-origin isolation, private mode, a corrupt DB),
 * reads return null / the fallback and writes are dropped — preferences reset, the app keeps working.
 */
import Storage from 'expo-sqlite/kv-store';

function attempt<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch (e) {
    if (__DEV__) console.warn('[kv] storage unavailable:', e instanceof Error ? e.message : e);
    return fallback;
  }
}

export const kv = {
  get: (key: string): string | null => attempt(() => Storage.getItemSync(key), null),
  set: (key: string, value: string) => attempt(() => Storage.setItemSync(key, value), undefined),
  remove: (key: string) => attempt(() => Storage.removeItemSync(key), undefined),
  getJson<T>(key: string, fallback: T): T {
    const raw = kv.get(key);
    if (raw == null) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },
  setJson: (key: string, value: unknown) => kv.set(key, JSON.stringify(value)),
};
