import { candidatesFor, planTrip, STOP_SEARCH_KM } from '../trip';
import type { LL } from '../geo';
import type { PackPlace } from '../offlinePacks';
import type { PlannedRoute } from '../profiles';
import type { RangeInfo } from '../range';

// 200 km due north, a point every ~1.1 km
const points: LL[] = Array.from({ length: 181 }, (_, i) => ({ lat: 33 + i * 0.01, lng: 73 }));
const planned: PlannedRoute = { points, distanceM: 200_000, durationS: 18_000, curvature: 3, alternatives: 1 };
const pump = (id: string, alongKm: number, east = 0.002): PackPlace => ({ id, name: id, category: 'fuel', lat: 33 + alongKm / 111, lng: 73 + east, phone: null, openingHours: null, source: 'osm', verifiedAt: '' });
const range = (usableKm: number): RangeInfo => ({ fullKm: usableKm / 0.8, usableKm, source: 'bike-range', kmPerL: null });

describe('planning a trip', () => {
  it('matches places to the route: how far along and how far off', () => {
    const [c] = candidatesFor(points, [pump('p', 100, 0.01)]);
    expect(Math.abs(c!.alongM - 100_000)).toBeLessThan(1500);
    expect(c!.offM).toBeGreaterThan(800);
  });

  it('route, then stops from the bike\'s range, asking only for the right kind of place', async () => {
    const places = jest.fn(async (_box: unknown, _cats: string[]) => [pump('a', 60), pump('b', 120), pump('c', 170)]);
    const t = await planTrip({ stops: [points[0]!, points.at(-1)!], profile: 'fastest', range: range(100), isEv: false, route: async () => planned, places });
    expect(places.mock.calls[0]![1]).toEqual(['fuel']);
    expect(t.fuel!.stops.map((s) => s.candidate.id)).toEqual(['a', 'b']); // only the pump at 60 km is within reach of a 100 km tank; from there the one at 120 km is the furthest
    expect(t.fuel!.gaps).toEqual([]);
    expect(STOP_SEARCH_KM).toBeLessThan(5);
  });

  it('an EV asks for chargers', async () => {
    const places = jest.fn(async (_box: unknown, _cats: string[]): Promise<PackPlace[]> => []);
    await planTrip({ stops: [points[0]!, points.at(-1)!], profile: 'fastest', range: range(64), isEv: true, route: async () => planned, places });
    expect(places.mock.calls[0]![1]).toEqual(['ev']);
  });

  it('no known range: the route is still planned, without stops', async () => {
    const t = await planTrip({ stops: [points[0]!, points.at(-1)!], profile: 'fastest', range: null, isEv: false, route: async () => planned });
    expect(t.fuel).toBeNull();
    expect(t.route.distanceM).toBe(200_000);
  });

  it('places that cannot be loaded: the route still shows and the screen is told stops could not be planned', async () => {
    const t = await planTrip({ stops: [points[0]!, points.at(-1)!], profile: 'fastest', range: range(100), isEv: false, route: async () => planned, places: async () => { throw new Error('offline'); } });
    expect(t.noPlacesData).toBe(true);
    expect(t.fuel).toBeNull();
  });

  it('a stretch with no pumps is reported as a gap with the reason', async () => {
    const t = await planTrip({ stops: [points[0]!, points.at(-1)!], profile: 'fastest', range: range(80), isEv: false, route: async () => planned, places: async () => [pump('only', 30)] });
    expect(t.fuel!.gaps.length).toBeGreaterThan(0);
    expect(t.fuel!.gaps[0]!.lengthM).toBeGreaterThan(80_000);
  });
});
