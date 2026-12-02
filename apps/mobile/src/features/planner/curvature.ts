/**
 * How twisty a route is (F7.6): degrees of turning per kilometre, measured on the route resampled every 100 m. Turns sharper than
 * 100° in one step are junctions and U-turns, not scenery, so they are left out. Used to pick the curviest of a few alternatives.
 */
import { lengthM, resample, type LL } from './geo';

const bearing = (a: LL, b: LL): number => {
  const y = Math.sin(((b.lng - a.lng) * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180);
  const x = Math.cos((a.lat * Math.PI) / 180) * Math.sin((b.lat * Math.PI) / 180) - Math.sin((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.cos(((b.lng - a.lng) * Math.PI) / 180);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
};

export function curvatureDegPerKm(points: LL[]): number {
  const km = lengthM(points) / 1000;
  if (km < 0.3) return 0;
  const p = resample(points, 100);
  let turn = 0;
  for (let i = 2; i < p.length; i++) {
    const d = Math.abs(((bearing(p[i - 1]!, p[i]!) - bearing(p[i - 2]!, p[i - 1]!) + 540) % 360) - 180);
    if (d <= 100) turn += d;
  }
  return turn / km;
}
