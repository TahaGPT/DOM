/**
 * Synthetic fixture generator (F1.7). Deterministic (seeded) so committed fixtures can be re-generated and checked.
 * GPS: a speed profile along a named route with GPS-like noise, optional stops and an optional signal gap.
 * Sensors: 50 Hz DeviceMotion with road vibration, plus a scripted event (impact / pothole / drop).
 * All marked `synthetic: true`: real recordings (padding drops, rough roads) must be added for crash tuning (F3.1).
 */
import { haversineMeters } from '../geo.ts';
import { makeRoute, pointAlong } from '../route.ts';
import { ROUTES, type RouteName } from './routes.ts';
import type { GpsFix, GpsFixture, MotionSample, SensorFixture } from './types.ts';

/** mulberry32: tiny seeded PRNG */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
const round = (v: number, dp: number) => Math.round(v * 10 ** dp) / 10 ** dp;
const kmh = (v: number) => v / 3.6;

type Stop = { atM: number; seconds: number };
type GpsSpec = {
  route: RouteName;
  seed: number;
  cruiseKmh: (progressFraction: number) => number;
  stops?: Stop[];
  /** no fixes between these seconds (tunnel / no signal) */
  gap?: { fromS: number; toS: number };
  alt?: [number, number];
};

export function generateGps(spec: GpsSpec): GpsFix[] {
  const route = makeRoute(ROUTES[spec.route]);
  const r = rng(spec.seed);
  const fixes: GpsFix[] = [];
  const stops = [...(spec.stops ?? [])].sort((a, b) => a.atM - b.atM);
  let m = 0;
  let v = 0;
  let t = 0;
  let stopIdx = 0;
  let stoppedFor = 0;
  // GPS error drifts slowly (AR(1)): ≈ 3 m typical offset but only ≈ 0.5 m change per second, like real receivers
  let nLat = 0;
  let nLng = 0;
  for (let guard = 0; m < route.length; guard++) {
    if (guard > 6 * 3600) throw new Error('trace generation did not finish (stuck)');
    const target = kmh(spec.cruiseKmh(m / route.length));
    const nextStop = stops[stopIdx];
    let want = target;
    if (nextStop && m >= nextStop.atM) {
      want = 0;
      if (v < 0.3) {
        stoppedFor++;
        if (stoppedFor >= nextStop.seconds) {
          stopIdx++;
          stoppedFor = 0;
        }
      }
    } else if (nextStop) {
      // brake at ~2.5 m/s² so we arrive at the stop line, creeping the last metres (never stall short of it)
      want = Math.min(target, Math.max(1, Math.sqrt(2 * 2.5 * Math.max(0, nextStop.atM - m))));
    }
    const accel = want > v ? Math.min(2, want - v) : Math.max(-3, want - v);
    v = Math.max(0, v + accel + (want > 0 ? gauss(r) * 0.15 : 0));
    m += v;
    t += 1000;
    const p = pointAlong(route, m);
    const inGap = spec.gap && t / 1000 >= spec.gap.fromS && t / 1000 < spec.gap.toS;
    if (inGap) continue;
    nLat = 0.97 * nLat + gauss(r) * 0.73;
    nLng = 0.97 * nLng + gauss(r) * 0.73;
    const alt = spec.alt ? spec.alt[0] + (spec.alt[1] - spec.alt[0]) * (m / route.length) : undefined;
    fixes.push({
      t,
      lat: round(p.lat + nLat / 111_320, 6),
      lng: round(p.lng + nLng / (111_320 * Math.cos((p.lat * Math.PI) / 180)), 6),
      speed: round(Math.max(0, v + gauss(r) * 0.2 * (v > 0 ? 1 : 0)), 2),
      heading: v > 0.5 ? round(p.heading, 1) : -1,
      acc: round(4 + r() * 4, 1),
      ...(alt !== undefined ? { alt: round(alt + gauss(r) * 2, 1) } : {}),
    });
  }
  return fixes.map((f) => ({ ...f, t: f.t - fixes[0]!.t }));
}

