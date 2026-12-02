import { rangeFor, SAFETY_MARGIN, typicalKmPerL } from '../range';

const cg125 = { fuelType: 'petrol', tankLitres: 9.5, rangeKm: null, engineCc: 125 };

describe('range model', () => {
  it('keeps a 20% margin', () => expect(SAFETY_MARGIN).toBe(0.2));
  it('the rider\'s own fuel log wins over a typical figure: tank × km/L, then 20% off', () => {
    const r = rangeFor(cg125, 40);
    expect(r).toMatchObject({ fullKm: 380, usableKm: 304, source: 'fuel-log', kmPerL: 40 });
  });
  it('with a tank but no fuel log it uses a typical km/L for the engine size, and says so', () => {
    const r = rangeFor(cg125, null);
    expect(r.source).toBe('tank-default');
    expect(r.kmPerL).toBe(typicalKmPerL(125));
    expect(r.fullKm).toBe(Math.round(9.5 * typicalKmPerL(125)));
  });
  it('a range typed in the garage is used as it is', () => expect(rangeFor({ ...cg125, rangeKm: 300 }, 40)).toMatchObject({ fullKm: 300, usableKm: 240, source: 'bike-range' }));
  it('nothing known at all: a typical bike of that size, flagged as a default', () => {
    const r = rangeFor({ fuelType: 'petrol', tankLitres: null, rangeKm: null, engineCc: 70 }, null);
    expect(r.source).toBe('default');
    expect(r.fullKm).toBe(8 * 55);
  });
  it('an EV uses its range, not litres', () => {
    expect(rangeFor({ fuelType: 'ev', tankLitres: null, rangeKm: 100, engineCc: null }, null)).toMatchObject({ fullKm: 100, usableKm: 80, source: 'bike-range', kmPerL: null });
    expect(rangeFor({ fuelType: 'ev', tankLitres: null, rangeKm: null, engineCc: null }, null).source).toBe('default');
  });
});
