import { arrowRotation, bearingDeg, distanceM, formatWalk } from '../geo';

const a = { lat: 33.7, lng: 73 };
describe('bearing and distance', () => {
  it('north / east / south / west', () => {
    expect(Math.round(bearingDeg(a, { lat: 33.71, lng: 73 }))).toBe(0);
    expect(Math.round(bearingDeg(a, { lat: 33.7, lng: 73.01 }))).toBe(90);
    expect(Math.round(bearingDeg(a, { lat: 33.69, lng: 73 }))).toBe(180);
    expect(Math.round(bearingDeg(a, { lat: 33.7, lng: 72.99 }))).toBe(270);
  });
  it('0.001° of latitude is about 111 m', () => expect(Math.round(distanceM(a, { lat: 33.701, lng: 73 }))).toBe(111));
});

describe('arrow rotation = bearing to the bike − where the phone faces', () => {
  it('bike due east, phone facing east: straight ahead', () => expect(arrowRotation(90, 90)).toBe(0));
  it('bike due east, phone facing north: turn right 90', () => expect(arrowRotation(90, 0)).toBe(90));
  it('bike due north, phone facing east: turn left 90', () => expect(arrowRotation(0, 90)).toBe(-90));
  it('wraps around north (350 → 10 is a 20° right turn, not 340°)', () => expect(arrowRotation(10, 350)).toBe(20));
  it('behind you is 180 either way', () => {
    expect(arrowRotation(180, 0)).toBe(180);
    expect(arrowRotation(0, 180)).toBe(180);
  });
});

describe('formatWalk', () => {
  it('metres in tens, then km', () => expect([formatWalk(4), formatWalk(124), formatWalk(960), formatWalk(1500)]).toEqual(['< 10 m', '120 m', '1.0 km', '1.5 km']));
});
