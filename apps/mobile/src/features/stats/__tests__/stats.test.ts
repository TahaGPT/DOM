import { fuelCostPerKm, maintenanceCsv, monthlySpend } from '../costs';
import { hours, km, periodTotals, ridesCsv, weeklyBuckets } from '../rideStats';
import type { LocalActivitySummary } from '@/features/ride/rideStorage';

// Wednesday 2 Dec 2026, 12:00 Pakistan time
const NOW = Date.UTC(2026, 11, 2, 7, 0);
const ride = (startedAt: string, distanceM: number, o: Partial<LocalActivitySummary> = {}): LocalActivitySummary =>
  ({ clientId: startedAt, bikeId: null, eventId: null, mode: 'solo', startedAt, endedAt: startedAt, distanceM, movingS: 3600, avgKmh: 30, maxKmh: 60, elevGainM: 0, polyline: '', simulated: false, queueItemId: null, ...o }) as LocalActivitySummary;

describe('weeklyBuckets', () => {
  it('12 weeks, oldest first, ending with this week (Monday 30 Nov)', () => {
    const w = weeklyBuckets([], NOW);
    expect(w).toHaveLength(12);
    expect(w[11]!.start).toBe('2026-11-30');
    expect(w[0]!.start).toBe('2026-09-14');
  });
  it('rides land in their own Monday-based week; empty weeks stay as zero', () => {
    const w = weeklyBuckets([ride('2026-12-01T05:00:00Z', 10_000), ride('2026-11-30T20:00:00Z', 5_000), ride('2026-11-20T05:00:00Z', 20_000)], NOW);
    expect(w[11]).toMatchObject({ distanceM: 15_000, rides: 2 });
    expect(w[9]).toMatchObject({ start: '2026-11-16', distanceM: 20_000 });
    expect(w[10]).toMatchObject({ distanceM: 0, rides: 0 });
  });
  it('Pakistan time decides the week: Sunday 23:30 UTC is already Monday in Pakistan', () => {
    const w = weeklyBuckets([ride('2026-11-29T20:30:00Z', 1000)], NOW); // Mon 30 Nov 01:30 PKT
    expect(w[11]!.rides).toBe(1);
  });
  it('simulated rides and rides older than 12 weeks do not count', () => {
    const w = weeklyBuckets([ride('2026-12-01T05:00:00Z', 9999, { simulated: true }), ride('2026-01-01T05:00:00Z', 9999)], NOW);
    expect(w.reduce((a, b) => a + b.rides, 0)).toBe(0);
  });
});

describe('periodTotals', () => {
  it('this week, month and year', () => {
    const p = periodTotals([ride('2026-12-01T05:00:00Z', 10_000), ride('2026-11-20T05:00:00Z', 20_000), ride('2026-02-01T05:00:00Z', 30_000), ride('2025-12-01T05:00:00Z', 40_000)], NOW);
    expect([p.week.rides, p.month.rides, p.year.rides, p.allTime.rides]).toEqual([1, 1, 3, 4]);
    expect(p.year.distanceM).toBe(60_000);
    expect(p.longestM).toBe(40_000);
  });
  it('nothing recorded: zeros, never NaN', () => expect(periodTotals([], NOW).allTime).toEqual({ distanceM: 0, movingS: 0, rides: 0 }));
  it('rounding', () => expect([km(12_345), hours(5400)]).toEqual([12.3, 1.5]));
});

describe('ridesCsv', () => {
  it('a header and one row per real ride, oldest first', () => {
    const csv = ridesCsv([ride('2026-12-01T05:00:00Z', 10_000), ride('2026-11-01T05:00:00Z', 5_000), ride('2026-10-01T00:00:00Z', 1, { simulated: true })]).split('\n');
    expect(csv[0]).toBe('started,ended,distance_km,moving_min,avg_kmh,max_kmh,elevation_m,mode');
    expect(csv).toHaveLength(3);
    expect(csv[1]).toContain('2026-11-01');
  });
});

describe('costs', () => {
  const fill = (filledOn: string, costPkr: number | null, odometerKm: number) => ({ id: filledOn, bikeId: 'b', filledOn, litres: 5, costPkr, odometerKm, fullTank: true });
  it('6 months ending this month, fuel and service separate, empty months kept', () => {
    const s = monthlySpend([{ id: 'r', bikeId: 'b', type: 'oil', doneOn: '2026-11-05', odometerKm: 1, costPkr: 1500, workshop: null, note: null }], [fill('2026-12-01', 2000, 1), fill('2026-12-10', 1000, 2), fill('2025-01-01', 9999, 3)], '2026-12-15');
    expect(s.map((m) => m.month)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    expect(s[4]).toMatchObject({ service: 1500, fuel: 0 });
    expect(s[5]).toMatchObject({ fuel: 3000, service: 0 });
    expect(s[0]).toMatchObject({ fuel: 0, service: 0 });
  });
  it('crosses a year boundary', () => expect(monthlySpend([], [], '2027-02-10', 4).map((m) => m.month)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']));
  it('fuel cost per km: money after the first fill ÷ distance since it', () => {
    expect(fuelCostPerKm([fill('2026-11-01', 2000, 1000), fill('2026-11-10', 1500, 1100), fill('2026-11-20', 1500, 1200)])).toBe(15);
    expect(fuelCostPerKm([fill('2026-11-01', 2000, 1000)])).toBeNull();
    expect(fuelCostPerKm([fill('2026-11-01', null, 1000), fill('2026-11-10', null, 1100)])).toBeNull();
  });
  it('maintenance csv has services and fills', () => {
    const csv = maintenanceCsv([{ id: 'r', bikeId: 'b', type: 'oil', doneOn: '2026-11-05', odometerKm: 12000, costPkr: 1500, workshop: 'Ali, Garage', note: null }], [fill('2026-12-01', 2000, 12100)]).split('\n');
    expect(csv[0]).toBe('kind,date,type,odometer_km,cost_pkr,detail');
    expect(csv[1]).toBe('service,2026-11-05,oil,12000,1500,"Ali, Garage"');
    expect(csv[2]).toContain('fuel,2026-12-01,full');
  });
});
