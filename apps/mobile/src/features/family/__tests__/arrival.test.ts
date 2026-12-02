import { ARRIVAL_DWELL_MS, ARRIVAL_RADIUS_M, createArrivalDetector, distanceM } from '../arrival';

const dest = { lat: 35.3, lng: 74.0 };
/** a point roughly `m` metres north of the destination */
const north = (m: number) => ({ lat: dest.lat + m / 111_320, lng: dest.lng });
const t0 = 1_000_000;

describe('distance', () => {
  it('about 111 km per degree of latitude, and zero for the same point', () => {
    expect(Math.round(distanceM(0, 0, 1, 0) / 1000)).toBe(111);
    expect(distanceM(dest.lat, dest.lng, dest.lat, dest.lng)).toBe(0);
  });
});

describe('arrival detector', () => {
  it('arrives only after 2 minutes inside 300 m, and exactly once', () => {
    const d = createArrivalDetector(dest);
    expect(d.update({ ...north(100), ts: t0 })).toBe(false);
    expect(d.update({ ...north(80), ts: t0 + ARRIVAL_DWELL_MS - 1000 })).toBe(false);
    expect(d.update({ ...north(60), ts: t0 + ARRIVAL_DWELL_MS })).toBe(true);
    expect(d.update({ ...north(50), ts: t0 + ARRIVAL_DWELL_MS + 30_000 })).toBe(false);
  });

  it('riding straight through (inside for under 2 minutes) is not an arrival', () => {
    const d = createArrivalDetector(dest);
    expect(d.update({ ...north(200), ts: t0 })).toBe(false);
    expect(d.update({ ...north(50), ts: t0 + 40_000 })).toBe(false);
    expect(d.update({ ...north(250), ts: t0 + 90_000 })).toBe(false);
    expect(d.update({ ...north(900), ts: t0 + 150_000 })).toBe(false);
  });

  it('leaving the circle starts the 2 minutes over', () => {
    const d = createArrivalDetector(dest);
    d.update({ ...north(100), ts: t0 });
    d.update({ ...north(ARRIVAL_RADIUS_M + 200), ts: t0 + 60_000 }); // out
    expect(d.update({ ...north(100), ts: t0 + 100_000 })).toBe(false); // back in: clock restarts here
    expect(d.update({ ...north(100), ts: t0 + 100_000 + ARRIVAL_DWELL_MS - 1 })).toBe(false);
    expect(d.update({ ...north(100), ts: t0 + 100_000 + ARRIVAL_DWELL_MS })).toBe(true);
  });

  it('a fix with poor accuracy counts neither for nor against', () => {
    const d = createArrivalDetector(dest);
    d.update({ ...north(100), ts: t0, acc: 10 });
    expect(d.update({ lat: 0, lng: 0, ts: t0 + 60_000, acc: 500 })).toBe(false); // ignored, does not reset
    expect(d.update({ ...north(100), ts: t0 + ARRIVAL_DWELL_MS, acc: 10 })).toBe(true);
  });
});
