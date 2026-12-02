/** Plans a whole trip (F7.6): the route, then the fuel / charging stops from the bike's real range. */
import { fetchPoisInBox } from './api';
import { corridorBoxes } from './corridor';
import { planFuelStops, type Candidate, type FuelPlan } from './fuelPlanner';
import { cumulative, lengthM, projectOnRoute, resample, type Box, type LL } from './geo';
import type { PackPlace } from './offlinePacks';
import { planRoute, type PlannedRoute, type Profile } from './profiles';
import type { RangeInfo } from './range';

/** the corridor searched for stops is narrower than the offline pack's: only places a short detour away matter */
export const STOP_SEARCH_KM = 3;

export function candidatesFor(route: LL[], places: PackPlace[]): Candidate[] {
  const line = resample(route, 200);
  const cum = cumulative(line);
  return places.map((p) => ({ id: p.id, name: p.name, lat: p.lat, lng: p.lng, ...projectOnRoute(line, cum, p) }));
}

export type Trip = { route: PlannedRoute; fuel: FuelPlan | null; kind: 'fuel' | 'ev'; noPlacesData: boolean };

export async function planTrip(a: {
  stops: LL[];
  profile: Profile;
  range: RangeInfo | null;
  isEv: boolean;
  startFull?: boolean;
  route?: typeof planRoute;
  places?: (box: Box, categories: string[]) => Promise<PackPlace[]>;
}): Promise<Trip> {
  const route = await (a.route ?? planRoute)(a.stops, a.profile);
  const kind = a.isEv ? 'ev' : 'fuel';
  if (!a.range) return { route, fuel: null, kind, noPlacesData: false };
  const routeM = lengthM(route.points);
  let places: PackPlace[] = [];
  let noPlacesData = false;
  try {
    const seen = new Map<string, PackPlace>();
    for (const box of corridorBoxes(route.points, STOP_SEARCH_KM)) for (const p of await (a.places ?? ((b, c) => fetchPoisInBox(b, c)))(box, [kind])) seen.set(p.id, p);
    places = [...seen.values()];
  } catch {
    // the places could not be loaded: the route still works, and the screen says stops could not be planned
    noPlacesData = true;
  }
  if (noPlacesData) return { route, fuel: null, kind, noPlacesData };
  const usableM = a.range.usableKm * 1000;
  const fuel = planFuelStops({ routeM, candidates: candidatesFor(route.points, places), usableM, startRangeM: a.startFull === false ? usableM / 2 : usableM });
  return { route, fuel, kind, noPlacesData };
}
