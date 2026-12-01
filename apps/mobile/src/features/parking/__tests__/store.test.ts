import { autoSaveParking, autoParkingEnabled, clearParking, forgetCleared, getClearedParking, getParking, saveParking, setAutoParking, undoClear, updateParking } from '../store';

const mockMem = new Map<string, string>();
jest.mock('@/lib/kv', () => ({
  kv: {
    get: (k: string) => mockMem.get(k) ?? null,
    set: (k: string, v: string) => void mockMem.set(k, v),
    remove: (k: string) => void mockMem.delete(k),
    getJson: <T,>(k: string, f: T): T => (mockMem.has(k) ? (JSON.parse(mockMem.get(k)!) as T) : f),
  },
}));

const fix = { lat: 33.7, lng: 73, acc: 8 };
describe('parking store', () => {
  beforeEach(() => mockMem.clear());
  it('saves and reads back (this is the on-phone storage, so it works offline and survives a restart)', () => {
    saveParking(fix, { now: 1000 });
    expect(getParking()).toMatchObject({ lat: 33.7, lng: 73, acc: 8, savedAt: 1000, auto: false, note: '' });
  });
  it('only the latest spot is kept', () => {
    saveParking(fix, { now: 1 });
    saveParking({ ...fix, lat: 34 }, { now: 2 });
    expect(getParking()?.lat).toBe(34);
  });
  it('notes are limited to 140 characters', () => {
    saveParking(fix);
    expect(updateParking({ note: 'x'.repeat(200) })?.note).toHaveLength(140);
  });
  it('clear can be undone, once; a new save forgets the undo', () => {
    saveParking(fix, { now: 1 });
    clearParking();
    expect(getParking()).toBeNull();
    expect(getClearedParking()).not.toBeNull();
    expect(undoClear()?.savedAt).toBe(1);
    expect(getParking()).not.toBeNull();
    clearParking();
    saveParking({ ...fix, lat: 35 }, { now: 5 });
    expect(undoClear()).toBeNull();
    expect(getParking()?.lat).toBe(35);
  });
  it('after the undo window the cleared spot is forgotten', () => {
    saveParking(fix);
    clearParking();
    forgetCleared();
    expect(undoClear()).toBeNull();
  });
  it('ride end saves "Last parked" automatically', () => {
    expect(autoSaveParking({ lat: 33.8, lng: 73.1, acc: 12 }, 7)).toMatchObject({ auto: true, lat: 33.8, acc: 12 });
  });
  it('a manual save made later replaces the automatic one', () => {
    autoSaveParking({ lat: 33.8, lng: 73.1 });
    saveParking(fix);
    expect(getParking()).toMatchObject({ auto: false, lat: 33.7 });
  });
  it('with the setting off, ride end saves nothing', () => {
    expect(autoParkingEnabled()).toBe(true);
    setAutoParking(false);
    expect(autoSaveParking({ lat: 33.8, lng: 73.1 })).toBeNull();
    expect(getParking()).toBeNull();
  });
  it('no point (an empty ride) saves nothing', () => expect(autoSaveParking(undefined)).toBeNull());
});
