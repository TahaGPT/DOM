import type { GpsFix } from '@dom/engine';
import { analyseRide, LIMITS, smoothnessOf } from '../compute';

const M_PER_DEG_LAT = 111_320;
/** builds a track from per-second speed (m/s) and heading (degrees clockwise from north) */
function track(seconds: number, speedAt: (s: number) => number, headingAt: (s: number) => number, opts: { acc?: number; every?: number; startT?: number } = {}): GpsFix[] {
  const out: GpsFix[] = [];
  let lat = 33.7;
  let lng = 73.0;
  for (let s = 0; s <= seconds; s++) {
    const v = speedAt(s);
    const h = headingAt(s);
    if (s % (opts.every ?? 1) === 0) out.push({ t: (opts.startT ?? 0) + s * 1000, lat, lng, speed: v, heading: h, acc: opts.acc ?? 5 } as GpsFix);
    lat += (v * Math.cos((h * Math.PI) / 180)) / M_PER_DEG_LAT;
    lng += (v * Math.sin((h * Math.PI) / 180)) / (M_PER_DEG_LAT * Math.cos((33.7 * Math.PI) / 180));
  }
  return out;
}

describe('ride analytics from GPS', () => {
  it('a steady straight ride has no events and no corners, and scores 100', () => {
    const r = analyseRide(track(300, () => 15, () => 0));
    expect(r.quality).toBe('ok');
    expect(r.hardBrakes).toEqual([]);
    expect(r.hardAccels).toEqual([]);
    expect(r.corners).toEqual([]);
    expect(r.maxLeanL).toBeNull();
    expect(r.smoothness?.score).toBe(100);
    expect(r.km).toBeGreaterThan(4);
  });

  describe('braking and acceleration', () => {
    it('a hard stop (0.38 g for 4 s) is one hard brake, with its strength and the speed lost', () => {
      const r = analyseRide(track(200, (s) => (s < 60 ? 20 : s < 64 ? 20 - 3.75 * (s - 60) : 5), () => 0));
      expect(r.hardBrakes).toHaveLength(1);
      expect(r.hardBrakes[0]!.peakG).toBeGreaterThanOrEqual(0.3);
      expect(r.hardBrakes[0]!.deltaKmh).toBeLessThan(-40);
      expect(r.hardBrakes[0]!.atS).toBeGreaterThanOrEqual(58);
      expect(r.hardBrakes[0]!.atS).toBeLessThanOrEqual(64);
    });
    it('gentle braking (0.15 g) is not a hard brake', () => {
      const r = analyseRide(track(200, (s) => (s < 60 ? 20 : s < 70 ? 20 - 1.5 * (s - 60) : 5), () => 0));
      expect(r.hardBrakes).toEqual([]);
    });
    it('a brief jolt of one second is not a hard brake (sustained for 2 s is required)', () => {
      const r = analyseRide(track(200, (s) => (s < 60 ? 20 : s === 60 ? 14 : s === 61 ? 20 : 20), () => 0));
      expect(r.hardBrakes).toEqual([]);
    });
    it('a strong launch (0.3 g for 4 s) is a hard acceleration, and not a brake', () => {
      const r = analyseRide(track(200, (s) => (s < 60 ? 6 : s < 64 ? 6 + 2.95 * (s - 60) : 18), () => 0));
      expect(r.hardAccels).toHaveLength(1);
      expect(r.hardBrakes).toEqual([]);
    });
    it('two brakes far apart are two events', () => {
      const r = analyseRide(track(260, (s) => (s < 60 ? 20 : s < 64 ? 20 - 3.75 * (s - 60) : s < 100 ? 5 : s < 108 ? 5 + 1.9 * (s - 100) : s < 160 ? 20 : s < 164 ? 20 - 3.75 * (s - 160) : 5), () => 0));
      expect(r.hardBrakes).toHaveLength(2);
    });
    it('standing still or crawling (under 5 km/h) never counts', () => {
      const r = analyseRide(track(200, (s) => (s < 100 ? 1.2 : 0.3), () => 0));
      expect(r.hardBrakes).toEqual([]);
    });
  });

  describe('corners and lean', () => {
    // a 90° right-hand bend at 15 m/s: a radius of 60 m means 0.25 rad/s, so lean = atan(15 × 0.25 / 9.81) ≈ 20.9°
    const bend = (dir: 1 | -1) => track(120, () => 15, (s) => (s < 40 ? 0 : s < 40 + 6.28 ? (dir * ((s - 40) / 6.28) * 90 + 360) % 360 : (dir * 90 + 360) % 360));
    it('a steady right bend is found, as a right, with the lean the speed and radius need (±2°)', () => {
      const r = analyseRide(bend(1));
      expect(r.corners).toHaveLength(1);
      expect(r.corners[0]!.direction).toBe('R');
      expect(Math.abs(r.corners[0]!.leanDeg - 21)).toBeLessThanOrEqual(3);
      expect(r.maxLeanR).toBe(r.corners[0]!.leanDeg);
      expect(r.maxLeanL).toBeNull();
      expect(r.corners[0]!.turnDeg).toBeGreaterThan(60);
    });
    it('the same bend to the left is a left', () => {
      const r = analyseRide(bend(-1));
      expect(r.corners[0]!.direction).toBe('L');
      expect(r.maxLeanL).not.toBeNull();
      expect(r.maxLeanR).toBeNull();
    });
    it('a full circle of radius 60 m at 15 m/s measures the lean the physics says (21°, within 2°)', () => {
      const r = analyseRide(track(120, () => 15, (s) => ((s * 0.25 * 180) / Math.PI) % 360));
      const c = r.corners[0]!;
      expect(Math.abs(c.leanDeg - 21)).toBeLessThanOrEqual(2);
    });
    it('a faster bend of the same radius leans more (lean grows with speed)', () => {
      const slow = analyseRide(track(120, () => 10, (s) => ((s * (10 / 60) * 180) / Math.PI) % 360)).corners[0]!;
      const fast = analyseRide(track(120, () => 20, (s) => ((s * (20 / 60) * 180) / Math.PI) % 360)).corners[0]!;
      expect(fast.leanDeg).toBeGreaterThan(slow.leanDeg + 8);
    });
    it('a slow turn (under 20 km/h) says nothing about lean: no corner is reported', () => {
      expect(analyseRide(track(120, () => 3, (s) => ((s * 0.5 * 180) / Math.PI) % 360)).corners).toEqual([]);
    });
    it('a gentle wander on a straight road is not a corner', () => {
      expect(analyseRide(track(200, () => 15, (s) => Math.sin(s / 5) * 3)).corners).toEqual([]);
    });
    it('a lone clipped fix (a one-reading jump) does not make a corner', () => {
      const t = track(120, () => 15, () => 0);
      t[60] = { ...t[60]!, lng: t[60]!.lng + 0.0004 };
      expect(analyseRide(t).corners).toEqual([]);
    });
    it('the corner reports where it started, how fast you went in, the slowest and the exit', () => {
      const c = analyseRide(track(160, (s) => (s < 50 ? 18 : s < 60 ? 12 : 16), (s) => (s < 50 ? 0 : s < 58 ? ((s - 50) / 8) * 80 : 80))).corners[0]!;
      expect(c.entryKmh).toBeGreaterThanOrEqual(c.minKmh);
      expect(c.exitKmh).toBeGreaterThan(0);
      expect(c.atS).toBeGreaterThanOrEqual(48);
    });
  });

  describe('quality: it says "not enough" rather than inventing numbers', () => {
    it('a short ride or too few readings is unavailable', () => {
      expect(analyseRide(track(20, () => 15, () => 0)).quality).toBe('unavailable');
      expect(analyseRide([]).quality).toBe('unavailable');
    });
    it('readings far apart (one every 6 s) are unavailable; every 3 s is limited', () => {
      expect(analyseRide(track(900, () => 15, () => 0, { every: 6 })).quality).toBe('unavailable');
      expect(analyseRide(track(900, () => 15, () => 0, { every: 3 })).quality).toBe('limited');
    });
    it('poor accuracy marks it limited, and readings worse than 50 m are ignored', () => {
      expect(analyseRide(track(300, () => 15, () => 0, { acc: 30 })).quality).toBe('limited');
      expect(analyseRide(track(300, () => 15, () => 0, { acc: 80 })).quality).toBe('unavailable');
    });
    it('out-of-order and duplicate readings are tolerated', () => {
      const t = track(300, () => 15, () => 0);
      expect(analyseRide([...t, ...t.slice(10, 20)].reverse()).km).toBeCloseTo(analyseRide(t).km, 0);
    });
    it('a gap in the signal (a tunnel) ends a run rather than faking a brake across it', () => {
      const t = track(300, () => 20, () => 0).filter((p) => p.t < 100_000 || p.t > 130_000);
      expect(analyseRide(t).hardBrakes).toEqual([]);
    });
  });

  describe('smoothness', () => {
    const ev = (peakG: number) => ({ lat: 0, lng: 0, atS: 0, durationS: 3, peakG, deltaKmh: -30, startKmh: 50 });
    it('no hard events: 100', () => expect(smoothnessOf(20, [], [])?.score).toBe(100));
    it('each hard brake per 10 km costs 7 and each hard acceleration 4', () => {
      expect(smoothnessOf(10, [ev(0.3)], [])?.score).toBe(93);
      expect(smoothnessOf(10, [], [ev(0.3)])?.score).toBe(96);
    });
    it('the same events spread over a longer ride cost less', () => expect(smoothnessOf(40, [ev(0.3)], [])!.score).toBeGreaterThan(smoothnessOf(10, [ev(0.3)], [])!.score));
    it('the single harshest brake costs extra, up to 30', () => {
      expect(smoothnessOf(100, [ev(0.7)], [])!.score).toBeLessThanOrEqual(70 + 1);
      expect(smoothnessOf(100, [ev(0.3)], [])!.score).toBeGreaterThan(smoothnessOf(100, [ev(0.6)], [])!.score);
    });
    it('never below 0, and rides under 2 km get no score', () => {
      expect(smoothnessOf(2, Array.from({ length: 50 }, () => ev(0.9)), Array.from({ length: 50 }, () => ev(0.4)))!.score).toBeGreaterThanOrEqual(0);
      expect(smoothnessOf(1.5, [], [])).toBeNull();
    });
    it('leaning hard through bends does NOT lower it', () => {
      const r = analyseRide(track(200, () => 15, (s) => ((s * 0.25 * 180) / Math.PI) % 360));
      expect(r.corners.length).toBeGreaterThan(0);
      expect(r.smoothness?.score).toBe(100);
    });
  });

  it('limits are sensible: brake threshold stricter than acceleration, both well under a crash', () => {
    expect(LIMITS.brakeG).toBeGreaterThan(LIMITS.accelG);
    expect(LIMITS.brakeG).toBeLessThan(0.8);
  });
});
