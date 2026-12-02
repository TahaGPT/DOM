/** Small formatters for feed cards (F7.1). Plain functions so they are easy to test. */

export type Ago = { unit: 'now' | 'minute' | 'hour' | 'day' | 'date'; count: number };

/** How long ago something happened, in the largest sensible unit; older than a week becomes a date. */
export function agoOf(iso: string, now: Date = new Date()): Ago {
  const s = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 1000));
  if (s < 60) return { unit: 'now', count: 0 };
  if (s < 3600) return { unit: 'minute', count: Math.floor(s / 60) };
  if (s < 86_400) return { unit: 'hour', count: Math.floor(s / 3600) };
  if (s < 7 * 86_400) return { unit: 'day', count: Math.floor(s / 86_400) };
  return { unit: 'date', count: 0 };
}

export const kmText = (m: number): string => `${(m / 1000).toFixed(m >= 100_000 ? 0 : 1)} km`;

/** Fit a route into a box, keeping its shape. Longitude is scaled by cos(latitude) so the drawing is not stretched. */
export function fitRoute(route: [number, number][], w: number, h: number, pad = 8): { x: number; y: number }[] {
  if (route.length < 2) return [];
  const meanLat = route.reduce((a, p) => a + p[1], 0) / route.length;
  const k = Math.cos((meanLat * Math.PI) / 180);
  const pts = route.map(([lng, lat]) => ({ x: lng * k, y: lat }));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const spanX = maxX - minX || 1e-9;
  const spanY = maxY - minY || 1e-9;
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
  const offX = (w - spanX * scale) / 2;
  const offY = (h - spanY * scale) / 2;
  return pts.map((p) => ({ x: offX + (p.x - minX) * scale, y: h - (offY + (p.y - minY) * scale) }));
}
