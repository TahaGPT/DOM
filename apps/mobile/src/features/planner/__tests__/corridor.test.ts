import { corridorBoxes, inBox, MAX_BOX_KM } from '../corridor';
import { haversineM, type LL } from '../geo';

// ~330 km along a diagonal, one point per ~1.5 km
const route: LL[] = Array.from({ length: 220 }, (_, i) => ({ lat: 33.7 + i * 0.01, lng: 73.0 + i * 0.012 }));

describe('corridor boxes', () => {
  const boxes = corridorBoxes(route);
  it('every point of the route lies inside at least one box (nothing along the road is missed)', () => {
    for (const p of route) expect(boxes.some((b) => inBox(b, p))).toBe(true);
  });
  it('each box is small enough for one place query (≈ MAX_BOX_KM plus the 5 km edge on each side)', () => {
    for (const b of boxes) expect(haversineM({ lat: b.minLat, lng: b.minLng }, { lat: b.maxLat, lng: b.maxLng }) / 1000).toBeLessThan(MAX_BOX_KM + 14);
  });
  it('a long route is cut into several boxes; a short one needs one', () => {
    expect(boxes.length).toBeGreaterThan(5);
    expect(corridorBoxes(route.slice(0, 5))).toHaveLength(1);
  });
  it('the strip extends 5 km beside the road', () => {
    const one = corridorBoxes([{ lat: 33.7, lng: 73 }, { lat: 33.71, lng: 73 }])[0]!;
    expect(inBox(one, { lat: 33.705, lng: 73.04 })).toBe(true); // ~3.7 km east
    expect(inBox(one, { lat: 33.705, lng: 73.07 })).toBe(false); // ~7.4 km east
  });
  it('no route, no boxes', () => expect(corridorBoxes([])).toEqual([]));
});
