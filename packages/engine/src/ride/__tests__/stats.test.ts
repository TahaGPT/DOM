import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeRideStats, RideStatsTracker } from '../stats.ts';
import { haversineMeters } from '../../geo.ts';
import type { GpsFix } from '../../sim/types.ts';

describe('ride/stats', () => {
  it('computes exact distance for known straight-line segments', () => {
    const p1: GpsFix = { t: 0, lat: 33.7, lng: 73.0, speed: 15, heading: 0, acc: 5 };
    const p2: GpsFix = { t: 10_000, lat: 33.701, lng: 73.0, speed: 15, heading: 0, acc: 5 };
    const p3: GpsFix = { t: 20_000, lat: 33.702, lng: 73.0, speed: 15, heading: 0, acc: 5 };
    const expected = Math.round(haversineMeters(p1, p2) + haversineMeters(p2, p3));
    const stats = computeRideStats([p1, p2, p3]);
    assert.equal(stats.distanceM, expected);
    assert.equal(stats.movingMs, 20_000);
  });

  it('ignores a single 200 km/h speed spike using the 5 s rolling median', () => {
    const fixes: GpsFix[] = [
      { t: 0, lat: 33.7, lng: 73.0, speed: 10, heading: 0, acc: 5 },
      { t: 1000, lat: 33.7001, lng: 73.0, speed: 10, heading: 0, acc: 5 },
      { t: 2000, lat: 33.7002, lng: 73.0, speed: 55.56, heading: 0, acc: 5 }, // 200 km/h spike
      { t: 3000, lat: 33.7003, lng: 73.0, speed: 10, heading: 0, acc: 5 },
      { t: 4000, lat: 33.7004, lng: 73.0, speed: 10, heading: 0, acc: 5 },
    ];
    const stats = computeRideStats(fixes);
    assert.ok(stats.maxKmh < 40, `expected maxKmh < 40, got ${stats.maxKmh}`);
    assert.equal(stats.maxKmh, 36);
  });

  it('applies 3 m elevation hysteresis so 1-2 m altimeter noise does not inflate gain', () => {
    const alts = [500, 501.5, 500.2, 502.1, 501.0, 504.5, 503.2, 508.0];
    // Noise < 3 m is ignored; 500 -> 504.5 (+4.5) and 504.5 -> 508.0 (+3.5) = 8 m
    const fixes: GpsFix[] = alts.map((alt, i) => ({
      t: i * 1000,
      lat: 33.7 + i * 0.0001,
      lng: 73.0,
      speed: 10,
      heading: 0,
      acc: 5,
      alt,
    }));
    const stats = computeRideStats(fixes);
    assert.equal(stats.elevGainM, 8);
  });

  it('excludes manual pause time from movingMs', () => {
    const tracker = new RideStatsTracker();
    tracker.push({ t: 0, lat: 33.7, lng: 73.0, speed: 10, heading: 0, acc: 5 });
    tracker.push({ t: 5000, lat: 33.7005, lng: 73.0, speed: 10, heading: 0, acc: 5 });
    tracker.setManualPaused(true);
    tracker.push({ t: 15_000, lat: 33.7005, lng: 73.0, speed: 0, heading: -1, acc: 5 });
    tracker.setManualPaused(false);
    tracker.push({ t: 20_000, lat: 33.701, lng: 73.0, speed: 10, heading: 0, acc: 5 });
    const s = tracker.snapshot();
    assert.equal(s.movingMs, 10_000);
    assert.equal(s.elapsedMs, 20_000);
  });
});
