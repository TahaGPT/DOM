/** Where a rider is ALONG the route (F4.5). Straight-line distance lies on switchbacks; along-route distance does not. */
import { haversineMeters, type LatLng } from '../geo.ts';
import { makeRoute, type Route } from '../route.ts';

export const OFF_ROUTE_M = 150;

export type Progress = { /** metres along the route */ s: number; /** metres from the route line */ offM: number; offRoute: boolean };

/**
 * Nearest point on the route polyline. With `extend` (a breadcrumb that is still growing) the line continues straight
 * past its first and last points, so a rider behind where the trail began gets a negative `s` instead of "at the start".
 */
/* Nearest point on the route polyline (per-segment projection in a local flat frame, fine at segment scale). */
export function projectOnRoute(route: Route, p: LatLng, maxOffM = OFF_ROUTE_M, extend = false): Progress {
  let best = { s: 0, offM: Infinity };
  for (let i = 0; i < route.points.length - 1; i++) {
    const a = route.points[i]!;
    const b = route.points[i + 1]!;
    const kx = Math.cos((a.lat * Math.PI) / 180) * 111_320;
    const ky = 110_540;
    const bx = (b.lng - a.lng) * kx;
    const by = (b.lat - a.lat) * ky;
    const px = (p.lng - a.lng) * kx;
    const py = (p.lat - a.lat) * ky;
    const len2 = bx * bx + by * by;
    const raw = len2 === 0 ? 0 : (px * bx + py * by) / len2;
    const f = Math.max(extend && i === 0 ? -Infinity : 0, Math.min(extend && i === route.points.length - 2 ? Infinity : 1, raw));
    const off = Math.hypot(px - f * bx, py - f * by);
    if (off < best.offM) best = { s: route.cum[i]! + f * (route.cum[i + 1]! - route.cum[i]!), offM: off };
  }
  return { s: best.s, offM: best.offM, offRoute: best.offM > maxOffM };
}

/**
 * No planned route: the trail of the Lead (or the furthest rider) becomes the route. Points closer than `spacingM`
 * to the previous kept point are dropped, so the line stays light and a stopped leader does not pile up points.
 */
export function buildBreadcrumb(trail: LatLng[], spacingM = 50): Route | null {
  const kept: LatLng[] = [];
  for (const p of trail) {
    const last = kept[kept.length - 1];
    if (!last || haversineMeters(last, p) >= spacingM) kept.push({ lat: p.lat, lng: p.lng });
  }
  return kept.length >= 2 ? makeRoute(kept) : null;
}
