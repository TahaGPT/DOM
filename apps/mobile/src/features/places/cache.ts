/** Last results per ~500 m grid cell, kept on the phone so Nearby still shows something with no signal (F5.2). */
import { kv } from '@/lib/kv';
import type { Place, PlaceCategory } from './types';

const CELL_DEG = 0.005; // ≈ 550 m
const KEY_PREFIX = 'places.v1.';
const MAX_CELLS = 30;
const INDEX_KEY = `${KEY_PREFIX}index`;

export type CachedResult = { savedAt: number; places: Place[] };

export const cellOf = (lat: number, lng: number) => `${Math.round(lat / CELL_DEG)}_${Math.round(lng / CELL_DEG)}`;
export const cacheKey = (lat: number, lng: number, category: PlaceCategory, radiusKm: number) => `${KEY_PREFIX}${category}.${radiusKm}.${cellOf(lat, lng)}`;

export function readCache(lat: number, lng: number, category: PlaceCategory, radiusKm: number): CachedResult | null {
  const v = kv.getJson<CachedResult | null>(cacheKey(lat, lng, category, radiusKm), null);
  return v && Array.isArray(v.places) && typeof v.savedAt === 'number' ? v : null;
}

export function writeCache(lat: number, lng: number, category: PlaceCategory, radiusKm: number, places: Place[], now = Date.now()): void {
  const key = cacheKey(lat, lng, category, radiusKm);
  kv.set(key, JSON.stringify({ savedAt: now, places } satisfies CachedResult));
  // keep storage bounded: forget the oldest cells
  const index = kv.getJson<string[]>(INDEX_KEY, []).filter((k) => k !== key);
  index.push(key);
  while (index.length > MAX_CELLS) kv.remove(index.shift()!);
  kv.set(INDEX_KEY, JSON.stringify(index));
}

/** "2 h ago" style for the offline banner. */
export function savedAgo(savedAt: number, now = Date.now()): string {
  const min = Math.max(1, Math.round((now - savedAt) / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  return h < 48 ? `${h} h` : `${Math.round(h / 24)} days`;
}
