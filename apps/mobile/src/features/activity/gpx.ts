/**
 * GPX 1.1 export (F2.5) — Pro-gated.
 *
 * Generates a standards-compliant GPX 1.1 string from a decoded polyline.
 * Free users receive a RideAccessError; callers gate on `isPro` before calling.
 *
 * HCI: progressive disclosure (N4) — the export option is visible but
 * marked "Pro" so free users know the feature exists and understand the tier.
 */
import { decodePolyline, encodePolyline } from '@dom/engine/ride';

export class RideAccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RideAccessError';
  }
}

export type GpxOptions = {
  /** ISO timestamp when the ride started (used for <time> in <trkseg>). */
  startedAt: string;
  /** Activity name shown in GPX metadata. */
  name: string;
  /** Encoded polyline string from the activity. */
  polyline: string;
  /** Whether the user has Pro access. */
  isPro: boolean;
};

/**
 * Generates a GPX 1.1 XML string.
 * Throws `RideAccessError` if `isPro` is false.
 */
export function generateGpx(opts: GpxOptions): string {
  if (!opts.isPro) {
    throw new RideAccessError('GPX export requires a Pro subscription.');
  }

  const points = decodePolyline(opts.polyline);
  const startDate = new Date(opts.startedAt);

  // Distribute timestamps evenly across points (we don't store per-point time in polyline)
  const trkpts = points
    .map((p, i) => {
      const t = new Date(startDate.getTime() + i * 1000).toISOString();
      return `    <trkpt lat="${p.lat.toFixed(7)}" lon="${p.lng.toFixed(7)}"><time>${t}</time></trkpt>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="DOM Motorcycle Companion"
  xmlns="http://www.topografix.com/GPX/1/1"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">
  <metadata>
    <name>${escapeXml(opts.name)}</name>
    <time>${startDate.toISOString()}</time>
  </metadata>
  <trk>
    <name>${escapeXml(opts.name)}</name>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>`;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Trims the first and last `trimM` metres of a polyline (client-side privacy).
 * Returns the encoded polyline of the trimmed sequence.
 *
 * Used by the share card and GPX export when "hide start/end" is on.
 */
export function trimPolyline(polyline: string, trimM: number): string {
  const pts = decodePolyline(polyline);
  if (pts.length < 2) return polyline;

  // Calculate cumulative distances
  const cumDist: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1]!;
    const curr = pts[i]!;
    const dLat = (curr.lat - prev.lat) * 111_111;
    const dLng = (curr.lng - prev.lng) * 111_111 * Math.cos((prev.lat * Math.PI) / 180);
    cumDist.push(cumDist[i - 1]! + Math.sqrt(dLat * dLat + dLng * dLng));
  }

  const totalDist = cumDist.at(-1)!;
  if (totalDist <= trimM * 2) return polyline; // ride shorter than 2× trim → keep all

  const startIdx = cumDist.findIndex((d) => d >= trimM);
  const endIdx = cumDist.findLastIndex((d) => d <= totalDist - trimM);

  if (startIdx === -1 || endIdx === -1 || startIdx >= endIdx) return polyline;

  return encodePolyline(pts.slice(startIdx, endIdx + 1));
}
