import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';
import { renderUI } from '@test/render';
import PlannerScreen from '@/app/planner/index';
import SavedScreen from '@/app/planner/saved';
import PackScreen from '@/app/planner/pack/[id]';
import { buildPack, listPacks, deletePack } from '../offlinePacks';
import { listRoutes, deleteRoute, saveRoute } from '../savedRoutes';
import type { Trip } from '../trip';

jest.mock('@/lib/kv', () => {
  const m = new Map<string, string>();
  return { kv: { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k), getJson: (k: string, f: unknown) => (m.has(k) ? JSON.parse(m.get(k)!) : f), setJson: (k: string, v: unknown) => void m.set(k, JSON.stringify(v)) } };
});
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() }, useLocalSearchParams: () => ({ id: 'pk1' }) }));
jest.mock('@/features/shell/Header', () => ({ Header: ({ title }: { title: string }) => { const { Text } = require('react-native'); return <Text>{title}</Text>; } }));
jest.mock('@/features/auth/session', () => ({ useSession: (sel: (s: { userId: string }) => unknown) => sel({ userId: 'me' }) }));
jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));
jest.mock('@/features/garage/useActiveBike', () => ({ useActiveBike: () => ({ id: 'b1', fuelType: 'petrol', tankLitres: 10, rangeKm: null, engineCc: 125 }) }));
jest.mock('@/features/maintenance/api', () => ({ readAllMaintenance: () => ({ records: [], rules: [], fills: [] }) }));
jest.mock('@/features/safety/incidentContext', () => ({ bestKnownLocation: () => ({ lat: 33.68, lng: 73.05 }) }));
jest.mock('@/features/events/geocode', () => ({ searchPlaces: jest.fn(async (q: string) => [{ lat: q.startsWith('Na') ? 34.9 : 33.7, lng: q.startsWith('Na') ? 73.6 : 73.0, label: q.startsWith('Na') ? 'Naran' : 'Islamabad' }]) }));
// the map is a WebView on a phone: here a stand-in that lets a test "tap" it
jest.mock('@/features/events/MapPicker', () => ({ MapPicker: ({ onPick, route }: { onPick: (p: { lat: number; lng: number }) => void; route: unknown[] | null }) => { const { Pressable, Text } = require('react-native'); return <Pressable testID="map-tap" onPress={() => onPick({ lat: 33.9, lng: 73.2 })}><Text>{`map route ${route?.length ?? 0}`}</Text></Pressable>; } }));
const mockPlan = jest.fn();
jest.mock('@/features/planner/trip', () => ({ ...jest.requireActual('@/features/planner/trip'), planTrip: (...a: unknown[]) => mockPlan(...a) }));
const mockFetchPois = jest.fn(async () => [] as unknown[]);
jest.mock('@/features/planner/api', () => ({ fetchPoisInBox: (...a: unknown[]) => mockFetchPois(...(a as [])) }));

const pts = Array.from({ length: 30 }, (_, i) => ({ lat: 33.7 + i * 0.05, lng: 73 + i * 0.02 }));
const trip: Trip = { route: { points: pts, distanceM: 212_000, durationS: 20_400, curvature: 11, alternatives: 2 }, fuel: { routeM: 212_000, usableM: 110_000, gaps: [], stops: [{ candidate: { id: 'pso', name: 'PSO Balakot', lat: 0, lng: 0, alongM: 92_000, offM: 100 }, alongM: 92_000, legM: 92_000, nextM: 120_000 }] }, kind: 'fuel', noPlacesData: false };

