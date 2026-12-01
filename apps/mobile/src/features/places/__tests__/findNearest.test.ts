import { nearestPlaces } from '../findNearest';
import { defaultPlacesNearby } from '@/features/ridemode/gestures/QuickFind';

const mockFetch = jest.fn();
const mockSnapshot = jest.fn();
const mockRead = jest.fn();
jest.mock('../api', () => ({ fetchPlacesNearby: (...a: unknown[]) => mockFetch(...a) }));
jest.mock('../cache', () => ({ readCache: (...a: unknown[]) => mockRead(...a), writeCache: jest.fn() }));
jest.mock('@/sim/sensors', () => ({ locationHub: { snapshot: () => mockSnapshot() } }));
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: () => true }));

const place = (id: string, m: number) => ({ id, name: `P${id}`, category: 'fuel', distanceM: m, bearingDeg: 0, lat: 1, lng: 2, phone: null, address: null, openingHours: null, source: 'osm', verifiedAt: '', partnerTier: null, emergency: false });

describe('nearestPlaces / quick-find data', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSnapshot.mockReturnValue({ latest: { lat: 33.7, lng: 73 } });
  });
  it('no GPS fix yet: nothing, and no network call', async () => {
    mockSnapshot.mockReturnValue({ latest: null });
    expect(await nearestPlaces('fuel')).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });
  it('returns the closest and respects the limit', async () => {
    mockFetch.mockResolvedValue([place('a', 300), place('b', 900)]);
    expect((await nearestPlaces('fuel', 1)).map((p) => p.id)).toEqual(['a']);
  });
  it('offline: falls back to the saved results instead of failing', async () => {
    mockFetch.mockRejectedValue(new Error('offline'));
    mockRead.mockReturnValue({ savedAt: 1, places: [place('c', 500)] });
    expect((await nearestPlaces('fuel')).map((p) => p.id)).toEqual(['c']);
  });
  it('offline with nothing saved: empty (the app then says "No nearby stations found")', async () => {
    mockFetch.mockRejectedValue(new Error('offline'));
    mockRead.mockReturnValue(null);
    expect(await nearestPlaces('ev')).toEqual([]);
  });
  it('quick-find gets kilometres and a position it can navigate to', async () => {
    mockFetch.mockResolvedValue([place('a', 2300)]);
    const [poi] = await defaultPlacesNearby({ category: 'fuel', limit: 1 });
    expect(poi).toMatchObject({ id: 'a', name: 'Pa', category: 'fuel', lat: 1, lng: 2 });
    expect(poi!.distanceKm).toBeCloseTo(2.3);
  });
});
