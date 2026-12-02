/**
 * GPX for planned routes (F7.6): export a route as a track, and read a track / route / waypoints back in. No XML library:
 * the files are simple and the parser only looks for `lat` and `lon`. A round trip returns the same points.
 */
import type { LL } from './geo';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function routeToGpx(name: string, points: LL[]): string {
  const pts = points.map((p) => `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}"/>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="DOM" xmlns="http://www.topografix.com/GPX/1/1">\n  <trk>\n    <name>${esc(name)}</name>\n    <trkseg>\n${pts}\n    </trkseg>\n  </trk>\n</gpx>\n`;
}

export const MAX_GPX_POINTS = 20_000;

/** Track points first, then route points, then waypoints. Bad or out-of-range points are skipped; very long tracks are thinned. */
export function parseGpx(xml: string): { name: string | null; points: LL[] } {
  const grab = (tag: string): LL[] => {
    const out: LL[] = [];
    const re = new RegExp(`<${tag}\\b([^>]*)>`, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(xml))) {
      const attrs = m[1]!;
      const lat = Number(/\blat\s*=\s*"([^"]+)"/.exec(attrs)?.[1]);
      const lng = Number(/\blon\s*=\s*"([^"]+)"/.exec(attrs)?.[1]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) out.push({ lat, lng });
    }
    return out;
  };
  let points = grab('trkpt');
  if (points.length === 0) points = grab('rtept');
  if (points.length === 0) points = grab('wpt');
  if (points.length > MAX_GPX_POINTS) {
    const step = Math.ceil(points.length / MAX_GPX_POINTS);
    points = points.filter((_, i) => i % step === 0 || i === points.length - 1);
  }
  const name = /<(?:trk|rte|metadata)\b[^>]*>\s*(?:<[^n/][^>]*>[\s\S]*?<\/[^>]+>\s*)*?<name>([^<]*)<\/name>/.exec(xml)?.[1] ?? /<name>([^<]*)<\/name>/.exec(xml)?.[1] ?? null;
  return { name: name ? name.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim() || null : null, points };
}
