/** The live beacon, remembered on this phone so it survives closing the app (F7.7). Phone numbers stay here and are never logged or sent to analytics. */
import { create } from 'zustand';
import { kv } from '@/lib/kv';
import type { ActiveBeacon } from './types';

const KEY = 'family.beacon.v1';

function load(): ActiveBeacon | null {
  const b = kv.getJson<ActiveBeacon | null>(KEY, null);
  if (!b || typeof b.token !== 'string' || !Array.isArray(b.recipients)) return null;
  // a beacon that ran out while the app was closed is not "live"
  return Date.parse(b.expiresAt) > Date.now() ? b : null;
}

type S = { active: ActiveBeacon | null; set: (b: ActiveBeacon) => void; patch: (p: Partial<ActiveBeacon>) => void; clear: () => void };

export const useBeacon = create<S>((set, get) => ({
  active: load(),
  set: (b) => { kv.setJson(KEY, b); set({ active: b }); },
  patch: (p) => { const a = get().active; if (!a) return; const n = { ...a, ...p }; kv.setJson(KEY, n); set({ active: n }); },
  clear: () => { kv.remove(KEY); set({ active: null }); },
}));
