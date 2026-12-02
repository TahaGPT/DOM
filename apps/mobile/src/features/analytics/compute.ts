/**
 * Ride analytics from a recorded GPS track (F7.5). No phone mount and no calibration needed, so it works for every ride.
 *
 *   hard braking / acceleration  speed change between readings 2 s apart (central difference), sustained ≥ 2 s
 *   corners                      runs of steady turning (≥ 4°/s at ≥ 20 km/h for ≥ 3 s and ≥ 25° in all), from the path itself
 *   lean (estimate)              tan(lean) = speed × turn rate ÷ g, the lean a bike needs to hold that bend at that speed
 *   smoothness                   100 minus penalties for hard braking, hard acceleration and the single harshest brake
 *
 * Honest limits: GPS gives one reading a second, so short, sharp moves are smoothed away; lean assumes steady cornering and
 * can be several degrees off a real sensor reading; poor accuracy or long gaps lower the quality, and a ride with too little
 * detail returns "unavailable" instead of numbers. Pure.
 */
import type { GpsFix } from '@dom/engine';
import type { Corner, PointEvent, Quality, RideAnalytics, Smoothness } from './types';

const G = 9.81;
export const LIMITS = {
  brakeG: 0.3,
  accelG: 0.25,
  eventMinS: 2,
  cornerMinS: 3,
  cornerMinYawDegS: 4,
  cornerMinTurnDeg: 25,
  cornerMinKmh: 20,
  /** a fix less accurate than this is ignored */
  maxAccM: 50,
  /** readings further apart than this break a run */
  maxGapS: 3,
  /** a lean above this is noise, not riding */
  maxLeanDeg: 60,
  minFixes: 30,
  minKm: 1,
  minKmForScore: 2,
  maxCorners: 40,
  maxEvents: 40,
} as const;

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]! : 0);

