import { cacheKey, cellOf, readCache, savedAgo, writeCache } from '../cache';
import type { Place } from '../types';

const mockMemory = new Map<string, string>();
jest.mock('@/lib/kv', () => ({
  kv: {
    get: (k: string) => mockMemory.get(k) ?? null,
    set: (k: string, v: string) => void mockMemory.set(k, v),
    remove: (k: string) => void mockMemory.delete(k),
    getJson: <T,>(k: string, f: T): T => (mockMemory.has(k) ? (JSON.parse(mockMemory.get(k)!) as T) : f),
  },
}));

const place = (id: string): Place => ({ id, name: id, category: 'fuel', distanceM: 10, bearingDeg: 0, lat: 1, lng: 1, phone: null, address: null, openingHours: null, source: 'osm', verifiedAt: '2026-10-01T00:00:00Z', partnerTier: null, emergency: false, note: null, confirmCount: 0, lastConfirmedAt: null, mine: false, checkinState: null, checkinAt: null });

describe('places cache', () => {
  beforeEach(() => mockMemory.clear());
  it('positions a few metres apart share a cell; 1 km apart do not', () => {
    expect(cellOf(33.7001, 73.0001)).toBe(cellOf(33.7003, 73.0003));
    expect(cellOf(33.7, 73)).not.toBe(cellOf(33.71, 73));
  });
  it('round-trips results with their save time', () => {
    writeCache(33.7, 73, 'fuel', 10, [place('a')], 1000);
    expect(readCache(33.7002, 73.0002, 'fuel', 10)).toEqual({ savedAt: 1000, places: [place('a')] });
  });
  it('another category or radius is a different entry', () => {
    writeCache(33.7, 73, 'fuel', 10, [place('a')]);
    expect(readCache(33.7, 73, 'tyre', 10)).toBeNull();
    expect(readCache(33.7, 73, 'fuel', 25)).toBeNull();
    expect(cacheKey(33.7, 73, 'fuel', 10)).not.toBe(cacheKey(33.7, 73, 'fuel', 5));
  });
  it('ignores damaged saved data', () => {
    mockMemory.set(cacheKey(33.7, 73, 'fuel', 10), '{"nope":1}');
    expect(readCache(33.7, 73, 'fuel', 10)).toBeNull();
  });
  it('keeps at most 30 cells', () => {
    for (let i = 0; i < 40; i++) writeCache(i, 0, 'fuel', 10, [place(String(i))]);
    expect(readCache(0, 0, 'fuel', 10)).toBeNull(); // oldest dropped
    expect(readCache(39, 0, 'fuel', 10)).not.toBeNull();
  });
  it('ages read naturally', () => {
    expect([savedAgo(0, 30_000), savedAgo(0, 2 * 3600_000), savedAgo(0, 72 * 3600_000)]).toEqual(['1 min', '2 h', '3 days']);
  });
});
