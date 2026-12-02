/**
 * State and actions for the route planner screen (F7.6). The route is built from a start, a destination and up to 3 stops on
 * the way; every change is undoable. The plan (route + fuel stops) is computed only when the rider asks.
 */
import { useCallback, useMemo, useState } from 'react';
import { kmPerLitre } from '@dom/engine/maintenance';
import { readAllMaintenance } from '@/features/maintenance/api';
import type { Bike } from '@/features/garage/api';
import { planTrip, type Trip } from './trip';
import type { Profile } from './profiles';
import { rangeFor, type RangeInfo } from './range';
import { haversineM, type LL } from './geo';

export type Stop = LL & { label: string };
export const MAX_VIAS = 3;
type Pts = { start: Stop | null; dest: Stop | null; vias: Stop[] };
export type PlanState = 'idle' | 'planning' | 'ready' | 'error';

export function rangeOfBike(bike: Bike | null): RangeInfo | null {
  if (!bike) return null;
  const fills = readAllMaintenance().fills.filter((f) => f.bikeId === bike.id);
  return rangeFor({ fuelType: bike.fuelType, tankLitres: bike.tankLitres, rangeKm: bike.rangeKm, engineCc: bike.engineCc ?? null }, kmPerLitre(fills));
}

export function usePlanner(bike: Bike | null, plan: typeof planTrip = planTrip) {
  const [pts, setPts] = useState<Pts>({ start: null, dest: null, vias: [] });
  const [history, setHistory] = useState<Pts[]>([]);
  const [profile, setProfile] = useState<Profile>('curvy');
  const [startFull, setStartFull] = useState(true);
  const [state, setState] = useState<PlanState>('idle');
  const [trip, setTrip] = useState<Trip | null>(null);
  const [error, setError] = useState<'no_route' | 'offline' | null>(null);
  const range = useMemo(() => rangeOfBike(bike), [bike]);

  const edit = useCallback((f: (p: Pts) => Pts) => {
    setPts((p) => { setHistory((h) => [...h, p].slice(-20)); return f(p); });
    // a changed route is a different route: the old plan no longer applies
    setTrip(null);
    setState('idle');
  }, []);

  /** A tap on the map or a search result: fills start, then destination, then adds stops along the way. */
  const addPoint = useCallback((s: Stop) => edit((p) => (!p.start ? { ...p, start: s } : !p.dest ? { ...p, dest: s } : p.vias.length < MAX_VIAS ? { ...p, vias: [...p.vias, s] } : p)), [edit]);
  const setStart = useCallback((s: Stop | null) => edit((p) => ({ ...p, start: s })), [edit]);
  const setDest = useCallback((s: Stop | null) => edit((p) => ({ ...p, dest: s })), [edit]);
  const removeVia = useCallback((i: number) => edit((p) => ({ ...p, vias: p.vias.filter((_, j) => j !== i) })), [edit]);
  const undo = useCallback(() => {
    setHistory((h) => {
      const prev = h.at(-1);
      if (prev) { setPts(prev); setTrip(null); setState('idle'); }
      return h.slice(0, -1);
    });
  }, []);
  const clear = useCallback(() => edit(() => ({ start: null, dest: null, vias: [] })), [edit]);

  const stopsInOrder = useMemo(() => (pts.start && pts.dest ? [pts.start, ...pts.vias, pts.dest] : []), [pts]);
  const canPlan = stopsInOrder.length >= 2;

  async function run() {
    if (!canPlan) return;
    setState('planning');
    setError(null);
    try {
      setTrip(await plan({ stops: stopsInOrder, profile, range, isEv: bike?.fuelType === 'ev', startFull }));
      setState('ready');
    } catch (e) {
      setError(/no_route/.test(String((e as Error)?.message)) ? 'no_route' : 'offline');
      setState('error');
    }
  }

  /** Use a route that already exists (an imported GPX file or a saved route) instead of asking the routing service. */
  async function loadRoute(points: LL[], stops: Stop[]) {
    setPts({ start: stops[0] ?? null, dest: stops.at(-1) ?? null, vias: stops.slice(1, -1) });
    setHistory([]);
    setState('planning');
    setError(null);
    try {
      const route = { points, distanceM: Math.round(points.reduce((m, p, i) => (i ? m + haversineM(points[i - 1]!, p) : 0), 0)), durationS: 0, curvature: 0, alternatives: 1 };
      setTrip(await plan({ stops, profile, range, isEv: bike?.fuelType === 'ev', startFull, route: async () => route }));
      setState('ready');
    } catch {
      setError('offline');
      setState('error');
    }
  }

  return { pts, stopsInOrder, canPlan, profile, setProfile, startFull, setStartFull, state, trip, error, range, canUndo: history.length > 0, addPoint, setStart, setDest, removeVia, undo, clear, run, loadRoute };
}
