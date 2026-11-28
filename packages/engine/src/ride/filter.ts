import { haversineMeters } from '../geo.ts';
import type { GpsFix } from '../sim/types.ts';

export const MAX_ACCEPTABLE_ACC_M = 30;
export const MAX_PLAUSIBLE_SPEED_MPS = 70; // ~252 km/h teleport threshold
export const JITTER_DISTANCE_M = 2;
export const JITTER_SPEED_MPS = 0.5;

export type FilterRejectReason = 'low_accuracy' | 'out_of_order' | 'teleport';

export type FilterResult =
  | { accepted: true; fix: GpsFix; distanceM: number; dtMs: number; stationary: boolean }
  | { accepted: false; reason: FilterRejectReason };

/**
 * Validates an incoming GPS fix against the previous accepted fix.
 * Stationary points (speed ~ 0) are still accepted so auto-pause can observe dwell time,
 * but marked `stationary: true` so distance accumulators ignore GPS drift.
 */
export function filterGpsFix(fix: GpsFix, prev: GpsFix | null): FilterResult {
  if (!Number.isFinite(fix.lat) || !Number.isFinite(fix.lng)) {
    return { accepted: false, reason: 'low_accuracy' };
  }
  if (fix.acc < 0 || fix.acc > MAX_ACCEPTABLE_ACC_M) {
    return { accepted: false, reason: 'low_accuracy' };
  }
  if (!prev) {
    const stationary = fix.speed >= 0 && fix.speed < JITTER_SPEED_MPS;
    return { accepted: true, fix, distanceM: 0, dtMs: 0, stationary };
  }

  const dtMs = fix.t - prev.t;
  if (dtMs <= 0) {
    return { accepted: false, reason: 'out_of_order' };
  }

  const distanceM = haversineMeters(prev, fix);
  const impliedSpeedMps = distanceM / (dtMs / 1000);
  if (impliedSpeedMps > MAX_PLAUSIBLE_SPEED_MPS) {
    return { accepted: false, reason: 'teleport' };
  }

  const stationary =
    (fix.speed >= 0 && fix.speed < JITTER_SPEED_MPS && distanceM < JITTER_DISTANCE_M) ||
    (fix.speed === 0 && distanceM < MAX_ACCEPTABLE_ACC_M);

  return { accepted: true, fix, distanceM: stationary ? 0 : distanceM, dtMs, stationary };
}

/** Filters an entire array of raw GPS fixes in chronological order. */
export function filterGpsTrack(fixes: readonly GpsFix[]): GpsFix[] {
  const out: GpsFix[] = [];
  let prev: GpsFix | null = null;
  for (const fix of fixes) {
    const res = filterGpsFix(fix, prev);
    if (res.accepted) {
      out.push(fix);
      prev = fix;
    }
  }
  return out;
}

