/** Place search for the meeting point / destination (F4.1): Photon (OpenStreetMap), biased to the rider's area. */
import type { Place } from './types';

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: { name?: string; street?: string; housenumber?: string; city?: string; district?: string; state?: string };
};

export function labelFor(p: PhotonFeature['properties']): string {
  if (!p) return '';
  const main = p.name ?? [p.housenumber, p.street].filter(Boolean).join(' ');
  const area = p.district ?? p.city ?? p.state;
  return [main, area && area !== main ? area : null].filter(Boolean).join(', ');
}

export function parsePhoton(json: { features?: PhotonFeature[] }): Place[] {
  const out: Place[] = [];
  for (const f of json.features ?? []) {
    const c = f.geometry?.coordinates;
    const label = labelFor(f.properties);
    if (!c || !label) continue;
    out.push({ lat: c[1], lng: c[0], label });
  }
  return out;
}

export async function searchPlaces(query: string, near?: { lat: number; lng: number } | null, fetchImpl: typeof fetch = fetch): Promise<Place[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const bias = near ?? { lat: 33.6844, lng: 73.0479 }; // Islamabad by default
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&lang=en&lat=${bias.lat}&lon=${bias.lng}`;
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`geocode_${res.status}`);
  return parsePhoton((await res.json()) as { features?: PhotonFeature[] });
}

export async function reversePlace(lat: number, lng: number, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await fetchImpl(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&limit=1&lang=en`);
    if (!res.ok) return null;
    const [first] = parsePhoton((await res.json()) as { features?: PhotonFeature[] });
    return first?.label ?? null;
  } catch {
    return null;
  }
}
