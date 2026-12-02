/** Saved routes (F7.6), on the phone only. The path is stored as an encoded polyline to keep it small. */
import { kv } from '@/lib/kv';
import { decodePolyline6, encodePolyline6 } from '@/features/events/routing';
import type { LL } from './geo';
import type { Profile } from './profiles';

const KEY = 'planner.routes.v1';
export const MAX_SAVED = 30;

export type SavedRoute = { id: string; name: string; createdAt: number; profile: Profile; stops: LL[]; distanceM: number; durationS: number; polyline: string };

export const listRoutes = (): SavedRoute[] => kv.getJson<SavedRoute[]>(KEY, []).filter((r) => r && typeof r.id === 'string' && typeof r.polyline === 'string');
export const pointsOfSaved = (r: SavedRoute): LL[] => decodePolyline6(r.polyline);

export function saveRoute(r: { id: string; name: string; profile: Profile; stops: LL[]; points: LL[]; distanceM: number; durationS: number; now?: number }): SavedRoute {
  const saved: SavedRoute = { id: r.id, name: r.name.trim().slice(0, 60) || 'Route', createdAt: r.now ?? Date.now(), profile: r.profile, stops: r.stops, distanceM: r.distanceM, durationS: r.durationS, polyline: encodePolyline6(r.points) };
  kv.setJson(KEY, [saved, ...listRoutes().filter((x) => x.id !== r.id)].slice(0, MAX_SAVED));
  return saved;
}

export function deleteRoute(id: string): SavedRoute | null {
  const all = listRoutes();
  const gone = all.find((r) => r.id === id) ?? null;
  kv.setJson(KEY, all.filter((r) => r.id !== id));
  return gone;
}

/** Puts a deleted route back (the "Undo" after delete). */
export function restoreRoute(r: SavedRoute): void {
  kv.setJson(KEY, [r, ...listRoutes().filter((x) => x.id !== r.id)].slice(0, MAX_SAVED));
}
