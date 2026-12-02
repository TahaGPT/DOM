import { bboxOf, cumulative, haversineM, lengthM, projectOnRoute, resample } from '../geo';

// a straight road due north: 0.1° of latitude ≈ 11.05 km
const north = Array.from({ length: 11 }, (_, i) => ({ lat: 33.0 + i * 0.01, lng: 73.0 }));

describe('geometry', () => {
  it('distances: ~111 km per degree of latitude', () => {
    expect(Math.round(haversineM({ lat: 0, lng: 0 }, { lat: 1, lng: 0 }) / 1000)).toBe(111);
    expect(Math.round(lengthM(north) / 1000)).toBe(11);
    expect(cumulative(north)[0]).toBe(0);
  });
  it('resampling keeps the length and gives points about every step', () => {
    const r = resample(north, 200);
    expect(Math.abs(lengthM(r) - lengthM(north))).toBeLessThan(5);
    expect(r.length).toBeGreaterThan(50);
    expect(r[0]).toEqual(north[0]);
    expect(r.at(-1)).toEqual(north.at(-1));
  });
  it('a place beside the road: how far along, and how far off', () => {
    const cum = cumulative(north);
    const p = projectOnRoute(north, cum, { lat: 33.05, lng: 73.01 }); // halfway, ~1.1 km east
    expect(Math.abs(p.alongM - lengthM(north) / 2)).toBeLessThan(50);
    expect(p.offM).toBeGreaterThan(900);
    expect(p.offM).toBeLessThan(1300);
  });
  it('a place before the start or past the end snaps to the end of the road', () => {
    const cum = cumulative(north);
    expect(projectOnRoute(north, cum, { lat: 32.9, lng: 73 }).alongM).toBe(0);
    expect(Math.abs(projectOnRoute(north, cum, { lat: 33.2, lng: 73 }).alongM - lengthM(north))).toBeLessThan(1);
  });
  it('bounding box', () => expect(bboxOf(north)).toEqual({ minLng: 73, maxLng: 73, minLat: 33, maxLat: 33.1 }));
});
