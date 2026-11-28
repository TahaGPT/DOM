import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filterGpsFix, filterGpsTrack } from '../filter.ts';
import type { GpsFix } from '../../sim/types.ts';

const base = (over: Partial<GpsFix> = {}): GpsFix => ({
  t: 1000,
  lat: 33.7,
  lng: 73.06,
  speed: 10,
  heading: 90,
  acc: 5,
  ...over,
});

describe('ride/filter', () => {
  it('drops fixes with accuracy > 30 m', () => {
    const res = filterGpsFix(base({ acc: 31 }), null);
    assert.equal(res.accepted, false);
    if (!res.accepted) assert.equal(res.reason, 'low_accuracy');
  });

  it('drops teleports (> 70 m/s)', () => {
    const p1 = base({ t: 1000, lat: 33.7, lng: 73.06 });
    const p2 = base({ t: 2000, lat: 33.71, lng: 73.06 }); // ~1.11 km in 1 s
    const res = filterGpsFix(p2, p1);
    assert.equal(res.accepted, false);
    if (!res.accepted) assert.equal(res.reason, 'teleport');
  });

  it('drops out-of-order timestamps', () => {
    const p1 = base({ t: 2000 });
    const p2 = base({ t: 2000 });
    const res = filterGpsFix(p2, p1);
    assert.equal(res.accepted, false);
    if (!res.accepted) assert.equal(res.reason, 'out_of_order');
  });

  it('keeps normal moving points and stationary points (with 0 distance on stationary jitter)', () => {
    const p1 = base({ t: 1000, lat: 33.7, lng: 73.06, speed: 12, acc: 8 });
    const p2 = base({ t: 2000, lat: 33.7001, lng: 73.06, speed: 12, acc: 8 });
    const pBad = base({ t: 3000, lat: 33.7002, lng: 73.06, acc: 45 });
    const p3 = base({ t: 4000, lat: 33.7003, lng: 73.06, speed: 12, acc: 6 });

    const kept = filterGpsTrack([p1, p2, pBad, p3]);
    assert.equal(kept.length, 3);
    assert.deepEqual(kept.map((p) => p.t), [1000, 2000, 4000]);

    const jitter = filterGpsFix(base({ t: 5000, lat: 33.700302, lng: 73.06, speed: 0 }), p3);
    assert.equal(jitter.accepted, true);
    if (jitter.accepted) {
      assert.equal(jitter.stationary, true);
      assert.equal(jitter.distanceM, 0);
    }
  });
});

