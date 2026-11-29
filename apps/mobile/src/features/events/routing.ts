/**
 * Route drawing (F4.1): Valhalla `/route` with the motorcycle costing. The public FOSSGIS instance is used until a
 * hosted/self-hosted Valhalla is set (EXPO_PUBLIC_ROUTING_URL). Coordinates go to that service only when the host
 * asks for a route; failures are recoverable ("publish without it").
 */
import type { LatLng, RouteInfo } from './types';

export const DEFAULT_ROUTING_URL = 'https://valhalla1.openstreetmap.de';
const routingUrl = () => (process.env.EXPO_PUBLIC_ROUTING_URL ?? '').trim().replace(/\/+$/, '') || DEFAULT_ROUTING_URL;

/** Decodes a Google-style encoded polyline with 6-digit precision (Valhalla's format). */
export function decodePolyline6(str: string): LatLng[] {
  const out: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < str.length) {
    for (const which of [0, 1] as const) {
      let result = 0;
      let shift = 0;
      let b: number;
      do {
        b = str.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (which === 0) lat += delta;
      else lng += delta;
    }
    out.push({ lat: lat / 1e6, lng: lng / 1e6 });
  }
  return out;
}

export function encodePolyline6(points: LatLng[]): string {
  let out = '';
  let pLat = 0;
  let pLng = 0;
  const enc = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    let s = '';
    while (n >= 0x20) {
      s += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>= 5;
    }
    return s + String.fromCharCode(n + 63);
  };
  for (const p of points) {
    const lat = Math.round(p.lat * 1e6);
    const lng = Math.round(p.lng * 1e6);
    out += enc(lat - pLat) + enc(lng - pLng);
    pLat = lat;
    pLng = lng;
  }
  return out;
}

type ValhallaLeg = { shape?: string };
type ValhallaResponse = { trip?: { legs?: ValhallaLeg[]; summary?: { length?: number; time?: number } } };

/** Turns a Valhalla response into one polyline + distance + duration. Throws when there is no usable trip. */
export function parseValhalla(res: ValhallaResponse): RouteInfo {
  const trip = res.trip;
  const legs = trip?.legs ?? [];
  if (!trip || legs.length === 0) throw new Error('no_route');
  const points: LatLng[] = [];
  for (const leg of legs) {
    if (!leg.shape) continue;
    const pts = decodePolyline6(leg.shape);
    points.push(...(points.length ? pts.slice(1) : pts));
  }
  if (points.length < 2) throw new Error('no_route');
  return {
    polyline: encodePolyline6(points),
    distanceM: Math.round((trip.summary?.length ?? 0) * 1000),
    durationS: Math.round(trip.summary?.time ?? 0),
  };
}

export async function fetchRoute(
  stops: LatLng[],
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 20_000, // the public Valhalla server can take 10 s+ on slow links
): Promise<RouteInfo> {
  if (stops.length < 2) throw new Error('need_two_points');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${routingUrl()}/route`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        locations: stops.map((s) => ({ lat: s.lat, lon: s.lng })),
        costing: 'motorcycle',
        costing_options: { motorcycle: { use_highways: 0.5 } },
        units: 'kilometers',
        directions_type: 'none',
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`routing_${res.status}`);
    return parseValhalla((await res.json()) as ValhallaResponse);
  } finally {
    clearTimeout(timer);
  }
}

export const formatKm = (m: number) => (m >= 10_000 ? `${Math.round(m / 1000)} km` : `${(m / 1000).toFixed(1)} km`);
export function formatDuration(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}
