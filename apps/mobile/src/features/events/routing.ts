/**
 * Motorcycle routing & geocoding (F4.1):
 *   - Valhalla /route with costing: 'motorcycle' (use_highways: 0.5)
 *   - Polyline6 decode/encode (1e6 precision)
 *   - Route cache by (meet, dest, waypoints) hash
 *   - Graceful fallback on timeout/error
 */

export type LatLng = {
  lat: number;
  lng: number;
};

export type WaypointStop = LatLng & {
  name: string;
};

export type RouteResult =
  | {
      ok: true;
      points: LatLng[];
      polyline6: string;
      distanceM: number;
      durationS: number;
    }
  | {
      ok: false;
      error: 'route_failed';
    };

export type PlaceResult = {
  name: string;
  lat: number;
  lng: number;
};

export const VALHALLA_URL = 'https://valhalla1.openstreetmap.de/route';
export const PHOTON_URL = 'https://photon.komoot.io';
export const MAX_WAYPOINTS = 5;

const routeCache = new Map<string, RouteResult & { ok: true }>();

export function decodePolyline6(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    points.push({ lat: lat / 1e6, lng: lng / 1e6 });
  }

  return points;
}

export function encodePolyline6(points: LatLng[]): string {
  let prevLat = 0;
  let prevLng = 0;
  let out = '';

  const encodeValue = (v: number) => {
    let val = v < 0 ? ~(v << 1) : v << 1;
    while (val >= 0x20) {
      out += String.fromCharCode((0x20 | (val & 0x1f)) + 63);
      val >>= 5;
    }
    out += String.fromCharCode(val + 63);
  };

  for (const pt of points) {
    const lat = Math.round(pt.lat * 1e6);
    const lng = Math.round(pt.lng * 1e6);
    encodeValue(lat - prevLat);
    encodeValue(lng - prevLng);
    prevLat = lat;
    prevLng = lng;
  }

  return out;
}

export function toWktLineString(points: LatLng[]): string {
  const coords = points.map((p) => `${p.lng} ${p.lat}`).join(',');
  return `LINESTRING(${coords})`;
}

function buildRouteCacheKey(meet: LatLng, dest: LatLng, waypoints: LatLng[]): string {
  const all = [meet, ...waypoints, dest];
  return all.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join('|');
}

export function clearRouteCache(): void {
  routeCache.clear();
}

export async function fetchMotorcycleRoute(
  params: {
    meet: LatLng;
    dest: LatLng;
    waypoints?: LatLng[];
    useHighways?: number;
  },
  fetchFn: typeof fetch = fetch,
): Promise<RouteResult> {
  const waypoints = (params.waypoints ?? []).slice(0, MAX_WAYPOINTS);
  const cacheKey = buildRouteCacheKey(params.meet, params.dest, waypoints);
  const cached = routeCache.get(cacheKey);
  if (cached) return cached;

  const locations = [params.meet, ...waypoints, params.dest].map((p) => ({
    lat: p.lat,
    lon: p.lng,
  }));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);

  try {
    const res = await fetchFn(VALHALLA_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        locations,
        costing: 'motorcycle',
        costing_options: {
          motorcycle: {
            use_highways: params.useHighways ?? 0.5,
          },
        },
        directions_options: { units: 'kilometers' },
      }),
    });

    if (!res.ok) {
      return { ok: false, error: 'route_failed' };
    }

    const json = (await res.json()) as {
      trip?: {
        summary?: { length?: number; time?: number };
        legs?: Array<{ shape?: string }>;
      };
    };

    const legs = json.trip?.legs ?? [];
    if (legs.length === 0) {
      return { ok: false, error: 'route_failed' };
    }

    const points: LatLng[] = [];
    for (const leg of legs) {
      if (!leg.shape) continue;
      const decoded = decodePolyline6(leg.shape);
      if (points.length > 0 && decoded.length > 0) {
        points.push(...decoded.slice(1));
      } else {
        points.push(...decoded);
      }
    }
    if (points.length < 2) {
      return { ok: false, error: 'route_failed' };
    }

    const distanceKm = json.trip?.summary?.length ?? 0;
    const durationS = Math.round(json.trip?.summary?.time ?? 0);
    const distanceM = Math.round(distanceKm * 1000);
    const polyline6 = encodePolyline6(points);

    const result: RouteResult & { ok: true } = {
      ok: true,
      points,
      polyline6,
      distanceM,
      durationS,
    };
    routeCache.set(cacheKey, result);
    return result;
  } catch {
    return { ok: false, error: 'route_failed' };
  } finally {
    clearTimeout(timer);
  }
}

export async function searchPlaces(
  query: string,
  fetchFn: typeof fetch = fetch,
): Promise<PlaceResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  try {
    const res = await fetchFn(`${PHOTON_URL}/api/?q=${encodeURIComponent(q)}&limit=5`);
    if (!res.ok) return [];
    const json = (await res.json()) as {
      features?: Array<{
        geometry?: { coordinates?: [number, number] };
        properties?: { name?: string; city?: string; street?: string };
      }>;
    };
    return (json.features ?? [])
      .map((f) => {
        const coords = f.geometry?.coordinates;
        if (!coords) return null;
        const props = f.properties ?? {};
        const label = [props.name, props.street, props.city].filter(Boolean).join(', ') || q;
        return { name: label, lng: coords[0], lat: coords[1] };
      })
      .filter((x): x is PlaceResult => x !== null);
  } catch {
    return [];
  }
}

export async function reverseGeocodePlace(
  lat: number,
  lng: number,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  try {
    const res = await fetchFn(`${PHOTON_URL}/reverse?lat=${lat}&lon=${lng}`);
    if (!res.ok) return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    const json = (await res.json()) as {
      features?: Array<{
        properties?: { name?: string; street?: string; city?: string };
      }>;
    };
    const props = json.features?.[0]?.properties;
    const label = [props?.name, props?.street, props?.city].filter(Boolean).join(', ');
    return label || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  } catch {
    return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  }
}
