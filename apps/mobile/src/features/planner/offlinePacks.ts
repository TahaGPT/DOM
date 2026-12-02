/**
 * Offline packs (F7.6): a planned route plus every petrol pump, charger, mechanic, tyre shop, hospital and police post in a
 * strip around it, saved ON THE PHONE so the trip works with no signal in the mountains.
 * Honest limit: a pack holds the route and the places, NOT map tiles. The map picture still needs signal (or what the phone
 * has already loaded); the pack screen draws the route and lists the places without any network.
 */
import { kv } from '@/lib/kv';
import { haversineM, resample, type Box, type LL } from './geo';
import { corridorBoxes } from './corridor';
import type { Place, PlaceCategory } from '@/features/places/types';

export type PackPlace = { id: string; name: string; category: string; lat: number; lng: number; phone: string | null; openingHours: string | null; source: string; verifiedAt: string };
export type PackMeta = { id: string; name: string; createdAt: number; bytes: number; poiCount: number; distanceM: number };
export type Pack = { meta: PackMeta; route: LL[]; pois: PackPlace[] };

const INDEX = 'planner.packs.v1';
const KEY = (id: string) => `planner.pack.${id}`;
export const PACK_LIFETIME_DAYS = 30;
export const MAX_PACK_POIS = 20_000;
export const PACK_CATEGORIES = ['fuel', 'ev', 'mechanic', 'tyre', 'hospital', 'police'] as const;
/** The services whose numbers the pack screen shows. The numbers themselves are NEVER stored in a pack: they are read from `emergencyNumber()` when shown, so a test build can never show (or dial) a real one. */
export const EMERGENCY_SERVICES = ['rescue', 'police', 'motorway', 'ambulance_edhi'] as const;

export const listPacks = (): PackMeta[] => kv.getJson<PackMeta[]>(INDEX, []).filter((m) => m && typeof m.id === 'string');
export const loadPack = (id: string): Pack | null => kv.getJson<Pack | null>(KEY(id), null);

export function deletePack(id: string): void {
  kv.remove(KEY(id));
  kv.setJson(INDEX, listPacks().filter((m) => m.id !== id));
}

export const packAgeDays = (m: PackMeta, now = Date.now()): number => Math.floor((now - m.createdAt) / 86_400_000);
export const packIsStale = (m: PackMeta, now = Date.now()): boolean => packAgeDays(m, now) >= PACK_LIFETIME_DAYS;

export const formatBytes = (n: number): string => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** Downloads the places along a route (one query per box) and saves the pack. Progress is reported per box. Throws if any box fails (nothing is saved half-way). */
export async function buildPack(a: {
  id: string;
  name: string;
  route: LL[];
  distanceM: number;
  fetchBox: (box: Box) => Promise<PackPlace[]>;
  onProgress?: (done: number, total: number) => void;
  now?: number;
}): Promise<PackMeta> {
  const boxes = corridorBoxes(a.route);
  const seen = new Map<string, PackPlace>();
  let done = 0;
  for (const box of boxes) {
    for (const p of await a.fetchBox(box)) if (!seen.has(p.id) && seen.size < MAX_PACK_POIS) seen.set(p.id, p);
    a.onProgress?.(++done, boxes.length);
  }
  const pack: Pack = { meta: { id: a.id, name: a.name, createdAt: a.now ?? Date.now(), bytes: 0, poiCount: seen.size, distanceM: a.distanceM }, route: resample(a.route, 500), pois: [...seen.values()] };
  const json = JSON.stringify(pack);
  pack.meta.bytes = json.length;
  kv.set(KEY(a.id), JSON.stringify(pack));
  kv.setJson(INDEX, [pack.meta, ...listPacks().filter((m) => m.id !== a.id)]);
  return pack.meta;
}

const toPlace = (p: PackPlace, from: LL): Place => ({
  id: p.id, name: p.name, category: p.category as PlaceCategory, distanceM: Math.round(haversineM(from, p)), bearingDeg: null, lat: p.lat, lng: p.lng,
  phone: p.phone, address: null, openingHours: p.openingHours, source: p.source as Place['source'], verifiedAt: p.verifiedAt, partnerTier: null,
  emergency: false, note: null, confirmCount: 0, lastConfirmedAt: null, mine: false, checkinState: null, checkinAt: null,
});

/** Places of one kind near the rider, from every saved pack. Used by Nearby when there is no signal and nothing newer is saved. */
export function packPlacesNear(lat: number, lng: number, category: PlaceCategory, radiusKm: number, limit = 20): { places: Place[]; savedAt: number; packName: string } | null {
  const here = { lat, lng };
  const best = new Map<string, Place>();
  let savedAt = 0;
  let packName = '';
  for (const meta of listPacks()) {
    const pack = loadPack(meta.id);
    if (!pack) continue;
    let used = false;
    for (const p of pack.pois) {
      if (p.category !== category) continue;
      const d = haversineM(here, p);
      if (d > radiusKm * 1000) continue;
      best.set(p.id, toPlace(p, here));
      used = true;
    }
    if (used && meta.createdAt >= savedAt) { savedAt = meta.createdAt; packName = meta.name; }
  }
  if (best.size === 0) return null;
  return { places: [...best.values()].sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0)).slice(0, limit), savedAt, packName };
}

/** Puts a deleted pack back (the "Undo" after delete). */
export function restorePack(pack: Pack): void {
  const json = JSON.stringify(pack);
  kv.set(KEY(pack.meta.id), json);
  kv.setJson(INDEX, [pack.meta, ...listPacks().filter((m) => m.id !== pack.meta.id)]);
}
