import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { addFill, addRecord, deleteAllMaintenance, deleteFill, deleteRecord, fetchMaintenance, readAllMaintenance, removeRule, restoreRecord, saveRule } from '../api';

const mockMem = new Map<string, string>();
jest.mock('@/lib/kv', () => ({
  kv: {
    get: (k: string) => mockMem.get(k) ?? null,
    set: (k: string, v: string) => void mockMem.set(k, v),
    getJson: <T,>(k: string, f: T): T => (mockMem.has(k) ? (JSON.parse(mockMem.get(k)!) as T) : f),
  },
}));

const rec = { bikeId: 'b1', type: 'oil' as const, doneOn: '2026-11-01', odometerKm: 12000, costPkr: 1500, workshop: null, note: null };

describe('maintenance store (on this phone)', () => {
  beforeEach(() => mockMem.clear());
  it('saves and reads back per bike, newest first', async () => {
    await addRecord(rec);
    await addRecord({ ...rec, doneOn: '2026-12-01', odometerKm: 13000 });
    await addRecord({ ...rec, bikeId: 'other' });
    const { records } = await fetchMaintenance('b1');
    expect(records.map((r) => r.odometerKm)).toEqual([13000, 12000]);
  });
  it('works with no network at all: nothing here can fail for lack of signal', async () => {
    await expect(addRecord(rec)).resolves.toMatchObject({ bikeId: 'b1' });
  });
  it('delete then undo puts the same entry back', async () => {
    const r = await addRecord(rec);
    await deleteRecord(r.id);
    expect((await fetchMaintenance('b1')).records).toHaveLength(0);
    await restoreRecord(r);
    await restoreRecord(r); // twice is harmless
    expect((await fetchMaintenance('b1')).records).toEqual([r]);
  });
  it('one reminder per service type and bike: saving again replaces it', async () => {
    const a = await saveRule({ bikeId: 'b1', type: 'oil', intervalKm: 1000, intervalDays: 90, baseKm: 0, baseDate: '2026-01-01' });
    const b = await saveRule({ bikeId: 'b1', type: 'oil', intervalKm: 1500, intervalDays: null, baseKm: 0, baseDate: '2026-01-01' });
    expect(b.id).toBe(a.id);
    expect((await fetchMaintenance('b1')).rules).toHaveLength(1);
    await removeRule('b1', 'oil');
    expect((await fetchMaintenance('b1')).rules).toHaveLength(0);
  });
  it('fuel fills add and delete', async () => {
    const f = await addFill({ bikeId: 'b1', filledOn: '2026-11-01', litres: 6, costPkr: 2000, odometerKm: 12000, fullTank: true });
    expect((await fetchMaintenance('b1')).fills).toHaveLength(1);
    await deleteFill(f.id);
    expect((await fetchMaintenance('b1')).fills).toHaveLength(0);
  });
  it('damaged saved data reads as empty', () => {
    mockMem.set('maintenance.v1', '{"nope":1}');
    expect(readAllMaintenance()).toEqual({ records: [], rules: [], fills: [] });
  });
  it('"delete my data" empties it', async () => {
    await addRecord(rec);
    deleteAllMaintenance();
    expect(readAllMaintenance().records).toEqual([]);
  });
  it('privacy: the store never imports Supabase, analytics or the network', () => {
    const src = readFileSync(join(__dirname, '../api.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(src).not.toMatch(/supabase|analytics|sentry|fetch\(|XMLHttpRequest/i);
  });
});
