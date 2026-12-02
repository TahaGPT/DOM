import { act, renderHook, waitFor } from '@testing-library/react-native';
import { usePlanner, MAX_VIAS, type Stop } from '../usePlanner';
import type { Trip } from '../trip';

jest.mock('@/features/maintenance/api', () => ({ readAllMaintenance: () => ({ records: [], rules: [], fills: [] }) }));
jest.mock('@/lib/kv', () => ({ kv: { get: () => null, set: () => {}, remove: () => {}, getJson: (_k: string, f: unknown) => f, setJson: () => {} } }));

const bike = { id: 'b1', fuelType: 'petrol', tankLitres: 10, rangeKm: null, engineCc: 125 } as never;
const at = (n: number): Stop => ({ lat: 33 + n, lng: 73, label: `P${n}` });
const trip = { route: { points: [], distanceM: 1000, durationS: 60, curvature: 1, alternatives: 1 }, fuel: null, kind: 'fuel', noPlacesData: false } as unknown as Trip;

describe('planner state', () => {
  it('points fill in order: start, then destination, then up to 3 stops on the way', async () => {
    const { result } = await renderHook(() => usePlanner(bike));
    await act(async () => { for (let i = 1; i <= 7; i++) result.current.addPoint(at(i)); });
    expect(result.current.pts.start?.label).toBe('P1');
    expect(result.current.pts.dest?.label).toBe('P2');
    expect(result.current.pts.vias.map((v) => v.label)).toEqual(['P3', 'P4', 'P5']);
    expect(result.current.pts.vias).toHaveLength(MAX_VIAS);
    expect(result.current.stopsInOrder.map((s) => s.label)).toEqual(['P1', 'P3', 'P4', 'P5', 'P2']);
  });

  it('cannot plan until there is a start and a destination', async () => {
    const { result } = await renderHook(() => usePlanner(bike));
    expect(result.current.canPlan).toBe(false);
    await act(async () => { result.current.addPoint(at(1)); });
    expect(result.current.canPlan).toBe(false);
    await act(async () => { result.current.addPoint(at(2)); });
    expect(result.current.canPlan).toBe(true);
  });

  it('every edit can be undone, one step at a time', async () => {
    const { result } = await renderHook(() => usePlanner(bike));
    await act(async () => { result.current.addPoint(at(1)); result.current.addPoint(at(2)); });
    await act(async () => { result.current.addPoint(at(3)); });
    expect(result.current.pts.vias).toHaveLength(1);
    await act(async () => { result.current.undo(); });
    expect(result.current.pts.vias).toHaveLength(0);
    expect(result.current.pts.dest?.label).toBe('P2');
    await act(async () => { result.current.undo(); });
    expect(result.current.pts.dest).toBeNull();
  });

  it('planning passes the stops, style, range and start tank to the planner, then shows the result', async () => {
    const plan = jest.fn(async (_a: unknown) => trip);
    const { result } = await renderHook(() => usePlanner(bike, plan as never));
    await act(async () => { result.current.addPoint(at(1)); result.current.addPoint(at(2)); result.current.setProfile('noHighways'); result.current.setStartFull(false); });
    await act(async () => { await result.current.run(); });
    expect(plan).toHaveBeenCalledWith(expect.objectContaining({ profile: 'noHighways', startFull: false, isEv: false, stops: [expect.objectContaining({ label: 'P1' }), expect.objectContaining({ label: 'P2' })] }));
    expect(plan.mock.calls[0]![0]).toMatchObject({ range: { source: 'tank-default' } });
    expect(result.current.state).toBe('ready');
    expect(result.current.trip).toBe(trip);
  });

  it('changing the route throws the old plan away (it no longer applies)', async () => {
    const { result } = await renderHook(() => usePlanner(bike, (async () => trip) as never));
    await act(async () => { result.current.addPoint(at(1)); result.current.addPoint(at(2)); });
    await act(async () => { await result.current.run(); });
    expect(result.current.trip).not.toBeNull();
    await act(async () => { result.current.addPoint(at(3)); });
    expect(result.current.trip).toBeNull();
    expect(result.current.state).toBe('idle');
  });

  it('a failed plan says why: no route vs no connection', async () => {
    let msg = 'no_route';
    const { result } = await renderHook(() => usePlanner(bike, (async () => { throw new Error(msg); }) as never));
    await act(async () => { result.current.addPoint(at(1)); result.current.addPoint(at(2)); });
    await act(async () => { await result.current.run(); });
    expect(result.current.error).toBe('no_route');
    msg = 'routing_503';
    await act(async () => { await result.current.run(); });
    await waitFor(() => expect(result.current.error).toBe('offline'));
    expect(result.current.state).toBe('error');
  });

  it('an imported route is planned for stops without asking the routing service', async () => {
    const plan = jest.fn(async (a: { route?: () => Promise<unknown> }) => { await a.route!(); return trip; });
    const { result } = await renderHook(() => usePlanner(bike, plan as never));
    const pts = [{ lat: 33, lng: 73 }, { lat: 33.1, lng: 73 }];
    await act(async () => { await result.current.loadRoute(pts, [{ ...pts[0]!, label: 'A' }, { ...pts[1]!, label: 'B' }]); });
    expect(result.current.pts.start?.label).toBe('A');
    expect(result.current.pts.dest?.label).toBe('B');
    expect(result.current.state).toBe('ready');
  });

  it('with no bike there is no range, so the route is planned without stops', async () => {
    const plan = jest.fn(async (_a: unknown) => trip);
    const { result } = await renderHook(() => usePlanner(null, plan as never));
    await act(async () => { result.current.addPoint(at(1)); result.current.addPoint(at(2)); });
    await act(async () => { await result.current.run(); });
    expect(plan.mock.calls[0]![0]).toMatchObject({ range: null });
  });
});
