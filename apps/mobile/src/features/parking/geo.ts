/** Distance and direction for "Find my bike" (F5.4). Pure, so the arrow can be tested without walking around. */
const R = 6371008.8;
const rad = (x: number) => (x * Math.PI) / 180;
const deg = (x: number) => (x * 180) / Math.PI;
type P = { lat: number; lng: number };

export function distanceM(a: P, b: P): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Initial compass bearing from a to b, 0..360 (0 = north, 90 = east). */
export function bearingDeg(a: P, b: P): number {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

/** How far to turn the arrow so it points at the bike: bearing to the bike minus where the phone is facing. -180..180 */
export function arrowRotation(bearing: number, heading: number): number {
  const d = (((bearing - heading) % 360) + 540) % 360 - 180;
  return d === -180 ? 180 : d;
}

export function formatWalk(m: number): string {
  if (m < 10) return '< 10 m';
  if (m < 950) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toFixed(1)} km`;
}
