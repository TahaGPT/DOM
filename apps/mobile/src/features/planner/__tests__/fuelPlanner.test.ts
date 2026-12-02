import { MAX_DETOUR_M, planFuelStops, type Candidate } from '../fuelPlanner';

const km = (n: number) => n * 1000;
const c = (id: string, alongKm: number, offM = 200): Candidate => ({ id, name: id, lat: 0, lng: 0, alongM: km(alongKm), offM });

describe('fuel stops', () => {
  it('a trip within one tank needs no stop', () => {
    const p = planFuelStops({ routeM: km(150), candidates: [c('a', 60)], usableM: km(200) });
    expect(p.stops).toEqual([]);
    expect(p.gaps).toEqual([]);
  });

  it('stops at the FURTHEST pump it can still reach, then refills', () => {
    // usable range 100 km; pumps at 40, 90, 95, 190; route 280 km
    const p = planFuelStops({ routeM: km(280), candidates: [c('p40', 40), c('p90', 90), c('p95', 95), c('p190', 190)], usableM: km(100) });
    expect(p.stops.map((s) => s.candidate.id)).toEqual(['p95', 'p190']);
    expect(p.gaps).toEqual([]);
    expect(p.stops[0]).toMatchObject({ legM: km(95), nextM: km(95) });
    expect(p.stops[1]!.nextM).toBe(km(90)); // 190 → 280
  });

  it('NEVER leaves a leg longer than the usable range without flagging it', () => {
    // pumps only at 50 and 260; range 100; route 300: the 50→260 stretch (210 km) cannot be covered
    const p = planFuelStops({ routeM: km(300), candidates: [c('p50', 50), c('p260', 260)], usableM: km(100) });
    expect(p.gaps).toHaveLength(1);
    expect(p.gaps[0]).toMatchObject({ fromName: 'p50', toName: 'p260', lengthM: km(210) });
    // every leg is either within range or inside a reported gap
    const legs = [0, ...p.stops.map((s) => s.alongM), km(300)];
    for (let i = 1; i < legs.length; i++) {
      const len = legs[i]! - legs[i - 1]!;
      const flagged = p.gaps.some((g) => g.fromAlongM <= legs[i - 1]! + 1 && g.toAlongM >= legs[i]! - 1);
      expect(len <= km(100) || flagged).toBe(true);
    }
  });

  it('no pump at all along a long route: one gap for the whole trip, reported, not hidden', () => {
    const p = planFuelStops({ routeM: km(250), candidates: [], usableM: km(100) });
    expect(p.stops).toEqual([]);
    expect(p.gaps).toEqual([{ fromAlongM: 0, toAlongM: km(250), lengthM: km(250), fromName: null, toName: null }]);
  });

  it('a pump too far off the road is not worth the detour', () => {
    const p = planFuelStops({ routeM: km(150), candidates: [c('far', 80, MAX_DETOUR_M + 1)], usableM: km(100) });
    expect(p.stops).toEqual([]);
    expect(p.gaps).toHaveLength(1);
  });

  it('starting with a half tank brings the first stop forward', () => {
    const full = planFuelStops({ routeM: km(180), candidates: [c('a', 40), c('b', 90)], usableM: km(100) });
    const half = planFuelStops({ routeM: km(180), candidates: [c('a', 40), c('b', 90)], usableM: km(100), startRangeM: km(50) });
    expect(full.stops.map((s) => s.candidate.id)).toEqual(['b']);
    expect(half.stops.map((s) => s.candidate.id)).toEqual(['a', 'b']);
  });

  it('an EV works the same way with chargers and a shorter range', () => {
    const p = planFuelStops({ routeM: km(200), candidates: [c('charger60', 60), c('charger110', 110), c('charger150', 150)], usableM: km(64) });
    expect(p.stops.map((s) => s.candidate.id)).toEqual(['charger60', 'charger110', 'charger150']);
    expect(p.gaps).toEqual([]);
  });
});
