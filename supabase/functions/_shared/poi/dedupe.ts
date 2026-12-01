// F5.1 — merge the same place coming from two sources. Same category, within 40 m, similar names.
import { metresBetween } from './normalize.ts';
import type { PoiCategory } from './categorize.ts';

export type Candidate = {
  source: 'osm' | 'fsq';
  sourceId: string;
  category: PoiCategory;
  name: string;
  lat: number;
  lng: number;
  phone: string | null;
  address: string | null;
  openingHours: string | null;
  emergency: boolean;
  note?: string | null;
  /** when the map object was last edited (shown as "updated"), not when we downloaded it */
  verifiedAt: string;
};

const trigrams = (s: string): Set<string> => {
  const t = `  ${s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const out = new Set<string>();
  for (let i = 0; i < t.length - 2; i++) out.add(t.slice(i, i + 3));
  return out;
};

/** pg_trgm-style similarity, 0..1. */
export function similarity(a: string, b: string): number {
  const x = trigrams(a);
  const y = trigrams(b);
  let shared = 0;
  for (const g of x) if (y.has(g)) shared++;
  const union = x.size + y.size - shared;
  return union === 0 ? 0 : shared / union;
}

export const MERGE_METRES = 40;
export const MERGE_SIMILARITY = 0.5;

/** OSM wins on position and hours; the other source fills in what OSM lacks (phone, address). */
export function dedupe(items: Candidate[]): Candidate[] {
  const kept: Candidate[] = [];
  const sorted = [...items].sort((a, b) => (a.source === b.source ? 0 : a.source === 'osm' ? -1 : 1));
  for (const it of sorted) {
    const twin = kept.find(
      (k) => k.category === it.category && metresBetween(k, it) <= MERGE_METRES && similarity(k.name, it.name) > MERGE_SIMILARITY,
    );
    if (!twin) {
      kept.push({ ...it });
      continue;
    }
    twin.phone ??= it.phone;
    twin.address ??= it.address;
    twin.openingHours ??= it.openingHours;
    twin.emergency ||= it.emergency;
  }
  return kept;
}