function distM(a: GpsFix, b: GpsFix): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
function bearing(a: GpsFix, b: GpsFix): number {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

const EMPTY = (quality: Quality, km = 0): RideAnalytics => ({ v: 1, quality, km, hardBrakes: [], hardAccels: [], corners: [], maxLeanL: null, maxLeanR: null, smoothness: null });

type Run = { from: number; to: number };
/** contiguous index runs where `pred` holds; a time gap or a failed reading ends a run */
function runs(n: number, ok: (i: number) => boolean, gap: (i: number) => boolean): Run[] {
  const out: Run[] = [];
  let start = -1;
  for (let i = 0; i < n; i++) {
    if (ok(i) && !(start >= 0 && gap(i))) { if (start < 0) start = i; }
    else {
      if (start >= 0) out.push({ from: start, to: i - 1 });
      start = ok(i) ? i : -1;
    }
  }
  if (start >= 0) out.push({ from: start, to: n - 1 });
  return out;
}

export function analyseRide(raw: GpsFix[]): RideAnalytics {
  const sorted = [...raw].filter((f) => Number.isFinite(f.lat) && Number.isFinite(f.lng) && Number.isFinite(f.t) && (f.acc == null || f.acc <= LIMITS.maxAccM)).sort((a, b) => a.t - b.t);
  const f = sorted.filter((p, i) => i === 0 || p.t > sorted[i - 1]!.t);
  const n = f.length;
  let km = 0;
  for (let i = 1; i < n; i++) if ((f[i]!.t - f[i - 1]!.t) / 1000 <= LIMITS.maxGapS * 3) km += distM(f[i - 1]!, f[i]!) / 1000;
  if (n < LIMITS.minFixes || km < LIMITS.minKm) return EMPTY('unavailable', km);

  const t = f.map((p) => (p.t - f[0]!.t) / 1000);
  const dts = t.slice(1).map((x, i) => x - t[i]!);
  const medDt = median(dts);
  const medAcc = median(f.map((p) => p.acc ?? 0));
  if (medDt > 4) return EMPTY('unavailable', km);
  const quality: Quality = medDt > 2 || medAcc > 20 ? 'limited' : 'ok';

  // speed in m/s: the reading itself, or distance ÷ time when it is missing
  const v = f.map((p, i) => (Number.isFinite(p.speed) && p.speed >= 0 ? p.speed : i > 0 ? distM(f[i - 1]!, p) / Math.max(0.1, t[i]! - t[i - 1]!) : 0));
  const gapAt = (i: number) => i > 0 && t[i]! - t[i - 1]! > LIMITS.maxGapS;
  const centralOk = (i: number) => i > 0 && i < n - 1 && t[i + 1]! - t[i - 1]! <= LIMITS.maxGapS * 2;

  // longitudinal acceleration, m/s²
  const a = f.map((_, i) => (centralOk(i) ? (v[i + 1]! - v[i - 1]!) / (t[i + 1]! - t[i - 1]!) : NaN));
  // turn rate, deg/s, from the path itself (chord bearings), only at a speed where the path is trustworthy
  const b = f.map((p, i) => (i < n - 1 && distM(p, f[i + 1]!) >= 2 ? bearing(p, f[i + 1]!) : NaN));
  const rawYaw = f.map((_, i) => (centralOk(i) && Number.isFinite(b[i]) && Number.isFinite(b[i - 1]) && v[i]! * 3.6 >= LIMITS.cornerMinKmh ? wrap(b[i]! - b[i - 1]!) / ((t[i + 1]! - t[i - 1]!) / 2) : 0));
  // a 3-point median takes out single-reading jumps (a clipped fix, a heading flip)
  const yaw = rawYaw.map((_, i) => (i > 0 && i < n - 1 ? [rawYaw[i - 1]!, rawYaw[i]!, rawYaw[i + 1]!].sort((x, y) => x - y)[1]! : 0));
  const lean = yaw.map((w, i) => deg(Math.atan((v[i]! * rad(w)) / G)));

  const eventsOf = (pred: (x: number) => boolean): PointEvent[] => {
    const merged: Run[] = [];
    for (const r of runs(n, (i) => Number.isFinite(a[i]) && pred(a[i]!) && v[i]! * 3.6 >= 5, gapAt)) {
      const last = merged.at(-1);
      if (last && r.from - last.to <= 2) last.to = r.to; else merged.push({ ...r });
    }
    return merged
      .map((r) => {
        const from = Math.max(0, r.from - 1);
        const to = Math.min(n - 1, r.to + 1);
        // how long it lasted = the span of readings that were over the limit, plus one reading's worth: a single reading over the
        // limit is one second at most, so it can never count as "sustained for 2 s"
        const durationS = t[r.to]! - t[r.from]! + medDt;
        let peak = 0;
        for (let i = r.from; i <= r.to; i++) peak = Math.max(peak, Math.abs(a[i]!) / G);
        const mid = f[Math.round((r.from + r.to) / 2)]!;
        return { lat: mid.lat, lng: mid.lng, atS: Math.round(t[r.from]!), durationS: Math.round(durationS * 10) / 10, peakG: Math.round(peak * 100) / 100, deltaKmh: Math.round((v[to]! - v[from]!) * 3.6), startKmh: Math.round(v[from]! * 3.6) };
      })
      .filter((e) => e.durationS >= LIMITS.eventMinS)
      .slice(0, LIMITS.maxEvents);
  };
  const hardBrakes = eventsOf((x) => x <= -LIMITS.brakeG * G);
  const hardAccels = eventsOf((x) => x >= LIMITS.accelG * G);

  // corners: steady turning in one direction
  const corners: Corner[] = [];
  const turning = (i: number) => Math.abs(yaw[i]!) >= LIMITS.cornerMinYawDegS;
  const merged: Run[] = [];
  for (const r of runs(n, turning, gapAt)) {
    const last = merged.at(-1);
    if (last && r.from - last.to <= 3 && Math.sign(yaw[last.to]!) === Math.sign(yaw[r.from]!)) last.to = r.to; else merged.push({ ...r });
  }
  for (const r of merged) {
    const from = Math.max(0, r.from - 1);
    const to = Math.min(n - 1, r.to + 1);
    const durationS = t[to]! - t[from]!;
    let turn = 0;
    let right = 0;
    let maxLean = 0;
    for (let i = r.from; i <= r.to; i++) {
      turn += yaw[i]! * ((t[i + 1]! - t[i - 1]!) / 2);
      if (yaw[i]! > 0) right++;
      maxLean = Math.max(maxLean, Math.abs(lean[i]!));
    }
    if (durationS < LIMITS.cornerMinS || Math.abs(turn) < LIMITS.cornerMinTurnDeg) continue;
    const mid = f[Math.round((r.from + r.to) / 2)]!;
    const speeds = f.slice(r.from, r.to + 1).map((_, k) => v[r.from + k]! * 3.6);
    corners.push({
      lat: mid.lat, lng: mid.lng, atS: Math.round(t[r.from]!), durationS: Math.round(durationS),
      direction: right >= (r.to - r.from + 1) / 2 ? 'R' : 'L',
      leanDeg: Math.round(Math.min(maxLean, LIMITS.maxLeanDeg)),
      entryKmh: Math.round(v[from]! * 3.6), minKmh: Math.round(Math.min(...speeds)), exitKmh: Math.round(v[to]! * 3.6), turnDeg: Math.round(Math.abs(turn)),
    });
  }
  corners.splice(LIMITS.maxCorners);
  const leansOf = (d: 'L' | 'R') => corners.filter((c) => c.direction === d).map((c) => c.leanDeg);
  const maxLeanL = leansOf('L').length ? Math.max(...leansOf('L')) : null;
  const maxLeanR = leansOf('R').length ? Math.max(...leansOf('R')) : null;

  return { v: 1, quality, km: Math.round(km * 10) / 10, hardBrakes, hardAccels, corners, maxLeanL, maxLeanR, smoothness: smoothnessOf(km, hardBrakes, hardAccels) };
}

/**
 * 0–100, easy to explain: start at 100; take off 7 for every hard brake per 10 km (at most 45), 4 for every hard acceleration
 * per 10 km (at most 25), and up to 30 for the single harshest brake beyond 0.3 g. Corners and lean do NOT lower it: leaning
 * into a bend is not unsafe. Rides under 2 km get no score.
 */
export function smoothnessOf(km: number, brakes: PointEvent[], accels: PointEvent[]): Smoothness {
  if (km < LIMITS.minKmForScore) return null;
  const per10 = (n: number) => (n / km) * 10;
  const brakePenalty = Math.min(45, 7 * per10(brakes.length));
  const accelPenalty = Math.min(25, 4 * per10(accels.length));
  const peak = brakes.reduce((m, e) => Math.max(m, e.peakG), 0);
  const harshPenalty = peak > 0.3 ? Math.min(30, ((peak - 0.3) / 0.4) * 30) : 0;
  return { score: Math.max(0, Math.round(100 - brakePenalty - accelPenalty - harshPenalty)), brakePenalty: Math.round(brakePenalty), accelPenalty: Math.round(accelPenalty), harshPenalty: Math.round(harshPenalty) };
}
