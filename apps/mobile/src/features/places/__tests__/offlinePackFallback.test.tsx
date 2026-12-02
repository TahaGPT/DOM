import { renderHook, waitFor } from '@testing-library/react-native';
import { buildPack, deletePack, listPacks } from '@/features/planner/offlinePacks';
import { usePlacesNearby } from '../usePlacesNearby';

jest.mock('@/lib/kv', () => {
  const m = new Map<string, string>();
  return { kv: { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k), getJson: (k: string, f: unknown) => (m.has(k) ? JSON.parse(m.get(k)!) : f), setJson: (k: string, v: unknown) => void m.set(k, JSON.stringify(v)) } };
});
jest.mock('@/sim/sensors', () => ({ useCurrentLocation: () => ({ latest: { lat: 34.5, lng: 73.0, acc: 8 }, status: 'live' }) }));
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: () => true, getSupabase: jest.fn() }));
jest.mock('../api', () => ({ fetchPlacesNearby: jest.fn(async () => { throw new Error('network down'); }) }));

const route = Array.from({ length: 80 }, (_, i) => ({ lat: 34.0 + i * 0.01, lng: 73.0 }));
const poi = (id: string, lat: number) => ({ id, name: id, category: 'fuel', lat, lng: 73.0, phone: null, openingHours: null, source: 'osm', verifiedAt: '2026-11-01T00:00:00Z' });

beforeEach(() => { for (const m of listPacks()) deletePack(m.id); });

describe('Nearby with no signal and an offline pack', () => {
  it('shows the pack\'s places, nearest first, and says they come from the pack', async () => {
    await buildPack({ id: 'p', name: 'Naran corridor', route, distanceM: 1, fetchBox: async () => [poi('near', 34.51), poi('mid', 34.56)], now: 12_345 });
    const { result } = await renderHook(() => usePlacesNearby('fuel', 10));
    await waitFor(() => expect(result.current.status).toBe('offline'));
    expect(result.current.places.map((p) => p.id)).toEqual(['near', 'mid']);
    expect(result.current.packName).toBe('Naran corridor');
    expect(result.current.savedAt).toBe(12_345);
  });

  it('with neither a saved result nor a pack it is an error, as before', async () => {
    const { result } = await renderHook(() => usePlacesNearby('fuel', 10));
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.packName).toBeNull();
  });
});
