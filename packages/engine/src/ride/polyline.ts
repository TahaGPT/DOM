import { EARTH_RADIUS_M, haversineMeters, type LatLng } from '../geo.ts';

const RAD = Math.PI / 180;

/**
 * Perpendicular distance in metres from point `p` to segment `a`–`b`
 * using a local equirectangular projection around `a`.
 */
function perpendicularDistanceMeters(p: LatLng, a: LatLng, b: LatLng): number {
  const cosLat = Math.cos(((a.lat + b.lat) / 2) * RAD);
  const ax = a.lng * RAD * cosLat * EARTH_RADIUS_M;
  const ay = a.lat * RAD * EARTH_RADIUS_M;
  const bx = b.lng * RAD * cosLat * EARTH_RADIUS_M;
  const by = b.lat * RAD * EARTH_RADIUS_M;
  const px = p.lng * RAD * cosLat * EARTH_RADIUS_M;
  const py = p.lat * RAD * EARTH_RADIUS_M;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);

  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return Math.hypot(px - projX, py - projY);
}

/** Douglas–Peucker path simplification with tolerance in metres (default 5 m). */
export function simplifyPath<T extends LatLng>(points: readonly T[], toleranceM = 5): T[] {
  if (points.length <= 2) return [...points];

  let maxDist = 0;
  let splitIdx = 0;
  const first = points[0]!;
  const last = points[points.length - 1]!;

  for (let i = 1; i < points.length - 1; i++) {
    const d = perpendicularDistanceMeters(points[i]!, first, last);
    if (d > maxDist) {
      maxDist = d;
      splitIdx = i;
    }
  }

  if (maxDist > toleranceM) {
    const left = simplifyPath(points.slice(0, splitIdx + 1), toleranceM);
    const right = simplifyPath(points.slice(splitIdx), toleranceM);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

function encodeSignedValue(v: number): string {
  let s = v < 0 ? ~(v << 1) : v << 1;
  let out = '';
  while (s >= 0x20) {
    out += String.fromCharCode((0x20 | (s & 0x1f)) + 63);
    s >>= 5;
  }
  out += String.fromCharCode(s + 63);
  return out;
}

/** Encodes a coordinate sequence into a Google Encoded Polyline string (1e5 precision). */
export function encodePolyline(points: readonly LatLng[]): string {
  let prevLat = 0;
  let prevLng = 0;
  let out = '';
  for (const p of points) {
    const lat = Math.round(p.lat * 1e5);
    const lng = Math.round(p.lng * 1e5);
    out += encodeSignedValue(lat - prevLat);
    out += encodeSignedValue(lng - prevLng);
    prevLat = lat;
    prevLng = lng;
  }
  return out;
}

/** Decodes a Google Encoded Polyline string (1e5 precision) back into LatLng points. */
export function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

/** Symmetric Hausdorff distance in metres between two point sequences (for shape-preservation checks). */
export function hausdorffMeters(a: readonly LatLng[], b: readonly LatLng[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const directed = (from: readonly LatLng[], to: readonly LatLng[]) => {
    let maxMin = 0;
    for (const p of from) {
      let minD = Infinity;
      for (let i = 0; i < to.length; i++) {
        const d = i + 1 < to.length ? perpendicularDistanceMeters(p, to[i]!, to[i + 1]!) : haversineMeters(p, to[i]!);
        if (d < minD) minD = d;
      }
      if (minD > maxMin) maxMin = minD;
    }
    return maxMin;
  };
  return Math.max(directed(a, b), directed(b, a));
}

