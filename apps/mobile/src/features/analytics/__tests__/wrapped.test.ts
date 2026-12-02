import type { LocalActivitySummary } from '@/features/ride/rideStorage';
import { wrappedFor, yearsWithRides } from '../wrapped';

const ride = (startedAt: string, km: number, hours = 1, simulated = false): LocalActivitySummary => ({ clientId: startedAt, bikeId: null, eventId: null, mode: 'solo', startedAt, endedAt: startedAt, distanceM: km * 1000, movingS: hours * 3600, avgKmh: km / hours, maxKmh: 130, elevGainM: 0, polyline: '', simulated, queueItemId: null });

const list = [
  ride('2026-01-10T08:00:00Z', 50, 1.5),
  ride('2026-01-11T08:00:00Z', 30, 1),
  ride('2026-01-12T08:00:00Z', 20, 0.5),
  ride('2026-03-01T08:00:00Z', 300, 6), // the longest, and March the busiest
  ride('2026-03-02T08:00:00Z', 100, 2),
  ride('2025-12-31T08:00:00Z', 999, 9), // another year
  ride('2026-05-05T08:00:00Z', 777, 7, true), // simulated: never counts
];

describe('DOM Wrapped', () => {
  const w = wrappedFor(list, 2026);
  it('totals for the year only, without simulated rides', () => {
    expect(w.rides).toBe(5);
    expect(w.km).toBe(500);
    expect(w.hours).toBe(11);
    expect(w.avgKmPerRide).toBe(100);
  });
  it('the longest ride and the busiest month', () => {
    expect(w.longest).toEqual({ km: 300, day: '2026-03-01' });
    expect(w.busiestMonth).toEqual({ month: 2, km: 400 });
  });
  it('days ridden and the longest run of consecutive days (consistency)', () => {
    expect(w.activeDays).toBe(5);
    expect(w.longestStreak).toBe(3); // 10, 11, 12 January
  });
  it('days are Pakistan time: a ride at 20:00 UTC on 31 Dec is already 1 January there', () => {
    const e = wrappedFor([ride('2025-12-31T20:00:00Z', 10)], 2026);
    expect(e.rides).toBe(1);
    expect(wrappedFor([ride('2025-12-31T20:00:00Z', 10)], 2025).rides).toBe(0);
  });
  it('a year with no rides is empty, not broken', () => {
    const e = wrappedFor(list, 2024);
    expect(e).toMatchObject({ rides: 0, km: 0, longest: null, busiestMonth: null, longestStreak: 0, avgKmPerRide: 0 });
  });
  it('there is no top speed or ranking anywhere in it', () => {
    expect(Object.keys(w).join()).not.toMatch(/speed|kmh|rank|score|leader/i);
  });
  it('years with real rides, newest first', () => expect(yearsWithRides(list)).toEqual([2026, 2025]));
});
