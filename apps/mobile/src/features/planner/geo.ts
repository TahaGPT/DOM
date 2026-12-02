/** Small geometry helpers for the route planner (F7.6). Pure; metres and degrees. */
export type LL = { lat: number; lng: number };
export type Box = { minLng: number; minLat: number; maxLng: number; maxLat: number };

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

export function haversineM(a: LL, b: LL): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Distance in metres from the start to each point (first is 0). */
export function cumulative(points: LL[]): number[] {
  const out = [0];
  for (let i = 1; i < points.length; i++) out.push(out[i - 1]! + haversineM(points[i - 1]!, points[i]!));
  return out;
}

export const lengthM = (points: LL[]): number => (points.length < 2 ? 0 : cumulative(points).at(-1)!);

/** Points every `stepM` metres along the route (plus the last point). Keeps the shape for matching and scoring. */
export function resample(points: LL[], stepM: number): LL[] {
  if (points.length < 2) return [...points];
  const cum = cumulative(points);
  const total = cum.at(-1)!;
  const out: LL[] = [points[0]!];
  let seg = 1;
  for (let d = stepM; d < total; d += stepM) {
    while (seg < points.length - 1 && cum[seg]! < d) seg++;
    const span = cum[seg]! - cum[seg - 1]!;
    const t = span > 0 ? (d - cum[seg - 1]!) / span : 0;
    const a = points[seg - 1]!;
    const b = points[seg]!;
    out.push({ lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t });
  }
  out.push(points.at(-1)!);
  return out;
}

/**
 * Where a place sits relative to a route: `alongM` = distance from the start to the closest point on the route,
 * `offM` = how far the place is from the route (the detour). Uses a flat approximation per segment, fine at these scales.
 */
export function projectOnRoute(route: LL[], cum: number[], p: LL): { alongM: number; offM: number } {
  let best = { alongM: 0, offM: Infinity };
  const kx = Math.cos(rad(p.lat));
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!;
    const b = route[i]!;
    const ax = (a.lng - p.lng) * kx * 111_320;
    const ay = (a.lat - p.lat) * 110_540;
    const bx = (b.lng - p.lng) * kx * 111_320;
    const by = (b.lat - p.lat) * 110_540;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
    const off = Math.hypot(ax + dx * t, ay + dy * t);
    if (off < best.offM) best = { alongM: cum[i - 1]! + (cum[i]! - cum[i - 1]!) * t, offM: off };
  }
  return best;
}

export function bboxOf(points: LL[]): Box {
  const b: Box = { minLng: Infinity, minLat: Infinity, maxLng: -Infinity, maxLat: -Infinity };
  for (const p of points) {
    b.minLng = Math.min(b.minLng, p.lng); b.maxLng = Math.max(b.maxLng, p.lng);
    b.minLat = Math.min(b.minLat, p.lat); b.maxLat = Math.max(b.maxLat, p.lat);
  }
  return b;
}