export function gpsFixtures(): GpsFixture[] {
  const murree = makeRoute(ROUTES['isb-murree']);
  const city = makeRoute(ROUTES['isb-city']);
  return [
    {
      kind: 'gps',
      name: 'isb-murree-solo',
      description: `Islamabad → Murree, ${(murree.length / 1000).toFixed(1)} km, faster on the expressway part, slower on the hill section`,
      synthetic: true,
      fixes: generateGps({ route: 'isb-murree', seed: 11, cruiseKmh: (f) => (f < 0.35 ? 65 : f < 0.6 ? 50 : 38), alt: [540, 2250] }),
    },
    {
      kind: 'gps',
      name: 'city-commute',
      description: `Islamabad city loop, ${(city.length / 1000).toFixed(1)} km with 3 signal stops`,
      synthetic: true,
      fixes: generateGps({ route: 'isb-city', seed: 22, cruiseKmh: () => 45, stops: [{ atM: 2200, seconds: 40 }, { atM: 5000, seconds: 25 }, { atM: 7400, seconds: 60 }] }),
    },
    {
      kind: 'gps',
      name: 'stop-and-go',
      description: 'Heavy traffic: short creeping moves and many stops (auto-pause must not flap)',
      synthetic: true,
      fixes: generateGps({
        route: 'isb-city',
        seed: 33,
        cruiseKmh: () => 18,
        stops: Array.from({ length: 12 }, (_, i) => ({ atM: 250 + i * 300, seconds: 8 + ((i * 7) % 20) })),
      }).filter((f) => f.t <= 15 * 60_000),
    },
    {
      kind: 'gps',
      name: 'tunnel-gps-loss',
      description: 'Islamabad → Murree start with a 45 s GPS blackout at 4 min (fixes resume ~600 m further on)',
      synthetic: true,
      fixes: generateGps({ route: 'isb-murree', seed: 44, cruiseKmh: () => 55, gap: { fromS: 240, toS: 285 } }).filter((f) => f.t <= 9 * 60_000),
    },
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// Sensors (50 Hz)

type SensorEvent =
  | { type: 'impact'; atS: number; peakG: number; spinDps: number } // crash: spike + tumble, then GPS speed → 0, then still
  | { type: 'pothole'; atS: number; peakG: number } // short vertical spike, speed unchanged
  | { type: 'drop'; atS: number; peakG: number }; // phone dropped while parked

export function generateSensors(spec: { seed: number; seconds: number; hz?: number; speedKmh: number; event: SensorEvent }) {
  const hz = spec.hz ?? 50;
  const r = rng(spec.seed);
  const motion: MotionSample[] = [];
  const gps: GpsFix[] = [];
  const ev = spec.event;
  const moving = spec.speedKmh > 0;
  const n = spec.seconds * hz;
  for (let i = 0; i < n; i++) {
    const s = i / hz;
    const since = s - ev.atS;
    const after = since >= 0;
    // vibration: riding ≈ 0.12 g, parked/still ≈ 0.01 g
    const stillAfterImpact = ev.type === 'impact' && since > 2;
    const vib = moving && !stillAfterImpact ? 0.12 : 0.01;
    let ax = gauss(r) * vib;
    let ay = gauss(r) * vib;
    let az = 1 + gauss(r) * vib;
    let rx = gauss(r) * (vib * 30);
    let ry = gauss(r) * (vib * 30);
    let rz = gauss(r) * (vib * 30);
    if (after && since < 0.12) {
      const k = Math.sin((since / 0.12) * Math.PI); // 120 ms half-sine pulse
      if (ev.type === 'pothole') az += k * (ev.peakG - 1);
      else {
        ax += k * ev.peakG * 0.7;
        ay += k * ev.peakG * 0.5;
        az += k * ev.peakG * 0.5;
      }
    }
    if (ev.type === 'impact' && after && since < 1.5) {
      const k = Math.exp(-since * 2);
      rx += ev.spinDps * k;
      rz += ev.spinDps * 0.6 * k;
    }
    if (ev.type === 'impact' && stillAfterImpact) {
      // bike on its side: gravity now along x
      ax += 1;
      az -= 1;
    }
    motion.push({ t: Math.round(s * 1000), ax: round(ax, 3), ay: round(ay, 3), az: round(az, 3), rx: round(rx, 1), ry: round(ry, 1), rz: round(rz, 1) });
  }
  // 1 Hz GPS speed, straight line north
  let lat = 33.7;
  for (let s = 0; s < spec.seconds; s++) {
    let v = kmh(spec.speedKmh);
    if (ev.type === 'impact' && s >= ev.atS) v = Math.max(0, v * (1 - (s - ev.atS) / 3)); // stops within 3 s
    lat += v / 111_320;
    gps.push({ t: s * 1000, lat: round(lat, 6), lng: 73.06, speed: round(v, 2), heading: v > 0.5 ? 0 : -1, acc: 5 });
  }
  return { hz, motion, gps };
}

export function sensorFixtures(): SensorFixture[] {
  const mk = (name: string, description: string, expect: SensorFixture['expect'], g: ReturnType<typeof generateSensors>): SensorFixture => ({
    kind: 'sensors',
    name,
    description,
    synthetic: true,
    expect,
    ...g,
  });
  return [
    mk('simulated-lowside', 'Low-side at 50 km/h: 6 g impact + tumble at 10 s, stops within 3 s, then still on its side', 'crash',
      generateSensors({ seed: 101, seconds: 30, speedKmh: 50, event: { type: 'impact', atS: 10, peakG: 6, spinDps: 320 } })),
    mk('pothole-hit', 'Pothole at 45 km/h: 3.2 g vertical spike, riding continues', 'no-crash',
      generateSensors({ seed: 102, seconds: 30, speedKmh: 45, event: { type: 'pothole', atS: 10, peakG: 3.2 } })),
    mk('phone-dropped-parked', 'Phone dropped while parked: 5 g spike at 0 km/h (detector is not armed)', 'no-crash',
      generateSensors({ seed: 103, seconds: 20, speedKmh: 0, event: { type: 'drop', atS: 8, peakG: 5 } })),
  ];
}

/** distance covered by a GPS trace (for descriptions and sanity tests) */
export const traceLength = (fixes: GpsFix[]) => fixes.reduce((d, f, i) => (i ? d + haversineMeters(fixes[i - 1]!, f) : 0), 0);
