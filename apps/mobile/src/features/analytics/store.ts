/**
 * Analytics per ride, kept on the phone (F7.5). A ride's GPS points are deleted when it is saved, so the analysis is worked out
 * at that moment and stored here under the ride's client id. Nothing is uploaded. Only the newest 200 rides are kept.
 */
import { kv } from '@/lib/kv';
import type { GpsFix } from '@dom/engine';
import { analyseRide } from './compute';
import type { RideAnalytics } from './types';

const KEY = (id: string) => `analytics.ride.${id}`;
const INDEX = 'analytics.index.v1';
export const MAX_KEPT = 200;

export function readRideAnalytics(clientId: string): RideAnalytics | null {
  const a = kv.getJson<RideAnalytics | null>(KEY(clientId), null);
  return a && a.v === 1 ? a : null;
}

export function saveRideAnalytics(clientId: string, a: RideAnalytics): void {
  kv.setJson(KEY(clientId), a);
  const index = kv.getJson<string[]>(INDEX, []).filter((id) => id !== clientId);
  index.push(clientId);
  while (index.length > MAX_KEPT) kv.remove(KEY(index.shift()!));
  kv.setJson(INDEX, index);
}

/** Called when a ride is saved. Never lets an analysis problem get in the way of saving the ride. */
export function analyseAndKeep(clientId: string, points: GpsFix[]): RideAnalytics | null {
  try {
    const a = analyseRide(points);
    saveRideAnalytics(clientId, a);
    return a;
  } catch {
    return null;
  }
}
