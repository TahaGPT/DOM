/**
 * Arrival detection (F7.7): "reached" means within 300 m of the destination for 2 minutes. Both are needed on purpose:
 * riding past the destination, or waiting at a junction near it, must not announce an arrival. Fires exactly once.
 * Runs on the phone (no network needed); a fix with poor accuracy is ignored rather than counted either way.
 */
export const ARRIVAL_RADIUS_M = 300;
export const ARRIVAL_DWELL_MS = 2 * 60_000;
/** a fix less accurate than this says nothing reliable about being near */
export const MAX_FIX_ACC_M = 100;

export type Fix = { lat: number; lng: number; ts: number; acc?: number | null };

export function distanceM(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function createArrivalDetector(dest: { lat: number; lng: number }, opts: { radiusM?: number; dwellMs?: number } = {}) {
  const radius = opts.radiusM ?? ARRIVAL_RADIUS_M;
  const dwell = opts.dwellMs ?? ARRIVAL_DWELL_MS;
  let insideSince: number | null = null;
  let fired = false;
  return {
    /** true exactly once: the first fix at which the rider has been inside the radius for the whole dwell time */
    update(fix: Fix): boolean {
      if (fired) return false;
      if (fix.acc != null && fix.acc > MAX_FIX_ACC_M) return false;
      if (distanceM(fix.lat, fix.lng, dest.lat, dest.lng) > radius) {
        insideSince = null;
        return false;
      }
      if (insideSince === null) insideSince = fix.ts;
      if (fix.ts - insideSince >= dwell) {
        fired = true;
        return true;
      }
      return false;
    },
  };
}
