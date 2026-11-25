/**
 * Small persistent key-value storage for preferences (theme, language, onboarding step) — F1.1.
 * Uses expo-sqlite's built-in kv-store instead of a second native storage module (MMKV).
 * NOT for secrets: auth tokens go to expo-secure-store (F1.2).
 */
import Storage from 'expo-sqlite/kv-store';

export const kv = {
  get: (key: string): string | null => Storage.getItemSync(key),
  set: (key: string, value: string) => Storage.setItemSync(key, value),
  remove: (key: string) => Storage.removeItemSync(key),
  getJson<T>(key: string, fallback: T): T {
    const raw = Storage.getItemSync(key);
    if (raw == null) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },
  setJson: (key: string, value: unknown) => Storage.setItemSync(key, JSON.stringify(value)),
};
