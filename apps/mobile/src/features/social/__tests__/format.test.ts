import { agoOf, fitRoute, kmText } from '../format';

const now = new Date('2026-12-02T12:00:00Z');

describe('how long ago', () => {
  it.each([
    ['2026-12-02T11:59:40Z', { unit: 'now', count: 0 }],
    ['2026-12-02T11:30:00Z', { unit: 'minute', count: 30 }],
    ['2026-12-02T09:00:00Z', { unit: 'hour', count: 3 }],
    ['2026-11-30T12:00:00Z', { unit: 'day', count: 2 }],
    ['2026-11-01T12:00:00Z', { unit: 'date', count: 0 }],
  ])('%s', (iso, want) => expect(agoOf(iso, now)).toEqual(want));
  it('a time slightly in the future (clock drift) reads as "just now"', () => expect(agoOf('2026-12-02T12:00:30Z', now).unit).toBe('now'));
});

describe('distance text', () => {
  it('one decimal under 100 km, none above', () => {
    expect(kmText(8240)).toBe('8.2 km');
    expect(kmText(142_000)).toBe('142 km');
  });
});

describe('fitRoute', () => {
  const route: [number, number][] = [[73.0, 33.7], [73.01, 33.71], [73.02, 33.72]];
  it('keeps every point inside the box with the padding', () => {
    const pts = fitRoute(route, 320, 120, 8);
    expect(pts).toHaveLength(3);
    for (const p of pts) {
      expect(p.x).toBeGreaterThanOrEqual(8 - 1e-6);
      expect(p.x).toBeLessThanOrEqual(312 + 1e-6);
      expect(p.y).toBeGreaterThanOrEqual(8 - 1e-6);
      expect(p.y).toBeLessThanOrEqual(112 + 1e-6);
    }
  });
  it('north is up: a point further north has a smaller y', () => {
    const pts = fitRoute(route, 320, 120);
    expect(pts[2]!.y).toBeLessThan(pts[0]!.y);
  });
  it('a route with fewer than 2 points draws nothing', () => {
    expect(fitRoute([[73, 33]], 320, 120)).toEqual([]);
  });
  it('a straight line does not blow up (zero width)', () => {
    const pts = fitRoute([[73, 33.7], [73, 33.8]], 320, 120);
    expect(pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
  });
});
