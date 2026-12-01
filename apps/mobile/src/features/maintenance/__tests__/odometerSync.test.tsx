import { renderHook, waitFor } from '@testing-library/react-native';
import { useOdometerSync } from '../useOdometerSync';

const mockMem = new Map<string, string>();
const mockUpdate = jest.fn(async () => ({}));
const mockReload = jest.fn(async () => {});
const mockBikes: { list: { id: string; odometerKm: number }[] } = { list: [] };
const mockRides: { list: unknown[] } = { list: [] };
jest.mock('@/lib/kv', () => ({
  kv: {
    get: (k: string) => mockMem.get(k) ?? null,
    set: (k: string, v: string) => void mockMem.set(k, v),
    getJson: <T,>(k: string, f: T): T => (mockMem.has(k) ? (JSON.parse(mockMem.get(k)!) as T) : f),
  },
}));
jest.mock('@/features/garage/useBikes', () => ({ useBikes: () => ({ bikes: mockBikes.list, reload: mockReload }) }));
jest.mock('@/features/garage/api', () => ({ updateBike: (...a: unknown[]) => (mockUpdate as (...x: unknown[]) => Promise<unknown>)(...a) }));
jest.mock('@/features/ride/rideStorage', () => ({ getRideStorage: () => ({ listCompletedActivities: () => mockRides.list }) }));

const ride = (endedAt: string, distanceM: number) => ({ bikeId: 'b1', endedAt, distanceM, simulated: false });

describe('useOdometerSync', () => {
  beforeEach(() => { mockMem.clear(); jest.clearAllMocks(); mockBikes.list = [{ id: 'b1', odometerKm: 5000 }]; mockRides.list = []; });

  it('nothing changed: nothing is sent', async () => {
    renderHook(() => useOdometerSync());
    await new Promise((r) => setTimeout(r, 20));
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('after rides, the new reading is sent once, and the baseline moves so nothing is counted twice', async () => {
    // baseline set first time the bike is seen (kv empty): rides that ended before that moment are not counted, so seed an older baseline
    mockMem.set('odometer.v1', JSON.stringify({ b1: { km: 5000, at: '2020-01-01T00:00:00.000Z', serverKm: 5000 } }));
    mockRides.list = [ride('2026-12-02T09:00:00Z', 20_000)];
    renderHook(() => useOdometerSync());
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith('b1', { odometerKm: 5020 }));
    await waitFor(() => expect(mockReload).toHaveBeenCalled());
    const base = JSON.parse(mockMem.get('odometer.v1')!).b1;
    expect(base).toMatchObject({ km: 5020, serverKm: 5020 });
    expect(JSON.parse(mockMem.get('odometer.sync.v1')!).b1).toBeTruthy();
  });

  it('at most once a day: a second open the same day sends nothing', async () => {
    mockMem.set('odometer.v1', JSON.stringify({ b1: { km: 5000, at: '2020-01-01T00:00:00.000Z', serverKm: 5000 } }));
    mockMem.set('odometer.sync.v1', JSON.stringify({ b1: new Date().toISOString() }));
    mockRides.list = [ride('2026-12-02T09:00:00Z', 20_000)];
    renderHook(() => useOdometerSync());
    await new Promise((r) => setTimeout(r, 20));
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('offline: the failure is swallowed, nothing is marked as synced, and the baseline is untouched (retry next open)', async () => {
    mockUpdate.mockRejectedValueOnce(new Error('network'));
    mockMem.set('odometer.v1', JSON.stringify({ b1: { km: 5000, at: '2020-01-01T00:00:00.000Z', serverKm: 5000 } }));
    mockRides.list = [ride('2026-12-02T09:00:00Z', 20_000)];
    renderHook(() => useOdometerSync());
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(mockMem.get('odometer.sync.v1')).toBeUndefined();
    expect(JSON.parse(mockMem.get('odometer.v1')!).b1.km).toBe(5000);
    expect(mockReload).not.toHaveBeenCalled();
  });

  it('only the odometer number is sent (no service history, fuel or ride data)', async () => {
    mockMem.set('odometer.v1', JSON.stringify({ b1: { km: 5000, at: '2020-01-01T00:00:00.000Z', serverKm: 5000 } }));
    mockMem.set('maintenance.v1', JSON.stringify({ records: [{ id: 'x' }], rules: [], fills: [] }));
    mockRides.list = [ride('2026-12-02T09:00:00Z', 20_000)];
    renderHook(() => useOdometerSync());
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    expect(mockUpdate.mock.calls[0]).toEqual(['b1', { odometerKm: 5020 }]);
  });
});
