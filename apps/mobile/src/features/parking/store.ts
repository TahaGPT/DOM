/**
 * Where the bike is parked (F5.4). Kept on the phone only: saving works with no signal and there is no background tracking.
 * One spot at a time. Clearing keeps the last one for a few seconds so it can be undone.
 */
import { kv } from '@/lib/kv';

export type ParkingSpot = {
  id: string;
  lat: number;
  lng: number;
  acc: number;
  savedAt: number;
  /** true when the ride ending saved it, false when the rider tapped Save parking */
  auto: boolean;
  note: string;
  photoUri: string | null;
  reminderId: string | null;
};

const KEY = 'parking.v1';
const AUTO_KEY = 'parking.auto';
type State = { current: ParkingSpot | null; cleared: ParkingSpot | null };

const read = (): State => {
  const s = kv.getJson<State | null>(KEY, null);
  return s && typeof s === 'object' ? { current: s.current ?? null, cleared: s.cleared ?? null } : { current: null, cleared: null };
};
const write = (s: State) => kv.set(KEY, JSON.stringify(s));

export const getParking = (): ParkingSpot | null => read().current;
export const getClearedParking = (): ParkingSpot | null => read().cleared;

export function saveParking(fix: { lat: number; lng: number; acc: number }, opts: { auto?: boolean; now?: number } = {}): ParkingSpot {
  const spot: ParkingSpot = {
    id: `p${opts.now ?? Date.now()}`,
    lat: fix.lat, lng: fix.lng, acc: fix.acc, savedAt: opts.now ?? Date.now(), auto: !!opts.auto, note: '', photoUri: null, reminderId: null,
  };
  write({ current: spot, cleared: null });
  return spot;
}

export function updateParking(patch: Partial<Pick<ParkingSpot, 'note' | 'photoUri' | 'reminderId'>>): ParkingSpot | null {
  const s = read();
  if (!s.current) return null;
  const next = { ...s.current, ...patch, note: (patch.note ?? s.current.note).slice(0, 140) };
  write({ ...s, current: next });
  return next;
}

export function clearParking(): ParkingSpot | null {
  const s = read();
  if (!s.current) return null;
  write({ current: null, cleared: s.current });
  return s.current;
}

export function undoClear(): ParkingSpot | null {
  const s = read();
  if (!s.cleared || s.current) return null;
  write({ current: s.cleared, cleared: null });
  return s.cleared;
}

export function forgetCleared(): void {
  const s = read();
  if (s.cleared) write({ ...s, cleared: null });
}

/** "Remember where I parked": on by default. */
export const autoParkingEnabled = (): boolean => kv.get(AUTO_KEY) !== 'off';
export const setAutoParking = (on: boolean): void => kv.set(AUTO_KEY, on ? 'on' : 'off');

/** Called when a ride ends: remembers the last point. A manual save made later replaces it, as does the next ride. */
export function autoSaveParking(fix: { lat: number; lng: number; acc?: number } | undefined | null, now?: number): ParkingSpot | null {
  if (!fix || !autoParkingEnabled()) return null;
  return saveParking({ lat: fix.lat, lng: fix.lng, acc: fix.acc ?? 30 }, { auto: true, now });
}
