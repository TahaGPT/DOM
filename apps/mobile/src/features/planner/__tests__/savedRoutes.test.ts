import { deleteRoute, listRoutes, MAX_SAVED, pointsOfSaved, saveRoute } from '../savedRoutes';

jest.mock('@/lib/kv', () => {
  const m = new Map<string, string>();
  return { kv: { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k), getJson: (k: string, f: unknown) => (m.has(k) ? JSON.parse(m.get(k)!) : f), setJson: (k: string, v: unknown) => void m.set(k, JSON.stringify(v)) } };
});

const pts = [{ lat: 33.6, lng: 73.0 }, { lat: 33.7, lng: 73.1 }, { lat: 33.9, lng: 73.4 }];
const mk = (id: string) => saveRoute({ id, name: ` Naran ${id} `, profile: 'curvy', stops: [pts[0]!, pts[2]!], points: pts, distanceM: 212_000, durationS: 20_000 });

beforeEach(() => { for (const r of listRoutes()) deleteRoute(r.id); });

describe('saved routes', () => {
  it('saves a route on the phone and gives the same path back', () => {
    mk('a');
    const [r] = listRoutes();
    expect(r).toMatchObject({ id: 'a', name: 'Naran a', profile: 'curvy', distanceM: 212_000 });
    const back = pointsOfSaved(r!);
    expect(back).toHaveLength(3);
    expect(back[2]!.lat).toBeCloseTo(33.9, 5);
  });
  it('newest first; saving the same id again replaces it', () => {
    mk('a'); mk('b'); mk('a');
    expect(listRoutes().map((r) => r.id)).toEqual(['a', 'b']);
  });
  it('keeps at most 30', () => {
    for (let i = 0; i < MAX_SAVED + 5; i++) mk(`r${i}`);
    expect(listRoutes()).toHaveLength(MAX_SAVED);
  });
  it('delete returns the route so it can be undone', () => {
    mk('a');
    const gone = deleteRoute('a');
    expect(gone?.id).toBe('a');
    expect(listRoutes()).toEqual([]);
    expect(deleteRoute('nope')).toBeNull();
  });
});