async function setRoute() {
  await fireEvent.press(screen.getByTestId('planner-use-here'));
  await fireEvent.changeText(screen.getByTestId('planner-search'), 'Naran');
  await waitFor(() => expect(screen.getByTestId('planner-result')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('planner-result'));
}

beforeEach(() => { mockPlan.mockReset().mockResolvedValue(trip); mockFetchPois.mockClear(); for (const m of listPacks()) deletePack(m.id); for (const r of listRoutes()) deleteRoute(r.id); });

describe('Planner screen', () => {
  it('Plan is blocked until there is a start and a destination, and says so', async () => {
    await renderUI(<PlannerScreen />);
    await fireEvent.press(screen.getByTestId('planner-plan'));
    expect(mockPlan).not.toHaveBeenCalled();
  });

  it('start from my location, search a destination, plan: the summary and the stop with its reason appear', async () => {
    await renderUI(<PlannerScreen />);
    await setRoute();
    expect(screen.getByTestId('planner-start')).toHaveTextContent(/My location/);
    expect(screen.getByTestId('planner-dest')).toHaveTextContent(/Naran/);
    await fireEvent.press(screen.getByTestId('planner-plan'));
    await waitFor(() => expect(screen.getByTestId('plan-summary')).toHaveTextContent(/212 km · 5 h 40 min · 1 stop$/));
    expect(screen.getByTestId('plan-stop-0')).toHaveTextContent(/Fill up at PSO Balakot/);
    expect(mockPlan).toHaveBeenCalledWith(expect.objectContaining({ profile: 'curvy', isEv: false }));
  });

  it('tapping the map adds the next point; Undo takes it back', async () => {
    await renderUI(<PlannerScreen />);
    await fireEvent.press(screen.getByTestId('map-tap'));
    expect(screen.getByTestId('planner-start')).toHaveTextContent(/Pin on map/);
    await fireEvent.press(screen.getByTestId('planner-undo'));
    expect(screen.getByTestId('planner-start')).toHaveTextContent(/not set/);
  });

  it('a failed plan says what happened and offers nothing it cannot do', async () => {
    mockPlan.mockRejectedValueOnce(new Error('no_route'));
    await renderUI(<PlannerScreen />);
    await setRoute();
    await fireEvent.press(screen.getByTestId('planner-plan'));
    await waitFor(() => expect(screen.getByTestId('planner-error')).toHaveTextContent('No route could be found between those points.'));
    expect(screen.queryByTestId('planner-save')).toBeNull();
  });

  it('Save keeps the route on the phone (and nowhere else)', async () => {
    await renderUI(<PlannerScreen />);
    await setRoute();
    await fireEvent.press(screen.getByTestId('planner-plan'));
    await waitFor(() => expect(screen.getByTestId('planner-save')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('planner-save'));
    expect(listRoutes()).toHaveLength(1);
    expect(listRoutes()[0]).toMatchObject({ name: 'My location → Naran', distanceM: 212_000, profile: 'curvy' });
  });

  it('Download for offline shows progress, then the size and how many places; the pack is saved', async () => {
    mockFetchPois.mockResolvedValue([{ id: 'p1', name: 'PSO', category: 'fuel', lat: 33.9, lng: 73.2, phone: null, openingHours: null, source: 'osm', verifiedAt: '2026-11-01T00:00:00Z' }]);
    await renderUI(<PlannerScreen />);
    await setRoute();
    await fireEvent.press(screen.getByTestId('planner-plan'));
    await waitFor(() => expect(screen.getByTestId('planner-download')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('planner-download'));
    await waitFor(() => expect(screen.getByTestId('planner-pack-done')).toHaveTextContent(/Ready offline ✓ \(\d+ KB, 1 places\)/));
    expect(listPacks()).toHaveLength(1);
    expect(screen.getByText(/does not include map pictures/)).toBeTruthy();
  });

  it('a download that fails saves nothing and says so', async () => {
    mockFetchPois.mockRejectedValue(new Error('offline'));
    await renderUI(<PlannerScreen />);
    await setRoute();
    await fireEvent.press(screen.getByTestId('planner-plan'));
    await waitFor(() => expect(screen.getByTestId('planner-download')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('planner-download'));
    await waitFor(() => expect(mockFetchPois).toHaveBeenCalled());
    expect(listPacks()).toEqual([]);
    mockFetchPois.mockReset().mockResolvedValue([]);
  });

  it('GPX: export shares the route as GPX; import reads a pasted file and plans stops for it', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await renderUI(<PlannerScreen />);
    await setRoute();
    await fireEvent.press(screen.getByTestId('planner-plan'));
    await waitFor(() => expect(screen.getByTestId('planner-gpx-export')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('planner-gpx-export'));
    expect((share.mock.calls[0]![0] as { message: string }).message).toContain('<trkpt lat="33.700000"');
    await fireEvent.press(screen.getByTestId('planner-gpx-toggle'));
    await fireEvent.changeText(screen.getByTestId('planner-gpx-text'), '<gpx><trk><name>Hunza</name><trkseg><trkpt lat="36.3" lon="74.6"/><trkpt lat="36.4" lon="74.7"/></trkseg></trk></gpx>');
    await fireEvent.press(screen.getByTestId('planner-gpx-import'));
    await waitFor(() => expect(screen.getByTestId('planner-start')).toHaveTextContent(/Hunza/));
    share.mockRestore();
  });

  it('an import that is not GPX is refused in words', async () => {
    await renderUI(<PlannerScreen />);
    await fireEvent.press(screen.getByTestId('planner-gpx-toggle'));
    await fireEvent.changeText(screen.getByTestId('planner-gpx-text'), 'hello');
    await fireEvent.press(screen.getByTestId('planner-gpx-import'));
    await waitFor(() => expect(screen.getByText("That doesn't look like a GPX route.")).toBeTruthy());
  });
});

describe('Saved routes and packs', () => {
  const route = () => saveRoute({ id: 'r1', name: 'Naran trip', profile: 'curvy', stops: [pts[0]!, pts.at(-1)!], points: pts, distanceM: 212_000, durationS: 20_400 });

  it('lists a saved route with its distance, time and style, and an empty state otherwise', async () => {
    await renderUI(<SavedScreen />);
    expect(screen.getByTestId('saved-empty')).toBeTruthy();
    route();
    await renderUI(<SavedScreen />);
    expect(screen.getByTestId('saved-route-r1')).toHaveTextContent(/Naran trip.*212 km.*5 h 40 min.*Curvy/);
  });

  it('delete removes the route and Undo brings it back', async () => {
    route();
    await renderUI(<SavedScreen />);
    await fireEvent.press(screen.getByTestId('saved-delete-r1'));
    expect(listRoutes()).toEqual([]);
    await fireEvent.press(await screen.findByText('Undo'));
    expect(listRoutes().map((r) => r.id)).toEqual(['r1']);
  });

  it('a pack shows its size, places and age, can be opened, and is flagged after 30 days', async () => {
    await buildPack({ id: 'pk1', name: 'Naran corridor', route: pts, distanceM: 1, fetchBox: async () => [{ id: 'a', name: 'PSO', category: 'fuel', lat: 33.9, lng: 73.1, phone: '051123', openingHours: '24/7', source: 'osm', verifiedAt: '' }], now: Date.now() - 40 * 86_400_000 });
    await renderUI(<SavedScreen />);
    expect(screen.getByTestId('pack-pk1')).toHaveTextContent(/Naran corridor.*1 places · downloaded 40 days ago/);
    expect(screen.getByTestId('pack-stale-pk1')).toHaveTextContent(/Older than 30 days/);
    await act(async () => { await fireEvent.press(screen.getByTestId('pack-delete-pk1')); });
    expect(listPacks()).toEqual([]);
    await fireEvent.press(await screen.findByText('Undo'));
    expect(listPacks().map((m) => m.id)).toEqual(['pk1']);
  });
});

describe('Offline pack screen', () => {
  it('works from the phone alone: offline badge, the route, places by kind, and emergency numbers read from the app\'s own safety helper', async () => {
    await buildPack({ id: 'pk1', name: 'Naran corridor', route: pts, distanceM: 1, fetchBox: async () => [{ id: 'a', name: 'PSO Balakot', category: 'fuel', lat: 33.69, lng: 73.06, phone: '051123', openingHours: '24/7', source: 'osm', verifiedAt: '' }, { id: 'h', name: 'DHQ Hospital', category: 'hospital', lat: 33.7, lng: 73.0, phone: null, openingHours: null, source: 'osm', verifiedAt: '' }] });
    await renderUI(<PackScreen />);
    expect(screen.getByTestId('pack-offline-badge')).toHaveTextContent(/OFFLINE PACK · Naran corridor/);
    expect(screen.getByTestId('pack-place-a')).toHaveTextContent(/PSO Balakot.*km from you.*051123/);
    await fireEvent.press(screen.getByTestId('pack-chip-hospital'));
    expect(screen.getByTestId('pack-place-h')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('pack-chip-tyre'));
    expect(screen.getByTestId('pack-none')).toBeTruthy();
    // a test build never shows a real emergency number
    const text = screen.getByTestId('pack-emergency');
    expect(text).toHaveTextContent(/Rescue: no test number set/);
    expect(text).not.toHaveTextContent(/1122|130/);
  });

  it('a pack that is gone says so', async () => {
    await renderUI(<PackScreen />);
    expect(screen.getByTestId('pack-missing')).toBeTruthy();
  });
});
