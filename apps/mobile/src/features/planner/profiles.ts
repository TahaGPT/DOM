/**
 * Route profiles for the planner (F7.6), on the same Valhalla motorcycle costing as ride planning.
 *   fastest      motorways welcome
 *   noHighways   keeps off motorways (cheaper on tolls, calmer)
 *   curvy        keeps off motorways, then asks for alternatives and picks the TWISTIEST one that is not much longer
 * Honest limit: "curvy" can only choose between the routes the routing service offers (it does not invent roads), and
 * alternatives are only available for a plain start→destination trip.
 */
import { curvatureDegPerKm } from './curvature';
import { decodePolyline6, DEFAULT_ROUTING_URL } from '@/features/events/routing';
import type { LL } from './geo';

export type Profile = 'fastest' | 'noHighways' | 'curvy';
export const PROFILES: Profile[] = ['fastest', 'curvy', 'noHighways'];
/** a curvy alternative may be at most this much longer than the shortest one */
export const CURVY_MAX_DETOUR = 1.4;

export type PlannedRoute = { points: LL[]; distanceM: number; durationS: number; curvature: number; alternatives: number };

type Trip = { legs?: { shape?: string }[]; summary?: { length?: number; time?: number } };
type Response = { trip?: Trip; alternates?: { trip?: Trip }[] };

export function requestBody(stops: LL[], profile: Profile): Record<string, unknown> {
  const body: Record<string, unknown> = {
    locations: stops.map((s) => ({ lat: s.lat, lon: s.lng })),
    costing: 'motorcycle',
    costing_options: { motorcycle: { use_highways: profile === 'fastest' ? 1 : 0, ...(profile === 'curvy' ? { use_trails: 0.2 } : {}) } },
    units: 'kilometers',
    directions_type: 'none',
  };
  if (profile === 'curvy' && stops.length === 2) body.alternates = 2;
  return body;
}

function tripToRoute(trip: Trip): Omit<PlannedRoute, 'alternatives'> | null {
  const points: LL[] = [];
  for (const leg of trip.legs ?? []) {
    if (!leg.shape) continue;
    const pts = decodePolyline6(leg.shape);
    points.push(...(points.length ? pts.slice(1) : pts));
  }
  if (points.length < 2) return null;
  return { points, distanceM: Math.round((trip.summary?.length ?? 0) * 1000), durationS: Math.round(trip.summary?.time ?? 0), curvature: curvatureDegPerKm(points) };
}

/** Picks the route to use from the service's answer. Throws `no_route` when there is none. */
export function chooseRoute(res: Response, profile: Profile): PlannedRoute {
  const all = [res.trip, ...(res.alternates ?? []).map((a) => a.trip)].filter((t): t is Trip => !!t).map(tripToRoute).filter((r): r is NonNullable<ReturnType<typeof tripToRoute>> => !!r);
  if (all.length === 0) throw new Error('no_route');
  if (profile !== 'curvy' || all.length === 1) return { ...all[0]!, alternatives: all.length };
  const shortest = Math.min(...all.map((r) => r.distanceM));
  const ok = all.filter((r) => r.distanceM <= shortest * CURVY_MAX_DETOUR);
  const best = ok.reduce((a, b) => (b.curvature > a.curvature ? b : a), ok[0]!);
  return { ...best, alternatives: all.length };
}

export async function planRoute(stops: LL[], profile: Profile, fetchImpl: typeof fetch = fetch, timeoutMs = 25_000): Promise<PlannedRoute> {
  if (stops.length < 2) throw new Error('need_two_points');
  const base = (process.env.EXPO_PUBLIC_ROUTING_URL ?? '').trim().replace(/\/+$/, '') || DEFAULT_ROUTING_URL;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${base}/route`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(requestBody(stops, profile)), signal: ctrl.signal });
    if (!res.ok) throw new Error(`routing_${res.status}`);
    return chooseRoute((await res.json()) as Response, profile);
  } finally {
    clearTimeout(timer);
  }
}
