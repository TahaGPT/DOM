/**
 * Auto-title generation for a completed ride (F2.5).
 *
 * Returns "Morning ride to Murree" (time-of-day + destination).
 * Falls back to "Morning ride" when offline or geocoding fails.
 *
 * HCI: good defaults + recognition (N6) — meaningful pre-filled title
 * removes blank-field anxiety so riders can hit Save faster.
 */

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

/** Returns the time-of-day bucket for a given ISO-8601 timestamp. */
export function getTimeOfDay(isoTimestamp: string): TimeOfDay {
  const h = new Date(isoTimestamp).getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 21) return 'evening';
  return 'night';
}

/**
 * Labels matching getTimeOfDay — used for display / auto-title prefix.
 * Consumers pass in `t('summary.timeOfDay.' + bucket)` for localisation.
 */
export const TIME_OF_DAY_LABELS: Record<TimeOfDay, string> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  night: 'Night',
};

/**
 * Reverse-geocode the last known fix to a destination name.
 * Uses Photon (nominatim-based, free) and caches results per ~1 km grid cell
 * so repeated calls don't burn quota.
 *
 * Returns null on network failure (offline / timeout) so callers can fall back.
 */
const GEO_CACHE = new Map<string, string>();
const GRID_PRECISION = 2; // ~1.1 km cell

function gridKey(lat: number, lng: number): string {
  return `${lat.toFixed(GRID_PRECISION)},${lng.toFixed(GRID_PRECISION)}`;
}

export async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  const key = gridKey(lat, lng);
  if (GEO_CACHE.has(key)) return GEO_CACHE.get(key)!;

  try {
    const url = `https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&limit=1&lang=en`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      features?: { properties?: { name?: string; city?: string; county?: string; state?: string } }[];
    };
    const props = json.features?.[0]?.properties;
    if (!props) return null;
    const name = props.name ?? props.city ?? props.county ?? props.state ?? null;
    if (name) GEO_CACHE.set(key, name);
    return name ?? null;
  } catch {
    return null;
  }
}

/**
 * Builds the auto-title for a completed ride.
 *
 * @param startedAt - ISO timestamp when the ride began (used for time-of-day bucket)
 * @param lastLat   - last GPS latitude (for reverse geocoding destination)
 * @param lastLng   - last GPS longitude
 * @param labelFn   - optional localisation callback: `(key) => t(key)`.
 *                    Defaults to English labels.
 */
export async function buildAutoTitle(
  startedAt: string,
  lastLat: number | null,
  lastLng: number | null,
  labelFn?: (key: string) => string,
): Promise<string> {
  const tod = getTimeOfDay(startedAt);
  const label = labelFn ? labelFn(`summary.tod.${tod}`) : TIME_OF_DAY_LABELS[tod];

  if (lastLat !== null && lastLng !== null) {
    const destination = await reverseGeocode(lastLat, lastLng);
    if (destination) return `${label} ride to ${destination}`;
  }

  return `${label} ride`;
}

