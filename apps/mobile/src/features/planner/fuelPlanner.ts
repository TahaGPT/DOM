/**
 * Fuel / charging stops along a route (F7.6). Walks the route with the usable range (20% margin already taken off):
 * whenever the destination is out of reach, it stops at the FURTHEST pump (or charger) it can still reach, and refills.
 * A stretch longer than the range that no stop can break is reported as a GAP, never hidden. Pure.
 */
export type Candidate = { id: string; name: string; lat: number; lng: number; alongM: number; offM: number };
export type Stop = { candidate: Candidate; alongM: number; legM: number; /** distance to the next stop (or the destination) */ nextM: number };
export type Gap = { fromAlongM: number; toAlongM: number; lengthM: number; fromName: string | null; toName: string | null };
export type FuelPlan = { stops: Stop[]; gaps: Gap[]; usableM: number; routeM: number };

/** a pump this far off the route is not worth the detour */
export const MAX_DETOUR_M = 3000;

export function planFuelStops(args: { routeM: number; candidates: Candidate[]; usableM: number; startRangeM?: number }): FuelPlan {
  const { routeM, usableM } = args;
  const cands = args.candidates.filter((c) => c.offM <= MAX_DETOUR_M && c.alongM > 0 && c.alongM < routeM).sort((a, b) => a.alongM - b.alongM);
  const stops: Stop[] = [];
  const gaps: Gap[] = [];
  let pos = 0;
  let reach = Math.min(args.startRangeM ?? usableM, usableM);
  let lastName: string | null = null;
  let guard = 0;
  while (routeM - pos > reach && guard++ < 1000) {
    const limit = pos + reach;
    const reachable = cands.filter((c) => c.alongM > pos && c.alongM <= limit);
    if (reachable.length > 0) {
      const pick = reachable[reachable.length - 1]!; // the furthest one we can still reach
      stops.push({ candidate: pick, alongM: pick.alongM, legM: pick.alongM - pos, nextM: 0 });
      pos = pick.alongM;
      reach = usableM;
      lastName = pick.name;
      continue;
    }
    // nothing within reach: this stretch is a gap. Report it and carry on from the next candidate (the rider must carry fuel).
    const next = cands.find((c) => c.alongM > limit);
    const to = next ? next.alongM : routeM;
    gaps.push({ fromAlongM: pos, toAlongM: to, lengthM: to - pos, fromName: lastName, toName: next ? next.name : null });
    if (!next) {
      pos = routeM;
      break;
    }
    stops.push({ candidate: next, alongM: next.alongM, legM: next.alongM - pos, nextM: 0 });
    pos = next.alongM;
    reach = usableM;
    lastName = next.name;
  }
  // distance from each stop to the next one (or the end): "next pump is 92 km away"
  stops.forEach((s, i) => { s.nextM = (stops[i + 1]?.alongM ?? routeM) - s.alongM; });
  // the final leg may itself be longer than the range if the last stop was forced
  const finalFrom = stops.at(-1)?.alongM ?? 0;
  if (routeM - finalFrom > usableM && !gaps.some((g) => g.toAlongM >= routeM)) {
    gaps.push({ fromAlongM: finalFrom, toAlongM: routeM, lengthM: routeM - finalFrom, fromName: stops.at(-1)?.candidate.name ?? null, toName: null });
  }
  return { stops, gaps, usableM, routeM };
}
