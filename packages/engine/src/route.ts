/** Polyline helpers (F1.7): distance along a route, point at a distance, bearings. Used by bots, replay and convoy. */
import { haversineMeters, type LatLng } from './geo.ts';

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Initial bearing from a to b in degrees, 0 = north, clockwise, [0, 360). */
export function bearingDeg(a: LatLng, b: LatLng): number {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

export type Route = { points: LatLng[]; /** cumulative metres at each point */ cum: number[]; length: number };

export function makeRoute(points: LatLng[]): Route {
  if (points.length < 2) throw new Error('a route needs at least 2 points');
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1]! + haversineMeters(points[i - 1]!, points[i]!));
  return { points, cum, length: cum[cum.length - 1]! };
}

/** Position and heading `m` metres along the route (clamped to the ends). Linear interpolation per segment. */
export function pointAlong(route: Route, m: number): LatLng & { heading: number } {
  const d = Math.max(0, Math.min(route.length, m));
  let lo = 0;
  let hi = route.cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (route.cum[mid]! <= d) lo = mid;
    else hi = mid;
  }
  const a = route.points[lo]!;
  const b = route.points[hi]!;
  const seg = route.cum[hi]! - route.cum[lo]!;
  const f = seg === 0 ? 0 : (d - route.cum[lo]!) / seg;
  return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f, heading: bearingDeg(a, b) };
}
