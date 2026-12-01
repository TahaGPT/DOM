import { correctOdometer, countOdometer, readOdometer, setOdometerReading, shouldSyncOdometer } from '../odometer';

const mockMem = new Map<string, string>();
jest.mock('@/lib/kv', () => ({
  kv: {
    get: (k: string) => mockMem.get(k) ?? null,
    set: (k: string, v: string) => void mockMem.set(k, v),
    getJson: <T,>(k: string, f: T): T => (mockMem.has(k) ? (JSON.parse(mockMem.get(k)!) as T) : f),
  },
}));

const ride = (endedAt: string, distanceM: number, o: object = {}) => ({ bikeId: 'b1', endedAt, distanceM, simulated: false, ...o }) as never;
const T0 = '2026-12-01T00:00:00.000Z';

describe('countOdometer', () => {
  it('first sight: starts counting from the garage reading', () => {
    expect(countOdometer({ baseline: null, garageKm: 12000, rides: [], bikeId: 'b1', nowIso: T0 })).toEqual({ km: 12000, baseline: { km: 12000, at: T0, serverKm: 12000 } });
  });
  it('adds rides recorded after the baseline, for that bike only', () => {
    const r = countOdometer({ baseline: { km: 12000, at: T0, serverKm: 12000 }, garageKm: 12000, bikeId: 'b1', nowIso: '2026-12-05T00:00:00Z', rides: [ride('2026-12-02T08:00:00Z', 12_345), ride('2026-12-03T08:00:00Z', 5_000), ride('2026-12-03T09:00:00Z', 99_000, { bikeId: 'other' })] });
    expect(r.km).toBe(12017.3);
  });
  it('rides before the baseline are already inside the reading and are not counted twice', () => {
    expect(countOdometer({ baseline: { km: 12000, at: T0, serverKm: 12000 }, garageKm: 12000, bikeId: 'b1', nowIso: T0, rides: [ride('2026-11-20T08:00:00Z', 50_000)] }).km).toBe(12000);
  });
  it('simulated rides never count', () => {
    expect(countOdometer({ baseline: { km: 100, at: T0, serverKm: 100 }, garageKm: 100, bikeId: 'b1', nowIso: T0, rides: [ride('2026-12-02T08:00:00Z', 50_000, { simulated: true })] }).km).toBe(100);
  });
  it('typing a new reading in the garage restarts counting from it (the old rides are not added on top)', () => {
    const r = countOdometer({ baseline: { km: 12000, at: T0, serverKm: 12000 }, garageKm: 15000, bikeId: 'b1', nowIso: '2026-12-10T00:00:00Z', rides: [ride('2026-12-02T08:00:00Z', 12_345)] });
    expect(r).toEqual({ km: 15000, baseline: { km: 15000, at: '2026-12-10T00:00:00Z', serverKm: 15000 } });
  });
});

describe('readOdometer (remembered on the phone)', () => {
  beforeEach(() => mockMem.clear());
  it('keeps counting across reads and survives a restart (it is stored)', () => {
    const bike = { id: 'b1', odometerKm: 5000 };
    expect(readOdometer(bike, [], T0)).toBe(5000);
    expect(readOdometer(bike, [ride('2026-12-02T08:00:00Z', 10_000)], '2026-12-03T00:00:00Z')).toBe(5010);
    expect(readOdometer(bike, [ride('2026-12-02T08:00:00Z', 10_000), ride('2026-12-04T08:00:00Z', 20_000)], '2026-12-05T00:00:00Z')).toBe(5030);
  });
  it('no ride list needed from the server: works with this phone\'s rides only', () => {
    expect(readOdometer({ id: 'b9', odometerKm: 0 }, [], T0)).toBe(0);
  });
  it('a correction typed in a form restarts counting; a tiny difference does not', () => {
    const bike = { id: 'b1', odometerKm: 5000 };
    readOdometer(bike, [], T0);
    expect(correctOdometer(bike, 5000.4, 5000, '2026-12-02T00:00:00Z')).toBe(false);
    expect(correctOdometer(bike, 5200, 5010, '2026-12-02T00:00:00Z')).toBe(true);
    expect(readOdometer(bike, [ride('2026-12-01T08:00:00Z', 99_000)], '2026-12-03T00:00:00Z')).toBe(5200);
    expect(readOdometer(bike, [ride('2026-12-03T08:00:00Z', 8_000)], '2026-12-04T00:00:00Z')).toBe(5208);
  });
  it('setOdometerReading remembers the garage value it was set against, so a later garage edit is noticed', () => {
    const bike = { id: 'b1', odometerKm: 5000 };
    setOdometerReading(bike, 5300, T0);
    expect(readOdometer(bike, [], '2026-12-02T00:00:00Z')).toBe(5300);
    expect(readOdometer({ id: 'b1', odometerKm: 7000 }, [], '2026-12-03T00:00:00Z')).toBe(7000);
  });
});

describe('shouldSyncOdometer (daily copy to the account)', () => {
  const base = { lastSyncIso: '2026-12-01T08:00:00Z', countedKm: 5100, garageKm: 5000, nowIso: '2026-12-02T09:00:00Z' };
  it('first time: sync when the count differs', () => expect(shouldSyncOdometer({ ...base, lastSyncIso: null })).toBe(true));
  it('at most once a day', () => {
    expect(shouldSyncOdometer({ ...base, nowIso: '2026-12-02T07:59:00Z' })).toBe(false);
    expect(shouldSyncOdometer(base)).toBe(true);
  });
  it('nothing to send when it has not changed (or by less than 1 km)', () => {
    expect(shouldSyncOdometer({ ...base, countedKm: 5000 })).toBe(false);
    expect(shouldSyncOdometer({ ...base, countedKm: 5000.6 })).toBe(false);
  });
});

describe('a ride that ends while syncing is neither lost nor counted twice', () => {
  it('rides ended before the baseline moment are inside the synced value; later ones are added', () => {
    const synced = countOdometer({ baseline: { km: 5000, at: '2026-12-01T00:00:00Z', serverKm: 5000 }, garageKm: 5000, bikeId: 'b1', nowIso: '2026-12-02T10:00:00Z', rides: [ride('2026-12-02T09:00:00Z', 20_000)] });
    expect(synced.km).toBe(5020);
    // the baseline written at sync time (10:00) with the synced value; a ride ending at 10:30 is added once
    const after = countOdometer({ baseline: { km: 5020, at: '2026-12-02T10:00:00Z', serverKm: 5020 }, garageKm: 5020, bikeId: 'b1', nowIso: '2026-12-02T11:00:00Z', rides: [ride('2026-12-02T09:00:00Z', 20_000), ride('2026-12-02T10:30:00Z', 4_000)] });
    expect(after.km).toBe(5024);
  });
});
