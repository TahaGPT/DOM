/**
 * GPX → GPS fixture (F1.7). Turns a recorded ride (from any GPS app) into a replayable fixture.
 * Speed and heading are computed from consecutive points when the GPX doesn't carry them.
 * Dependency-free parsing (GPX track points are simple and flat).
 */
import { haversineMeters } from '../geo.ts';
import { bearingDeg } from '../route.ts';
import type { GpsFix, GpsFixture } from './types.ts';

const TRKPT = /<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>|<trkpt\b([^>]*)\/>/g;
const attr = (s: string, name: string) => s.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`))?.[1];
const tag = (s: string, name: string) => s.match(new RegExp(`<(?:\\w+:)?${name}>([^<]*)</(?:\\w+:)?${name}>`))?.[1]?.trim();

export function gpxToFixes(gpx: string, { defaultIntervalMs = 1000, accuracyM = 5 } = {}): GpsFix[] {
  const raw: { lat: number; lng: number; time?: number; ele?: number }[] = [];
  for (const m of gpx.matchAll(TRKPT)) {
    const attrs = m[1] ?? m[3] ?? '';
    const body = m[2] ?? '';
    const lat = Number(attr(attrs, 'lat'));
    const lng = Number(attr(attrs, 'lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const time = tag(body, 'time');
    const ele = tag(body, 'ele');
    raw.push({ lat, lng, time: time ? Date.parse(time) : undefined, ele: ele !== undefined ? Number(ele) : undefined });
  }
  if (raw.length < 2) throw new Error('GPX needs at least 2 track points');
  const hasTime = raw.every((p) => p.time !== undefined && Number.isFinite(p.time));
  const t0 = hasTime ? (raw[0]!.time as number) : 0;
  const fixes: GpsFix[] = raw.map((p, i) => ({
    t: hasTime ? (p.time as number) - t0 : i * defaultIntervalMs,
    lat: round(p.lat, 7),
    lng: round(p.lng, 7),
    speed: -1,
    heading: -1,
    acc: accuracyM,
    ...(p.ele !== undefined && Number.isFinite(p.ele) ? { alt: round(p.ele, 1) } : {}),
  }));
  for (let i = 0; i < fixes.length; i++) {
    const a = fixes[Math.max(0, i - 1)]!;
    const b = fixes[Math.min(fixes.length - 1, i === 0 ? 1 : i)]!;
    const cur = fixes[i]!;
    const dt = (b.t - a.t) / 1000;
    const d = haversineMeters(a, b);
    cur.speed = dt > 0 ? round(d / dt, 2) : 0;
    cur.heading = d > 0.5 ? round(bearingDeg(a, b), 1) : i > 0 ? fixes[i - 1]!.heading : -1;
  }
  return fixes;
}

export function gpxToFixture(gpx: string, name: string, description: string): GpsFixture {
  return { kind: 'gps', name, description, synthetic: false, fixes: gpxToFixes(gpx) };
}

const round = (v: number, dp: number) => Math.round(v * 10 ** dp) / 10 ** dp;
