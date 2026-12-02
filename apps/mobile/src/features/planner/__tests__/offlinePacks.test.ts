import { buildPack, deletePack, formatBytes, listPacks, loadPack, packAgeDays, packIsStale, packPlacesNear, PACK_LIFETIME_DAYS, type PackPlace } from '../offlinePacks';
import type { LL } from '../geo';

jest.mock('@/lib/kv', () => {
  const m = new Map<string, string>();
  return { kv: { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k), getJson: (k: string, f: unknown) => (m.has(k) ? JSON.parse(m.get(k)!) : f), setJson: (k: string, v: unknown) => void m.set(k, JSON.stringify(v)) } };
});

const route: LL[] = Array.from({ length: 120 }, (_, i) => ({ lat: 34.0 + i * 0.01, lng: 73.0 }));
const poi = (id: string, category: string, lat: number, lng = 73.0): PackPlace => ({ id, name: id, category, lat, lng, phone: null, openingHours: null, source: 'osm', verifiedAt: '2026-11-01T00:00:00Z' });
const day = 86_400_000;

beforeEach(() => { for (const m of listPacks()) deletePack(m.id); });

describe('offline packs', () => {
  it('downloads every box, reports progress, removes duplicates, and saves the route and the places (no emergency numbers stored)', async () => {
    const progress: number[][] = [];
    const fetchBox = jest.fn(async () => [poi('fuel1', 'fuel', 34.3), poi('hosp1', 'hospital', 34.6)]);
    const meta = await buildPack({ id: 'p1', name: 'Naran corridor', route, distanceM: 130_000, fetchBox, onProgress: (d, t) => progress.push([d, t]), now: 1_000 });
    expect(fetchBox.mock.calls.length).toBeGreaterThan(1);
    expect(progress.at(-1)![0]).toBe(progress.at(-1)![1]);
    expect(meta.poiCount).toBe(2); // the same two places came back in every box: kept once
    const pack = loadPack('p1')!;
    expect(JSON.stringify(pack)).not.toMatch(/1122|"130"|emergency/); // numbers are never stored in a pack: they come from emergencyNumber() when shown
    expect(pack.route.length).toBeGreaterThan(2);
    expect(meta.bytes).toBeGreaterThan(100);
  });

  it('if any box fails nothing is saved (no half packs)', async () => {
    let n = 0;
    await expect(buildPack({ id: 'p2', name: 'x', route, distanceM: 1, fetchBox: async () => { if (++n === 2) throw new Error('offline'); return []; } })).rejects.toThrow('offline');
    expect(listPacks()).toEqual([]);
    expect(loadPack('p2')).toBeNull();
  });

  it('the manager lists packs with size and age, marks them stale after 30 days, and deletes them', async () => {
    const meta = await buildPack({ id: 'p3', name: 'Old', route, distanceM: 1, fetchBox: async () => [poi('a', 'fuel', 34.2)], now: 0 });
    expect(packAgeDays(meta, 3 * day)).toBe(3);
    expect(packIsStale(meta, (PACK_LIFETIME_DAYS - 1) * day)).toBe(false);
    expect(packIsStale(meta, PACK_LIFETIME_DAYS * day)).toBe(true);
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
    deletePack('p3');
    expect(listPacks()).toEqual([]);
    expect(loadPack('p3')).toBeNull();
  });

  it('Nearby with no signal: places of that kind near the rider come from the pack, nearest first, within the radius', async () => {
    await buildPack({ id: 'p4', name: 'Naran corridor', route, distanceM: 1, fetchBox: async () => [poi('near', 'fuel', 34.51), poi('far', 'fuel', 35.0), poi('farther', 'fuel', 34.56), poi('clinic', 'hospital', 34.5)], now: 5_000 });
    const r = packPlacesNear(34.5, 73.0, 'fuel', 10)!;
    expect(r.places.map((p) => p.id)).toEqual(['near', 'farther']);
    expect(r.places[0]!.distanceM).toBeLessThan(r.places[1]!.distanceM!);
    expect(r.packName).toBe('Naran corridor');
    expect(r.savedAt).toBe(5_000);
    expect(packPlacesNear(34.5, 73.0, 'tyre', 10)).toBeNull();
    expect(packPlacesNear(10, 10, 'fuel', 10)).toBeNull();
  });
});
