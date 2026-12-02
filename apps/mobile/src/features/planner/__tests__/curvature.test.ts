import { curvatureDegPerKm } from '../curvature';
import type { LL } from '../geo';

const straight: LL[] = Array.from({ length: 41 }, (_, i) => ({ lat: 33 + i * 0.001, lng: 73 })); // ~4.4 km due north
// the same trip as a gentle zig-zag: swings east and west every ~500 m
const winding: LL[] = Array.from({ length: 41 }, (_, i) => ({ lat: 33 + i * 0.001, lng: 73 + (Math.floor(i / 5) % 2 === 0 ? 1 : -1) * 0.0008 * ((i % 5) / 4) }));

describe('curvature', () => {
  it('a dead-straight road scores ~0', () => expect(curvatureDegPerKm(straight)).toBeLessThan(1));
  it('a winding road scores clearly higher than a straight one', () => expect(curvatureDegPerKm(winding)).toBeGreaterThan(curvatureDegPerKm(straight) + 5));
  it('very short routes score 0 rather than noise', () => expect(curvatureDegPerKm(straight.slice(0, 2))).toBe(0));
});
